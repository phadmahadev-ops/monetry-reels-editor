# Monetry Reels Editor

### 430 Viral Caption Templates · Auto Speech-Sync · MP4 Export — 100% Free & Offline

**By [Monetry.in](https://monetry.in)** — India's free stock-market tools platform (NIFTY, BANKNIFTY, options chain, OI heatmap). This editor is our free gift for creators: upload any talking-head video, get pro short-form captions synced word-by-word with your speech, and export a ready-to-post MP4. No watermark. No sign-up. No monthly fees.

![Templates](https://img.shields.io/badge/Viral%20Templates-430-brightgreen) ![Fonts](https://img.shields.io/badge/Fonts-400%2B-blue) ![License](https://img.shields.io/badge/License-MIT-yellow) ![Made by](https://img.shields.io/badge/Made%20by-Monetry.in-5b4dff)

**Live Demo:** https://phadmahadev-ops.github.io/monetry-reels-editor/

---

## Demo Video

A sample video is bundled — open the editor and it loads automatically, captions syncing live:

- **Raw sample clip:** [demo/sample.mp4](demo/sample.mp4)
- **Synced export result:** [demo/sample-synced.mp4](demo/sample-synced.mp4)

| Hero word synced at 5.0s | Hero word synced at 6.8s |
|---|---|
| ![Tips synced](demo/frame-tips.jpg) | ![Market synced](demo/frame-market.jpg) |

---

## Template Samples

12 popular styles rendered on the sample portrait (`demo/sample-portrait.jpg`) — the full library has 430 templates:

![Template samples grid](demo/templates-grid.jpg)

### Visual Template Menu (Sample Preview)

Left panel me ab **Visual Menu** (default) milega — moonshot-style category rows (*For you, AI Edits, Real Estate, Viral formats, Spatial, Behind the Person, Playful, Multiline, Dynamic, Creators, Editorial, Neon & FX, Desi, Social, Speakers, Retro*) with 9:16 preview cards rendered on the sample image. Kisi bhi card pe click karte hi wo template stage par load ho jata hai. Purana text-only view **Compact** toggle se milta hai.

- **Apna sample image badalne ke liye:** `demo/sample-portrait.jpg` ko apni 9:16 photo se replace karo — menu cards, stage sample preview aur README grid sab usi photo se render honge.
- **🖼 Sample Photo** button: bina video upload kiye hi sample image par captions ka live preview dekho.
- **🌐 Captions look like:** writing-style picker (English ABC, Hinglish, हिन्दी, मराठी, বাংলা, தமிழ், తెలుగు, ગુજરાતી, Kannada, Malayalam, Punjabi, Urdu, Santali… all 23 Indian languages) with matched Anek / Noto script fonts — "Only the writing changes. Your words stay the same."

### Local Template Editing (Video jaisa control, 100% offline)

Right panel me **✎ Edit** kholo aur kisi bhi template ko apni tarah customize karo:

- **Plain words / Hero word:** 57 bundled fonts, alag-alag colors, gradient (2 stops), uppercase, hero size, tracking, shadow / glow / outline effect.
- **2-row stack:** plain words upar, hero word neeche — bilkul stacked talking-head reels ki tarah.
- **Behind / Front layer:** bada "Behind" statement + smaller word-synced "Front" captions; **⇅ Front/Behind** se layer swap karo. (Offline mode me AI person-masking nahi hota — behind layer translucent/blurred statement effect se render hota hai.)
- **All / Line / Words** mode bar: ek saath poora caption, sirf current line, ya sirf hero word preview karo.
- **Word timeline:** har word ka chip (Whisper timings ke saath seconds bhi) — click se us word par seek, double-click se word edit, `×` se word remove. "Edit words, not a timeline."
- **Auto-save + MP4:** local edits browser `localStorage` me save hote hain, gallery cards par `✎` mark dikhta hai, **Template JSON** se export hota hai, aur localhost / browser MP4 export me wahi custom style burn hota hai. **↺ Reset template** se original wapas milta hai.

## Features

- **430 caption templates** — glow, chrome, kinetic, behind-the-person, desi, editorial, neon, retro and more. Visual category menu with sample-photo preview cards, plus search (`/`) and Popular / With Fonts filters.
- **Proper speech sync** — upload a video, Whisper transcribes speech offline and every caption word pops exactly when it is spoken (Word-level timestamps, VAD silence detection).
- **400+ fonts bundled** — Inter, Bebas Neue, Archivo Black, Poppins, Montserrat, Devanagari fonts (Anek, Poppins Devanagari, Hind, Mukta...) for Hindi + Hinglish captions.
- **Realtime preview + local template editor** — 9:16 vertical stage, word-by-word pop animation, All/Line/Words & Front/Behind layers, word timeline, font/color/gradient/glow/stack editor, size and position sliders.
- **MP4 export** — H.264 + AAC, exact original duration, original audio preserved, hero-word gradient/emphasis colors burned in via ffmpeg. No watermark.
- **Hinglish ready** — Devanagari speech is auto-romanized for punchy Hinglish captions.
- **100% offline & private** — everything runs on your machine via the local server. Your videos never leave your computer.

## Quick Start (Local — Full Power)

Requirements: Python 3.10+, [ffmpeg](https://ffmpeg.org/download.html) in PATH.

```bash
git clone https://github.com/phadmahadev-ops/monetry-reels-editor.git
cd monetry-reels-editor
pip install faster-whisper Pillow indic-transliteration
python export_server.py
```

Open **http://localhost:8765/** → upload a video → wait for *"Proper sync ho gaya"* → pick a template → **Export MP4**.

> First run downloads the Whisper `small` model once (~500 MB, cached after that). GPU is optional — CPU works fine.

## No-Install Demo

Just open `index.html` in a browser (or the GitHub Pages link above). The bundled sample video auto-loads with synced captions. MP4 export needs the local server (`python export_server.py`).

## How Sync Works

1. ffmpeg extracts 16kHz audio from your video.
2. Whisper (offline, local) returns word-by-word timestamps.
3. Preview highlights the spoken word in realtime via `video.currentTime`.
4. Export renders every frame with PIL (template fonts, gradients, tracking) and encodes MP4 with ffmpeg — audio kept, duration exact (no stretch, no cut).

## Popular Templates

Two-Tone · Stamp Label · Dimension Story · Tailored Type · Pack Poster Italic · Pack Big Figure · Fresh Lime · Kumar · Spatial Stretch · News Channel · Play Cursive · Word Stack — plus 418 more in the library.

## Project Structure

```
index.html          Studio UI (upload, stage, visual gallery, language picker)
app.js              Realtime caption engine + visual menu + search + export client
styles.css          Dark studio theme + moonshot-style sample gallery
templates-data.js   430 templates (fonts, colors, gradients, motion)
gallery-samples.js  Category tags + sample caption phrases for gallery cards
fonts.css           400+ bundled web fonts (@font-face)
fonts/              Font files (woff2 + export ttf subset)
demo/               Sample video, sample-portrait.jpg, templates-grid.jpg, timings
export_server.py    Local server: static files + Whisper transcribe + MP4 render
```

## Search Keywords

reels editor · viral captions · auto captions · captions generator · speech to text captions · whisper subtitles · hindi captions · hinglish captions · karaoke captions · word by word captions · tiktok editor · youtube shorts editor · instagram reels editor · ffmpeg video editor · free video editor · offline video editor · monetry reels editor

---

**Made by [Monetry.in](https://monetry.in)** — Free Stock Market Tools: NIFTY/BANKNIFTY live options chain, OI heatmap, Gann calculator, F&O intelligence for Indian traders. Follow the repo and share it with creators who need viral captions.

## Mobile pe Kaise Use Karein (Bina Server, Bina Installation)

Ye sabse easy tarika hai. Mobile browser me hi sab process hota hai — video kahin upload nahi hota.

1. Live demo kholo: **https://phadmahadev-ops.github.io/monetry-reels-editor/**
2. Upar **"🌐 Browser: OFF"** button dabao — ye **ON** ho jayega.
3. **Upload Video** dabao aur apni reel/video select karo (gallery se).
4. Pehli baar Whisper ka model download hoga (~150 MB) — ye sirf ek baar hota hai, phir phone me cache ho jata hai. Status me "✅ Proper sync ho gaya" aane tak ruko.
5. Left side se koi template select karo — captions video ke upar realtime dikhenge, bilkul speech ke saath sync.
6. **Export MP4** dabao — progress % chalega, phir MP4 file seedha phone me download ho jayegi (audio ke saath, watermark nahi).

## PC pe Do Tarike

|  | Browser Mode (no server) | Server Mode (localhost) |
|---|---|---|
| Setup | Kuch nahi — sirf browser | Python + ffmpeg install |
| Captions | Whisper base model (browser) | Whisper medium model (zyada sahi) |
| Export | WebCodecs MP4 browser me | ffmpeg MP4 (best quality) |
| Video kahan jata hai | Bahar kahin nahi (tumhare device pe) | Sirf tumhare localhost pe |
| Best for | Mobile users, quick reels | PC creators, lambi videos, best accuracy |

**Server Mode shuru karne ke liye (PC):**

```bash
git clone https://github.com/phadmahadev-ops/monetry-reels-editor.git
cd monetry-reels-editor
pip install faster-whisper Pillow indic-transliteration
python export_server.py
```

Phir browser me **http://localhost:8765/** kholo. (ffmpeg system me hona chahiye — https://ffmpeg.org/download.html se install karke PATH me daalo.)

## Monet r y.in Website me Kaise Lagayein

Is editor ko apni website pe lagane ke 2 tarike hain:

**Tarika 1 — Static hosting (Browser Mode), sabse easy:**
1. Repo download karo (green **Code** button → Download ZIP).
2. Hosting ke `public_html` me ek `editor` folder banao (ya subdomain `editor.monetry.in`).
3. In files/folders ko upload kar do: `index.html`, `app.js`, `styles.css`, `fonts.css`, `templates-data.js`, `gallery-samples.js`, `fonts/`, `demo/`.
4. Bas — `https://monetry.in/editor/` (ya tumhara subdomain) pe editor live ho jayega. Users mobile/PC se bina server ke use karenge.
5. Dhyaan do: Browser Mode ke liye **HTTPS zaroori hai** (bina https ke Whisper/WebCodecs nahi chalte).

**Tarika 2 — Server Mode (best quality), VPS ke saath:**
1. VPS (ya apne PC) pe repo clone karo aur `python export_server.py` chalao.
2. Website ke peeche reverse proxy se `/editor` path ko is server (port 8765) pe forward karo.
3. Is tarike me medium Whisper model chalta hai — Hindi/Hinglish captions zyada sahi aate hain, aur lambi videos tez export hoti hain.

## Pehli Baar Model Download Kyun Hota Hai?

Captions automatic banane ke liye Whisper AI model chahiye hota hai. Browser Mode me ye model (~150 MB) ek baar download hokar browser cache me save ho jata hai. Dusri baar se seedha chalega. Ye normal hai — bilkul YouTube app ke pehli baar cache hone jaisa.

## Common Problems (FAQ)

**Export button disabled hai?**
Pehle video upload karo, phir ek template select karo. Dono hote hi button active ho jayega.

**Live demo (GitHub Pages) pe export hoga?**
Haan — **Browser Mode ON** karke export hoga, kyunki saara process browser me hi hota hai. Server Mode ke liye localhost/VPS chahiye.

**iPhone pe export fail ho raha hai?**
iPhone Safari me WebCodecs support kam hai. Android Chrome ya PC Chrome try karo, ya Server Mode use karo.

**Captions me word galat sunai diya?**
Browser Mode ka model chhota hota hai, kabhi-kabhi word galat sun leta hai. Server Mode (medium model) zyada sahi sunta hai. Galat word ko caption text box me theek bhi kar sakte ho.

**Kya meri video server pe jati hai?**
Browser Mode me **kabhi nahi** — video tumhare phone/PC me hi rehti hai. Server Mode me video sirf tumhare apne localhost server pe jati hai.

**Watermark hai?**
Nahi. Export bilkul saaf MP4 hota hai, koi logo/watermark nahi.

**Kitna time lagta hai?**
Short reels (10-30 sec) pe Browser Mode me 1-2 minute, Server Mode me usse kam. Pehli baar model download ka time extra lagega.

## License

MIT — free to use, modify and remix. Font files keep their own licenses (mostly OFL/Google Fonts).
