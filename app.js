(function(){
'use strict';
var DATA = window.MONETRY_DATA || {templates:[], faceMap:{}, popular:[]};
var faceMap = DATA.faceMap || {};
var allTemplates = DATA.templates || [];

var $ = function(id){ return document.getElementById(id); };
var grid = $('tplGrid'), searchEl = $('search'), countEl = $('tplCount');
var stageEl = $('stage'), videoEl = $('video'), captionBox = $('captionBox');
var stageBg = $('stageBg');
var captionText = $('captionText'), secondLine = $('secondLine');
var fgCutout = $('fgCutout');
var sizeRange = $('sizeRange'), posRange = $('posRange'), popAnim = $('popAnim');
var sampleText = $('sampleText'), playBtn = $('playBtn'), nowPlaying = $('nowPlaying');
var detailsEl = $('details'), exportBtn = $('exportBtn'), exportStatus = $('exportStatus');

var FALLBACK_FACE = {family:'Inter', weight:700, style:'normal', tracking:0, lineHeight:1};
var current = null;
var selectedFile = null;
var filterMode = 'all';
var playing = false, timer = null, wordIdx = 0;
var timedWords = null, timedText = '', lastTimedIdx = -999;
var captionMode = 'all', frontMode = 'front', editorOpen = false;
var CUSTOM_KEY = 'monetry_custom_templates';
var customStyles = {};
try { customStyles = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}') || {}; } catch(e) { customStyles = {}; }
/* Deterministic signature style for templates that ship without explicit
   color/roles data — so every template renders visually distinct on the
   video preview (mirrors the sample-gallery palette logic). */
var SIG_FACE_KEYS = ['bebas','archivo','tight','anton','black','kanitBlack','extended','italic','serifBlack','script','caveat','poppinsItalic','slab','wide','note'];
function sigHash(id){
  var h = 2166136261, i;
  for (i=0;i<id.length;i++){ h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
function sigFaceFor(id){
  var low = String(id || '').toLowerCase();
  if (/italic/.test(low)) return 'italic';
  if (/script|cursive|hand|note|caveat/.test(low)) return 'caveat';
  if (/serif|editorial|classic|book|elegant/.test(low)) return 'serifBlack';
  if (/slab|poster|bold|black|big|heavy/.test(low)) return 'slab';
  if (/neon|glow|chrome|acid|laser|extend/.test(low)) return 'extended';
  if (/tall|condensed|wide|stretch/.test(low)) return 'wide';
  if (/play|fun|pop|bubble|comic/.test(low)) return 'poppinsItalic';
  return null;
}
function signatureStyle(tpl){
  if (!tpl) return null;
  var h = sigHash(tpl.id || 'default');
  var fx = h % 8;
  var hf = sigFaceFor(tpl.id) || SIG_FACE_KEYS[h % SIG_FACE_KEYS.length];
  var nf = sigFaceFor(tpl.id) || SIG_FACE_KEYS[(h>>3) % SIG_FACE_KEYS.length];
  if (nf === hf) nf = SIG_FACE_KEYS[(h>>3) % SIG_FACE_KEYS.length];
  var roles = {
    normal:{face:nf, upper:(h>>4)%2===0},
    hero:{face:hf, upper:true}
  };
  var out = {roles:roles, normalColor:'#FFFFFF', textFx:'shadow', outlineColor:'#111111'};
  if (fx === 0){ out.color = '#F5E642'; }
  else if (fx === 1){ out.gradient = ['#A64AF7 0%', '#F74AA9 100%']; }
  else if (fx === 2){ out.color = '#FF4D6D'; out.textFx = 'glow'; }
  else if (fx === 3){ out.color = '#00E5FF'; out.textFx = 'outline'; }
  else if (fx === 4){ out.gradient = [((h&1)?'#FFB224':'#00E5FF') + ' 0%', '#A64AF7 100%']; }
  else if (fx === 5){ out.color = '#A78BFA'; out.textFx = 'glow'; }
  else if (fx === 6){ out.color = '#A8E34B'; }
  else { out.color = '#FF67E7'; out.textFx = 'outline'; out.outlineColor = '#000000'; }
  return out;
}
function ensureTemplateStyle(t){
  if (!t) return t;
  var res = Object.assign({}, t);
  var sig = signatureStyle(t);
  if (!res.roles && sig && sig.roles) res.roles = sig.roles;
  if (!res.color && !(res.gradient && res.gradient.length)){
    if (sig && sig.gradient) res.gradient = sig.gradient.slice();
    else if (sig && sig.color) res.color = sig.color;
  }
  if (!res.textFx && sig && sig.textFx) res.textFx = sig.textFx;
  if (!res.outlineColor && sig && sig.outlineColor) res.outlineColor = sig.outlineColor;
  if (!res.normalColor) res.normalColor = '#FFFFFF';
  return res;
}
function effectiveTemplate(t){
  if (!t) return t;
  var c = customStyles[t.id];
  return ensureTemplateStyle(c ? Object.assign({}, t, c) : t);
}
function currentStyle(){ return current ? effectiveTemplate(current) : null; }
function saveCustom(){
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(customStyles)); } catch(e) {}
}
function setOverride(key, val){
  if (!current) return;
  if (!customStyles[current.id]) customStyles[current.id] = {};
  customStyles[current.id][key] = val;
  saveCustom();
}

function faceOf(key){
  return faceMap[key] || FALLBACK_FACE;
}
function roleStyle(role){
  var f = faceOf(role && role.face);
  var ls = (role && role.tracking !== null && role.tracking !== undefined) ? role.tracking : (f.tracking || 0);
  return {
    fontFamily: "'" + f.family + "'",
    fontWeight: f.weight,
    fontStyle: f.style || 'normal',
    letterSpacing: (ls) + 'em',
    lineHeight: f.lineHeight || 1.05,
    textTransform: (role && role.upper) ? 'uppercase' : 'none'
  };
}
function defaultRoles(){
  return {
    normal:{face:'inter', upper:false},
    hero:{face:'bebas', upper:true}
  };
}
function tplRoles(tpl){
  return (tpl && tpl.roles) ? tpl.roles : defaultRoles();
}
function applyStyle(el, st){
  el.style.fontFamily = st.fontFamily;
  el.style.fontWeight = st.fontWeight;
  el.style.fontStyle = st.fontStyle;
  el.style.letterSpacing = st.letterSpacing;
  el.style.lineHeight = st.lineHeight;
  el.style.textTransform = st.textTransform;
}
function heroColorStyle(el, tpl){
  el.classList.remove('grad-text');
  el.style.backgroundImage = '';
  el.style.backgroundClip = '';
  el.style.webkitBackgroundClip = '';
  el.style.color = '';
  el.style.webkitTextStroke = '';
  var fx = tpl && tpl.textFx || 'shadow';
  var oc = tpl && tpl.outlineColor || '#111111';
  var ow = tpl && tpl.outlineWidth || 2;
  if (fx === 'outline'){
    el.style.webkitTextStroke = ow + 'px ' + oc;
    el.style.textShadow = '0 2px 10px rgba(0,0,0,.55)';
  } else if (fx === 'glow'){
    var gc = (tpl && tpl.color) || '#A78BFA';
    el.style.textShadow = '0 2px 10px rgba(0,0,0,.6), 0 0 12px ' + gc + ', 0 0 26px ' + gc;
  } else {
    el.style.textShadow = '0 2px 14px rgba(0,0,0,.65), 0 0 2px rgba(0,0,0,.45)';
  }
  if (tpl.gradient && tpl.gradient.length){
    el.style.backgroundImage = 'linear-gradient(180deg,' + tpl.gradient.join(',') + ')';
    el.style.backgroundClip = 'text';
    el.style.webkitBackgroundClip = 'text';
    el.classList.add('grad-text');
    if (fx === 'outline') el.style.webkitTextStroke = ow + 'px ' + oc;
  } else if (tpl.color){
    el.style.color = tpl.color;
  }
}
function titleFromId(id){
  return id.split('-').map(function(w){ return w ? w[0].toUpperCase()+w.slice(1) : w; }).join(' ');
}
function displayName(t){
  var n = t.name || '';
  if (!n || /^[a-z0-9\-]+$/.test(n)) return titleFromId(t.id);
  return n;
}

function words(){
  var t = (sampleText.value || '').trim();
  return t ? t.split(/\s+/) : [];
}

function renderTimedCaption(){
  if (!timedWords || !timedWords.length || !videoEl.src) return false;
  var t = videoEl.currentTime || 0;
  var idx = -1;
  for (var i=0;i<timedWords.length;i++){ if (timedWords[i].start <= t) idx = i; else break; }
  if (idx === lastTimedIdx) return true;
  lastTimedIdx = idx;
  if (idx < 0) idx = 0; // pehle word se pehle bhi preview dikhe (blank stage na rahe)
  var slice = timedWords.slice(Math.max(0, idx-4), idx+1).map(function(x){ return x.w; });
  renderCaption(slice);
  return true;
}

function startTranscribe(file){
  try { startTranscribeInner(file); }
  catch(e){ exportStatus.textContent = 'Sync start error: ' + (e && e.message || e); }
}
function startTranscribeInner(file){
  timedWords = null; timedText = ''; lastTimedIdx = -999;
  if (location.protocol === 'file:'){
    exportStatus.textContent = 'Sync ke liye http://localhost:8765/ pe kholo — fixed timing chalega.';
    return;
  }
  exportStatus.textContent = 'Captions sync ho rahe hain… Whisper speech sun raha hai (pehli baar 20-40s lag sakta hai).';
  var fd = new FormData();
  fd.append('video', file);
  fetch('/transcribe', {method:'POST', body: fd})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (j.error) throw new Error(j.error);
      var iv = setInterval(function(){
        fetch('/transcribe-status?id=' + j.job)
          .then(function(r){ return r.json(); })
          .then(function(st){
            if (st.state === 'done'){
              clearInterval(iv);
              fetch('/transcribe-result?id=' + j.job)
                .then(function(r){ return r.json(); })
                .then(function(res){
                  if (res.words && res.words.length){
                    timedWords = res.words;
                    timedText = res.text || res.words.map(function(w){ return w.w; }).join(' ');
                    sampleText.value = timedText;
                    lastTimedIdx = -999;
                    renderWordTimeline();
                    exportStatus.textContent = '✅ Proper sync ho gaya (' + res.words.length + ' words, ' + (res.language||'') + ') — preview ab speech ke saath chalega.';
                    if (playing) setPlaying(true); else renderCaption();
                  } else {
                    exportStatus.textContent = 'Speech nahi mili — fixed timing chalega. Caption text khud likh sakte ho.';
                  }
                })
                .catch(function(){});
            } else if (st.state === 'error'){
              clearInterval(iv);
              exportStatus.textContent = 'Transcribe fail: ' + (st.error || '') + ' — fixed timing chalega.';
            } else {
              exportStatus.textContent = 'Captions sync ho rahe hain… Whisper chal raha hai, ruko.';
            }
          })
          .catch(function(){});
      }, 1500);
    })
    .catch(function(e){
      exportStatus.textContent = 'Transcribe server nahi mila (' + e.message + ') — fixed timing chalega. Localhost:8765 se kholo.';
    });
}

function renderBehind(t){
  var box = $('behindBox'), badge = $('stageBadge');
  var txt = (t && t.behindText || '').trim();
  if (!txt){ box.hidden = true; }
  else {
    box.hidden = false;
    box.textContent = txt;
    box.style.top = (t.behindPos || 34) + '%';
    box.style.fontSize = Math.round(34 * (t.behindSize || 100) / 100) + 'px';
    box.style.color = t.behindColor || '#A64AF7';
    box.style.opacity = frontMode === 'behind' ? '1' : (t.behindOpacity || 0.78);
  }
  stageEl.classList.toggle('behind-front', frontMode === 'behind');
  badge.textContent = frontMode === 'behind' ? 'BEHIND' : 'FRONT';
}
function captionWordSpan(w, isHero, heroSt, normalSt, base, heroScale, t, animate){
  var span = document.createElement('span');
  span.className = 'w' + ((isHero && animate) ? ' pop' : '');
  span.textContent = w;
  applyStyle(span, isHero ? heroSt : normalSt);
  var sf = scriptFontFor(w);
  if (sf){ span.style.fontFamily = sf; span.style.fontWeight = isHero ? '800' : '700'; span.style.letterSpacing = '0'; }
  if (isHero){
    span.style.fontSize = Math.round(base * heroScale) + 'px';
    heroColorStyle(span, t);
  } else {
    span.style.color = t.normalColor || '#FFFFFF';
  }
  return span;
}
function usingSampleMedia(){
  return !selectedFile;
}
function renderForeground(t){
  if (!fgCutout) return;
  var showFg = !!(t && t.behind) && usingSampleMedia();
  if (showFg){
    if (!fgCutout.firstChild){
      var im = document.createElement('img');
      im.src = 'demo/person-cutout.png';
      im.alt = 'Person foreground cutout';
      fgCutout.appendChild(im);
    }
    fgCutout.hidden = false;
  } else {
    fgCutout.hidden = true;
  }
}
function renderCaption(overrideSlice){
  if (!current){ captionText.innerHTML=''; secondLine.textContent=''; renderBehind(null); renderForeground(null); return; }
  var t = currentStyle();
  var ws = words();
  renderBehind(t);
  renderForeground(t);
  if (!ws.length){ captionText.innerHTML=''; return; }
  if (wordIdx >= ws.length) wordIdx = 0;

  var roles = tplRoles(t);
  var normalSt = roleStyle(roles.normal);
  var heroSt = roleStyle(roles.hero);
  if (t.trackingEm !== undefined && t.trackingEm !== null){
    normalSt.letterSpacing = t.trackingEm + 'em';
    heroSt.letterSpacing = t.trackingEm + 'em';
  }
  var sizePct = parseInt(sizeRange.value || '100', 10) / 100;
  var base = 42 * sizePct;
  var heroScale = t.heroScale || 1.32;
  var motion = t.motionPreset || 'pop';

  if (roles.line){
    applyStyle(secondLine, roleStyle(roles.line));
    secondLine.style.fontSize = Math.round(base * 0.45) + 'px';
    secondLine.textContent = roles.line.label || '';
    secondLine.style.display = '';
  } else {
    secondLine.style.display = 'none';
  }

  var maxWin = captionMode === 'words' ? 1 : captionMode === 'line' ? 3 : 5;
  var slice = overrideSlice || ws.slice(Math.max(0, wordIdx - (maxWin - 1)), wordIdx + 1);
  captionText.innerHTML = '';
  captionText.style.fontSize = base + 'px';
  captionText.style.direction = /[\u0600-\u06FF]/.test(ws.join(' ')) ? 'rtl' : 'ltr';
  if (t.stacked && slice.length > 1 && !overrideSlice){
    var row1 = document.createElement('div');
    var row2 = document.createElement('div');
    slice.forEach(function(w, i){
      var isHero = (i === slice.length - 1);
      (isHero ? row2 : row1).appendChild(captionWordSpan(w, isHero, heroSt, normalSt, base, heroScale, t, popAnim.checked));
    });
    captionText.appendChild(row1);
    captionText.appendChild(row2);
  } else {
    slice.forEach(function(w, i){
      captionText.appendChild(captionWordSpan(w, i === slice.length - 1, heroSt, normalSt, base, heroScale, t, popAnim.checked));
    });
  }
  updateTimelineActive();
}

function tick(){
  if (timedWords && videoEl.src && renderTimedCaption()) return;
  var ws = words();
  if (!ws.length) return;
  wordIdx = (wordIdx + 1) % ws.length;
  renderCaption();
}

function setPlaying(on){
  playing = on;
  playBtn.textContent = on ? '❚❚ Pause preview' : '▶ Preview captions';
  if (timer){ clearInterval(timer); timer = null; }
  if (on){
    renderCaption();
    timer = setInterval(tick, timedWords ? 120 : 450);
    if (videoEl.src) { videoEl.play().catch(function(){}); }
  } else if (videoEl.src) {
    videoEl.pause();
  }
}

/* ---------- visual sample gallery (moonshot-style menu) ---------- */
var galleryEl = $('gallery'), categoryChipsEl = $('categoryChips');
var viewGalleryBtn = $('viewGalleryBtn'), viewListBtn = $('viewListBtn');
var viewMode = 'gallery', activeCategory = 'all';
var GAL_META = window.MONETRY_GALLERY || {};
var SAMPLE_IMG = GAL_META.sampleImage || 'demo/sample-portrait.jpg';
var GAL_CAT_MAP = GAL_META.categories || {};
var GAL_PHRASE_MAP = GAL_META.phrases || {};
var GAL_HERO_MAP = GAL_META.heroes || {};

var GAL_PALETTES = [
  {hero:'#F5E642', tag:'#F5E642', glow:'rgba(245,230,66,.5)'},
  {hero:'#FF4D6D', tag:'#FF4D6D', glow:'rgba(255,77,109,.5)'},
  {hero:'#A78BFA', tag:'#A78BFA', glow:'rgba(167,139,250,.55)'},
  {hero:'#A8E34B', tag:'#A8E34B', glow:'rgba(168,227,75,.45)'},
  {hero:'#00E5FF', tag:'#00E5FF', glow:'rgba(0,229,255,.5)'},
  {hero:'#FFB224', tag:'#FFB224', glow:'rgba(255,178,36,.5)'},
  {hero:'#FFFFFF', tag:'#FF3B3B', glow:'rgba(255,255,255,.4)'},
  {hero:'#FF67E7', tag:'#FF67E7', glow:'rgba(255,103,231,.5)'}
];
var GAL_FONTS = ['bebas','archivo','tight','anton','black','kanitBlack','extended','italic',
                 'serifBlack','script','caveat','poppinsItalic','slab','wide','note'];
var GAL_PHRASES = [
  ['CHAL','CHAND','PHERE','SAATH'], ['MAKE','IT','FUN'], ['BEST','IDEAS'],
  ['NOBODY'], ['EXCUSES'], ['THE','TRUTH'], ['READ','THE','MARKET'],
  ['8.7/10'], ['TURN','UP'], ['YOUR','TURN'], ['JUST','LIKE','THIS'],
  ['BREAKOUT'], ['POWER'], ['TIME'], ['MONEY'], ['REAL','TALK'],
  ['WATCH','THIS'], ['DONT','MISS'], ['LEARN','FAST'], ['FOCUS']
];
var GAL_CATEGORIES = [
  {key:'aiedits',   title:'AI Edits',           sub:'AI built · 1 credit per minute'},
  {key:'realestate',title:'Real Estate',        sub:'1 credit per minute', re:/estate|property|listing|price|million|home|house|realtor|lh|lh-/i},
  {key:'viral',     title:'Viral formats',      sub:'1 credit per minute', re:/counter|number|stat|percent|figure|news|trend|viral|million|money|price|top|deal|₹|\b(8|10|30|100|25000)\b/i},
  {key:'spatial',   title:'Spatial',            sub:'3D word placement', re:/spatial|3d|orbit|depth|perspective|dimension/i},
  {key:'behind',    title:'Behind the Person',  sub:'1 credit per minute', re:/behind|person|portrait|split|frame|border|overlay|poster|mask|cutaway/i},
  {key:'playful',   title:'Playful',            sub:'1 credit per minute', re:/play|fun|cursive|hand|note|caveat|bubble|sticker|comic|arcade|candy|pop|bounce|air|bass/i},
  {key:'multiline', title:'Multiline',          sub:'1 credit per minute', re:/stack|line|multiline|align|row|column|block|tuck|corner|word|wrap|para/i},
  {key:'dynamic',   title:'Dynamic',            sub:'1 credit per minute', re:/motion|kinetic|zoom|stretch|slant|shift|wipe|slide|glitch|shake|elastic|spring|wave/i},
  {key:'creators',  title:'Creators',           sub:'Signature looks', re:/creator|signature|kumar|delhi|desi-bold|masala|masthead|solar/i},
  {key:'editorial', title:'Editorial',          sub:'1 credit per minute', re:/editorial|serif|minimal|clean|classic|magazine|chapter|quote|luxury|mono|tailored|archive/i},
  {key:'neon',      title:'Neon & FX',          sub:'2 credits per minute', re:/glow|neon|acid|chrome|laser|aurora|amber|ember|hologram|gradient|shine|metal|gold|silver|glass|afterglow/i},
  {key:'desi',      title:'Desi',               sub:'Hinglish + Devanagari', re:/desi|hinglish|deva|hindi|masala|kumar|bollywood/i},
  {key:'social',    title:'Social',             sub:'1 credit per minute', re:/social|like|comment|share|follow|tag|badge|label|stamp|pro|channel|news/i},
  {key:'speakers',  title:'Speakers',           sub:'1 credit per minute', re:/speaker|talk|say|voice|shout|subtitle|caption|type|font|biz|lowerthird|podcast/i},
  {key:'retro',     title:'Retro',              sub:'Throwback energy', re:/retro|vintage|old|胶片|film|80s|90s|tape|letterbox/i}
];
var GAL_CAT_ALIAS = {'fx':'neon', 'business':'speakers', 'contentaware':'behind', 'story':'creators'};
function galCatOf(t){
  if (t && t.cat) return t.cat;
  var raw = GAL_CAT_MAP[t.id];
  if (raw){
    var key = GAL_CAT_ALIAS[raw] || raw;
    if (GAL_CATEGORIES.some(function(c){ return c.key === key; })) return key;
  }
  var hay = (t.id + ' ' + (t.name||'') + ' ' + (t.desc||'')).toLowerCase();
  if (/desi|hinglish|deva|hindi/.test(hay) && /desi|hinglish|deva|hindi/.test(t.id)) return 'desi';
  for (var i=0;i<GAL_CATEGORIES.length;i++){
    if (GAL_CATEGORIES[i].re && GAL_CATEGORIES[i].re.test(hay)) return GAL_CATEGORIES[i].key;
  }
  return 'creators';
}

function hashStr(s){
  var h = 2166136261;
  for (var i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
function galStyle(raw, idx){
  var t = effectiveTemplate(raw);
  var h = hashStr(t.id);
  var pal = (t.gradient && t.gradient.length) ? {hero:null, tag:'#F5E642', glow:'rgba(0,0,0,.4)', gradient:t.gradient}
            : (t.color ? {hero:t.color, tag:t.color, glow:'rgba(0,0,0,.4)'} : GAL_PALETTES[h % GAL_PALETTES.length]);
  var roles = tplRoles(t);
  var heroFace = (roles.hero && roles.hero.face) ? roles.hero.face : GAL_FONTS[(h >> 3) % GAL_FONTS.length];
  var rawPhrase = GAL_PHRASE_MAP[t.id] || GAL_PHRASES[(idx !== undefined ? idx : h) % GAL_PHRASES.length].join(' ');
  var phrase = rawPhrase.trim().split(/\s+/);
  var heroIdx = GAL_HERO_MAP[t.id];
  if (heroIdx === undefined || heroIdx < 0 || heroIdx >= phrase.length) heroIdx = phrase.length - 1;
  return {
    phrase: phrase,
    heroIdx: heroIdx,
    pal: pal,
    heroFace: heroFace,
    normalFace: (roles.normal && roles.normal.face) ? roles.normal.face : 'inter',
    layout: (h >> 5) % 7,
    pos: 60 + ((h >> 9) % 3) * 7,
    upper: !!(roles.hero && roles.hero.upper) || ((h >> 7) % 2 === 0)
  };
}
function galWordEl(text, st, isHero, style, total){
  var s = document.createElement('span');
  s.className = 'gal-word';
  s.textContent = text;
  applyStyle(s, style);
  var k = total >= 4 ? 0.74 : total === 3 ? 0.86 : 1;
  var longest = text.length;
  s.style.fontSize = Math.round((longest > 8 ? 11 : longest > 6 ? 13 : longest > 4 ? 16 : 19) * k) + 'px';
  if (isHero){
    s.style.fontSize = Math.round((longest > 8 ? 12 : longest > 6 ? 15 : longest > 4 ? 18 : 22) * k) + 'px';
    if (st.pal.gradient && st.pal.gradient.length){
      s.style.backgroundImage = 'linear-gradient(180deg,' + st.pal.gradient.join(',') + ')';
      s.style.backgroundClip = 'text';
      s.style.webkitBackgroundClip = 'text';
      s.classList.add('grad-text');
      s.style.color = 'transparent';
    } else if (st.layout === 2){
      s.style.background = st.pal.hero;
      s.style.color = '#111';
      s.style.padding = '2px 6px';
      s.style.borderRadius = '4px';
    } else if (st.layout === 5){
      s.style.color = st.pal.hero;
      s.style.webkitTextStroke = '1.2px ' + st.pal.hero;
      s.style.textShadow = '0 0 14px ' + st.pal.glow;
    } else if (st.layout === 6){
      s.style.color = '#fff';
      s.style.textShadow = '0 0 6px #fff, 0 0 16px ' + st.pal.hero + ', 0 0 28px ' + st.pal.hero;
    } else {
      s.style.color = st.pal.hero;
      if (st.pal.glow) s.style.textShadow = '0 2px 8px rgba(0,0,0,.8), 0 0 14px ' + st.pal.glow;
    }
  } else {
    s.style.color = '#fff';
    if (st.layout === 4){
      s.style.fontSize = '11px';
      s.style.letterSpacing = '.14em';
    }
  }
  return s;
}
function buildGalCard(t, idx){
  var st = galStyle(t, idx);
  var card = document.createElement('button');
  card.className = 'gal-card' + (current && current.id === t.id ? ' selected' : '');
  card.type = 'button';
  card.dataset.id = t.id;
  card.title = displayName(t) + ' · ' + t.id;

  var thumb = document.createElement('div');
  thumb.className = 'gal-thumb';
  var img = document.createElement('img');
  img.src = SAMPLE_IMG; img.alt = 'Sample preview'; img.loading = 'lazy';
  var scrim = document.createElement('div');
  scrim.className = 'gal-scrim';
  thumb.appendChild(img); thumb.appendChild(scrim);
  if (t.popular || t.badge === 'popular'){
    var pro = document.createElement('span');
    pro.className = 'gal-pro'; pro.textContent = 'PRO';
    thumb.appendChild(pro);
  }

  var cap = document.createElement('div');
  cap.className = 'gal-caption';
  cap.style.top = st.pos + '%';
  var heroStyle = roleStyle(rolesHero(t));
  var normalStyle = roleStyle(rolesNormal(t));
  var phrase = st.phrase.map(function(w){ return st.upper ? w.toUpperCase() : w; });
  var heroIdx = st.heroIdx;
  if (st.layout === 0 || st.layout === 3){
    var tag = document.createElement('div');
    tag.className = 'gal-tag';
    tag.textContent = st.layout === 0 ? 'MONETRY' : (phrase[0] || 'TRUTH');
    cap.appendChild(tag);
    if (st.layout === 3 && heroIdx > 0){ phrase.shift(); heroIdx--; }
  } else if (st.layout === 4){
    var rule = document.createElement('span');
    rule.className = 'gal-rule';
    cap.appendChild(rule);
  }
  heroIdx = Math.max(0, Math.min(phrase.length - 1, heroIdx));
  phrase.forEach(function(w, i){
    cap.appendChild(galWordEl(w, st, i === heroIdx, i === heroIdx ? heroStyle : normalStyle, phrase.length));
  });
  thumb.appendChild(cap);

  var label = document.createElement('div');
  label.className = 'gal-label';
  label.textContent = displayName(t) + (customStyles[t.id] ? ' ✎' : '');
  label.title = 'Click to apply this template';
  label.style.cursor = 'pointer';
  label.addEventListener('click', function(e){
    e.stopPropagation();
    selectTemplate(t.id);
  });
  card.appendChild(thumb); card.appendChild(label);
  card.addEventListener('click', function(){ selectTemplate(t.id); });
  // Double-click: same immediate apply + redraw, no text selection.
  card.addEventListener('dblclick', function(e){
    e.preventDefault();
    selectTemplate(t.id);
  });
  return card;
}
function syncSelectedCards(){
  if (!current) return;
  document.querySelectorAll('.gal-card').forEach(function(c){
    c.classList.toggle('selected', c.dataset.id === current.id);
  });
  document.querySelectorAll('.tpl-card').forEach(function(c){
    c.classList.toggle('selected', c.dataset.id === current.id);
  });
}
function rolesHero(raw){ var t = effectiveTemplate(raw); return tplRoles(t).hero || {face:GAL_FONTS[hashStr(t.id) % GAL_FONTS.length], upper:true}; }
function rolesNormal(raw){ var t = effectiveTemplate(raw); return tplRoles(t).normal || {face:'inter', upper:false}; }

function galSection(title, sub, list, catKey, showSeeAll, limit){
  if (!list.length) return null;
  var sec = document.createElement('section');
  sec.className = 'gal-section';
  var head = document.createElement('div');
  head.className = 'gal-section-head';
  var h = document.createElement('div');
  h.innerHTML = '<span class="gal-section-title">' + esc(title) + '</span>' +
                '<span class="gal-section-sub">' + esc(sub || (list.length + ' templates')) + '</span>';
  head.appendChild(h);
  if (showSeeAll){
    var all = document.createElement('button');
    all.type = 'button'; all.className = 'gal-see-all'; all.textContent = 'See all ›';
    all.addEventListener('click', function(){ setCategory(catKey || 'all'); });
    head.appendChild(all);
  }
  sec.appendChild(head);
  var strip = document.createElement('div');
  strip.className = 'gal-strip';
  list.slice(0, limit || 24).forEach(function(t, i){ strip.appendChild(buildGalCard(t, i)); });
  sec.appendChild(strip);
  return sec;
}
function setCategory(key){
  activeCategory = key;
  renderGallery();
  categoryChipsEl.querySelectorAll('.cat-chip').forEach(function(c){
    c.classList.toggle('active', c.dataset.cat === key);
  });
}
function renderGallery(){
  var q = (searchEl.value || '').trim().toLowerCase();
  var list = filtered();
  var popular = allTemplates.filter(function(t){ return t.popular || t.badge === 'popular'; });
  countEl.textContent = list.length + ' templates';

  // chips
  categoryChipsEl.innerHTML = '';
  var chipDefs = [{key:'all', label:'For you'}].concat(
    GAL_CATEGORIES.map(function(c){ return {key:c.key, label:c.title}; }),
    [{key:'popular', label:'★ Popular'}, {key:'all-styles', label:'All ' + allTemplates.length}]
  );
  chipDefs.forEach(function(ch){
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'cat-chip' + (activeCategory === ch.key ? ' active' : '');
    b.dataset.cat = ch.key; b.textContent = ch.label;
    b.addEventListener('click', function(){ setCategory(ch.key); });
    categoryChipsEl.appendChild(b);
  });

  galleryEl.innerHTML = '';
  var note = document.createElement('p');
  note.className = 'gallery-samples-note';
  note.textContent = 'Sample previews rendered on your photo (' + SAMPLE_IMG + ') · click any card to use the template';
  galleryEl.appendChild(note);

  if (q || filterMode !== 'all' || activeCategory === 'popular' || activeCategory === 'all-styles'){
    var title = q ? 'Results for “' + searchEl.value.trim() + '”'
               : filterMode === 'popular' ? '★ Popular'
               : activeCategory === 'popular' ? '★ Popular templates'
               : 'All ' + allTemplates.length + ' templates (A–Z)';
    var subList = (activeCategory === 'all-styles' && !q && filterMode === 'all')
      ? allTemplates.slice().sort(function(a,b){ return a.id.localeCompare(b.id); })
      : (activeCategory === 'popular' ? popular : list);
    var s = galSection(title, subList.length + ' templates', subList, null, false, subList.length);
    if (s) galleryEl.appendChild(s);
    else galleryEl.innerHTML += '<p class="empty-note">Koi template nahi mila.</p>';
    return;
  }

  var popular = allTemplates.filter(function(t){ return t.popular || t.badge === 'popular'; });
  if (activeCategory === 'all'){
    var sec0 = galSection('For you', '12 styles · sample preview', popular, 'popular', true);
    if (sec0) galleryEl.appendChild(sec0);
  }
  GAL_CATEGORIES.forEach(function(c){
    if (activeCategory !== 'all' && activeCategory !== c.key) return;
    var matched = allTemplates.filter(function(t){
      if (activeCategory === c.key) return galCatOf(t) === c.key;
      if (popular.indexOf(t) !== -1) return false;
      return galCatOf(t) === c.key;
    });
    var sec = galSection(c.title, c.sub, matched, c.key, activeCategory === 'all', activeCategory === 'all' ? 24 : matched.length);
    if (sec) galleryEl.appendChild(sec);
  });
}

function setView(mode){
  viewMode = mode;
  viewGalleryBtn.classList.toggle('active', mode === 'gallery');
  viewListBtn.classList.toggle('active', mode === 'list');
  galleryEl.hidden = mode !== 'gallery';
  categoryChipsEl.hidden = mode !== 'gallery';
  grid.hidden = mode !== 'list';
  if (mode === 'gallery') renderGallery(); else renderGrid();
}
viewGalleryBtn.addEventListener('click', function(){ setView('gallery'); });
viewListBtn.addEventListener('click', function(){ setView('list'); });

/* ---------- template list ---------- */
function filtered(){
  var q = (searchEl.value || '').trim().toLowerCase();
  return allTemplates.filter(function(t){
    if (filterMode === 'popular' && !t.popular) return false;
    if (filterMode === 'roles' && !t.roles) return false;
    if (!q) return true;
    var hay = (t.id + ' ' + (t.name||'') + ' ' + displayName(t) + ' ' + (t.desc||'')).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
}

function renderGrid(){
  if (viewMode === 'gallery'){ renderGallery(); return; }
  var list = filtered();
  countEl.textContent = list.length + ' templates';
  var frag = document.createDocumentFragment();
  list.slice(0, 400).forEach(function(t){
    var btn = document.createElement('button');
    btn.className = 'tpl-card' + (current && current.id === t.id ? ' selected' : '');
    btn.dataset.id = t.id;

    var prev = document.createElement('div');
    prev.className = 'tpl-preview';
    prev.textContent = 'Aa';
    var et = effectiveTemplate(t);
    var roles = tplRoles(et);
    applyStyle(prev, roleStyle(roles.hero));
    heroColorStyle(prev, et);

    var name = document.createElement('div');
    name.className = 'tpl-name';
    name.textContent = displayName(t);

    var idEl = document.createElement('div');
    idEl.className = 'tpl-id';
    idEl.textContent = t.id;

    btn.appendChild(prev);
    btn.appendChild(name);
    btn.appendChild(idEl);
    if (t.popular){
      var b = document.createElement('span');
      b.className = 'badge'; b.textContent = '★ POPULAR';
      btn.appendChild(b);
    }
    btn.addEventListener('click', function(){ selectTemplate(t.id); });
    btn.addEventListener('dblclick', function(e){
      e.preventDefault();
      selectTemplate(t.id);
    });
    frag.appendChild(btn);
  });
  grid.innerHTML = '';
  grid.appendChild(frag);
}

function selectTemplate(id){
  var t = null;
  for (var i=0;i<allTemplates.length;i++){ if (allTemplates[i].id === id){ t = allTemplates[i]; break; } }
  if (!t) return;
  current = t;
  wordIdx = 0;
  nowPlaying.textContent = displayName(t) + '  ·  ' + t.id;
  var pos = 72;
  captionBox.style.top = pos + '%';
  $('posVal').textContent = pos + '%';
  posRange.value = pos;
  renderGrid();
  renderDetails(t);
  renderEditor();
  renderWordTimeline();
  lastTimedIdx = -999;
  syncSelectedCards();
  // Force an IMMEDIATE redraw of the caption overlay with the new template's
  // full style — even if the video is paused or Whisper is still syncing.
  var slice = null;
  if (videoEl.src && timedWords && timedWords.length){
    var tt = videoEl.currentTime || 0;
    var idx = -1, i;
    for (i=0;i<timedWords.length;i++){ if (+timedWords[i].start <= tt) idx = i; else break; }
    if (idx < 0) idx = 0;
    slice = timedWords.slice(Math.max(0, idx - 4), idx + 1).map(function(x){ return x.w; });
  }
  renderCaption(slice);
  if (playing){
    clearInterval(timer);
    timer = setInterval(tick, timedWords ? 120 : 450);
  } else if (!videoEl.src || !videoEl.paused){
    setPlaying(true);
  }
}

function esc(s){
  return String(s||'').replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

function renderDetails(raw){
  var t = currentStyle() || raw;
  var roles = tplRoles(t);
  function faceLine(label, role){
    if (!role) return '';
    var f = faceOf(role.face);
    var extra = [];
    if (role.upper) extra.push('UPPERCASE');
    if (role.tracking !== null && role.tracking !== undefined) extra.push('tracking ' + role.tracking);
    return '<div class="kv"><b>' + label + '</b> — ' + esc(f.family) + ' ' + f.weight + (f.style==='italic'?' italic':'') +
           (extra.length ? ' · ' + extra.join(' · ') : '') + ' <span style="color:#8e8e96">(' + esc(role.face) + ')</span></div>';
  }
  var html = '';
  html += '<h3>' + esc(displayName(t)) + (customStyles[t.id] ? ' <span style="font-size:11px;color:#a78bfa">✎ EDITED</span>' : '') + '</h3>';
  html += '<div class="dim">' + esc(t.id) + (t.badge ? ' · badge: ' + esc(t.badge) : '') + '</div>';
  if (t.desc) html += '<div class="desc">' + esc(t.desc) + '</div>';

  html += '<div class="color-editor">';
  html += '<div class="kv"><b>Colors</b></div>';
  var colA = t.color || '#FFFFFF';
  var gradB = (t.gradient && t.gradient.length > 1) ? t.gradient[t.gradient.length-1].split(' ')[0] : '#F74AA9';
  var normalCol = t.normalColor || '#FFFFFF';
  html += '<div class="ce-row"><label>Primary / hero</label>' +
          '<input type="color" class="ce-pick" data-ce="color" value="' + esc(colA) + '"/>' +
          '<input type="text" class="ce-hex" data-cehex="color" value="' + esc(colA) + '" spellcheck="false"/></div>';
  html += '<div class="ce-row"><label>Gradient end</label>' +
          '<input type="color" class="ce-pick" data-ce="grad" value="' + esc(gradB) + '"/>' +
          '<input type="text" class="ce-hex" data-cehex="grad" value="' + esc(gradB) + '" spellcheck="false"/></div>';
  html += '<div class="ce-row"><label>Plain text</label>' +
          '<input type="color" class="ce-pick" data-ce="normal" value="' + esc(normalCol) + '"/>' +
          '<input type="text" class="ce-hex" data-cehex="normal" value="' + esc(normalCol) + '" spellcheck="false"/></div>';
  html += '<button type="button" class="btn ghost btn-sm" id="resetColorsBtn">↺ Reset Colors</button>';
  html += '</div>';

  html += '<div><div class="kv" style="margin-bottom:6px"><b>Role fonts</b></div>' +
          faceLine('Plain', roles.normal) + faceLine('Hero', roles.hero) + faceLine('Line', roles.line) + '</div>';

  if (t.motion){
    html += '<div class="motion-box"><div class="lbl">' + esc(t.motion.label || 'Motion') + '</div>' +
            '<div class="hint">' + esc(t.motion.hint || '') + '</div></div>';
  }
  html += '<p class="dim">Monetry template library · realtime preview · captions auto-sync with speech · MP4 export with audio.</p>';
  detailsEl.innerHTML = html;
}

/* ---------- inspector color editor (live pickers) ---------- */
function hexNorm(v){
  v = String(v || '').trim().replace(/^#/, '');
  return /^[0-9a-fA-F]{6}$/.test(v) ? ('#' + v.toLowerCase()) : null;
}
function applyColorEdit(key, val){
  if (!current) return;
  val = hexNorm(val) || val;
  var t = currentStyle();
  if (key === 'color'){
    setOverride('color', val);
    if (t.gradient && t.gradient.length){
      var lastStop = t.gradient[t.gradient.length-1].split(' ');
      setOverride('gradient', [val + ' 0%', (lastStop[0] || val) + ' ' + (lastStop[1] || '100%')]);
    }
  } else if (key === 'grad'){
    var startC = (t.gradient && t.gradient.length) ? t.gradient[0].split(' ')[0] : (t.color || '#A64AF7');
    var endStop = (t.gradient && t.gradient.length > 1) ? (t.gradient[t.gradient.length-1].split(' ')[1] || '100%') : '100%';
    setOverride('gradient', [startC + ' 0%', val + ' ' + endStop]);
  } else if (key === 'normal'){
    setOverride('normalColor', val);
  }
  renderCaption();
  renderEditor();
}
function applyHexEdit(key, val){
  var h = hexNorm(val);
  if (!h) return;
  var pick = detailsEl.querySelector('.ce-pick[data-ce="' + key + '"]');
  if (pick) pick.value = h;
  applyColorEdit(key, h);
}
function resetColors(){
  if (!current) return;
  var c = customStyles[current.id];
  if (c){
    delete c.color; delete c.gradient; delete c.normalColor;
    if (!Object.keys(c).length) delete customStyles[current.id];
    saveCustom();
  }
  renderDetails(current);
  renderEditor();
  renderCaption();
  renderGrid();
}
detailsEl.addEventListener('input', function(e){
  var t = e.target;
  if (!t) return;
  if (t.classList && t.classList.contains('ce-pick')){
    applyColorEdit(t.dataset.ce, t.value);
  } else if (t.classList && t.classList.contains('ce-hex')){
    applyHexEdit(t.dataset.cehex, t.value);
  }
});
detailsEl.addEventListener('click', function(e){
  if (e.target && e.target.id === 'resetColorsBtn') resetColors();
});

/* ---------- local word timeline (edit words, not a timeline) ---------- */
var timelineEl = $('wordTimeline'), wordCountEl = $('wordCount');
function timelineWords(){
  return (timedWords && timedWords.length) ? timedWords.map(function(x){ return x.w; }) : words();
}
function updateTimelineActive(){
  var active = (timedWords && timedWords.length) ? lastTimedIdx : wordIdx;
  timelineEl.querySelectorAll('.word-chip').forEach(function(ch){
    ch.classList.toggle('active', parseInt(ch.dataset.wi, 10) === active);
  });
}
function commitWordText(i, val){
  val = (val || '').trim();
  if (!val) return;
  if (timedWords && timedWords[i]){
    timedWords[i].w = val;
    timedText = timedWords.map(function(x){ return x.w; }).join(' ');
    sampleText.value = timedText;
  } else {
    var ws = words();
    if (i < ws.length){ ws[i] = val; sampleText.value = ws.join(' '); }
  }
  wordIdx = 0;
  renderCaption();
  renderWordTimeline();
}
function removeWord(i){
  if (timedWords && timedWords[i]){
    timedWords.splice(i, 1);
    timedText = timedWords.map(function(x){ return x.w; }).join(' ');
    sampleText.value = timedText;
  } else {
    var ws = words();
    if (i < ws.length){ ws.splice(i, 1); sampleText.value = ws.join(' '); }
  }
  wordIdx = 0; lastTimedIdx = -999;
  renderCaption();
  renderWordTimeline();
}
function renderWordTimeline(){
  var list = timelineWords();
  wordCountEl.textContent = list.length;
  timelineEl.innerHTML = '';
  list.forEach(function(w, i){
    var chip = document.createElement('span');
    chip.className = 'word-chip';
    chip.dataset.wi = i;
    var t = document.createElement('span'); t.textContent = w;
    chip.appendChild(t);
    if (timedWords && timedWords[i]){
      var ts = document.createElement('span');
      ts.className = 'wc-t'; ts.textContent = (+timedWords[i].start || 0).toFixed(1) + 's';
      chip.appendChild(ts);
    }
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'wc-x'; x.textContent = '×'; x.title = 'Remove word';
    x.addEventListener('click', function(e){ e.stopPropagation(); removeWord(i); });
    chip.appendChild(x);
    chip.addEventListener('click', function(){
      if (timedWords && timedWords[i]){
        videoEl.currentTime = Math.max(0, (+timedWords[i].start || 0));
        wordIdx = i; lastTimedIdx = -999;
      } else { wordIdx = i; }
      renderCaption();
      if (timedWords && videoEl.src) videoEl.play().catch(function(){});
    });
    chip.addEventListener('dblclick', function(e){
      e.stopPropagation();
      var inp = document.createElement('input');
      inp.type = 'text'; inp.value = w;
      t.replaceWith(inp); inp.focus(); inp.select();
      var done = function(ok){ if (ok) commitWordText(i, inp.value); else renderWordTimeline(); };
      inp.addEventListener('keydown', function(ev){
        ev.stopPropagation();
        if (ev.key === 'Enter') done(true);
        if (ev.key === 'Escape') done(false);
      });
      inp.addEventListener('blur', function(){ done(true); });
    });
    timelineEl.appendChild(chip);
  });
  updateTimelineActive();
}

/* ---------- local template editor (✎ Edit) ---------- */
var editorPanel = $('editorPanel'), editToggleBtn = $('editToggleBtn');
function faceOptions(selected){
  return Object.keys(faceMap).map(function(k){
    var f = faceMap[k];
    return '<option value="' + esc(k) + '"' + (k === selected ? ' selected' : '') + '>' +
           esc(f.family + ' ' + f.weight + (f.style === 'italic' ? ' italic' : '')) + '</option>';
  }).join('');
}
function renderEditor(){
  editorPanel.hidden = !editorOpen;
  editToggleBtn.classList.toggle('active', editorOpen);
  if (!editorOpen || !current) return;
  var t = currentStyle();
  var roles = tplRoles(t);
  var nf = (roles.normal && roles.normal.face) || 'inter';
  var hf = (roles.hero && roles.hero.face) || 'bebas';
  var col = t.color || '#FFFFFF';
  var gradA = (t.gradient && t.gradient[0]) ? t.gradient[0].split(' ')[0] : col;
  var gradB = (t.gradient && t.gradient[t.gradient.length-1]) ? t.gradient[t.gradient.length-1].split(' ')[0] : '#F74AA9';
  editorPanel.innerHTML =
    '<div class="ed-group"><div class="ed-title">🔤 Plain words</div>' +
      '<div class="ed-row"><label>Font <span class="ed-font-tip">(Anek / Inter / Bebas)</span></label><select data-k="normalFace">' + faceOptions(nf) + '</select></div>' +
      '<div class="ed-row"><label>Color</label><input type="color" data-k="normalColor" value="' + esc(t.normalColor || '#FFFFFF') + '"/><small>Normal words</small></div>' +
      '<div class="ed-row"><label>Uppercase</label><input type="checkbox" data-k="normalUpper"' + (roles.normal && roles.normal.upper ? ' checked' : '') + '/></div>' +
    '</div>' +
    '<div class="ed-group"><div class="ed-title">👑 Hero word</div>' +
      '<div class="ed-row"><label>Font</label><select data-k="heroFace">' + faceOptions(hf) + '</select></div>' +
      '<div class="ed-row"><label>Color</label><input type="color" data-k="color" value="' + esc(col) + '"/><small>Solid hero color</small></div>' +
      '<div class="ed-row"><label>Gradient</label><input type="checkbox" data-k="useGrad"' + (t.gradient && t.gradient.length ? ' checked' : '') + '/>' +
        '<input type="color" data-k="gradA" value="' + esc(gradA) + '"/><small>Start</small>' +
        '<input type="color" data-k="gradB" value="' + esc(gradB) + '"/><small>End</small></div>' +
      '<div class="ed-row"><label>Effect</label><select data-k="textFx">' +
        ['shadow','glow','outline'].map(function(x){ return '<option value="' + x + '"' + ((t.textFx || 'shadow') === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') +
      '</select><input type="color" data-k="outlineColor" value="' + esc(t.outlineColor || '#111111') + '"/></div>' +
      '<div class="ed-row"><label>Hero size</label><input type="range" min="80" max="200" data-k="heroScale" value="' + Math.round((t.heroScale || 1.32) * 100) + '"/><small>% of stage</small></div>' +
      '<div class="ed-row"><label>Uppercase</label><input type="checkbox" data-k="heroUpper"' + (roles.hero && roles.hero.upper ? ' checked' : '') + '/></div>' +
    '</div>' +
    '<div class="ed-group"><div class="ed-title">📐 Layout & Layout</div>' +
      '<div class="ed-row"><label>Tracking</label><input type="range" min="-10" max="15" data-k="trackingEm" step="0.5" value="' + Math.round((t.trackingEm || 0) * 100) + '"/><small>em spacing</small></div>' +
      '<div class="ed-row"><label>2 rows</label><input type="checkbox" data-k="stacked"' + (t.stacked ? ' checked' : '') + '/><small>Plain above / Hero below</small></div>' +
      '<div class="ed-row"><label>Behind text</label><input type="text" data-k="behindText" placeholder="Big idea behind speaker…" value="' + esc(t.behindText || '') + '"/></div>' +
      '<div class="ed-row"><label>Behind color</label><input type="color" data-k="behindColor" value="' + esc(t.behindColor || '#A64AF7') + '"/></div>' +
      '<div class="ed-row"><label>Behind pos</label><input type="range" min="20" max="80" data-k="behindPos" value="' + (t.behindPos || 34) + '"/><small>% from top</small></div>' +
      '<div class="ed-row"><label>Behind size</label><input type="range" min="50" max="180" data-k="behindSize" value="' + (t.behindSize || 100) + '"/><small>% of hero size</small></div>' +
    '</div>' +
    '<div class="ed-actions">' +
      '<button type="button" class="btn" data-act="reset">↺ Reset to original</button>' +
      '<button type="button" class="btn primary" data-act="json">⬇ Template JSON</button>' +
    '</div>' +
    '<p class="ed-saved">Edits save in browser localStorage. ✎ mark shows on gallery cards. MP4 export uses your custom styles.</p>';
}
function applyEditorChange(k, val, el){
  if (!current) return;
  var t = currentStyle();
  var roles = JSON.parse(JSON.stringify(tplRoles(t)));
  if (!roles.normal) roles.normal = {face:'inter', upper:false};
  if (!roles.hero) roles.hero = {face:'bebas', upper:true};
  if (k === 'normalFace') roles.normal.face = val;
  if (k === 'normalUpper') roles.normal.upper = !!val;
  if (k === 'heroFace') roles.hero.face = val;
  if (k === 'heroUpper') roles.hero.upper = !!val;
  if (Object.keys(roles).length) setOverride('roles', roles);
  if (k === 'normalColor') setOverride('normalColor', val);
  if (k === 'color') setOverride('color', val);
  if (k === 'useGrad'){
    var a = ($('editorPanel').querySelector('[data-k="gradA"]') || {}).value || '#A64AF7';
    var b = ($('editorPanel').querySelector('[data-k="gradB"]') || {}).value || '#F74AA9';
    setOverride('gradient', val ? [a + ' 0%', b + ' 100%'] : []);
  }
  if (k === 'gradA' || k === 'gradB'){
    var c = currentStyle();
    if (c.gradient && c.gradient.length){
      var gA = k === 'gradA' ? val : (c.gradient[0].split(' ')[0]);
      var gB = k === 'gradB' ? val : (c.gradient[c.gradient.length-1].split(' ')[0]);
      setOverride('gradient', [gA + ' 0%', gB + ' 100%']);
    }
  }
  if (k === 'textFx') setOverride('textFx', val);
  if (k === 'outlineColor') setOverride('outlineColor', val);
  if (k === 'heroScale') setOverride('heroScale', parseInt(val, 10) / 100);
  if (k === 'trackingEm') setOverride('trackingEm', parseInt(val, 10) / 100);
  if (k === 'stacked') setOverride('stacked', !!val);
  if (k === 'behindText') setOverride('behindText', val);
  if (k === 'behindColor') setOverride('behindColor', val);
  if (k === 'behindPos') setOverride('behindPos', parseInt(val, 10));
  if (k === 'behindSize') setOverride('behindSize', parseInt(val, 10));
  renderCaption();
  renderDetails(current);
  renderGrid();
  var small = el && el.parentElement && el.parentElement.querySelector('small');
  if (small && (k === 'heroScale' || k === 'trackingEm' || k === 'behindSize')){
    small.textContent = k === 'trackingEm' ? ((parseInt(val,10)/100) + 'em') : (val + '%');
  }
}
editorPanel.addEventListener('input', function(e){
  var k = e.target && e.target.dataset && e.target.dataset.k;
  if (k && e.target.type !== 'checkbox' && e.target.tagName !== 'SELECT') applyEditorChange(k, e.target.value, e.target);
});
editorPanel.addEventListener('change', function(e){
  var k = e.target && e.target.dataset && e.target.dataset.k;
  if (k) applyEditorChange(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value, e.target);
});
editorPanel.addEventListener('click', function(e){
  var act = e.target && e.target.dataset && e.target.dataset.act;
  if (act === 'reset' && current){
    delete customStyles[current.id]; saveCustom();
    renderEditor(); renderCaption(); renderDetails(current); renderGrid();
    exportStatus.textContent = 'Template reset ho gaya (original style).';
  }
  if (act === 'json') $('exportJsonBtn').click();
});
// Live preview: when editor changes, re-render caption immediately
editorPanel.addEventListener('change input', function(e){
  var k = e.target && e.target.dataset && e.target.dataset.k;
  if (k) { renderCaption(); renderGrid(); }
});
editToggleBtn.addEventListener('click', function(){ editorOpen = !editorOpen; renderEditor(); });
document.querySelectorAll('#captionModeBar button').forEach(function(b){
  b.addEventListener('click', function(){
    document.querySelectorAll('#captionModeBar button').forEach(function(x){ x.classList.remove('active'); });
    b.classList.add('active');
    captionMode = b.dataset.mode;
    wordIdx = 0;
    renderCaption();
  });
});
$('layerBtn').addEventListener('click', function(){
  frontMode = frontMode === 'front' ? 'behind' : 'front';
  $('layerBtn').textContent = frontMode === 'front' ? '⇅ Front' : '⇅ Behind';
  renderCaption();
});

/* ---------- controls ---------- */
document.querySelectorAll('.tab').forEach(function(tab){
  tab.addEventListener('click', function(){
    document.querySelectorAll('.tab').forEach(function(x){ x.classList.remove('active'); });
    tab.classList.add('active');
    filterMode = tab.dataset.filter;
    renderGrid();
  });
});
searchEl.addEventListener('input', renderGrid);
playBtn.addEventListener('click', function(){ setPlaying(!playing); });
sizeRange.addEventListener('input', function(){
  $('sizeVal').textContent = sizeRange.value + '%';
  renderCaption();
});
posRange.addEventListener('input', function(){
  $('posVal').textContent = posRange.value + '%';
  captionBox.style.top = posRange.value + '%';
});
$('videoInput').addEventListener('change', function(e){
  try {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    selectedFile = f;
    videoEl.src = URL.createObjectURL(f);
    stageEl.classList.add('has-video');
    stageEl.classList.remove('has-stagebg');
    if (stageBg) stageBg.hidden = true;
    exportBtn.disabled = false;
    exportStatus.textContent = 'Video loaded: ' + f.name;
    videoEl.load();
    if (window._browserMode) startBrowserTranscribe(f); else startTranscribe(f);
    if (!playing) setPlaying(true);
  } catch(er){
    exportStatus.textContent = 'Upload error: ' + (er && er.message || er);
  }
});
sampleText.addEventListener('input', function(){
  wordIdx = 0;
  if (timedWords && sampleText.value !== timedText){
    timedWords = null; timedText = ''; lastTimedIdx = -999;
    exportStatus.textContent = 'Manual text mode — fixed timing chalega. Speech sync ke liye video dobara upload karo.';
    if (playing) setPlaying(true);
  }
  renderWordTimeline();
  renderCaption();
});

/* ---------- Captions look like (writing style / language picker) ---------- */
var LANGS = [
  {id:'abc', native:'abc', label:'English letters (ABC) · any language, Hinglish too', suggested:true, sample:'Ye template bilkul viral ready hai doston'},
  {id:'hinglish', native:'Hinglish', label:'Hindi in English letters', suggested:true, sample:'Ye template bilkul viral hai doston'},
  {id:'hi', native:'मेरा नया वीडियो', label:'Hindi', suggested:true, sample:'ये टेम्पलेट बिल्कुल वायरल है दोस्तों'},
  {id:'mr', native:'माझं नवीन व्हिडिओ', label:'Marathi', suggested:true, sample:'हे टेम्पलेट खूप वायरल आहे'},
  {id:'ur', native:'میرا نیا ویڈیو', label:'Urdu', suggested:true, sample:'یہ ٹیمپلیٹ بالکل وائرل ہے'},
  {id:'gu', native:'મારું નવું વિડિઓ', label:'Gujarati', suggested:true, sample:'આ ટેમ્પલેટ એકદમ વાયરલ છે'},
  {id:'kn', native:'ನನ್ನ ಹೊಸ ವೀಡಿಯೋ', label:'Kannada', suggested:true, sample:'ಈ ಟೆಂಪ್ಲೇಟ್ ಖಂಡಿತ ವೈರಲ್ ಆಗುತ್ತದೆ'},
  {id:'bn', native:'আমার নতুন ভিডিও', label:'Bengali', sample:'এই টেমপ্লেটটি একদম ভাইরাল হবে'},
  {id:'ta', native:'எனது புதிய வீடியோ', label:'Tamil', sample:'இந்த டெம்பிளேட் நிச்சயம் வைரலாகும்'},
  {id:'te', native:'నా కొత్త వీడియో', label:'Telugu', sample:'ఈ టెంప్లేట్ ఖచ్చితంగా వైరల్ అవుతుంది'},
  {id:'ml', native:'എന്റെ പുതിയ വീഡിയോ', label:'Malayalam', sample:'ഈ ടെംപ്ലേറ്റ് തീർച്ചയായും വൈറൽ ആകും'},
  {id:'or', native:'ମୋର ନୂଆ ଭିଡିଓ', label:'Odia', sample:'ଏହି ଟେମ୍ପଲେଟ୍ ନିଶ୍ଚିତ ଭାଇରାଲ୍ ହେବ'},
  {id:'as', native:'মোৰ নতুন ভিডিঅ’', label:'Assamese', sample:'এই টেমপ্লেটটো একদম ভাইৰেল হ’ব'},
  {id:'pa', native:'ਮੇਰਾ ਨਵਾਂ ਵੀਡੀਓ', label:'Punjabi', sample:'ਇਹ ਟੈਂਪਲੇਟ ਬਿਲਕੁਲ ਵਾਇਰਲ ਹੋਵੇਗਾ'},
  {id:'mai', native:'मम नूतन वीडियो', label:'Maithili', sample:'एह टेम्पलेट बिल्कुल वायरल जाइत अछि'},
  {id:'ne', native:'मेरो नयाँ भिडियो', label:'Nepali', sample:'यो टेम्पलेट एकदम भाइरल हुन्छ'},
  {id:'sa', native:'मम नवीनम् वीडियो', label:'Sanskrit', sample:'इदं रूपं अतिवायरलं भवति'},
  {id:'kok', native:'माजे नवे व्हिडियो', label:'Konkani', sample:'हे टेम्पलेट खूप वायरल होयता'},
  {id:'sat', native:'ᱤᱧᱟᱜ ᱱᱟᱣᱟ ᱵᱷᱤᱰᱤᱭᱳ', label:'Santali', sample:'ᱱᱚᱣᱟ ᱴᱮᱢᱯᱞᱮᱴ ᱟᱹᱰᱤ ᱵᱷᱟᱭᱨᱟᱞ ᱦᱚᱱᱟ'},
  {id:'brx', native:'आँग नौआ वीडियो', label:'Bodo', sample:'एह टेम्पलेटा खास बायरल हागोनां'},
  {id:'doi', native:'मेरा नौआँ वीडियो', label:'Dogri', sample:'इह टेम्पलेट बिल्कुल वायरल होगा'},
  {id:'sd', native:'منهنجو نئون وڊيو', label:'Sindhi', sample:'هي ٽيمپليٽ بلڪل وائرل ٿيندو'},
  {id:'ks', native:'میرا نیا ویڈیو', label:'Kashmiri', sample:'یہ ٹیمپلیٹ بالکل وائرل گۆٔ'},
  {id:'mni', native:'ঙাইগী নহা ভিডিঅ’', label:'Manipuri', sample:'asi template a khudingmak viral oigan'},
  {id:'en', native:'my new video', label:'English', sample:'This template is viral ready'}
];
var SCRIPT_FONTS = [
  {re:/[\u0900-\u097F]/, font:"'Anek Devanagari','Hind','Mukta',sans-serif"},
  {re:/[\u0980-\u09FF]/, font:"'Anek Bangla',sans-serif"},
  {re:/[\u0A80-\u0AFF]/, font:"'Anek Gujarati',sans-serif"},
  {re:/[\u0A00-\u0A7F]/, font:"'Anek Gurmukhi',sans-serif"},
  {re:/[\u0B00-\u0B7F]/, font:"'Anek Odia',sans-serif"},
  {re:/[\u0B80-\u0BFF]/, font:"'Anek Tamil',sans-serif"},
  {re:/[\u0C00-\u0C7F]/, font:"'Anek Telugu',sans-serif"},
  {re:/[\u0C80-\u0CFF]/, font:"'Anek Kannada',sans-serif"},
  {re:/[\u0D00-\u0D7F]/, font:"'Anek Malayalam',sans-serif"},
  {re:/[\u1C50-\u1C7F]/, font:"'Noto Sans Ol Chiki',sans-serif"},
  {re:/[\uABC0-\uABFF]/, font:"'Noto Sans Meetei Mayek',sans-serif"},
  {re:/[\u0600-\u06FF]/, font:"'Noto Nastaliq Urdu',serif"}
];
function scriptFontFor(text){
  for (var i=0;i<SCRIPT_FONTS.length;i++){ if (SCRIPT_FONTS[i].re.test(text)) return SCRIPT_FONTS[i].font; }
  return null;
}
var currentLang = LANGS[0];
var langModal = $('langModal'), langList = $('langList'), langSearch = $('langSearch'), langBtn = $('langBtn');
function renderLangList(){
  var q = (langSearch.value || '').trim().toLowerCase();
  langList.innerHTML = '';
  function buildGroup(title, items){
    if (!items.length) return;
    var wrap = document.createElement('div');
    var h = document.createElement('p');
    h.className = 'lang-group-title'; h.textContent = title;
    wrap.appendChild(h);
    var grid = document.createElement('div');
    grid.className = 'lang-grid';
    items.forEach(function(l){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-item' + (currentLang.id === l.id ? ' selected' : '');
      var badge = document.createElement('span');
      badge.className = 'lang-script'; badge.textContent = l.id === 'abc' ? 'abc' : l.native.slice(0, 2);
      var meta = document.createElement('span');
      meta.className = 'lang-meta';
      var n = document.createElement('span'); n.className = 'lang-native'; n.textContent = l.native;
      var lb = document.createElement('span'); lb.className = 'lang-label'; lb.textContent = l.label;
      meta.appendChild(n); meta.appendChild(lb);
      b.appendChild(badge); b.appendChild(meta);
      if (currentLang.id === l.id){
        var ck = document.createElement('span'); ck.className = 'lang-check'; ck.textContent = '✓';
        b.appendChild(ck);
      }
      b.addEventListener('click', function(){ selectLang(l); });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);
    langList.appendChild(wrap);
  }
  var match = function(l){ return !q || (l.native + ' ' + l.label + ' ' + l.id).toLowerCase().indexOf(q) !== -1; };
  buildGroup('SUGGESTED FOR YOU', LANGS.filter(function(l){ return l.suggested && match(l); }));
  buildGroup('INDIAN LANGUAGES', LANGS.filter(function(l){ return !l.suggested && l.id !== 'en' && match(l); }));
  buildGroup('OTHER', LANGS.filter(function(l){ return l.id === 'en' && match(l); }));
}
function selectLang(l){
  currentLang = l;
  langBtn.textContent = '🌐 Captions look like: ' + l.label.split('·')[0].trim();
  timedWords = null; timedText = ''; lastTimedIdx = -999;
  sampleText.value = l.sample;
  wordIdx = 0;
  renderWordTimeline();
  renderCaption();
  exportStatus.textContent = 'Writing style: ' + l.label + ' — caption preview updated (upload video for auto speech sync).';
  renderLangList();
  langModal.hidden = true;
}
langBtn.addEventListener('click', function(){ langSearch.value = ''; renderLangList(); langModal.hidden = false; });
$('langCloseBtn').addEventListener('click', function(){ langModal.hidden = true; });
langModal.addEventListener('click', function(e){ if (e.target === langModal) langModal.hidden = true; });
langSearch.addEventListener('input', renderLangList);

$('samplePhotoBtn').addEventListener('click', function(){
  videoEl.pause();
  videoEl.removeAttribute('src');
  videoEl.load();
  stageEl.classList.remove('has-video');
  stageEl.classList.add('has-stagebg');
  if (stageBg) stageBg.hidden = false;
  exportBtn.disabled = true;
  exportStatus.textContent = 'Sample photo preview ON — apna video upload karo to speech auto-sync aur MP4 export hoga.';
  if (!playing) setPlaying(true); else renderCaption();
});

$('exportJsonBtn').addEventListener('click', function(){
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  var t = currentStyle();
  var payload = {id: t.id, name: displayName(t), desc: t.desc, color: t.color, gradient: t.gradient, normalColor: t.normalColor, roles: tplRoles(t), textFx: t.textFx, outlineColor: t.outlineColor, heroScale: t.heroScale, trackingEm: t.trackingEm, stacked: t.stacked, behindText: t.behindText, behindColor: t.behindColor, behindPos: t.behindPos, behindSize: t.behindSize, motion: t.motion, sizePct: parseInt(sizeRange.value,10), positionYPct: parseInt(posRange.value,10), captionText: sampleText.value};
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}), 'monetry-template-' + current.id + '.json');
  exportStatus.textContent = 'Template JSON download ho gaya.';
});

function downloadBlob(blob, name){
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
}

/* ---------- MP4 export via local server (ffmpeg, exact duration + audio) ---------- */
var exporting = false;

exportBtn.addEventListener('click', function(){
  if (exporting) return;
  if (window._browserMode){ startBrowserExport(); return; }
  if (!videoEl.src || !selectedFile){ exportStatus.textContent = 'Export ke liye pehle video upload karo.'; return; }
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  if (location.protocol === 'file:'){
    exportStatus.textContent = 'MP4 export ke liye http://localhost:8765/ pe kholo (server chalu hona chahiye).';
    return;
  }
  var st = currentStyle();
  var roles = tplRoles(st);
  function res(role){
    if (!role) return null;
    var f = faceOf(role.face);
    var tr = (st.trackingEm !== undefined && st.trackingEm !== null) ? st.trackingEm
           : ((role.tracking !== null && role.tracking !== undefined) ? role.tracking : (f.tracking || 0));
    return {
      family: f.family, weight: f.weight, style: f.style,
      tracking: tr,
      upper: !!role.upper
    };
  }
  var params = {
    captionText: sampleText.value,
    sizePct: parseInt(sizeRange.value, 10),
    positionYPct: parseInt(posRange.value, 10),
    color: st.color || '',
    gradient: st.gradient || [],
    normalColor: st.normalColor || '',
    heroScale: st.heroScale || 1.28,
    stacked: !!st.stacked,
    behindText: st.behindText || '',
    behindColor: st.behindColor || '#A64AF7',
    behindPos: st.behindPos || 34,
    behindSize: st.behindSize || 100,
    roles: {normal: res(roles.normal), hero: res(roles.hero), line: res(roles.line)},
    lineLabel: roles.line ? (roles.line.label || '') : '',
    wordTimings: (timedWords && sampleText.value === timedText) ? timedWords : null,
    behind: !!(st.behind) && !selectedFile
  };
  exporting = true;
  exportBtn.disabled = true;
  exportBtn.textContent = 'MP4 export… 0%';
  exportStatus.textContent = 'Video server pe bhej rahe hain…';

  var fd = new FormData();
  fd.append('video', selectedFile);
  fd.append('params', JSON.stringify(params));

  fetch('/export', {method:'POST', body: fd})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (j.error) throw new Error(j.error);
      exportStatus.textContent = 'MP4 render shuru…';
      var iv = setInterval(function(){
        fetch('/export-status?id=' + j.job)
          .then(function(r){ return r.json(); })
          .then(function(s){
            if (s.state === 'working' || s.state === 'queued'){
              var p = s.progress || 0;
              exportBtn.textContent = 'MP4 export… ' + p + '%';
              exportStatus.textContent = 'MP4 render ho raha hai… ' + p + '% — poori video jitna hi export hoga, audio ke saath.';
            } else if (s.state === 'done'){
              clearInterval(iv);
              fetch('/export-download?id=' + j.job)
                .then(function(r){ return r.blob(); })
                .then(function(b){
                  downloadBlob(b, 'monetry-export-' + current.id + '.mp4');
                  exportStatus.textContent = 'MP4 export complete — download ho gaya (exact full duration, audio ke saath).';
                })
                .catch(function(e){ exportStatus.textContent = 'Download fail: ' + e.message; });
              exporting = false;
              exportBtn.disabled = false;
              exportBtn.textContent = '⬇ Export MP4';
            } else if (s.state === 'error'){
              clearInterval(iv);
              exporting = false;
              exportBtn.disabled = false;
              exportBtn.textContent = '⬇ Export MP4';
              exportStatus.textContent = 'Export fail: ' + (s.error || 'unknown error');
            }
          })
          .catch(function(){});
      }, 1000);
    })
    .catch(function(e){
      exporting = false;
      exportBtn.disabled = false;
      exportBtn.textContent = '⬇ Export MP4';
      exportStatus.textContent = 'Export fail: ' + e.message + ' — localhost:8765 se kholo, export server chalu hona chahiye.';
    });
});

videoEl.addEventListener('timeupdate', function(){ if (timedWords) renderTimedCaption(); });
videoEl.addEventListener('seeked', function(){ if (timedWords){ lastTimedIdx = -999; renderTimedCaption(); } });

function loadDemo(){
  if (videoEl.src) return;
  videoEl.src = 'demo/sample.mp4';
  stageEl.classList.add('has-video');
  exportStatus.textContent = 'Demo video loaded — apna video upload karte hi speech auto-sync hoga.';
  fetch('demo/demo-timings.json')
    .then(function(r){ return r.json(); })
    .then(function(d){
      if (d.words && d.words.length){
        timedWords = d.words;
        timedText = d.text || d.words.map(function(w){ return w.w; }).join(' ');
        sampleText.value = timedText;
        lastTimedIdx = -999;
        renderWordTimeline();
      }
      videoEl.load();
      setPlaying(true);
    })
    .catch(function(){ videoEl.load(); setPlaying(true); });
}

document.addEventListener('keydown', function(e){
  var tag = (e.target && e.target.tagName) || '';
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA'){ e.preventDefault(); searchEl.focus(); }
  if (e.key === 'Escape' && document.activeElement === searchEl){ searchEl.value = ''; renderGrid(); searchEl.blur(); }
});

/* ---------- Browser Mode: mobile/PC local processing, no server ---------- */
window._browserMode = false;
var _bmBtn = document.getElementById('browserModeBtn');
if (_bmBtn){
  _bmBtn.addEventListener('click', function(){
    window._browserMode = !window._browserMode;
    _bmBtn.textContent = window._browserMode ? '🌐 Browser: ON (no server)' : '🌐 Browser: OFF';
    exportStatus.textContent = window._browserMode
      ? 'Browser Mode ON — upload pe captions browser me hi banenge, export MP4 bhi browser me hoga. Pehli baar Whisper model download hoga (~150MB, cache ho jayega).'
      : 'Server Mode ON — localhost:8765 wala transcribe/export chalega.';
  });
}

async function startBrowserTranscribe(file){
  timedWords = null; timedText = ''; lastTimedIdx = -999;
  exportStatus.textContent = 'Browser Whisper load ho raha hai — pehli baar model download hoga (cache ho jayega)…';
  try {
    const mod = await import('https://esm.sh/@huggingface/transformers@3.5.2');
    const pipeline = mod.pipeline;
    if (mod.env) mod.env.allowLocalModels = false;
    exportStatus.textContent = 'Video ka audio nikaal rahe hain (browser me)…';
    const buf = await file.arrayBuffer();
    const actx = new AudioContext({sampleRate: 16000});
    const audioBuf = await actx.decodeAudioData(buf.slice(0));
    const pcm = audioBuf.getChannelData(0);
    const onProgress = function(p){
      if (p && p.status === 'progress' && p.file && p.file.indexOf('model') >= 0){
        exportStatus.textContent = 'Whisper model download… ' + Math.round((p.progress || 0)) + '%';
      }
    };
    exportStatus.textContent = 'Whisper chal raha hai browser me (bina server)…';
    let transcriber;
    try {
      transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', {device: 'webgpu', progress_callback: onProgress});
    } catch (e1) {
      transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', {progress_callback: onProgress});
    }
    const out = await transcriber(pcm, {chunk_length_s: 30, stride_length_s: 5, return_timestamps: 'word'});
    const words = (out.chunks || []).map(function(c){
      const txt = (c.text || '').trim();
      if (!txt) return null;
      return {w: txt, start: +c.timestamp[0], end: +c.timestamp[1]};
    }).filter(Boolean);
    try { actx.close(); } catch(e) {}
    if (words.length){
      timedWords = words;
      timedText = words.map(function(w){ return w.w; }).join(' ');
      sampleText.value = timedText;
      lastTimedIdx = -999;
      renderWordTimeline();
      exportStatus.textContent = '✅ Proper sync ho gaya (browser mode, ' + words.length + ' words) — preview ab speech ke saath chalega.';
      if (playing) setPlaying(true); else renderCaption();
    } else {
      exportStatus.textContent = 'Browser me speech nahi mili — fixed timing chalega. Caption text khud likh sakte ho.';
    }
  } catch(e) {
    exportStatus.textContent = 'Browser transcribe fail: ' + e.message + ' — Server Mode (localhost) best rahega.';
  }
}

/* ---------- Browser export via WebCodecs + mp4-muxer (offline render, no realtime playback) ---------- */
function drawBehindOnCanvas(ctx, st, W, H){
  var txt = (st && st.behindText || '').trim();
  if (!txt) return;
  var fpx = Math.round(56 * (st.behindSize || 100) / 100 * (W / 720));
  ctx.save();
  ctx.font = '900 ' + fpx + "px 'Archivo Black', 'Inter', sans-serif";
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = st.behindColor || '#A64AF7';
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 14;
  ctx.fillText(txt, W / 2, H * (st.behindPos || 34) / 100, W * 0.94);
  ctx.restore();
}

async function startBrowserExport(){
  try {
    await startBrowserExportWebCodecs();
  } catch(e) {
    exportStatus.textContent = 'WebCodecs export fail (' + e.message + ') — realtime export try karta hai…';
    startBrowserExportRecorder();
  }
}

async function startBrowserExportWebCodecs(){
  if (!selectedFile){ exportStatus.textContent = 'Export ke liye pehle video upload karo.'; return; }
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  if (!window.VideoEncoder || !window.VideoFrame){ throw new Error('WebCodecs supported nahi is browser me'); }
  const muxMod = await import('https://esm.sh/mp4-muxer@5.2.1');
  const Muxer = muxMod.Muxer, ArrayBufferTarget = muxMod.ArrayBufferTarget;

  if (!videoEl.duration || !isFinite(videoEl.duration)){
    await new Promise(function(res){
      const on = function(){ videoEl.removeEventListener('loadedmetadata', on); res(); };
      videoEl.addEventListener('loadedmetadata', on);
      setTimeout(res, 8000);
    });
  }
  const W = (videoEl.videoWidth >= videoEl.videoHeight) ? 1280 : 720;
  const H = (videoEl.videoWidth >= videoEl.videoHeight) ? 720 : 1280;
  const FPS = 30;
  const dur = (videoEl.duration && isFinite(videoEl.duration)) ? videoEl.duration : 0;
  if (!dur) throw new Error('video duration nahi mili');

  // ---------- audio decode + encode (original audio, AAC) ----------
  let audioChunks = [];
  let audioCfg = null;
  try {
    const buf = await selectedFile.arrayBuffer();
    const actx = new AudioContext();
    const abuf = await actx.decodeAudioData(buf.slice(0));
    const sr = abuf.sampleRate;
    const chs = Math.min(2, abuf.numberOfChannels);
    if (abuf.duration > 0.05 && chs > 0){
      audioCfg = {codec: 'aac', sampleRate: sr, numberOfChannels: chs};
      const aenc = new AudioEncoder({
        output: function(chunk, meta){ audioChunks.push({chunk: chunk, meta: meta}); },
        error: function(e){ throw e; }
      });
      aenc.configure({codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: chs, bitrate: 128000});
      const ch0 = abuf.getChannelData(0);
      const ch1 = chs > 1 ? abuf.getChannelData(1) : ch0;
      for (let off = 0; off < ch0.length; off += 1024){
        const n = Math.min(1024, ch0.length - off);
        const pdata = new Float32Array(n * chs);
        pdata.set(ch0.subarray(off, off + n), 0);
        if (chs > 1) pdata.set(ch1.subarray(off, off + n), n);
        const ad = new AudioData({
          format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: chs,
          timestamp: Math.round(off / sr * 1e6), data: pdata
        });
        aenc.encode(ad);
        ad.close();
        while (aenc.encodeQueueSize > 16){ await new Promise(function(r){ setTimeout(r, 10); }); }
      }
      await aenc.flush();
      aenc.close();
    }
    try { actx.close(); } catch(e) {}
  } catch(e) {
    audioChunks = []; audioCfg = null;
  }

  // ---------- muxer + video encoder ----------
  const target = new ArrayBufferTarget();
  const muxerOpts = {
    target: target,
    video: {codec: 'avc', width: W, height: H},
    fastStart: 'in-memory'
  };
  if (audioCfg) muxerOpts.audio = audioCfg;
  const muxer = new Muxer(muxerOpts);
  let audioIdx = 0;
  function flushAudioUntil(ts){
    while (audioIdx < audioChunks.length){
      const a = audioChunks[audioIdx];
      const ats = (a.meta && (a.meta.decodeTimestamp !== undefined && a.meta.decodeTimestamp !== null ? a.meta.decodeTimestamp : a.meta.timestamp)) || 0;
      if (ats <= ts){ muxer.addAudioChunk(a.chunk, a.meta); audioIdx++; }
      else break;
    }
  }
  const venc = new VideoEncoder({
    output: function(chunk, meta){
      const ts = (meta && (meta.decodeTimestamp !== undefined && meta.decodeTimestamp !== null ? meta.decodeTimestamp : meta.timestamp)) || 0;
      flushAudioUntil(ts);
      muxer.addVideoChunk(chunk, meta);
    },
    error: function(e){ throw e; }
  });
  venc.configure({codec: 'avc1.640028', width: W, height: H, bitrate: 6000000, framerate: FPS, latencyMode: 'quality'});

  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const st = currentStyle();
  const roles = tplRoles(st);
  const normalF = faceOf(roles.normal && roles.normal.face);
  const heroF = faceOf(roles.hero && roles.hero.face);
  const posPct = parseInt(posRange.value || '72', 10) / 100;
  const sizePct = parseInt(sizeRange.value || '100', 10) / 100;
  const prevLoop = videoEl.loop;
  videoEl.loop = false;
  exporting = true;
  exportBtn.disabled = true;
  const totalFrames = Math.max(1, Math.floor(dur * FPS));

  function seekTo(t){
    return new Promise(function(resolve){
      let done = false;
      const on = function(){ if (!done){ done = true; videoEl.removeEventListener('seeked', on); resolve(); } };
      videoEl.addEventListener('seeked', on);
      videoEl.currentTime = t;
      setTimeout(on, 2000);
    });
  }

  function drawCaption(tsec){
    let slice = null;
    if (timedWords && timedWords.length){
      let idx = -1;
      for (let i = 0; i < timedWords.length; i++){ if (timedWords[i].start <= tsec) idx = i; else break; }
      if (idx >= 0) slice = timedWords.slice(Math.max(0, idx - (captionMode === 'words' ? 0 : captionMode === 'line' ? 2 : 4)), idx + 1).map(function(x){ return x.w; });
    }
    if (!slice){
      const ws = words();
      if (ws.length){
        const win = Math.floor(tsec / 0.45) % ws.length;
        slice = ws.slice(Math.max(0, win - (captionMode === 'words' ? 0 : captionMode === 'line' ? 2 : 4)), win + 1);
      }
    }
    if (!slice || !slice.length) return;
    drawBehindOnCanvas(ctx, st, W, H);
    const basePx = Math.round(48 * sizePct * (W / 720));
    const heroPx = Math.round(basePx * (st.heroScale || 1.28));
    const plain = slice.slice(0, -1).join(' ');
    const heroRaw = slice[slice.length - 1];
    const heroTxt = (roles.hero && roles.hero.upper) ? heroRaw.toUpperCase() : heroRaw;
    function setF(face, px){
      ctx.font = (face.style === 'italic' ? 'italic ' : '') + face.weight + ' ' + px + "px '" + face.family + "', 'Inter', sans-serif";
      try { ctx.letterSpacing = ((face.tracking || 0) * px) + 'px'; } catch(e) {}
    }
    setF(normalF, basePx);
    const pw = plain ? ctx.measureText(plain).width : 0;
    setF(heroF, heroPx);
    const hw = ctx.measureText(heroTxt).width;
    const gap = plain ? basePx * 0.45 : 0;
    let x = (W - (pw + gap + hw)) / 2;
    const cy = H * posPct;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 12;
    if (plain){
      setF(normalF, basePx);
      ctx.fillStyle = st.normalColor || '#FFFFFF';
      ctx.fillText(plain, x, cy);
      x += pw + gap;
    }
    setF(heroF, heroPx);
    if (st.gradient && st.gradient.length){
      const g = ctx.createLinearGradient(0, cy - heroPx, 0, cy + heroPx);
      st.gradient.forEach(function(stop){
        const parts = stop.trim().split(/\s+/);
        const off = parts[1] ? Math.max(0, Math.min(1, parseFloat(parts[1]) / 100)) : 0;
        g.addColorStop(off, parts[0]);
      });
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = st.color || '#FFFFFF';
    }
    ctx.shadowBlur = 6;
    ctx.fillText(heroTxt, x, cy);
    ctx.shadowBlur = 0;
    try { ctx.letterSpacing = '0px'; } catch(e) {}
  }

  try {
    videoEl.pause();
    for (let i = 0; i < totalFrames; i++){
      const t = i / FPS;
      await seekTo(t);
      const vw = videoEl.videoWidth || W, vh = videoEl.videoHeight || H;
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale, dh = vh * scale;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(videoEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
      drawCaption(t);
      const frame = new VideoFrame(cv, {timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS)});
      venc.encode(frame, {keyFrame: i % 60 === 0});
      frame.close();
      while (venc.encodeQueueSize > 4){ await new Promise(function(r){ setTimeout(r, 10); }); }
      if (i % 30 === 0){
        const pct = Math.round(i / totalFrames * 100);
        exportBtn.textContent = 'MP4 export… ' + pct + '%';
        exportStatus.textContent = 'Browser MP4 render ho raha hai… ' + pct + '% (tab khula rakho, seek-stepping se exact sync)';
      }
    }
    await venc.flush();
    venc.close();
    while (audioIdx < audioChunks.length){
      const a = audioChunks[audioIdx++];
      muxer.addAudioChunk(a.chunk, a.meta);
    }
    muxer.finalize();
    const prefix = document.title.indexOf('Monetry') >= 0 ? 'monetry-export-' : 'moonshot-export-';
    downloadBlob(new Blob([target.buffer], {type: 'video/mp4'}), prefix + current.id + '.mp4');
    exportStatus.textContent = 'Browser MP4 export complete — download ho gaya (bina server, exact full duration, audio ke saath).';
  } finally {
    videoEl.loop = prevLoop;
    exporting = false;
    exportBtn.disabled = false;
    exportBtn.textContent = '⬇ Export MP4';
  }
}


async function startBrowserExportRecorder(){
  if (!selectedFile){ exportStatus.textContent = 'Export ke liye pehle video upload karo.'; return; }
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  const mimes = ['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const mime = mimes.find(function(m){ return window.MediaRecorder && MediaRecorder.isTypeSupported(m); }) || '';
  const isMp4 = mime.indexOf('mp4') >= 0;
  const W = (videoEl.videoWidth >= videoEl.videoHeight) ? 1280 : 720;
  const H = (videoEl.videoWidth >= videoEl.videoHeight) ? 720 : 1280;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const tracks = cv.captureStream(30).getVideoTracks().slice();
  try {
    if (videoEl.captureStream){
      videoEl.captureStream().getAudioTracks().forEach(function(t){ tracks.push(t); });
    }
  } catch(e) {}
  const stream = new MediaStream(tracks);
  let rec;
  try {
    rec = new MediaRecorder(stream, {mimeType: mime || undefined, videoBitsPerSecond: 6000000});
  } catch(e) {
    exportStatus.textContent = 'Browser export is device pe supported nahi (' + e.message + ') — PC pe localhost server mode use karo.';
    return;
  }
  const chunks = [];
  rec.ondataavailable = function(e){ if (e.data.size) chunks.push(e.data); };
  const st = currentStyle();
  const roles = tplRoles(st);
  const normalF = faceOf(roles.normal && roles.normal.face);
  const heroF = faceOf(roles.hero && roles.hero.face);
  const posPct = parseInt(posRange.value || '72', 10) / 100;
  const sizePct = parseInt(sizeRange.value || '100', 10) / 100;
  const prevLoop = videoEl.loop;
  videoEl.loop = false;
  exporting = true;
  exportBtn.disabled = true;
  exportBtn.textContent = 'MP4 export… 0%';
  const startAt = performance.now();
  const dur = (videoEl.duration && isFinite(videoEl.duration)) ? videoEl.duration : 0;
  const statusTimer = setInterval(function(){
    const el = Math.round((performance.now() - startAt) / 1000);
    exportBtn.textContent = 'MP4 export… ' + (dur ? Math.round(el / dur * 100) : el + 's');
    exportStatus.textContent = 'Browser me MP4 export ho raha hai… ' + el + 's' + (dur ? ' / ' + Math.round(dur) + 's' : '') + (isMp4 ? ' (MP4)' : ' (WebM fallback)');
  }, 500);
  let finished = false;
  function finish(){
    if (finished) return;
    finished = true;
    clearInterval(statusTimer);
    if (rec.state === 'recording') rec.stop();
  }
  rec.onstop = function(){
    exporting = false;
    videoEl.loop = prevLoop;
    exportBtn.disabled = false;
    exportBtn.textContent = '⬇ Export MP4';
    const prefix = document.title.indexOf('Monetry') >= 0 ? 'monetry-export-' : 'moonshot-export-';
    downloadBlob(new Blob(chunks, {type: mime || 'video/webm'}), prefix + current.id + (isMp4 ? '.mp4' : '.webm'));
    exportStatus.textContent = 'Browser export complete — file download ho gaya (bina server, exact full duration).';
  };
  videoEl.addEventListener('ended', finish, {once: true});
  videoEl.currentTime = 0;
  try { videoEl.play().catch(function(){}); } catch(e) {}
  rec.start(200);
  exportStatus.textContent = 'Browser me MP4 export shuru…';

  function drawCaption(tsec){
    let slice = null;
    if (timedWords && timedWords.length){
      let idx = -1;
      for (let i = 0; i < timedWords.length; i++){ if (timedWords[i].start <= tsec) idx = i; else break; }
      if (idx >= 0) slice = timedWords.slice(Math.max(0, idx - (captionMode === 'words' ? 0 : captionMode === 'line' ? 2 : 4)), idx + 1).map(function(x){ return x.w; });
    }
    if (!slice){
      const ws = words();
      if (ws.length){
        const wi = Math.floor(tsec / 0.45) % ws.length;
        slice = ws.slice(Math.max(0, wi - (captionMode === 'words' ? 0 : captionMode === 'line' ? 2 : 4)), wi + 1);
      }
    }
    if (!slice || !slice.length) return;
    drawBehindOnCanvas(ctx, st, W, H);
    const basePx = Math.round(48 * sizePct * (W / 720));
    const heroPx = Math.round(basePx * (st.heroScale || 1.28));
    const plain = slice.slice(0, -1).join(' ');
    const heroRaw = slice[slice.length - 1];
    const heroTxt = (roles.hero && roles.hero.upper) ? heroRaw.toUpperCase() : heroRaw;
    function setF(face, px){
      ctx.font = (face.style === 'italic' ? 'italic ' : '') + face.weight + ' ' + px + "px '" + face.family + "', 'Inter', sans-serif";
      try { ctx.letterSpacing = ((face.tracking || 0) * px) + 'px'; } catch(e) {}
    }
    setF(normalF, basePx);
    const pw = plain ? ctx.measureText(plain).width : 0;
    setF(heroF, heroPx);
    const hw = ctx.measureText(heroTxt).width;
    const gap = plain ? basePx * 0.45 : 0;
    let x = (W - (pw + gap + hw)) / 2;
    const cy = H * posPct;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 12;
    if (plain){
      setF(normalF, basePx);
      ctx.fillStyle = st.normalColor || '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.fillText(plain, x, cy);
      x += pw + gap;
    }
    setF(heroF, heroPx);
    ctx.textAlign = 'left';
    if (st.gradient && st.gradient.length){
      const g = ctx.createLinearGradient(0, cy - heroPx, 0, cy + heroPx);
      st.gradient.forEach(function(stop){
        const parts = stop.trim().split(/\s+/);
        const off = parts[1] ? Math.max(0, Math.min(1, parseFloat(parts[1]) / 100)) : 0;
        g.addColorStop(off, parts[0]);
      });
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = st.color || '#FFFFFF';
    }
    ctx.shadowBlur = 6;
    ctx.fillText(heroTxt, x, cy);
    ctx.shadowBlur = 0;
    try { ctx.letterSpacing = '0px'; } catch(e) {}
  }

  function frame(){
    if (rec.state !== 'recording') return;
    const vw = videoEl.videoWidth || W, vh = videoEl.videoHeight || H;
    const scale = Math.max(W / vw, H / vh);
    const dw = vw * scale, dh = vh * scale;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    try { ctx.drawImage(videoEl, (W - dw) / 2, (H - dh) / 2, dw, dh); } catch(e) {}
    drawCaption(videoEl.currentTime || 0);
    if (dur && videoEl.currentTime >= dur - 0.05){ finish(); return; }
    if (performance.now() - startAt > 300000){ finish(); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}


/* ---------- init ---------- */
window.addEventListener('unhandledrejection', function(ev){
  var el = document.getElementById('exportStatus');
  if (el) el.textContent = 'Async error: ' + ((ev.reason && (ev.reason.message || ev.reason)) || ev.reason);
});
window.addEventListener('error', function(ev){
  var el = document.getElementById('exportStatus');
  if (el && ev.message) el.textContent = 'Page error: ' + ev.message;
});
renderGrid();
renderWordTimeline();
renderEditor();
detailsEl.innerHTML = '<p class="empty-note">Left se koi bhi template select karo — caption preview turant usi style me realtime chalega. ' + allTemplates.length + ' templates, 665 fonts, bilkul offline.</p>';
loadDemo();
var firstPopular = null;
for (var i=0;i<allTemplates.length;i++){ if (allTemplates[i].popular){ firstPopular = allTemplates[i]; break; } }
if (firstPopular) setTimeout(function(){ selectTemplate(firstPopular.id); setPlaying(true); }, 300);
})();
