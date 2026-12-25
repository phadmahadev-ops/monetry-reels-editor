/* ===================================================================
   Monetry Reels Editor — Studio shell init
   Adds the left-rail panel switching + small UX helpers.
   This file does NOT touch app.js logic; it only enhances the new
   studio layout. All core editor IDs/behavior live in app.js.
   =================================================================== */
(function(){
  'use strict';
  var $ = function(id){ return document.getElementById(id); };

  /* ---------- Rail tab switching ---------- */
  var railBtns = Array.prototype.slice.call(document.querySelectorAll('.rail-btn'));
  var panels = {};

  railBtns.forEach(function(btn){
    var key = btn.dataset.panel;
    var el = document.getElementById('panel' + key.charAt(0).toUpperCase() + key.slice(1));
    if (el) panels[key] = el;
    btn.addEventListener('click', function(){ showPanel(key); });
  });

  function showPanel(key){
    if (!panels[key]) return;
    railBtns.forEach(function(b){ b.classList.toggle('active', b.dataset.panel === key); });
    Object.keys(panels).forEach(function(k){
      panels[k].hidden = (k !== key);
    });
    // Mobile: keep the preview panel reachable below the active tool panel
    var preview = document.querySelector('.preview-panel');
    if (preview) preview.style.display = '';
  }

  /* ---------- Transcript helpers ---------- */
  var tlFocusBtn = $('tlFocusBtn');
  if (tlFocusBtn){
    tlFocusBtn.addEventListener('click', function(){
      var bar = document.querySelector('.timeline-bar');
      var tl = $('wordTimeline');
      if (!bar) return;
      bar.scrollIntoView({behavior:'smooth', block:'nearest'});
      if (tl){
        tl.classList.add('flash-ring');
        setTimeout(function(){ tl.classList.remove('flash-ring'); }, 1200);
      }
    });
  }
  var tlLangBtn = $('tlLangBtn');
  if (tlLangBtn){
    tlLangBtn.addEventListener('click', function(){
      var langBtn = $('langBtn');
      if (langBtn) langBtn.click();
    });
  }

  /* ---------- Transport placeholder buttons (coming soon) ---------- */
  var STATUS_HINT = {
    'Undo (coming soon)': 'Undo/Redo coming soon — edits already save live in the browser.',
    'Redo (coming soon)': 'Undo/Redo coming soon — edits already save live in the browser.',
    'Select multiple (coming soon)': 'Multi-select tools coming soon — single templates work now.',
    'Split (coming soon)': 'Clip splitting coming soon — captions already sync to word timings.'
  };
  document.querySelectorAll('.tr-btn').forEach(function(btn){
    btn.addEventListener('click', function(){
      var status = $('exportStatus');
      var hint = STATUS_HINT[btn.title] || 'This studio tool is coming soon.';
      if (status) status.textContent = hint;
    });
  });

  /* ---------- Range slider fill visuals ---------- */
  function paintFill(input){
    var min = parseFloat(input.min) || 0;
    var max = parseFloat(input.max) || 100;
    var v = parseFloat(input.value) || min;
    var pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', pct + '%');
  }
  ['sizeRange','posRange'].forEach(function(id){
    var el = $(id);
    if (!el) return;
    paintFill(el);
    el.addEventListener('input', function(){ paintFill(el); });
  });

  /* ---------- Self-test (diagnostics) ---------- */
  var selftestBtn = $('selftestBtn');
  if (selftestBtn){
    selftestBtn.addEventListener('click', function(){
      var status = document.getElementById('exportStatus');
      function step(m){ if (status) status.textContent = m; }
      step('[1/5] Self-test start…');
      setTimeout(function(){
        fetch('demo/sample-portrait.jpg')
          .then(function(r){
            if (!r.ok) throw new Error('HTTP ' + r.status);
            step('[2/5] Static file fetch OK (' + r.status + ')');
            return fetch('demo/sample.mp4');
          })
          .then(function(r){
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          })
          .then(function(buf){
            var file = new File([buf], 'sample.mp4', {type:'video/mp4'});
            var dt = new DataTransfer();
            dt.items.add(file);
            var inp = document.getElementById('videoInput');
            inp.files = dt.files;
            inp.dispatchEvent(new Event('change', {bubbles:true}));
            step('[3/5] Upload dispatched → watching status (up to 90s)…');
            var t0 = Date.now();
            var iv = setInterval(function(){
              var s = status ? status.textContent : '';
              if (s.indexOf('Proper sync ho gaya') !== -1){
                clearInterval(iv);
                step('[4/5] SYNC OK ✓ — ' + s);
              } else if (/error|fail|nahi mila|timeout/i.test(s) && s.indexOf('[4/5]') === -1){
                clearInterval(iv);
                step('[4/5] FAIL — status: ' + s);
              } else if (Date.now() - t0 > 90000){
                clearInterval(iv);
                step('[4/5] TIMEOUT — last status: ' + s);
              }
            }, 1500);
          })
          .catch(function(e){
            step('[3/5] FAIL — ' + (e && e.message || e));
          });
      }, 300);
    });
  }

  /* ---------- Drag & drop upload (drop video on the stage) ---------- */
  var stageEl2 = document.getElementById('stage');
  if (stageEl2){
    ['dragover','dragenter'].forEach(function(ev){
      stageEl2.addEventListener(ev, function(e){
        e.preventDefault();
        stageEl2.classList.add('drop-target');
      });
    });
    stageEl2.addEventListener('dragleave', function(){ stageEl2.classList.remove('drop-target'); });
    stageEl2.addEventListener('drop', function(e){
      e.preventDefault();
      stageEl2.classList.remove('drop-target');
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f || !/video\//.test(f.type)){
        var st = document.getElementById('exportStatus');
        if (st) st.textContent = 'Sirf video file drop karo (mp4/webm/mov).';
        return;
      }
      try {
        var dt = new DataTransfer();
        dt.items.add(f);
        var inp = document.getElementById('videoInput');
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', {bubbles:true}));
      } catch(er){
        var st2 = document.getElementById('exportStatus');
        if (st2) st2.textContent = 'Drop error: ' + (er && er.message || er);
      }
    });
  }

  /* ---------- Video transport bar (play/pause + scrub + duration + mute) ---------- */
  var vid = document.getElementById('video');
  var vPlay = document.getElementById('videoPlayBtn');
  var vSeek = document.getElementById('videoSeek');
  var vTime = document.getElementById('videoTime');
  var vMute = document.getElementById('videoMuteBtn');
  function fmtTime(s){
    s = Math.max(0, Math.floor(s || 0));
    var m = Math.floor(s / 60), sec = s % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  function syncTransport(){
    if (!vSeek || !vTime) return;
    var d = vid.duration;
    if (!d || !isFinite(d) || d <= 0){
      vSeek.max = 0; vSeek.value = 0;
      vTime.textContent = '0:00 / 0:00';
      return;
    }
    vSeek.max = d;
    vSeek.value = Math.min(vid.currentTime, d);
    vTime.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(d);
  }
  if (vid && vPlay){
    vid.addEventListener('loadedmetadata', syncTransport);
    vid.addEventListener('durationchange', syncTransport);
    vid.addEventListener('timeupdate', syncTransport);
    vid.addEventListener('play', function(){ vPlay.textContent = '❚❚'; });
    vid.addEventListener('pause', function(){ vPlay.textContent = '▶'; });
    vPlay.addEventListener('click', function(){
      if (!vid.src) return;
      if (vid.paused) vid.play().catch(function(){}); else vid.pause();
    });
  }
  if (vid && vSeek){
    vSeek.addEventListener('input', function(){
      var val = parseFloat(vSeek.value);
      if (!isFinite(val)) return;
      vid.currentTime = val;
      if (vTime) vTime.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(vid.duration || 0);
    });
  }
  if (vid && vMute){
    vMute.addEventListener('click', function(){
      vid.muted = !vid.muted;
      vMute.textContent = vid.muted ? '🔇' : '🔊';
    });
    vid.addEventListener('volumechange', function(){ vMute.textContent = vid.muted ? '🔇' : '🔊'; });
  }
  /* Spacebar toggles video play/pause (when not typing) */
  document.addEventListener('keydown', function(e){
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (e.code === 'Space' && ['input','textarea','select'].indexOf(tag) === -1){
      e.preventDefault();
      if (vid && vid.src){
        if (vid.paused) vid.play().catch(function(){}); else vid.pause();
      }
    }
  });

  /* ---------- Kick off ---------- */
  showPanel('templates');
})();
