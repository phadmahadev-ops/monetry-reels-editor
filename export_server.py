#!/usr/bin/env python3
"""Monetry Reels Editor local server + MP4 export (ffmpeg + PIL frame compositing)."""
import io, json, os, re, subprocess, threading, uuid
from email.parser import BytesParser
from email.policy import default as email_default
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
FONTS_DIR = os.path.join(ROOT, 'fonts')
JOBS_DIR = os.path.join(ROOT, 'jobs')
os.makedirs(JOBS_DIR, exist_ok=True)
PORT = 8765

# ---------------- font file resolution (for PIL: ttf/otf only) ----------------
WEIGHT_WORDS = {'thin':100,'extralight':200,'light':300,'regular':400,'normal':400,
                'medium':500,'semibold':600,'bold':700,'extrabold':800,'black':900,'heavy':900}

def split_camel(s):
    return re.findall(r'[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+', s) or [s]

def parse_font_file(fname):
    base = re.sub(r'-v\d{8}$', '', fname.rsplit('.', 1)[0])
    parts = []
    for tok in base.split('-'):
        parts.extend(split_camel(tok) if tok and tok[0].isupper() else [tok])
    style = 'normal'; weight = 400; fam = list(parts)
    if fam and fam[-1].lower() == 'italic':
        style = 'italic'; fam.pop()
    if fam and fam[-1].lower() == 'variable':
        weight = 400; fam.pop()
        if fam and fam[-1].lower() == 'italic':
            style = 'italic'; fam.pop()
    elif fam and fam[-1].lower() in WEIGHT_WORDS:
        weight = WEIGHT_WORDS[fam[-1].lower()]; fam.pop()
        if fam and fam[-1].lower() == 'italic':
            style = 'italic'; fam.pop()
    if not fam: fam = parts
    return {'file': fname, 'family': ' '.join(fam),
            'fam_norm': re.sub(r'[^a-z0-9]', '', ' '.join(fam).lower()),
            'weight': weight, 'style': style}

FONT_INDEX = []
if os.path.isdir(FONTS_DIR):
    for f in os.listdir(FONTS_DIR):
        if f.lower().endswith(('.ttf', '.otf')):
            FONT_INDEX.append(parse_font_file(f))

def resolve_font(family, weight, style):
    fn = re.sub(r'[^a-z0-9]', '', (family or 'Inter').lower())
    cands = [p for p in FONT_INDEX if p['fam_norm'] == fn]
    if not cands:
        cands = [p for p in FONT_INDEX if p['fam_norm'].startswith(fn) or fn.startswith(p['fam_norm'])]
    if not cands:
        cands = [p for p in FONT_INDEX if p['fam_norm'] == 'inter']
    if not cands:
        return None
    def score(p):
        s = 0
        if p['style'] == style: s += 4
        s -= abs((p['weight'] or 400) - (weight or 400)) / 100.0
        return s
    best = max(cands, key=score)
    return os.path.join(FONTS_DIR, best['file'])

_font_cache = {}
def pil_font(path, size):
    from PIL import ImageFont
    key = (path, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(path, size) if path else ImageFont.load_default()
    return _font_cache[key]

# ---------------- Whisper transcribe (proper caption sync) ----------------
# Hinglish romanization (Devanagari to Latin)
try:
    from indic_transliteration import sanscript
    HAS_SANSCRIPT = True
except Exception:
    HAS_SANSCRIPT = False
HINDI_TO_HINGLISH_MAP = {
    "लोग": "Log", "सोचते": "sochte", "हैं": "hain", "है": "hai", "शायद": "shayad", "अगर": "agar",
    "यहाँ": "yahan", "यहां": "yahan", "कर": "kar", "लिया": "liya", "होता": "hota", "तो": "to",
    "आज": "aaj", "अपना": "apna", "ठीक": "theek", "ऐसा": "aisa", "ऐसी": "aisi", "ही": "hi",
    "हम": "hum", "आपके": "aapke", "लिए": "liye", "लेकर": "lekar", "आए": "aaye", "आए हैं": "aaye hain",
    "दिल्ली": "Delhi", "नेशनल": "National", "हाइवे": "Highway", "हाईवे": "Highway", "पर": "par", "पहाड़": "pahad",
    "हमारा": "hamara", "यदि": "yadi", "इस": "is", "की": "ki", "का": "ka", "के": "ke", "में": "mein",
    "बात": "baat", "करें": "karein", "करूँ": "karu", "करूं": "karu", "करो": "karo",
    "दायरे": "daayre", "दाइरे": "daayre", "और": "aur", "साथ": "saath", "रहने": "rehne", "वाली": "wali",
    "वाले": "wale", "जैसे": "jaise", "कि": "ki", "मैं": "main", "मंदिर": "temple", "वर्ग": "varg",
    "गज": "gaj", "वर्गर्ज": "varg gaj", "तक": "tak", "देर": "der", "किस": "kis", "नीचे": "neeche",
    "दिए": "diye", "दिये": "diye", "गए": "gaye", "नंबरों": "numberon", "नमबरों": "numberon",
    "क्लिक": "click", "बुक": "book", "नमस्कार": "Namaskar", "दोस्तों": "dosto", "अंदर": "andar",
    "उपर": "upar", "ऊपर": "upar", "बिगा": "bigha", "बीघा": "bigha", "एक": "ek", "फ़र्स्ट": "first",
    "फेज": "phase", "टाउनशिप": "township", "कनेक्टिविटी": "connectivity", "सुविधाएं": "amenities",
    "प्लॉट": "plot", "प्लॉट्स": "plots", "कमर्शियल": "commercial", "रेजिडेंशियल": "residential",
    "रेजिडेंशल": "residential", "कॉमर्सल": "commercial", "स्वीमिंग": "swimming", "पूल": "pool",
    "बैंक्वेट": "banquet", "हॉल": "hall", "जिम": "gym", "स्टार्टिंग": "starting", "इन्वेस्ट": "invest",
    "जनकपुरी": "Janakpuri", "टॉक": "Tonk", "रोड": "Road"
}

def devanagari_to_hinglish_word(word: str) -> str:
    """Convert any Indic-script word (Devanagari/Bengali/Telugu/Kannada/...) to Romanized Hinglish."""
    if not word:
        return ""
    if all(ord(c) < 128 for c in word):
        return word
    clean = word.strip(" ,.!?;:।")
    if clean in HINDI_TO_HINGLISH_MAP:
        return HINDI_TO_HINGLISH_MAP[clean]
    if HAS_SANSCRIPT:
        schemes = []
        for ch in clean:
            o = ord(ch)
            for lo, hi, sch in [(0x0900,0x097F,sanscript.DEVANAGARI),(0x0980,0x09FF,sanscript.BENGALI),
                                (0x0A00,0x0A7F,sanscript.GURMUKHI),(0x0A80,0x0AFF,sanscript.GUJARATI),
                                (0x0B80,0x0BFF,sanscript.TAMIL),(0x0C00,0x0C7F,sanscript.TELUGU),
                                (0x0C80,0x0CFF,sanscript.KANNADA),(0x0D00,0x0D7F,sanscript.MALAYALAM)]:
                if lo <= o <= hi and sch not in schemes:
                    schemes.append(sch)
        for sch in schemes:
            try:
                roman = sanscript.transliterate(clean, sch, sanscript.ITRANS)
                roman = roman.replace('A', 'aa').replace('I', 'ee').replace('U', 'oo')
                roman = roman.replace('M', 'n').replace('.N', 'n')
                if roman:
                    return roman.lower().capitalize() if len(roman) > 3 else roman.lower()
            except Exception:
                continue
    return clean
HOOK_WORDS = {"future","secure","invest","universal","city","golden","opportunity","township",
              "amenities","swimming","pool","banquet","hall","gym","plots","commercial",
              "residential","120","bigha","namaskar"}

WHISPER_MODEL = None
WHISPER_LOCK = threading.Lock()

def get_whisper():
    global WHISPER_MODEL
    if WHISPER_MODEL is None:
        with WHISPER_LOCK:
            if WHISPER_MODEL is None:
                from faster_whisper import WhisperModel
                WHISPER_MODEL = WhisperModel('medium', device='cpu', compute_type='int8')
    return WHISPER_MODEL

def transcribe_job(jid, in_path):
    job = JOBS[jid]
    try:
        job.update(state='working', progress=10, msg='Whisper speech sun raha hai…')
        wav = os.path.join(JOBS_DIR, jid + '.wav')
        subprocess.run(['ffmpeg','-y','-v','error','-i',in_path,'-vn','-ac','1','-ar','16000',wav],
                       check=True, timeout=300)
        job['progress'] = 35
        model = get_whisper()
        segments, info = model.transcribe(
            wav, word_timestamps=True, vad_filter=True, beam_size=5,
            initial_prompt='Clear natural speech, accurate punctuation, proper casing, authentic English, Hindi and Hinglish vocabulary.')
        words = []
        for seg in segments:
            for w in (seg.words or []):
                raw = (w.word or '').strip()
                if not raw:
                    continue
                if any('\u0600' <= ch <= '\u06ff' for ch in raw):
                    continue
                latn = devanagari_to_hinglish_word(raw)
                if not latn.strip('.,!?;:… '):
                    continue
                if any(ord(c) > 127 for c in latn):
                    continue
                if not latn:
                    continue
                st = round(float(w.start), 3); en = round(float(w.end), 3)
                if en <= st:
                    en = round(st + 0.25, 3)
                words.append({'w': latn, 'start': st, 'end': en,
                              'highlight': latn.lower().strip('.,!?') in HOOK_WORDS})
        job.update(state='done', progress=100, msg='Done', kind='transcribe',
                   words=words, text=' '.join(x['w'] for x in words), language=info.language)
    except Exception as e:
        import traceback
        job.update(state='error', error=f'{e}\n{traceback.format_exc()[-600:]}')


# ---------------- media helpers ----------------
def probe(path):
    r = subprocess.run(['ffprobe','-v','error','-show_entries',
                        'stream=codec_type,width,height,avg_frame_rate,duration',
                        '-show_entries','format=duration','-of','json', path],
                       capture_output=True, text=True, timeout=60)
    return json.loads(r.stdout or '{}')

def hex2rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0,2,4))

def tracked_width(draw, text, font, tracking_px):
    w = 0.0
    for ch in text:
        w += draw.textlength(ch, font=font) + tracking_px
    return max(0.0, w - tracking_px) if text else 0.0

def draw_tracked(draw, xy, text, font, fill, tracking_px):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking_px
    return x

def gradient_image(width, height, stops):
    """stops: ['#RRGGBB 0%', ...] -> RGB image vertical gradient."""
    from PIL import Image
    pts = []
    for s in stops:
        m = re.match(r'\s*(#[0-9A-Fa-f]{6})\s+(\d+(?:\.\d+)?)%', s)
        if m:
            pts.append((float(m.group(2))/100.0, hex2rgb(m.group(1))))
    if not pts:
        pts = [(0.0, (255,255,255)), (1.0, (255,255,255))]
    pts.sort()
    img = Image.new('RGB', (max(1,width), max(1,height)))
    px = img.load()
    for yy in range(max(1,height)):
        t = yy / max(1, height-1)
        if t <= pts[0][0]:
            c = pts[0][1]
        elif t >= pts[-1][0]:
            c = pts[-1][1]
        else:
            c = pts[-1][1]
            for i in range(len(pts)-1):
                if pts[i][0] <= t <= pts[i+1][0]:
                    span = (pts[i+1][0]-pts[i][0]) or 1
                    k = (t - pts[i][0]) / span
                    c = tuple(int(pts[i][1][j] + (pts[i+1][1][j]-pts[i][1][j]) * k) for j in range(3))
                    break
        for xx in range(max(1,width)):
            px[xx, yy] = c
    return img

JOBS = {}

def render_job(job_id, in_path, params):
    job = JOBS[job_id]
    try:
        from PIL import Image, ImageDraw
        info = probe(in_path)
        streams = info.get('streams', [])
        vstream = next((s for s in streams if s.get('codec_type') == 'video'), {})
        has_audio = any(s.get('codec_type') == 'audio' for s in streams)
        duration = float(info.get('format', {}).get('duration') or vstream.get('duration') or 0)
        iw = int(vstream.get('width') or 720); ih = int(vstream.get('height') or 1280)
        if iw < ih:
            W, H = 720, 1280
        else:
            W, H = 1280, 720
        fps = 30
        if duration <= 0:
            job.update(state='error', error='Video duration nahi mili — file check karo.')
            return
        words = (params.get('captionText') or '').split()
        roles = params.get('roles') or {}
        def role_info(r):
            if not r: return None
            return {'path': resolve_font(r.get('family'), r.get('weight'), r.get('style')),
                    'tracking': r.get('tracking') or 0, 'upper': bool(r.get('upper'))}
        normal = role_info(roles.get('normal')) or {'path': resolve_font('Inter', 700, 'normal'), 'tracking': 0, 'upper': False}
        hero = role_info(roles.get('hero')) or {'path': resolve_font('Bebas Neue', 400, 'normal'), 'tracking': 0, 'upper': True}
        line = role_info(roles.get('line')) if roles.get('line') else None
        size_pct = float(params.get('sizePct') or 100) / 100.0
        pos_pct = float(params.get('positionYPct') or 72) / 100.0
        base_px = int(48 * size_pct)
        hero_scale = float(params.get('heroScale') or 1.28)
        hero_px = int(base_px * hero_scale)
        line_px = int(base_px * 0.45)
        hero_color = params.get('color')
        normal_color = params.get('normalColor')
        gradient = params.get('gradient') or []
        behind_text = (params.get('behindText') or '').strip()
        behind_color = params.get('behindColor') or '#A64AF7'
        behind_pos = float(params.get('behindPos') or 34) / 100.0
        behind_scale = float(params.get('behindSize') or 100) / 100.0
        stacked = bool(params.get('stacked'))
        text_fx = params.get('textFx') or 'shadow'
        # Behind-the-person layering: foreground cutout (person) composited ABOVE
        # the caption text, so text sits behind the subject.
        use_fg = bool(params.get('behind'))
        fg_img = None
        fg_path = os.path.join(ROOT, 'demo', 'person-cutout.png')
        if use_fg and os.path.exists(fg_path):
            try:
                from PIL import Image as _Img
                fg_img = _Img.open(fg_path).convert('RGBA').resize((W, H), Image.LANCZOS)
            except Exception:
                fg_img = None
        total_frames = max(1, int(duration * fps))

        out_path = os.path.join(JOBS_DIR, job_id + '.mp4')
        job.update(state='working', progress=0, msg='Rendering frames…')

        dec_cmd = ['ffmpeg','-v','error','-i',in_path,'-vf',
                   f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={fps}',
                   '-f','rawvideo','-pix_fmt','rgb24','pipe:1']
        enc_cmd = ['ffmpeg','-y','-v','error',
                   '-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(fps),'-i','pipe:0']
        if has_audio:
            enc_cmd += ['-i', in_path, '-map','0:v','-map','1:a','-c:a','aac','-b:a','160k']
        else:
            enc_cmd += ['-map','0:v']
        enc_cmd += ['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',
                    '-movflags','+faststart','-shortest', out_path]

        dec = subprocess.Popen(dec_cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        enc = subprocess.Popen(enc_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL)
        frame_bytes = W * H * 3
        idx = 0
        try:
            while True:
                raw = b''
                while len(raw) < frame_bytes:
                    chunk = dec.stdout.read(frame_bytes - len(raw))
                    if not chunk:
                        break
                    raw += chunk
                if len(raw) < frame_bytes:
                    break
                img = Image.frombytes('RGB', (W, H), raw)
                draw = ImageDraw.Draw(img, 'RGBA')
                # ---- behind statement layer (moonshot-style FRONT / BEHIND) ----
                if behind_text:
                    bf = pil_font(resolve_font('Archivo Black', 400, 'normal'), max(18, int(56 * behind_scale)))
                    bb = draw.textbbox((0, 0), behind_text, font=bf)
                    bw = bb[2] - bb[0]
                    if bw > W * 0.94:
                        bf = pil_font(resolve_font('Archivo Black', 400, 'normal'), max(18, int(56 * behind_scale * (W * 0.94) / bw)))
                        bb = draw.textbbox((0, 0), behind_text, font=bf)
                        bw = bb[2] - bb[0]
                    try:
                        bcol = hex2rgb(behind_color)
                    except Exception:
                        bcol = (166, 74, 247)
                    draw.text(((W - bw) / 2, H * behind_pos - (bb[3] - bb[1]) / 2),
                              behind_text, font=bf, fill=bcol + (185,))
                # ---- captions (proper sync: wordTimings from Whisper, else fixed cycle) ----
                timings = params.get('wordTimings') or []
                cap_words = None
                if timings:
                    tsec = idx / fps
                    cidx = -1
                    for _ii, _wt in enumerate(timings):
                        try:
                            if float(_wt.get('start', 0)) <= tsec:
                                cidx = _ii
                            else:
                                break
                        except Exception:
                            cidx = -1
                            break
                    if cidx >= 0:
                        cap_words = [str(x.get('w', '')) for x in timings[max(0, cidx - 4):cidx + 1] if str(x.get('w', '')).strip()]
                elif words:
                    wi = int((idx / fps) // 0.45) % len(words)
                    cap_words = words[max(0, wi - 4):wi + 1]
                if cap_words:
                    hero_word = cap_words[-1]
                    plain_words = cap_words[:-1]
                    nfont = pil_font(normal['path'], base_px)
                    hfont = pil_font(hero['path'], hero_px)
                    draw = ImageDraw.Draw(img, 'RGBA')
                    hero_txt = hero_word.upper() if hero['upper'] else hero_word
                    ntrack = (normal['tracking'] or 0) * base_px
                    htrack = (hero['tracking'] or 0) * hero_px
                    plain_txt = ' '.join(plain_words)
                    pw = tracked_width(draw, plain_txt, nfont, ntrack) if plain_txt else 0
                    hw = tracked_width(draw, hero_txt, hfont, htrack)
                    gap = base_px * 0.45 if plain_txt else 0
                    total_w = pw + gap + hw
                    # overflow ho to font chhota karke fit karo (edges clip na hon)
                    tries = 0
                    while total_w > W * 0.94 and tries < 4:
                        base_px = int(base_px * 0.85); hero_px = int(hero_px * 0.85)
                        nfont = pil_font(normal['path'], base_px)
                        hfont = pil_font(hero['path'], hero_px)
                        ntrack = (normal['tracking'] or 0) * base_px
                        htrack = (hero['tracking'] or 0) * hero_px
                        pw = tracked_width(draw, plain_txt, nfont, ntrack) if plain_txt else 0
                        hw = tracked_width(draw, hero_txt, hfont, htrack)
                        gap = base_px * 0.45 if plain_txt else 0
                        total_w = pw + gap + hw
                        tries += 1
                    x = (W - total_w) / 2
                    cy = H * pos_pct
                    # centered vertically: baseline approx
                    if stacked and plain_txt:
                        y_plain = cy - base_px * 1.55
                        y_hero = cy - hero_px * 0.25
                    else:
                        y_plain = cy - base_px * 0.55
                        y_hero = cy - hero_px * 0.55
                    if line and params.get('lineLabel'):
                        lfont = pil_font(line['path'], line_px)
                        ltrack = (line['tracking'] or 0) * line_px
                        ltxt = params['lineLabel']
                        lw = tracked_width(draw, ltxt, lfont, ltrack)
                        draw_tracked(draw, ((W-lw)/2, y_plain - line_px * 1.5), ltxt, lfont,
                                     (255,255,255,235), ltrack)
                    try:
                        ncol = hex2rgb(normal_color) + (255,) if normal_color else (255,255,255,255)
                    except Exception:
                        ncol = (255,255,255,255)
                    if plain_txt:
                        px_plain = (W - pw) / 2 if stacked else x
                        draw_tracked(draw, (px_plain, y_plain), plain_txt, nfont, ncol, ntrack)
                        if not stacked:
                            x += pw + gap
                    # hero with outline / glow + gradient/solid
                    hx = (W - hw) / 2 if (stacked and plain_txt) else x
                    # outline pass (dark) for readability
                    draw_tracked(draw, (hx, y_hero), hero_txt, hfont, (0,0,0,200), htrack)
                    if text_fx == 'glow':
                        try:
                            gcol = hex2rgb(hero_color or (gradient[0].split()[0] if gradient else '#A78BFA')) + (70,)
                        except Exception:
                            gcol = (167,139,250,70)
                        for off in (-3, 3):
                            draw_tracked(draw, (hx + off, y_hero), hero_txt, hfont, gcol, htrack)
                            draw_tracked(draw, (hx, y_hero + off), hero_txt, hfont, gcol, htrack)
                    if gradient:
                        mask = Image.new('L', (W, H), 0)
                        mdraw = ImageDraw.Draw(mask)
                        draw_tracked(mdraw, (hx, y_hero), hero_txt, hfont, 255, htrack)
                        gh = max(1, int(hero_px * 1.3))
                        strip = gradient_image(max(1,int(hw)+8), gh, gradient)
                        full = Image.new('RGB', (W, H), (0,0,0))
                        full.paste(strip, (int(hx)-2, int(y_hero)-2))
                        img = Image.composite(full, img, mask)
                        draw = ImageDraw.Draw(img, 'RGBA')
                    else:
                        fill = hex2rgb(hero_color) if hero_color else (255,255,255)
                        draw_tracked(draw, (hx, y_hero), hero_txt, hfont, fill + (255,), htrack)
                # composite person foreground cutout ABOVE captions (behind-the-person)
                if fg_img is not None:
                    img = Image.alpha_composite(img.convert('RGBA'), fg_img).convert('RGB')
                enc.stdin.write(img.tobytes())
                idx += 1
                if idx % 15 == 0:
                    job['progress'] = min(99, int(idx / total_frames * 100))
        finally:
            try: dec.stdout.close()
            except Exception: pass
            dec.wait(timeout=30)
            try: enc.stdin.close()
            except Exception: pass
            enc.wait(timeout=120)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 10000:
            job.update(state='done', progress=100, msg='Done', out=out_path)
        else:
            job.update(state='error', error='Encode fail — ffmpeg output nahi bana. Input format check karo.')
    except Exception as e:
        import traceback
        job.update(state='error', error=f'{e}\n{traceback.format_exc()[-600:]}')

# ---------------- HTTP server ----------------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send_json(self, code, obj):
        body = json.dumps(obj).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/export-status':
            jid = (parse_qs(u.query).get('id') or [''])[0]
            job = JOBS.get(jid)
            if not job:
                return self.send_json(404, {'error': 'job not found'})
            return self.send_json(200, {k: job.get(k) for k in ('state','progress','msg','error')})
        if u.path == '/export-download':
            jid = (parse_qs(u.query).get('id') or [''])[0]
            job = JOBS.get(jid)
            if not job or job.get('state') != 'done' or not job.get('out'):
                return self.send_json(404, {'error': 'file ready nahi hai'})
            data = open(job['out'], 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', 'video/mp4')
            self.send_header('Content-Disposition', f'attachment; filename="monetry-export-{jid[:8]}.mp4"')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if u.path == '/transcribe-status':
            jid = (parse_qs(u.query).get('id') or [''])[0]
            job = JOBS.get(jid)
            if not job:
                return self.send_json(404, {'error': 'job not found'})
            return self.send_json(200, {k: job.get(k) for k in ('state','progress','msg','error')})
        if u.path == '/transcribe-result':
            jid = (parse_qs(u.query).get('id') or [''])[0]
            job = JOBS.get(jid)
            if not job:
                return self.send_json(404, {'error': 'job not found'})
            if job.get('state') == 'done':
                return self.send_json(200, {'words': job.get('words', []), 'text': job.get('text', ''), 'language': job.get('language', '')})
            return self.send_json(200, {'state': job.get('state'), 'error': job.get('error')})
        # static
        rel = u.path.lstrip('/') or 'index.html'
        path = os.path.normpath(os.path.join(ROOT, rel))
        if not path.startswith(ROOT) or not os.path.isfile(path):
            return self.send_json(404, {'error': 'not found'})
        ext = os.path.splitext(path)[1].lower()
        ctype = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
                 '.js':'application/javascript; charset=utf-8','.json':'application/json',
                 '.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf',
                 '.mp4':'video/mp4','.webm':'video/webm'}.get(ext, 'application/octet-stream')
        data = open(path, 'rb').read()
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_transcribe(self):
        try:
            length = int(self.headers.get('Content-Length') or 0)
            body = self.rfile.read(length)
            ctype = self.headers.get('Content-Type', '')
            msg = BytesParser(policy=email_default).parsebytes(
                f'Content-Type: {ctype}\r\nMIME-Version: 1.0\r\n\r\n'.encode() + body)
            video_bytes = None; video_name = 'input.mp4'
            if msg.is_multipart():
                for part in msg.iter_parts():
                    name = part.get_param('name', header='content-disposition')
                    filename = part.get_param('filename', header='content-disposition')
                    if name == 'video':
                        video_bytes = part.get_payload(decode=True) or b''
                        video_name = filename or 'input.mp4'
            if not video_bytes:
                return self.send_json(400, {'error': 'video file nahi mili'})
            jid = uuid.uuid4().hex
            ext = os.path.splitext(video_name)[1].lower() or '.mp4'
            if ext not in ('.mp4','.mov','.webm','.mkv','.m4v'):
                ext = '.mp4'
            in_path = os.path.join(JOBS_DIR, jid + '_in' + ext)
            open(in_path, 'wb').write(video_bytes)
            JOBS[jid] = {'state': 'queued', 'progress': 0, 'msg': 'Queued', 'kind': 'transcribe'}
            threading.Thread(target=transcribe_job, args=(jid, in_path), daemon=True).start()
            return self.send_json(200, {'job': jid})
        except Exception as e:
            import traceback
            return self.send_json(500, {'error': str(e) + '\n' + traceback.format_exc()[-500:]})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == '/transcribe':
            return self.handle_transcribe()
        if u.path != '/export':
            return self.send_json(404, {'error': 'not found'})
        try:
            length = int(self.headers.get('Content-Length') or 0)
            body = self.rfile.read(length)
            ctype = self.headers.get('Content-Type', '')
            msg = BytesParser(policy=email_default).parsebytes(
                f'Content-Type: {ctype}\r\nMIME-Version: 1.0\r\n\r\n'.encode() + body)
            params = {}
            video_bytes = None; video_name = 'input.mp4'
            if msg.is_multipart():
                for part in msg.iter_parts():
                    name = part.get_param('name', header='content-disposition')
                    filename = part.get_param('filename', header='content-disposition')
                    payload = part.get_payload(decode=True) or b''
                    if name == 'params':
                        params = json.loads(payload.decode('utf-8') or '{}')
                    elif name == 'video':
                        video_bytes = payload; video_name = filename or 'input.mp4'
            if not video_bytes:
                return self.send_json(400, {'error': 'video file nahi mili'})
            jid = uuid.uuid4().hex
            ext = os.path.splitext(video_name)[1].lower() or '.mp4'
            if ext not in ('.mp4','.mov','.webm','.mkv','.m4v'):
                ext = '.mp4'
            in_path = os.path.join(JOBS_DIR, jid + '_in' + ext)
            open(in_path, 'wb').write(video_bytes)
            JOBS[jid] = {'state': 'queued', 'progress': 0, 'msg': 'Queued'}
            threading.Thread(target=render_job, args=(jid, in_path, params), daemon=True).start()
            return self.send_json(200, {'job': jid})
        except Exception as e:
            import traceback
            return self.send_json(500, {'error': str(e) + '\n' + traceback.format_exc()[-500:]})

if __name__ == '__main__':
    print(f'Monetry Reels Editor server on http://localhost:{PORT}/  fonts={len(FONT_INDEX)}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
