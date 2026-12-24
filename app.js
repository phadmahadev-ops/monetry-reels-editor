(function(){
'use strict';
var DATA = window.MONETRY_DATA || {templates:[], faceMap:{}, popular:[]};
var faceMap = DATA.faceMap || {};
var allTemplates = DATA.templates || [];

var $ = function(id){ return document.getElementById(id); };
var grid = $('tplGrid'), searchEl = $('search'), countEl = $('tplCount');
var stageEl = $('stage'), videoEl = $('video'), captionBox = $('captionBox');
var captionText = $('captionText'), secondLine = $('secondLine');
var sizeRange = $('sizeRange'), posRange = $('posRange'), popAnim = $('popAnim');
var sampleText = $('sampleText'), playBtn = $('playBtn'), nowPlaying = $('nowPlaying');
var detailsEl = $('details'), exportBtn = $('exportBtn'), exportStatus = $('exportStatus');

var FALLBACK_FACE = {family:'Inter', weight:700, style:'normal', tracking:0, lineHeight:1};
var current = null;
var selectedFile = null;
var filterMode = 'all';
var playing = false, timer = null, wordIdx = 0;
var timedWords = null, timedText = '', lastTimedIdx = -999;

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
  el.style.textShadow = '0 2px 14px rgba(0,0,0,.65), 0 0 2px rgba(0,0,0,.45)';
  if (tpl.gradient && tpl.gradient.length){
    el.style.backgroundImage = 'linear-gradient(180deg,' + tpl.gradient.join(',') + ')';
    el.style.backgroundClip = 'text';
    el.style.webkitBackgroundClip = 'text';
    el.classList.add('grad-text');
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
  if (idx < 0){ captionText.innerHTML=''; secondLine.style.display='none'; return true; }
  var slice = timedWords.slice(Math.max(0, idx-4), idx+1).map(function(x){ return x.w; });
  renderCaption(slice);
  return true;
}

function startTranscribe(file){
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

function renderCaption(overrideSlice){
  if (!current){ captionText.innerHTML=''; secondLine.textContent=''; return; }
  var ws = words();
  if (!ws.length){ captionText.innerHTML=''; return; }
  if (wordIdx >= ws.length) wordIdx = 0;

  var roles = tplRoles(current);
  var normalSt = roleStyle(roles.normal);
  var heroSt = roleStyle(roles.hero);
  var sizePct = parseInt(sizeRange.value || '100', 10) / 100;
  var base = 34 * sizePct;

  if (roles.line){
    applyStyle(secondLine, roleStyle(roles.line));
    secondLine.style.fontSize = Math.round(base * 0.45) + 'px';
    secondLine.textContent = roles.line.label || '';
    secondLine.style.display = '';
  } else {
    secondLine.style.display = 'none';
  }

  var slice = overrideSlice || ws.slice(Math.max(0, wordIdx - 4), wordIdx + 1);
  captionText.innerHTML = '';
  captionText.style.fontSize = base + 'px';
  slice.forEach(function(w, i){
    var span = document.createElement('span');
    span.className = 'w' + ((i === slice.length - 1 && popAnim.checked) ? ' pop' : '');
    span.textContent = w;
    var isHero = (i === slice.length - 1);
    applyStyle(span, isHero ? heroSt : normalSt);
    if (isHero){
      span.style.fontSize = Math.round(base * 1.28) + 'px';
      heroColorStyle(span, current);
    } else {
      span.style.color = '#FFFFFF';
    }
    captionText.appendChild(span);
  });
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
    var roles = tplRoles(t);
    applyStyle(prev, roleStyle(roles.hero));
    heroColorStyle(prev, t);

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
  renderCaption();
  if (!playing) setPlaying(true);
}

function esc(s){
  return String(s||'').replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

function renderDetails(t){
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
  html += '<h3>' + esc(displayName(t)) + '</h3>';
  html += '<div class="dim">' + esc(t.id) + (t.badge ? ' · badge: ' + esc(t.badge) : '') + '</div>';
  if (t.desc) html += '<div class="desc">' + esc(t.desc) + '</div>';

  html += '<div><div class="kv" style="margin-bottom:6px"><b>Colors</b></div><div class="chiprow">';
  if (t.color) html += '<span class="swatch" style="background:' + esc(t.color) + '" title="' + esc(t.color) + '"></span><span class="chip">' + esc(t.color) + '</span>';
  if (t.gradient) html += '<span class="swatch" style="background:linear-gradient(180deg,' + t.gradient.map(esc).join(',') + ')"></span><span class="chip">gradient ' + t.gradient.length + ' stops</span>';
  if (!t.color && !t.gradient) html += '<span class="chip">white</span>';
  html += '</div></div>';

  html += '<div><div class="kv" style="margin-bottom:6px"><b>Role fonts</b></div>' +
          faceLine('Plain', roles.normal) + faceLine('Hero', roles.hero) + faceLine('Line', roles.line) + '</div>';

  if (t.motion){
    html += '<div class="motion-box"><div class="lbl">' + esc(t.motion.label || 'Motion') + '</div>' +
            '<div class="hint">' + esc(t.motion.hint || '') + '</div></div>';
  }
  html += '<p class="dim">Monetry template library · realtime preview · captions auto-sync with speech · MP4 export with audio.</p>';
  detailsEl.innerHTML = html;
}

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
  var f = e.target.files && e.target.files[0];
  if (!f) return;
  selectedFile = f;
  videoEl.src = URL.createObjectURL(f);
  stageEl.classList.add('has-video');
  exportBtn.disabled = false;
  exportStatus.textContent = 'Video loaded: ' + f.name;
  videoEl.load();
  startTranscribe(f);
  if (!playing) setPlaying(true);
});
sampleText.addEventListener('input', function(){
  wordIdx = 0;
  if (timedWords && sampleText.value !== timedText){
    timedWords = null; timedText = ''; lastTimedIdx = -999;
    exportStatus.textContent = 'Manual text mode — fixed timing chalega. Speech sync ke liye video dobara upload karo.';
    if (playing) setPlaying(true);
  }
  renderCaption();
});

$('exportJsonBtn').addEventListener('click', function(){
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  var payload = {id: current.id, name: displayName(current), desc: current.desc, color: current.color, gradient: current.gradient, roles: tplRoles(current), motion: current.motion, sizePct: parseInt(sizeRange.value,10), positionYPct: parseInt(posRange.value,10), captionText: sampleText.value};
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
  if (!videoEl.src || !selectedFile){ exportStatus.textContent = 'Export ke liye pehle video upload karo.'; return; }
  if (!current){ exportStatus.textContent = 'Pehle ek template select karo.'; return; }
  if (location.protocol === 'file:'){
    exportStatus.textContent = 'MP4 export ke liye http://localhost:8765/ pe kholo (server chalu hona chahiye).';
    return;
  }
  var roles = tplRoles(current);
  function res(role){
    if (!role) return null;
    var f = faceOf(role.face);
    return {
      family: f.family, weight: f.weight, style: f.style,
      tracking: (role.tracking !== null && role.tracking !== undefined) ? role.tracking : (f.tracking || 0),
      upper: !!role.upper
    };
  }
  var params = {
    captionText: sampleText.value,
    sizePct: parseInt(sizeRange.value, 10),
    positionYPct: parseInt(posRange.value, 10),
    color: current.color || '',
    gradient: current.gradient || [],
    roles: {normal: res(roles.normal), hero: res(roles.hero), line: res(roles.line)},
    lineLabel: roles.line ? (roles.line.label || '') : '',
    wordTimings: (timedWords && sampleText.value === timedText) ? timedWords : null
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

/* ---------- init ---------- */
renderGrid();
detailsEl.innerHTML = '<p class="empty-note">Left se koi bhi template select karo — caption preview turant usi style me realtime chalega. 430 templates, 665 fonts, bilkul offline.</p>';
loadDemo();
var firstPopular = null;
for (var i=0;i<allTemplates.length;i++){ if (allTemplates[i].popular){ firstPopular = allTemplates[i]; break; } }
if (firstPopular) setTimeout(function(){ selectTemplate(firstPopular.id); setPlaying(true); }, 300);
})();
