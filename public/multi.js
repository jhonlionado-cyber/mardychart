/* Multi-screen shell: shows 2 / 4 / 6 independent chart screens (iframes of index.html in "embed" mode). */
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  var n = +Q.get('n'); if ([2, 4, 6].indexOf(n) < 0) n = 4;
  var sym = (Q.get('s') || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || null;
  // default timeframes per screen (change any of them on its own header)
  var DEF = { 2: ['15m', '1h'], 4: ['5m', '15m', '1h', '4h'], 6: ['5m', '15m', '30m', '1h', '4h', '1d'] };

  function get(k, d) { try { var v = localStorage.getItem('mc.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem('mc.' + k, JSON.stringify(v)); } catch (e) {} }

  var theme = get('theme', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#ffffff' : '#0e1117';
  }
  applyTheme();

  var grid = document.getElementById('grid'); grid.className = 'n' + n;
  var frames = [];
  for (var i = 0; i < n; i++) {
    var f = document.createElement('iframe');
    f.src = 'index.html?embed=1&n=' + n + '&pane=' + i + '&tf=' + DEF[n][i] + (sym ? '&s=' + encodeURIComponent(sym) : '');
    f.title = 'Chart screen ' + (i + 1);
    f.allow = 'fullscreen';
    grid.appendChild(f); frames.push(f);
  }
  function broadcast(msg, except) { frames.forEach(function (f) { if (f.contentWindow && f.contentWindow !== except) f.contentWindow.postMessage(msg, location.origin); }); }

  var sync = document.getElementById('sync'); sync.checked = get('msync', true);
  sync.addEventListener('change', function () { set('msync', sync.checked); });

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'symbol') { sym = e.data.id; if (sync.checked) broadcast({ type: 'setSymbol', id: e.data.id }, e.source); }
  });

  document.getElementById('btn-theme').addEventListener('click', function () {
    theme = theme === 'dark' ? 'light' : 'dark'; set('theme', theme); applyTheme(); broadcast({ type: 'theme', theme: theme });
  });
  document.getElementById('btn-fs').addEventListener('click', function () {
    var d = document, el = d.documentElement;
    if (d.fullscreenElement) d.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen();
  });
  window.mountLayouts(document.getElementById('layouts'), n, function (k) {
    location.href = k === 1 ? 'index.html' + (sym ? '#' + sym : '') : 'multi.html?n=' + k + (sym ? '&s=' + encodeURIComponent(sym) : '');
  });
})();
