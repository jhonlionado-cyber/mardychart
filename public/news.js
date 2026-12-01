/* High-impact news alerts (economic calendar) with times in Cambodia (Asia/Phnom_Penh, UTC+7).
   Source: Forex Factory public calendar JSON, fetched through our own /x/news proxy (no CORS on the feed). */
(function () {
  'use strict';
  var embedded = window.parent !== window && /[?&]embed=1/.test(location.search);
  if (embedded) return;                                   // multi-screen panes: the shell page shows the alerts

  var TZ = 'Asia/Phnom_Penh';
  var FEEDS = ['ff_calendar_thisweek.json', 'ff_calendar_nextweek.json'];
  var TOP = /FOMC|Federal Funds|Rate Statement|Non-Farm|CPI|PCE|Powell|Fed Chair|Unemployment Rate|GDP|ISM|Retail Sales|Press Conference/i;
  var REFRESH_MS = 20 * 60 * 1000;

  function get(k, d) { try { var v = localStorage.getItem('mc.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem('mc.' + k, JSON.stringify(v)); } catch (e) {} }

  var cfg = Object.assign({ usdOnly: true, l30: true, l5: true, l0: true, sound: true, notify: false, onChart: true }, get('newsCfg', {}));
  var all = [], events = [], fired = get('newsFired', {}), lastFetch = 0, banTimer = 0;

  /* ---------- formatting (always Cambodia time) ---------- */
  var fDay = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: '2-digit', month: 'short' });
  var fTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  var fKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
  var day = function (ms) { return fDay.format(ms); }, tm = function (ms) { return fTime.format(ms); };
  function rel(ms) {
    var m = Math.round(ms / 60000), a = Math.abs(m), d = Math.floor(a / 1440), h = Math.floor((a % 1440) / 60), mm = a % 60;
    var s = d ? d + 'd ' + h + 'h' : h ? h + 'h ' + String(mm).padStart(2, '0') + 'm' : mm + 'm';
    return m >= 0 ? 'in ' + s : s + ' ago';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function hint(e) {
    if (e.country !== 'USD') return 'Moves the USD, which gold follows (stronger USD = gold down).';
    if (/FOMC|Rate Statement|Federal Funds|Fed Chair|Powell|Speaks|Minutes|Press Conference/i.test(e.title)) return 'Hawkish / higher-rates tone = USD up, gold down. Dovish / rate-cut tone = gold up.';
    if (/Unemployment|Jobless/i.test(e.title)) return 'Higher than forecast = weaker USD = gold up. Lower = gold down.';
    return 'Higher than forecast = stronger USD = gold down. Lower than forecast = gold up.';
  }
  function shortTitle(t) {
    return t.replace(/Non-Farm Employment Change/i, 'NFP').replace(/Core PCE Price Index/i, 'Core PCE').replace(/Federal Funds Rate/i, 'Fed Rate')
      .replace(/FOMC (Statement|Meeting Minutes)/i, 'FOMC $1').replace(/ m\/m| y\/y| q\/q/g, '').slice(0, 24);
  }

  /* ---------- data ---------- */
  var RAW = 'https://raw.githubusercontent.com/jhonlionado-cyber/mardychart/data/news.json';   // refreshed every 30 min by a GitHub Action
  var updatedAt = 0;
  function fetchEvents() {
    // 1) the cached file (shared by everyone, never rate-limited)  2) live feed through our proxy as a fallback
    return fetch(RAW + '?b=' + Math.floor(Date.now() / 300000)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && j.events && j.events.length) { updatedAt = j.updated || 0; return j.events; }
      throw new Error('empty');
    }).catch(function () {
      return Promise.all(FEEDS.map(function (f) { return fetch('/x/news/' + f).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }))
        .then(function (parts) { updatedAt = Date.now(); return [].concat.apply([], parts); });
    });
  }
  function load(force) {
    var cached = get('newsCache', null);
    if (!force && cached && Date.now() - cached.t < REFRESH_MS) { updatedAt = cached.u || 0; ingest(cached.d); return Promise.resolve(); }
    return fetchEvents().then(function (list) {
      var d = list.filter(function (e) { return e && e.date; });
      if (d.length) { set('newsCache', { t: Date.now(), u: updatedAt, d: d }); ingest(d); }
      else if (cached) ingest(cached.d);
      lastFetch = Date.now();
    });
  }
  function ingest(d) {
    all = d.map(function (e, i) {
      return { id: e.date + '|' + e.country + '|' + e.title, title: e.title, country: e.country, ts: Date.parse(e.date), impact: e.impact, forecast: e.forecast, previous: e.previous };
    }).filter(function (e) { return !isNaN(e.ts); }).sort(function (a, b) { return a.ts - b.ts; });
    refilter();
  }
  function refilter() {
    events = all.filter(function (e) { return e.impact === 'High' && (!cfg.usdOnly || e.country === 'USD'); });
    events.forEach(function (e) { e.hot = e.country === 'USD' && TOP.test(e.title); });
    render(); window.dispatchEvent(new Event('mcnews'));
  }
  function upcoming(now) { return events.filter(function (e) { return e.ts > now - 20 * 60000; }); }

  /* ---------- UI ---------- */
  var btn, badge, label, panel, banner;
  function build() {
    var top = document.getElementById('top'); if (!top) return;
    btn = document.createElement('button'); btn.id = 'btn-news'; btn.className = 'btn'; btn.setAttribute('aria-haspopup', 'true');
    btn.title = 'High-impact news for gold (Cambodia time)';
    btn.innerHTML = '<svg viewBox="0 0 24 24" class="ic"><path d="M6 17V11a6 6 0 1112 0v6l1.5 2h-15z"/><path d="M10 21h4"/></svg><span class="lbl" id="news-lbl">News</span><b id="news-badge" hidden></b>';
    var anchor = document.querySelector('.menu-wrap') || document.getElementById('btn-fs');
    top.insertBefore(btn, anchor);
    badge = btn.querySelector('#news-badge'); label = btn.querySelector('#news-lbl');

    panel = document.createElement('div'); panel.id = 'news-panel'; panel.hidden = true; document.body.appendChild(panel);
    banner = document.createElement('div'); banner.id = 'news-banner'; banner.hidden = true; document.body.appendChild(banner);

    btn.addEventListener('click', function (e) { e.stopPropagation(); panel.hidden = !panel.hidden; if (!panel.hidden) { render(); if (Date.now() - lastFetch > 60000) load(true); } });
    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { panel.hidden = true; });
    panel.addEventListener('change', function (e) {
      var k = e.target.dataset.k; if (!k) return;
      cfg[k] = e.target.checked; set('newsCfg', cfg);
      if (k === 'notify' && cfg.notify) askNotify();
      if (k === 'usdOnly') refilter(); else render(); window.dispatchEvent(new Event('mcnews'));
    });
    banner.addEventListener('click', function (e) { if (e.target.closest('button')) { alerts = []; banner.hidden = true; } });
  }
  function askNotify() {
    if (!('Notification' in window)) { cfg.notify = false; set('newsCfg', cfg); return; }
    if (Notification.permission === 'default') Notification.requestPermission().then(function (p) { cfg.notify = p === 'granted'; set('newsCfg', cfg); render(); });
    else if (Notification.permission === 'denied') { cfg.notify = false; set('newsCfg', cfg); alert('Notifications are blocked for this site in your browser settings.'); render(); }
  }

  function row(e, now) {
    var d = e.ts - now, past = d < 0, cls = 'nw-row' + (past ? ' past' : '') + (e.hot ? ' hot' : '') + (!past && d < 3600000 ? ' soon' : '');
    var nums = (e.forecast || e.previous) ? '<div class="nw-nums">Forecast <b>' + esc(e.forecast || '-') + '</b> · Previous <b>' + esc(e.previous || '-') + '</b></div>' : '';
    return '<div class="' + cls + '"><div class="nw-time"><b>' + tm(e.ts) + '</b><small>' + rel(d) + '</small></div>' +
      '<div class="nw-body"><div class="nw-title">' + (e.hot ? '<span class="nw-fire" title="Top-tier event">🔥</span>' : '') + '<span class="nw-cur">' + esc(e.country) + '</span> ' + esc(e.title) + '</div>' + nums +
      (past ? '' : '<div class="nw-hint">' + esc(hint(e)) + '</div>') + '</div></div>';
  }
  function render() {
    if (!btn) return;
    var now = Date.now(), up = upcoming(now), next = up.filter(function (e) { return e.ts > now; });
    var in24 = next.filter(function (e) { return e.ts - now < 24 * 3600000; }).length;
    badge.hidden = !in24; badge.textContent = in24;
    var nextHot = next.filter(function (e) { return e.hot; })[0] || next[0];
    label.textContent = nextHot ? rel(nextHot.ts - now).replace('in ', '') + ' · ' + shortTitle(nextHot.title) : 'News';
    btn.classList.toggle('alert', !!next[0] && next[0].ts - now < 3600000);
    if (panel.hidden) return;
    var html = '<div class="nw-head"><strong>High-impact news for gold</strong><span class="muted">Cambodia time (UTC+7)</span></div>' +
      '<div class="nw-opts">' +
      '<label><input type="checkbox" data-k="usdOnly"' + (cfg.usdOnly ? ' checked' : '') + '> USD events only</label>' +
      '<label><input type="checkbox" data-k="onChart"' + (cfg.onChart ? ' checked' : '') + '> Show on chart</label>' +
      '<label><input type="checkbox" data-k="sound"' + (cfg.sound ? ' checked' : '') + '> Sound</label>' +
      '<label><input type="checkbox" data-k="notify"' + (cfg.notify && window.Notification && Notification.permission === 'granted' ? ' checked' : '') + '> Browser notifications</label>' +
      '<div class="nw-leads">Alert me: <label><input type="checkbox" data-k="l30"' + (cfg.l30 ? ' checked' : '') + '> 30 min</label><label><input type="checkbox" data-k="l5"' + (cfg.l5 ? ' checked' : '') + '> 5 min</label><label><input type="checkbox" data-k="l0"' + (cfg.l0 ? ' checked' : '') + '> at release</label></div></div>';
    if (!up.length) html += '<div class="nw-empty">' + (all.length ? 'No more high-impact events this week.' : 'Could not load the calendar right now. Try again in a minute.') + '</div>';
    var lastDay = '';
    up.forEach(function (e) {
      var k = fKey.format(e.ts);
      if (k !== lastDay) { lastDay = k; html += '<div class="nw-day">' + day(e.ts) + (fKey.format(now) === k ? ' · today' : '') + '</div>'; }
      html += row(e, now);
    });
    html += '<div class="nw-foot">Calendar data: Forex Factory' + (updatedAt ? ' · updated ' + day(updatedAt) + ' ' + tm(updatedAt) + ' Cambodia time' : '') + '. Typical reactions only: gold can move either way and spreads widen around releases. Not financial advice.</div>';
    panel.innerHTML = html;
  }

  /* ---------- alerts ---------- */
  function beep() {
    if (!cfg.sound) return;
    try {
      var A = window.AudioContext || window.webkitAudioContext, c = new A(), o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6);
      o.start(); o.stop(c.currentTime + 0.65);
    } catch (e) {}
  }
  var alerts = [];
  function drawBanner() {
    var now = Date.now(); alerts = alerts.filter(function (a) { return a.until > now; });
    if (!alerts.length) { banner.hidden = true; return; }
    banner.innerHTML = '<div class="nb-list">' + alerts.slice(-3).reverse().map(function (a) { return a.html; }).join('') + '</div><button aria-label="Dismiss">✕</button>';
    banner.hidden = false;
  }
  function fire(e, lead) {
    var title = (e.hot ? '🔥 ' : '⚠ ') + e.country + ' ' + e.title;
    var when = lead === 0 || e.ts - Date.now() < 45000 ? 'NOW' : rel(e.ts - Date.now()).replace(/(\d+)m$/, '$1 min');
    var detail = day(e.ts) + ' ' + tm(e.ts) + ' Cambodia time';
    alerts.push({ until: Date.now() + 5 * 60000, html: '<div class="nb-main"><b>' + esc(title) + '</b> <span class="nb-when">' + when + '</span><div class="nb-sub">' + esc(detail) + ' · Expect fast gold moves and wider spreads.</div></div>' });
    drawBanner(); clearTimeout(banTimer); banTimer = setTimeout(drawBanner, 5 * 60000 + 500);
    beep();
    if (cfg.notify && window.Notification && Notification.permission === 'granted') {
      try { new Notification('Gold news ' + when + ': ' + e.title, { body: detail + (e.forecast ? ' · Forecast ' + e.forecast : '') }); } catch (x) {}
    }
  }
  function tick() {
    var now = Date.now(), changed = false;
    if (now - lastFetch > REFRESH_MS) { lastFetch = now; load(true); }
    events.forEach(function (e) {
      var m = (e.ts - now) / 60000, lead = m <= 0 && m > -5 ? 0 : m > 0 && m <= 5 ? 5 : m > 5 && m <= 30 ? 30 : null;
      if (lead == null) return;
      var key = e.id + '|' + lead; if (fired[key]) return;
      // mark this and every longer lead as handled so opening the page late doesn't replay old alerts
      [30, 5, 0].forEach(function (l) { if (l >= lead) fired[e.id + '|' + l] = 1; }); changed = true;
      if ((lead === 30 && cfg.l30) || (lead === 5 && cfg.l5) || (lead === 0 && cfg.l0)) fire(e, lead);
    });
    if (changed) {
      var keep = {}, cut = now - 2 * 86400000; Object.keys(fired).forEach(function (k) { var ts = Date.parse(k.split('|')[0]); if (!isNaN(ts) && ts > cut) keep[k] = 1; });
      fired = keep; set('newsFired', fired);
    }
    render();
  }

  /* ---------- API for the chart (vertical event lines) ---------- */
  window.MCNews = {
    lines: function () {
      if (!cfg.onChart) return [];
      var groups = {}, out = [];
      events.forEach(function (e) { (groups[e.ts] = groups[e.ts] || []).push(e); });
      Object.keys(groups).forEach(function (ts) {
        var g = groups[ts], lead = g.filter(function (e) { return e.hot; })[0] || g[0];
        out.push({ t: Math.floor(+ts / 1000), text: shortTitle(lead.title) + (g.length > 1 ? ' +' + (g.length - 1) : '') + ' ' + tm(+ts), hot: !!lead.hot });
      });
      return out;
    },
  };

  function start() { build(); load(false).then(function () { render(); tick(); }); setInterval(tick, 20000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
