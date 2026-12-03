/* "Users online" counter with country breakdown.
   No server of our own: every visitor announces a tiny presence message (random anonymous id + country code, nothing else)
   on two free public MQTT-over-WebSocket brokers and everybody counts the messages they hear. Country comes from
   Cloudflare's /cdn-cgi/trace (the site is already served through Cloudflare); no IP address is sent to or stored by us. */
(function () {
  'use strict';
  var embedded = window.parent !== window && /[?&]embed=1/.test(location.search);
  if (embedded) return;                                   // multi-screen panes: only the shell page counts

  var Q = new URLSearchParams(location.search);
  var NS = (Q.get('olns') || 'mardychart-7x9k2q').replace(/[^A-Za-z0-9_-]/g, '');
  var BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  var BEAT = 25000, TTL = 80000;

  function rnd() { var a = new Uint8Array(6); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var browserId = lsGet('mc.bid') || rnd(); lsSet('mc.bid', browserId);
  var tabId = browserId + '-' + rnd().slice(0, 4);         // one entry per tab, counted once per browser

  /* ---------- minimal MQTT 3.1.1 client (QoS 0) ---------- */
  var enc = new TextEncoder(), dec = new TextDecoder();
  function str(s) { var b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.prototype.slice.call(b)); }
  function remLen(n) { var o = []; do { var d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; o.push(d); } while (n > 0); return o; }
  function packet(first, body) { return new Uint8Array([first].concat(remLen(body.length), body)); }

  function Mqtt(url, o) {
    var ws, buf = new Uint8Array(0), ping = 0, dead = false, retry = 0, timer = 0, self = this;
    this.connected = false;
    function open() {
      if (dead) return;
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return again(); }
      ws.binaryType = 'arraybuffer';
      ws.onopen = function () {
        var flags = 0x02 | 0x04;                            // clean session + will (QoS 0, not retained)
        var body = str('MQTT').concat([4, flags, 0, 40], str(o.clientId), str(o.willTopic), [o.willPayload.length >> 8, o.willPayload.length & 255], Array.prototype.slice.call(enc.encode(o.willPayload)));
        ws.send(packet(0x10, body));
      };
      ws.onmessage = function (e) { feed(new Uint8Array(e.data)); };
      ws.onclose = ws.onerror = function () { if (ws && ws._gone) return; if (ws) ws._gone = true; down(); again(); };
    }
    function down() { clearInterval(ping); if (self.connected) { self.connected = false; o.onState && o.onState(false); } }
    function again() { if (dead) return; clearTimeout(timer); timer = setTimeout(open, Math.min(60000, 2000 * Math.pow(2, retry++))); }
    function feed(chunk) {
      var m = new Uint8Array(buf.length + chunk.length); m.set(buf); m.set(chunk, buf.length); buf = m;
      while (buf.length >= 2) {
        var i = 1, mult = 1, len = 0, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mult; mult *= 128; } while (b & 128);
        if (buf.length < i + len) return;
        var first = buf[0], type = first >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) {                                   // CONNACK
          if (body[1] === 0) {
            retry = 0; self.connected = true; clearInterval(ping); ping = setInterval(function () { send(new Uint8Array([0xC0, 0])); }, 20000);
            o.onState && o.onState(true);
          } else { try { ws.close(); } catch (e) {} }
        } else if (type === 3) {                            // PUBLISH
          var tl = (body[0] << 8) | body[1], topic = dec.decode(body.slice(2, 2 + tl)), qos = (first >> 1) & 3, off = 2 + tl + (qos ? 2 : 0);
          o.onMessage && o.onMessage(topic, dec.decode(body.slice(off)));
        }
      }
    }
    function send(p) { try { if (ws && ws.readyState === 1) ws.send(p); } catch (e) {} }
    this.subscribe = function (topics) { var body = [0, 1]; topics.forEach(function (t) { body = body.concat(str(t), [0]); }); send(packet(0x82, body)); };
    this.publish = function (topic, text) { send(packet(0x30, str(topic).concat(Array.prototype.slice.call(enc.encode(text))))); };
    this.close = function () { dead = true; clearTimeout(timer); clearInterval(ping); try { send(new Uint8Array([0xE0, 0])); ws.close(); } catch (e) {} };
    open();
  }

  /* ---------- presence ---------- */
  var peers = {}, country = lsGet('mc.cc') || null, clients = [], ready = false, countryNames = null;
  try { countryNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}

  function lookupCountry() {
    var tries = [
      function () { return fetch('https://www.cloudflare.com/cdn-cgi/trace').then(function (r) { return r.text(); }).then(function (t) { var m = /loc=([A-Z]{2})/.exec(t); if (!m) throw 0; return m[1]; }); },
      function () { return fetch('https://api.country.is/').then(function (r) { return r.json(); }).then(function (j) { if (!j.country) throw 0; return j.country; }); },
      function () { return fetch('https://get.geojs.io/v1/ip/country.json').then(function (r) { return r.json(); }).then(function (j) { if (!j.country) throw 0; return j.country; }); },
    ];
    return tries.reduce(function (p, f) { return p.catch(f); }, Promise.reject()).catch(function () { return 'XX'; });
  }
  function me() { return JSON.stringify({ b: browserId, c: country || 'XX' }); }
  function announce() { if (!country) return; var m = me(); clients.forEach(function (c) { if (c.connected) c.publish(NS + '/p/' + tabId, m); }); }
  function onMessage(topic, payload) {
    var now = Date.now();
    if (topic === NS + '/who') { setTimeout(announce, 200 + Math.random() * 2500); return; }
    if (topic === NS + '/bye') { delete peers[payload]; render(); return; }
    var m = /\/p\/([\w-]+)$/.exec(topic); if (!m) return;
    try { var j = JSON.parse(payload); if (j && j.b) peers[m[1]] = { b: j.b, c: /^[A-Z]{2}$/.test(j.c) ? j.c : 'XX', t: now }; } catch (e) { return; }
    render();
  }
  function stats() {
    var now = Date.now(), seen = {}, byC = {}, total = 0;
    if (country) peers[tabId] = { b: browserId, c: country, t: now };
    Object.keys(peers).forEach(function (k) { if (now - peers[k].t > TTL) delete peers[k]; });
    Object.keys(peers).forEach(function (k) { var p = peers[k]; if (seen[p.b]) return; seen[p.b] = 1; total++; byC[p.c] = (byC[p.c] || 0) + 1; });
    var list = Object.keys(byC).map(function (c) { return { c: c, n: byC[c] }; }).sort(function (a, b) { return b.n - a.n || (a.c < b.c ? -1 : 1); });
    return { total: total, list: list };
  }
  function flag(c) { return c === 'XX' ? '🌐' : String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 65, 0x1F1E6 + c.charCodeAt(1) - 65); }
  function cname(c) { if (c === 'XX') return 'Unknown'; try { return (countryNames && countryNames.of(c)) || c; } catch (e) { return c; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); }

  /* ---------- UI ---------- */
  var btn, num, panel;
  function build() {
    var top = document.getElementById('top'); if (!top) return;
    btn = document.createElement('button'); btn.id = 'btn-online'; btn.className = 'btn'; btn.hidden = true; btn.setAttribute('aria-haspopup', 'true');
    btn.title = 'Visitors online now, by country';
    btn.innerHTML = '<span class="ol-dot"></span><b id="ol-num">1</b><span class="lbl"> online</span>';
    var anchor = document.getElementById('btn-news') || document.querySelector('.menu-wrap') || document.getElementById('btn-fs');
    top.insertBefore(btn, anchor);
    num = btn.querySelector('#ol-num');
    panel = document.createElement('div'); panel.id = 'online-panel'; panel.hidden = true; document.body.appendChild(panel);
    btn.addEventListener('click', function (e) { e.stopPropagation(); panel.hidden = !panel.hidden; if (!panel.hidden) render(); });
    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { panel.hidden = true; });
  }
  function render() {
    if (!btn) return; var s = stats();
    btn.hidden = !ready; num.textContent = s.total;
    if (panel.hidden) return;
    var max = s.list.length ? s.list[0].n : 1;
    panel.innerHTML = '<div class="ol-head"><strong>' + s.total + ' online now</strong><span class="muted">' + s.list.length + ' countr' + (s.list.length === 1 ? 'y' : 'ies') + '</span></div>' +
      s.list.map(function (x) {
        return '<div class="ol-row' + (x.c === country ? ' me' : '') + '"><span class="ol-flag">' + flag(x.c) + '</span><span class="ol-name">' + esc(cname(x.c)) + (x.c === country ? ' <small>(you)</small>' : '') + '</span>' +
          '<span class="ol-bar"><i style="width:' + Math.max(6, Math.round(x.n / max * 100)) + '%"></i></span><b>' + x.n + '</b></div>';
      }).join('') +
      '<div class="ol-foot">Live count of people with this site open. Only a random anonymous ID and a country code are shared; no IP address or personal data is stored.</div>';
  }

  function start() {
    build();
    lookupCountry().then(function (c) { if (c === 'XX' && country) return begin(); country = c; if (c !== 'XX') { try { sessionStorage.setItem('mc.cc', c); } catch (e) {} lsSet('mc.cc', c); } begin(); });
    if (country) begin();                                   // cached country: connect right away
  }
  var begun = false;
  function begin() {
    if (begun) { announce(); render(); return; } begun = true;
    BROKERS.forEach(function (url) {
      var c = new Mqtt(url, {
        clientId: 'mc-' + tabId + '-' + rnd().slice(0, 3), willTopic: NS + '/bye', willPayload: tabId,
        onMessage: onMessage,
        onState: function (up) {
          if (up) { c.subscribe([NS + '/p/+', NS + '/bye', NS + '/who']); ready = true; announce(); c.publish(NS + '/who', ''); }
          render();
        },
      });
      clients.push(c);
    });
    setInterval(function () { announce(); render(); }, BEAT);
    window.addEventListener('pagehide', function () { clients.forEach(function (c) { if (c.connected) c.publish(NS + '/bye', tabId); }); });
    render();
  }
  window.MCOnline = { stats: stats, tabId: tabId };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
