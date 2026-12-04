/* Mardychart – free charts for crypto, gold, silver, forex and more, with drawing tools.
   Data: Binance, Bitget and ECB (Frankfurter) public APIs. Charts: TradingView Lightweight Charts (Apache-2.0). */
(() => {
'use strict';
const LW = window.LightweightCharts;
const { createChart, CandlestickSeries, HistogramSeries, LineSeries, CrosshairMode } = LW;
const $ = (s, r = document) => r.querySelector(s);
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };

/* ======================================================================
   Config / state
   ====================================================================== */
const CRYPTO = ['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','DOGEUSDT','ADAUSDT','AVAXUSDT','TRXUSDT','LINKUSDT','DOTUSDT','LTCUSDT','BCHUSDT','NEARUSDT','ATOMUSDT','UNIUSDT','APTUSDT','ARBUSDT','OPUSDT','SUIUSDT','PEPEUSDT','SHIBUSDT','TONUSDT','INJUSDT','FILUSDT','ETCUSDT','XLMUSDT','AAVEUSDT','ETHBTC','SOLBTC'];
const TFS = [['1m',60],['5m',300],['15m',900],['30m',1800],['1h',3600],['4h',14400],['1d',86400],['1w',604800]];
const TF_SEC = Object.fromEntries(TFS);
const API = ['https://data-api.binance.vision', 'https://api.binance.com'];
const WSBASE = 'wss://data-stream.binance.vision/ws/';
const BG = 'https://api.bitget.com';
const BG_G = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1D', '1w': '1W' };
// ECB reference-rate currencies (Frankfurter API) – any pair of these works as daily forex
const FXC = { AUD:'Australian Dollar', BRL:'Brazilian Real', CAD:'Canadian Dollar', CHF:'Swiss Franc', CNY:'Chinese Yuan', CZK:'Czech Koruna', DKK:'Danish Krone', EUR:'Euro', GBP:'British Pound', HKD:'Hong Kong Dollar', HUF:'Hungarian Forint', IDR:'Indonesian Rupiah', ILS:'Israeli Shekel', INR:'Indian Rupee', ISK:'Icelandic Krona', JPY:'Japanese Yen', KRW:'South Korean Won', MXN:'Mexican Peso', MYR:'Malaysian Ringgit', NOK:'Norwegian Krone', NZD:'New Zealand Dollar', PHP:'Philippine Peso', PLN:'Polish Zloty', RON:'Romanian Leu', SEK:'Swedish Krona', SGD:'Singapore Dollar', THB:'Thai Baht', TRY:'Turkish Lira', USD:'US Dollar', ZAR:'South African Rand' };
const CATALOG = [];
const add = (id, p, s, name, cat, ref) => CATALOG.push({ id, p, s, name, cat, ref });   // ref = OKX spot index used to align the price
// Metals / commodities (Bitget market data, 24/5 perpetual prices tracking spot)
add('XAUUSD', 'bg', 'XAUUSDT', 'Gold', 'Metals', 'XAU-USD'); add('XAGUSD', 'bg', 'XAGUSDT', 'Silver', 'Metals', 'XAG-USD');
add('XPTUSD', 'bg', 'XPTUSDT', 'Platinum', 'Metals'); add('XPDUSD', 'bg', 'XPDUSDT', 'Palladium', 'Metals');
add('COPPER', 'bg', 'COPPERUSDT', 'Copper', 'Metals'); add('PAXGUSDT', 'bn', 'PAXGUSDT', 'Gold token (PAXG)', 'Metals');
// Forex – live intraday
add('EURUSD', 'bg', 'EURUSDUSDT', 'Euro / US Dollar', 'Forex'); add('GBPUSD', 'bg', 'GBPUSDUSDT', 'British Pound / US Dollar', 'Forex');
add('EURUSDT', 'bn', 'EURUSDT', 'Euro / USDT (live)', 'Forex'); add('USDTTRY', 'bn', 'USDTTRY', 'USDT / Turkish Lira (live)', 'Forex');
add('USDTBRL', 'bn', 'USDTBRL', 'USDT / Brazilian Real (live)', 'Forex'); add('USDTMXN', 'bn', 'USDTMXN', 'USDT / Mexican Peso (live)', 'Forex');
add('USDTZAR', 'bn', 'USDTZAR', 'USDT / South African Rand (live)', 'Forex');
// Forex – daily ECB rates (all crosses)
['USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD','EURGBP','EURJPY','GBPJPY','AUDJPY','CADJPY','CHFJPY','EURCHF','EURAUD','EURCAD','EURNZD','GBPCHF','GBPAUD','GBPCAD','AUDNZD','AUDCAD','NZDJPY','USDCNY','USDINR','USDKRW','USDSGD','USDHKD','USDMXN','USDZAR','USDBRL','USDTRY','USDSEK','USDNOK','USDDKK','USDPLN','USDCZK','USDHUF','USDTHB','USDIDR','USDPHP','USDMYR','USDILS']
  .forEach(s => add(s, 'fx', s, `${FXC[s.slice(0, 3)]} / ${FXC[s.slice(3)]} (daily)`, 'Forex'));
// Indices, stocks (Bitget tokenised perps)
add('SP500', 'bg', 'SP500USDT', 'S&P 500', 'Indices'); add('NAS100', 'bg', 'NDX100USDT', 'Nasdaq 100', 'Indices'); add('DXY', 'bg', 'DXYUSDT', 'US Dollar Index', 'Indices');
add('TSLA', 'bg', 'TSLAUSDT', 'Tesla', 'Stocks'); add('NVDA', 'bg', 'NVDAUSDT', 'Nvidia', 'Stocks'); add('AAPL', 'bg', 'AAPLUSDT', 'Apple', 'Stocks'); add('GOOGL', 'bg', 'GOOGLUSDT', 'Alphabet (Google)', 'Stocks');
CRYPTO.forEach(p => add(p, 'bn', p, p.endsWith('BTC') ? p.slice(0, -3) + ' / Bitcoin' : p.replace(/USDT$/, '') + ' / Tether', 'Crypto'));
const CATS = ['All', 'Crypto', 'Metals', 'Forex', 'Indices', 'Stocks'];
function resolve(raw) {
  const id = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!id) return null;
  const hit = CATALOG.find(c => c.id === id); if (hit) return hit;
  if (/^[A-Z]{6}$/.test(id) && FXC[id.slice(0, 3)] && FXC[id.slice(3)] && id.slice(0, 3) !== id.slice(3))
    return { id, p: 'fx', s: id, name: `${FXC[id.slice(0, 3)]} / ${FXC[id.slice(3)]} (daily)`, cat: 'Forex' };
  if (/^[A-Z0-9]{5,15}$/.test(id)) return { id, p: 'bn', s: id, name: id, cat: 'Crypto' }; // any other Binance spot symbol
  return null;
}
const UP = '#26a69a', DOWN = '#ef5350';
const THEMES = {
  dark:  { bg: '#0e1117', text: '#aab4c3', grid: '#18202b', border: '#2a3442', cross: '#6b7789', label: '#d5dbe3' },
  light: { bg: '#ffffff', text: '#4b5a6d', grid: '#eef1f5', border: '#d5dce5', cross: '#8a97a8', label: '#1d2733' },
};
// Multi-screen mode: this page is loaded inside an <iframe> of multi.html (?embed=1&n=<layout>&pane=<i>)
const QS = new URLSearchParams(location.search);
const EMBED = QS.get('embed') === '1' && window.parent !== window;
const NS = EMBED ? `L${QS.get('n')}p${QS.get('pane')}.` : '';
const PANE_KEYS = new Set(['symbol', 'tf', 'ind', 'log']);      // settings kept separately for every screen
if (EMBED) document.documentElement.classList.add('embed');
const store = {
  get(k, d) { try { const v = localStorage.getItem('mc.' + (PANE_KEYS.has(k) ? NS : '') + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mc.' + (PANE_KEYS.has(k) ? NS : '') + k, JSON.stringify(v)); } catch {} },
};

const S = {
  symbol: 'BTCUSDT',
  steady: +store.get('steady', 0) || 0,   // 0 = every tick, otherwise show the live price at most once per this many ms
  cal: 0,                          // your own shift (broker price - our price) saved per symbol by the "Match" tool
  adj: null,                       // futures-to-spot price shift in use (gold / silver), null when not aligned
  tf: '1h',
  data: [],
  theme: store.get('theme', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'),
  ind: Object.assign({ sma20: false, ema50: true, ema200: false, bb: false, vol: true, rsi: false, macd: false, stoch: false, zz: false, scalp: false, btl: true, liq: false, ob: false, weak: false, vp: false, sig: false, mtf: true }, store.get('ind', {})),
  cfg: Object.assign({ slo: 2, shi: 98, zzd: 10, zzv: 5, zzb: 3 }, store.get('cfg', {})),
  mtf: Object.assign({ tf: '4h', trend: true, hl: true, all: false, mode: 'own' }, store.get('mtf', {})),   // higher-timeframe overlay: which timeframe, show its trend lines, show previous-candle high/low
  sgc: Object.assign({ kl: 7, ks: 3, ds: 3, lo: 12, hi: 93, ml: 7, look: 3, needMom: true, sound: true, notify: false, slLook: 5, slBuf: 0.25, slMin: 0.8, rr: 2, showN: 1, showBoxes: false }, store.get('sgc', {})),   // signal: stochastic %K length / smoothing / %D, oversold, overbought, momentum length, zone lookback
  mcfg: Object.assign({ obk: 1.5, strongK: 2.5, tol: 0.25, bins: 40, onlyStrong: false }, store.get('mcfg', {})),   // smart money: OB impulse (x ATR), strong OB (x ATR), equal-level tolerance (x ATR), profile rows, only strong OBs
  bcfg: Object.assign({ pv: 5, wk: 0.6, showWeak: true, maxLines: 3 }, store.get('bcfg', {})),   // breakout lines: pivot strength, weak-candle body (x ATR), show weak, active lines per side
  scfg: Object.assign({ ef: 20, es: 50, atr: 14, sl: 1, tp: 1.5, adx: 14, adxMin: 20, rsi: 14, cool: 6, lineBars: 15, showLast: 6, spread: 0.3, longs: true, shorts: true }, store.get('scfg', {})),   // stochastic low/high levels, zigzag deviation % (0 = auto)
  tool: 'cursor',
  drawings: [],
  selected: null,
  snap: store.get('snap', true),
  lock: false,
  log: store.get('log', false),
  color: store.get('color', '#4c8dff'),
  width: store.get('width', 2),
};

// URL hash: #SYMBOL/tf
(function readHash() {
  const m = EMBED ? [QS.get('s') || '', ''] : location.hash.slice(1).split('/');
  if (m[0] && /^[A-Za-z0-9]{3,15}$/.test(m[0])) S.symbol = m[0].toUpperCase();
  if (m[1] && TF_SEC[m[1]]) S.tf = m[1];
  else S.tf = store.get('tf', EMBED && TF_SEC[QS.get('tf')] ? QS.get('tf') : S.tf);
  if (!m[0]) S.symbol = store.get('symbol', S.symbol);
  S.m = resolve(S.symbol) || resolve('BTCUSDT'); S.symbol = S.m.id;
  if (S.m.p === 'fx' && S.tf !== '1w') S.tf = '1d';
})();

/* ======================================================================
   Chart setup
   ====================================================================== */
const wrap = $('#wrap'), chartEl = $('#chart'), canvas = $('#overlay'), ctx = canvas.getContext('2d');
const chart = createChart(chartEl, {
  autoSize: true,
  layout: { fontFamily: 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif', fontSize: 12, attributionLogo: true, panes: { separatorColor: '#2a3442' } },
  crosshair: { mode: CrosshairMode.Normal },
  rightPriceScale: { scaleMargins: { top: 0.1, bottom: 0.18 } },
  timeScale: { rightOffset: 8, timeVisible: true, secondsVisible: false, minBarSpacing: 1.5, tickMarkFormatter: tickFmt },
  localization: { timeFormatter: t => new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) },
  handleScale: { axisPressedMouseMove: true },
});
const ts = chart.timeScale();
const candle = chart.addSeries(CandlestickSeries, {
  upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN,
});
let IS = {}; // indicator series
const markers = LW.createSeriesMarkers(candle, []);

// Star markers (the built-in marker shapes have no star), drawn by a small series primitive.
// items: { time, price, dy (px offset), color }
class StarPrimitive {
  constructor() { this.items = []; this.chart = null; this.series = null; this.req = null; }
  attached(p) { this.chart = p.chart; this.series = p.series; this.req = p.requestUpdate; }
  detached() { this.chart = this.series = this.req = null; }
  setItems(items) { this.items = items; if (this.req) this.req(); }
  updateAllViews() {}
  paneViews() { return [{ zOrder: () => 'top', renderer: () => ({ draw: t => this.draw(t) }) }]; }
  draw(target) {
    if (!this.chart || !this.items.length) return;
    const ts2 = this.chart.timeScale();
    target.useBitmapCoordinateSpace(({ context: c, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
      for (const it of this.items) {
        const x = ts2.timeToCoordinate(it.time), y = this.series.priceToCoordinate(it.price);
        if (x == null || y == null) continue;
        const cx = x * hr, cy = (y + it.dy) * vr, r = 8 * hr;
        if (cx < -r || cx > bitmapSize.width + r) continue;
        c.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
        c.closePath(); c.fillStyle = it.color; c.fill();
        c.lineWidth = 1.2 * hr; c.strokeStyle = 'rgba(0,0,0,.65)'; c.stroke();
      }
    });
  }
}
const GSTAR = '#00e676', RSTAR = '#ff1744', GREEN_ZZ = '#00c853', RED_ZZ = '#ff1744';
const starsMain = new StarPrimitive(); candle.attachPrimitive(starsMain);

function tickFmt(t, type) {
  const d = new Date(t * 1000);
  switch (type) {
    case 0: return String(d.getFullYear());
    case 1: return d.toLocaleString([], { month: 'short' });
    case 2: return String(d.getDate());
    default: return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  }
}

function applyTheme() {
  const t = THEMES[S.theme];
  document.documentElement.dataset.theme = S.theme;
  chart.applyOptions({
    layout: { background: { type: 'solid', color: t.bg }, textColor: t.text, panes: { separatorColor: t.border } },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    crosshair: { vertLine: { color: t.cross, labelBackgroundColor: t.cross }, horzLine: { color: t.cross, labelBackgroundColor: t.cross } },
    rightPriceScale: { borderColor: t.border },
    timeScale: { borderColor: t.border },
  });
  document.querySelector('meta[name=theme-color]').content = t.bg;
  dirty = true;
}

/* ======================================================================
   Math helpers / indicators
   ====================================================================== */
const sma = (v, n) => { const o = Array(v.length).fill(null); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
function ema(v, n) {
  const o = Array(v.length).fill(null); let f = v.findIndex(x => x != null); if (f < 0 || v.length - f < n) return o;
  const k = 2 / (n + 1); let s = 0; for (let i = f; i < f + n; i++) s += v[i]; let e = s / n; o[f + n - 1] = e;
  for (let i = f + n; i < v.length; i++) { e = v[i] * k + e * (1 - k); o[i] = e; }
  return o;
}
function smaN(v, n) { const f = v.findIndex(x => x != null), o = Array(v.length).fill(null); if (f < 0) return o; sma(v.slice(f), n).forEach((x, i) => { o[f + i] = x; }); return o; }
function stoch(d, n = 14, ks = 3, ds = 3) {
  const raw = d.map((b, i) => {
    if (i < n - 1) return null; let hh = -Infinity, ll = Infinity;
    for (let j = i - n + 1; j <= i; j++) { if (d[j].high > hh) hh = d[j].high; if (d[j].low < ll) ll = d[j].low; }
    return hh === ll ? 50 : (b.close - ll) / (hh - ll) * 100;
  });
  const k = smaN(raw, ks); return { k, d: smaN(k, ds) };
}
// ZigZag (classic Depth / Deviation / Backstep algorithm). Deviation is in price points (smallest price step), like the standard ZigZag.
function zigzag(d, depth, dev, back, point) {
  const n = d.length, hi = Array(n).fill(0), lo = Array(n).fill(0), out = Array(n).fill(0);
  if (n < depth + 2) return [];
  let lastLow = 0, lastHigh = 0;
  for (let i = depth - 1; i < n; i++) {
    let v = Infinity; for (let j = i - depth + 1; j <= i; j++) if (d[j].low < v) v = d[j].low;
    if (v === lastLow) v = 0;
    else {
      lastLow = v;
      if (d[i].low - v > dev * point) v = 0;
      else for (let k = 1; k <= back; k++) { const q = i - k; if (q >= 0 && lo[q] !== 0 && lo[q] > v) lo[q] = 0; }
    }
    lo[i] = d[i].low === v ? v : 0;
    v = -Infinity; for (let j = i - depth + 1; j <= i; j++) if (d[j].high > v) v = d[j].high;
    if (v === lastHigh) v = 0;
    else {
      lastHigh = v;
      if (v - d[i].high > dev * point) v = 0;
      else for (let k = 1; k <= back; k++) { const q = i - k; if (q >= 0 && hi[q] !== 0 && hi[q] < v) hi[q] = 0; }
    }
    hi[i] = d[i].high === v ? v : 0;
  }
  let what = 0, lH = -1, lL = -1, lHp = -1, lLp = -1;
  for (let i = depth - 1; i < n; i++) {
    if (what === 0) {
      if (lL === -1 && lH === -1) {
        if (hi[i] !== 0) { lH = d[i].high; lHp = i; what = -1; out[i] = lH; }
        if (lo[i] !== 0) { lL = d[i].low; lLp = i; what = 1; out[i] = lL; }
      }
    } else if (what === 1) {                                   // looking for the next peak
      if (lo[i] !== 0 && lo[i] < lL && hi[i] === 0) { out[lLp] = 0; lLp = i; lL = lo[i]; out[i] = lL; }
      if (hi[i] !== 0 && lo[i] === 0) { lH = hi[i]; lHp = i; out[i] = lH; what = -1; }
    } else {                                                   // looking for the next trough
      if (hi[i] !== 0 && hi[i] > lH && lo[i] === 0) { out[lHp] = 0; lHp = i; lH = hi[i]; out[i] = lH; }
      if (lo[i] !== 0 && hi[i] === 0) { lL = lo[i]; lLp = i; out[i] = lL; what = 1; }
    }
  }
  const piv = []; for (let i = 0; i < n; i++) if (out[i] !== 0) piv.push({ i, p: out[i] });
  return piv;
}
// Automatic trend lines: resistance -> resistance (through two swing highs) and support -> support (two swing lows),
// extended to the current price. A candle CLOSING through a line is a breakout (up = green, down = red).
function computeTrend(d, pv) {
  const n = d.length, end = S.m.p === 'fx' ? n : n - 1, cl = d.map(b => b.close);
  const H = [], Lw = [], all = [], marks = [];
  let curH = null, curL = null;
  const valAt = (ln, j) => ln.p1 + (ln.p2 - ln.p1) / (ln.i2 - ln.i1) * (j - ln.i1);
  const valid = (kind, a, b2, now) => {
    const ln = { p1: a.p, p2: b2.p, i1: a.i, i2: b2.i };
    for (let j = a.i; j <= now; j++) { const v = valAt(ln, j); if (kind === 'res' ? cl[j] > v : cl[j] < v) return null; }
    return ln;
  };
  for (let i = 1; i < end; i++) {
    const p = i - pv;
    if (p >= pv) {
      let isH = true, isL = true;
      for (let j = 1; j <= pv; j++) {
        if (d[p].high <= d[p - j].high || d[p].high < d[p + j].high) isH = false;
        if (d[p].low >= d[p - j].low || d[p].low > d[p + j].low) isL = false;
      }
      for (const [is, arr, kind, price] of [[isH, H, 'res', d[p].high], [isL, Lw, 'sup', d[p].low]]) {
        if (!is) continue;
        const np = { i: p, p: price }; let line = null;
        for (let m = arr.length - 1; m >= Math.max(0, arr.length - 3) && !line; m--) {   // nearest earlier swing that gives a clean line
          const ok = valid(kind, arr[m], np, i);
          if (ok) line = { kind, i1: ok.i1, p1: ok.p1, i2: ok.i2, p2: ok.p2, start: i, endI: null, dir: 0 };
        }
        arr.push(np);
        if (line) { const prev = kind === 'res' ? curH : curL; if (prev && prev.endI == null) prev.endI = -1; all.push(line); if (kind === 'res') curH = line; else curL = line; }
      }
    }
    for (const ln of [curH, curL]) {
      if (!ln || ln.endI != null) continue;
      const v = valAt(ln, i);
      if (ln.kind === 'res' && cl[i] > v) { ln.endI = i; ln.dir = 1; marks.push({ i, dir: 1, kind: 'res' }); }
      else if (ln.kind === 'sup' && cl[i] < v) { ln.endI = i; ln.dir = -1; marks.push({ i, dir: -1, kind: 'sup' }); }
    }
  }
  const lines = [curH, curL].filter(l => l && l.endI == null).concat(all.filter(l => l.dir !== 0).slice(-4));
  const markers = marks.slice(-10).map(m => ({ time: d[m.i].time, position: m.dir > 0 ? 'belowBar' : 'aboveBar', color: m.dir > 0 ? UP : DOWN, shape: m.dir > 0 ? 'arrowUp' : 'arrowDown', text: 'TL' }));
  return { lines, markers, last: marks[marks.length - 1] || null, end };
}
function rma(v, n) {
  const o = Array(v.length).fill(null), f = v.findIndex(x => x != null);
  if (f < 0 || v.length - f < n) return o;
  let s = 0; for (let i = f; i < f + n; i++) s += v[i];
  let r = s / n; o[f + n - 1] = r;
  for (let i = f + n; i < v.length; i++) { r = (r * (n - 1) + v[i]) / n; o[i] = r; }
  return o;
}
function adxCalc(d, n) {   // ta.dmi(n, n) -> ADX
  const tr = [null], pdm = [null], mdm = [null];
  for (let i = 1; i < d.length; i++) {
    const up = d[i].high - d[i - 1].high, dn = d[i - 1].low - d[i].low;
    pdm.push(up > dn && up > 0 ? up : 0); mdm.push(dn > up && dn > 0 ? dn : 0);
    tr.push(Math.max(d[i].high - d[i].low, Math.abs(d[i].high - d[i - 1].close), Math.abs(d[i].low - d[i - 1].close)));
  }
  const T = rma(tr, n), P = rma(pdm, n), M = rma(mdm, n);
  const dx = T.map((t, i) => { if (t == null || !t) return null; const p = 100 * P[i] / t, m = 100 * M[i] / t; return p + m === 0 ? 0 : Math.abs(p - m) / (p + m) * 100; });
  return rma(dx, n);
}
// "Gold 5m Scalp Signals": pullback-to-EMA entries in the trend direction, ATR based TP/SL, running win/loss stats
function computeScalp(d, c) {
  const n = d.length, cl = d.map(b => b.close);
  const eF = ema(cl, c.ef), eS = ema(cl, c.es), A = atr(d, c.atr), R = rsi(cl, c.rsi), X = adxCalc(d, c.adx);
  const end = S.m.p === 'fx' ? n : n - 1;           // ignore the candle that is still forming
  const trades = [], st = Array(12).fill(0), hrs = i => new Date(d[i].time * 1000).getUTCHours();
  let cur = null, last = -1e9, wins = 0, losses = 0, sumWin = 0, sumLoss = 0;
  for (let i = 1; i < end; i++) {
    const b = d[i];
    if (cur) {                                        // resolve the open trade first (stop is checked before target)
      let hit = null;
      if (cur.dir === 1) { if (b.low <= cur.sl) hit = 'loss'; else if (b.high >= cur.tp) hit = 'win'; }
      else { if (b.high >= cur.sl) hit = 'loss'; else if (b.low <= cur.tp) hit = 'win'; }
      if (hit) {
        const h = hrs(i), si = h < 7 ? 0 : h < 13 ? 1 : h < 21 ? 2 : 3;
        cur.res = hit; cur.ri = i;
        if (hit === 'win') { wins++; st[cur.dir === 1 ? 0 : 2]++; st[4 + si]++; sumWin += Math.abs(cur.tp - cur.entry) - c.spread; }
        else { losses++; st[cur.dir === 1 ? 1 : 3]++; st[8 + si]++; sumLoss += Math.abs(cur.sl - cur.entry) + c.spread; }
        cur = null;
      }
    }
    if (cur || eF[i] == null || eS[i] == null || eF[i - 1] == null || A[i] == null || R[i] == null || X[i] == null) continue;
    if (i - last < c.cool) continue;
    const up = eF[i] > eS[i] && b.close > eS[i] && c.longs, dn = eF[i] < eS[i] && b.close < eS[i] && c.shorts, strong = X[i] > c.adxMin;
    const pullL = d[i - 1].low <= eF[i - 1] && b.close > eF[i] && b.close > b.open;
    const pullS = d[i - 1].high >= eF[i - 1] && b.close < eF[i] && b.close < b.open;
    const longRaw = up && strong && pullL && R[i] > 50 && R[i] < 70, shortRaw = dn && strong && pullS && R[i] < 50 && R[i] > 30;
    if (!longRaw && !shortRaw) continue;
    const dir = longRaw ? 1 : -1;
    cur = { i, dir, entry: b.close, sl: b.close - dir * c.sl * A[i], tp: b.close + dir * c.tp * A[i], res: null, ri: null };
    trades.push(cur); last = i;
  }
  // what to draw: only the most recent N signals
  const shown = trades.slice(-c.showLast), markers = [], lines = [];
  for (const t of shown) {
    const long = t.dir === 1, t1 = d[t.i].time, t2 = l2t(t.i + c.lineBars);
    markers.push({ time: t1, position: long ? 'belowBar' : 'aboveBar', color: long ? UP : DOWN, shape: long ? 'arrowUp' : 'arrowDown', text: (long ? 'BUY ' : 'SELL ') + fmtP(t.entry) });
    lines.push({ t1, t2, p: t.entry, col: '#9aa5b4', dash: true }, { t1, t2, p: t.tp, col: UP, text: 'TP ' + fmtP(t.tp), tag: UP }, { t1, t2, p: t.sl, col: DOWN, text: 'SL ' + fmtP(t.sl), tag: DOWN });
    if (t.res) markers.push({ time: d[t.ri].time, position: long ? 'aboveBar' : 'belowBar', color: t.res === 'win' ? '#7CFC00' : '#b03030', shape: 'circle', text: t.res === 'win' ? 'WIN ✓' : 'LOSS ✗' });
  }
  const total = wins + losses;
  return { eF, eS, trades, markers, lines, st, wins, losses, sumWin, sumLoss, total,
    wr: total ? 100 * wins / total : null, avgWin: wins ? sumWin / wins : null, avgLoss: losses ? sumLoss / losses : null,
    expect: total ? (sumWin - sumLoss) / total : null, pf: sumLoss > 0 ? sumWin / sumLoss : null };
}
/* ======================================================================
   Smart-money tools: liquidity, order blocks, weak buyer / seller, volume profile
   ====================================================================== */
function swingAt(d, p, pv) {                          // confirmed swing high / low at bar p (needs pv bars on each side)
  if (p < pv || p + pv >= d.length) return { H: false, L: false };
  let H = true, L = true;
  for (let j = 1; j <= pv; j++) {
    if (d[p].high <= d[p - j].high || d[p].high < d[p + j].high) H = false;
    if (d[p].low >= d[p - j].low || d[p].low > d[p + j].low) L = false;
  }
  return { H, L };
}
// Liquidity: equal highs / equal lows (two or more swings at nearly the same price = resting stop orders).
// A wick through the pool that closes back inside is a liquidity sweep (stop hunt).
function computeLiquidity(d, pv, tolK) {
  const n = d.length, end = S.m.p === 'fx' ? n : n - 1, A = atr(d, 14), alive = [], marks = [];
  for (let i = 1; i < end; i++) {
    const p = i - pv, sw = swingAt(d, p, pv);
    if (A[i] != null) for (const t of ['H', 'L']) {
      if (!sw[t]) continue;
      const price = t === 'H' ? d[p].high : d[p].low, tol = tolK * A[i];
      const hit = alive.find(c => c.t === t && Math.abs(c.p - price) <= tol);
      if (hit) { hit.n++; hit.p = t === 'H' ? Math.max(hit.p, price) : Math.min(hit.p, price); }
      else alive.push({ t, p: price, i1: p, n: 1 });
    }
    for (let k = alive.length - 1; k >= 0; k--) {
      const c = alive[k], over = c.t === 'H' ? d[i].high > c.p : d[i].low < c.p;
      if (!over) continue;
      const back = c.t === 'H' ? d[i].close < c.p : d[i].close > c.p;
      if (c.n >= 2 && back) marks.push({ i, t: c.t, p: c.p });
      alive.splice(k, 1);
    }
  }
  const pools = alive.filter(c => c.n >= 2), hi = pools.filter(c => c.t === 'H').slice(-4), lo = pools.filter(c => c.t === 'L').slice(-4);
  const markers = marks.slice(-8).map(m => ({ time: d[m.i].time, position: m.t === 'H' ? 'aboveBar' : 'belowBar', color: m.t === 'H' ? DOWN : UP, shape: m.t === 'H' ? 'arrowDown' : 'arrowUp', text: m.t === 'H' ? 'Sweep ↑' : 'Sweep ↓' }));
  return { pools: hi.concat(lo), markers, sweeps: marks };
}
// Order blocks: the last opposite candle before an impulsive move that breaks the latest swing high / low.
// "Strong" = big displacement (>= strongK x ATR) or heavy volume. Stays on the chart until price closes through it.
function computeOB(d, c, pv) {
  const n = d.length, end = S.m.p === 'fx' ? n : n - 1, A = atr(d, 14), V = sma(d.map(b => b.volume), 20), obs = [], used = new Set();
  let lastSH = null, lastSL = null;
  for (let m = 1; m < end; m++) {
    const sw = swingAt(d, m - pv, pv); if (sw.H) lastSH = d[m - pv].high; if (sw.L) lastSL = d[m - pv].low;
    if (A[m] == null) continue;
    const b = d[m], body = Math.abs(b.close - b.open); if (body < c.obk * A[m]) continue;
    const strong = body >= c.strongK * A[m] || (V[m] > 0 && b.volume >= 1.5 * V[m]);
    const bull = b.close > b.open && lastSH != null && b.close > lastSH, bear = b.close < b.open && lastSL != null && b.close < lastSL;
    if (!bull && !bear) continue;
    for (let j = m - 1; j >= Math.max(0, m - 6); j--) {
      if (bull ? d[j].close < d[j].open : d[j].close > d[j].open) {
        if (!used.has(j)) { used.add(j); obs.push({ type: bull ? 'bull' : 'bear', j, m, lo: d[j].low, hi: d[j].high, strong, mit: null }); }
        break;
      }
    }
  }
  for (const o of obs) for (let k = o.m + 1; k < end; k++) if (o.type === 'bull' ? d[k].close < o.lo : d[k].close > o.hi) { o.mit = k; break; }
  let list = obs.filter(o => o.mit == null); if (c.onlyStrong) list = list.filter(o => o.strong);
  const pick = t => list.filter(o => o.type === t).slice(-3);
  return { list: pick('bull').concat(pick('bear')), all: obs };
}
// Weak buyer / weak seller at swing points: rejection wick (>= 55% of the candle) or a new extreme on low volume (< 0.8 x average).
// Tagged "@line" when it happens on an automatic trend line.
function computeWeak(d, pv) {
  const n = d.length, end = S.m.p === 'fx' ? n : n - 1, A = atr(d, 14), V = sma(d.map(b => b.volume), 20), out = [];
  const tl = computeTrend(d, pv), onLine = (p, price) => {
    for (const ln of tl.lines) {
      const last = ln.endI == null ? n + 50 : ln.endI; if (p < ln.i1 || p > last) continue;
      const v = ln.p1 + (ln.p2 - ln.p1) / (ln.i2 - ln.i1) * (p - ln.i1); if (A[p] != null && Math.abs(v - price) <= 0.6 * A[p]) return true;
    }
    return false;
  };
  let prevH = null, prevL = null;
  for (let i = 1; i < end; i++) {
    const p = i - pv, sw = swingAt(d, p, pv); if (!sw.H && !sw.L) continue;
    const b = d[p], rng = b.high - b.low || 1e-9, lowVol = V[p] > 0 && b.volume < 0.8 * V[p];
    if (sw.H) {
      const wick = (b.high - Math.max(b.open, b.close)) / rng >= 0.55, hh = prevH != null && b.high > prevH;
      if (wick || (hh && lowVol)) out.push({ i: p, kind: 'buyer', line: onLine(p, b.high) });
      prevH = b.high;
    }
    if (sw.L) {
      const wick = (Math.min(b.open, b.close) - b.low) / rng >= 0.55, ll = prevL != null && b.low < prevL;
      if (wick || (ll && lowVol)) out.push({ i: p, kind: 'seller', line: onLine(p, b.low) });
      prevL = b.low;
    }
  }
  const markers = out.slice(-12).map(w => w.kind === 'buyer'
    ? { time: d[w.i].time, position: 'aboveBar', color: '#ff5252', shape: 'circle', text: 'Weak buyer' + (w.line ? ' @line' : '') }
    : { time: d[w.i].time, position: 'belowBar', color: '#69f0ae', shape: 'circle', text: 'Weak seller' + (w.line ? ' @line' : '') });
  return { markers, list: out };
}
// Volume profile over bars [from..to]: volume spread across the price levels each candle covers. POC = busiest price,
// value area = the levels holding `va`% of the volume. With no volume data (forex) it counts time at price instead.
function computeVP(d, from, to, bins, va) {
  let lo = Infinity, hi = -Infinity, haveVol = false;
  for (let i = from; i <= to; i++) { if (d[i].low < lo) lo = d[i].low; if (d[i].high > hi) hi = d[i].high; if (d[i].volume > 0) haveVol = true; }
  if (!(hi > lo)) return null;
  const step = (hi - lo) / bins, v = Array(bins).fill(0);
  for (let i = from; i <= to; i++) {
    const b = d[i], w = haveVol ? b.volume : 1, a = Math.max(0, Math.floor((b.low - lo) / step)), z = Math.min(bins - 1, Math.floor((b.high - lo) / step));
    for (let k = a; k <= z; k++) v[k] += w / (z - a + 1);
  }
  let poc = 0, total = 0; v.forEach((x, k) => { total += x; if (x > v[poc]) poc = k; });
  let a = poc, z = poc, acc = v[poc];
  while (acc < total * va / 100 && (a > 0 || z < bins - 1)) {
    const up = z < bins - 1 ? v[z + 1] : -1, dn = a > 0 ? v[a - 1] : -1;
    if (up >= dn) { z++; acc += v[z]; } else { a--; acc += v[a]; }
  }
  return { lo, hi, step, v, poc, vah: lo + (z + 1) * step, val: lo + a * step, pocP: lo + (poc + 0.5) * step, a, z, max: v[poc], haveVol };
}

// ---- drawing ----
function drawSigBoxes() {
  const g = S.sg; if (!g || !IS.sig || !S.sgc.showBoxes) return; const d = S.data;
  ctx.save();
  for (const t of g.trades.slice(-S.sgc.showN)) {
    const x1 = t2x(d[t.i].time), tEnd = Math.max(t.ri != null ? d[t.ri].time : d[d.length - 1].time + 6 * iv(), d[t.i].time + 12 * iv()), x2 = t2x(tEnd);   // at least 12 bars wide so the labels are readable
    const yE = p2y(t.entry), yS = p2y(t.sl), yT = p2y(t.tp); if (x1 == null || x2 == null || yE == null || yS == null || yT == null) continue;
    if (x2 < 0 || x1 > cw) continue;
    const buy = t.dir > 0, w = Math.max(6, x2 - x1), lx = Math.max(x1, 0) + 5;
    ctx.fillStyle = 'rgba(239,83,80,.20)'; ctx.fillRect(x1, Math.min(yE, yS), w, Math.abs(yS - yE));
    ctx.fillStyle = 'rgba(38,166,154,.20)'; ctx.fillRect(x1, Math.min(yE, yT), w, Math.abs(yT - yE));
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(239,83,80,.75)'; ctx.setLineDash([]); ctx.strokeRect(x1, Math.min(yE, yS), w, Math.abs(yS - yE));
    ctx.strokeStyle = 'rgba(38,166,154,.75)'; ctx.strokeRect(x1, Math.min(yE, yT), w, Math.abs(yT - yE));
    ctx.strokeStyle = 'rgba(200,205,215,.8)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x1, yE); ctx.lineTo(x1 + w, yE); ctx.stroke(); ctx.setLineDash([]);
    const slPct = t.risk / t.entry * 100, tpPct = S.sgc.rr * slPct;
    tag(`SL ${fmtP(t.sl)}  (−${slPct.toFixed(2)}%)`, lx, yS + (buy ? 11 : -11), '#c62828');
    tag(`TP ${fmtP(t.tp)}  (+${tpPct.toFixed(2)}%)`, lx, yT + (buy ? -11 : 11), '#00897b');
    tag(`${buy ? 'BUY' : 'SELL'} ${fmtP(t.entry)} · R:R ${S.sgc.rr}`, lx, yE, buy ? '#2e7d32' : '#b71c1c');
    if (t.res) tag(t.res === 'win' ? 'TP hit ✓' : 'SL hit ✗', x1 + w - 4, t.res === 'win' ? yT : yS, t.res === 'win' ? '#00897b' : '#c62828', 'right');
  }
  ctx.restore();
}
function drawVP() {
  if (!S.ind.vp || !S.data.length) return;
  const r = ts.getVisibleLogicalRange(); if (!r) return;
  const n = S.data.length, from = Math.max(0, Math.floor(r.from)), to = Math.min(n - 1, Math.ceil(r.to)); if (to - from < 4) return;
  const key = [from, to, n, S.mcfg.bins, S.data[to].volume].join('|');
  if (S.vpKey !== key) { S.vp = computeVP(S.data, from, to, S.mcfg.bins, 70); S.vpKey = key; }
  const vp = S.vp; if (!vp) return;
  const maxW = Math.max(60, cw * 0.22);
  ctx.save();
  vp.v.forEach((x, k) => {
    const yTop = p2y(vp.lo + (k + 1) * vp.step), yBot = p2y(vp.lo + k * vp.step); if (yTop == null || yBot == null) return;
    const w = x / vp.max * maxW, inVA = k >= vp.a && k <= vp.z;
    ctx.fillStyle = k === vp.poc ? 'rgba(255,152,0,.65)' : inVA ? 'rgba(91,155,213,.40)' : 'rgba(150,160,175,.24)';
    ctx.fillRect(cw - w, yTop + 0.5, w, Math.max(1, yBot - yTop - 1));
  });
  const line = (p, col, lbl, dash) => {
    const y = p2y(p); if (y == null) return;
    ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(cw - maxW - 6, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.setLineDash([]);
    tag(`${lbl} ${fmtP(p)}`, cw - maxW - 8, y, col, 'right');
  };
  line(vp.pocP, '#ff9800', 'POC', []); line(vp.vah, '#5b9bd5', 'VAH', [4, 3]); line(vp.val, '#5b9bd5', 'VAL', [4, 3]);
  ctx.restore();
}
function drawOB() {
  const O = S.ob; if (!O || !S.ind.ob) return; const d = S.data;
  ctx.save();
  for (const o of O.list) {
    if (!d[o.j]) continue;
    const x1 = Math.max(0, t2x(d[o.j].time) ?? 0), y1 = p2y(o.hi), y2 = p2y(o.lo); if (y1 == null || y2 == null) continue;
    const bull = o.type === 'bull', rgb = bull ? '38,166,154' : '239,83,80';
    ctx.fillStyle = `rgba(${rgb},${o.strong ? 0.24 : 0.11})`; ctx.fillRect(x1, y1, cw - x1, y2 - y1);
    ctx.strokeStyle = `rgba(${rgb},${o.strong ? 1 : 0.5})`; ctx.lineWidth = o.strong ? 2 : 1; ctx.strokeRect(x1, y1, cw - x1, y2 - y1);
    ctx.fillStyle = `rgba(${rgb},1)`; ctx.font = (o.strong ? '700 ' : '') + '11px system-ui,sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText((o.strong ? '★ Strong ' : '') + (bull ? 'Bull OB' : 'Bear OB'), x1 + 4, Math.min(y1, y2) + 3);
  }
  ctx.restore();
}
function drawLiq() {
  const L = S.liq; if (!L || !S.ind.liq) return; const d = S.data;
  ctx.save(); ctx.lineWidth = 1.4; ctx.setLineDash([2, 4]);
  for (const c of L.pools) {
    if (!d[c.i1]) continue;
    const x1 = t2x(d[c.i1].time), y = p2y(c.p); if (x1 == null || y == null) continue;
    ctx.strokeStyle = '#b388ff'; ctx.beginPath(); ctx.moveTo(Math.max(0, x1), y); ctx.lineTo(cw, y); ctx.stroke();
    ctx.setLineDash([]); tag(`${c.t === 'H' ? 'EQH' : 'EQL'} liquidity ×${c.n}`, Math.max(4, x1), y + (c.t === 'H' ? -11 : 11), '#7e57c2'); ctx.setLineDash([2, 4]);
  }
  ctx.restore();
}

// Buy / sell signals: Stochastic (kl, ks, ds) leaving its extreme zone + Momentum (ml) turning the same way.
// BUY: %K was <= lo within the last `look` candles, %K crosses up through %D, momentum is rising.  SELL: mirror image at >= hi.
// Only closed candles are used, so a signal never repaints.
function computeSig(d, c) {
  const n = d.length, end = S.m.p === 'fx' ? n : n - 1;
  const raw = d.map((b, i) => {
    if (i < c.kl - 1) return null; let hh = -Infinity, ll = Infinity;
    for (let j = i - c.kl + 1; j <= i; j++) { if (d[j].high > hh) hh = d[j].high; if (d[j].low < ll) ll = d[j].low; }
    return hh === ll ? 50 : (b.close - ll) / (hh - ll) * 100;
  });
  const K = smaN(raw, c.ks), D = smaN(K, c.ds), M = d.map((b, i) => i >= c.ml ? b.close - d[i - c.ml].close : null), sigs = [];
  for (let i = 1; i < end; i++) {
    if (K[i] == null || D[i] == null || K[i - 1] == null || D[i - 1] == null || M[i] == null || M[i - 1] == null) continue;
    let zLo = false, zHi = false;
    for (let j = Math.max(0, i - c.look + 1); j <= i; j++) if (K[j] != null) { if (K[j] <= c.lo) zLo = true; if (K[j] >= c.hi) zHi = true; }
    const up = K[i - 1] <= D[i - 1] && K[i] > D[i], dn = K[i - 1] >= D[i - 1] && K[i] < D[i];
    if (zLo && up && (!c.needMom || M[i] > M[i - 1])) sigs.push({ i, dir: 1 });
    else if (zHi && dn && (!c.needMom || M[i] < M[i - 1])) sigs.push({ i, dir: -1 });
  }
  const markers = sigs.slice(-25).map(x => ({ time: d[x.i].time, position: x.dir > 0 ? 'belowBar' : 'aboveBar', color: x.dir > 0 ? '#00e676' : '#ff1744', shape: x.dir > 0 ? 'arrowUp' : 'arrowDown', text: x.dir > 0 ? 'BUY' : 'SELL' }));
  // stop-loss beyond the last `slLook` candles' extreme (+ buffer x ATR); take-profit at R:R x the risk. Stop is checked before target.
  const A = atr(d, 14), trades = sigs.map(x => {
    const b = d[x.i], buy = x.dir > 0, a = A[x.i] != null ? A[x.i] : b.high - b.low;
    let ext = buy ? Infinity : -Infinity;
    for (let j = Math.max(0, x.i - c.slLook + 1); j <= x.i; j++) ext = buy ? Math.min(ext, d[j].low) : Math.max(ext, d[j].high);
    const sl = buy ? ext - c.slBuf * a : ext + c.slBuf * a, risk = Math.max(Math.abs(b.close - sl), c.slMin * a), slP = b.close - x.dir * risk, tp = b.close + x.dir * c.rr * risk;
    let res = null, ri = null;
    for (let j = x.i + 1; j < end && !res; j++) {
      const lo = d[j].low, hi = d[j].high;
      if (buy) { if (lo <= slP) { res = 'loss'; ri = j; } else if (hi >= tp) { res = 'win'; ri = j; } }
      else { if (hi >= slP) { res = 'loss'; ri = j; } else if (lo <= tp) { res = 'win'; ri = j; } }
    }
    return Object.assign({}, x, { entry: b.close, sl: slP, tp, risk, res, ri });
  });
  return { K, D, M, sigs, trades, wins: trades.filter(t => t.res === 'win').length, losses: trades.filter(t => t.res === 'loss').length, markers, end };
}
/* ======================================================================
   Higher-timeframe overlay (default 4H): its trend lines and each candle's previous high / low, shown on every lower timeframe
   ====================================================================== */
const MTF = { data: null, key: '', trend: null, loading: false, warned: false };
const mtfKey = () => S.symbol + '|' + S.mtf.tf;
const mtfActive = () => S.ind.mtf && TF_SEC[S.mtf.tf] > TF_SEC[S.tf];
async function loadMtf(force) {
  if (!S.ind.mtf) return;
  const tf = S.mtf.tf;
  if (TF_SEC[tf] <= TF_SEC[S.tf]) { dirty = true; return; }                     // nothing to add on the same / higher timeframe
  if (!PROV[S.m.p].tfs.includes(tf)) { MTF.data = MTF.trend = null; dirty = true; if (!MTF.warned) { MTF.warned = true; toast(`${tf.toUpperCase()} candles are not available for ${S.symbol}`); } return; }
  const key = mtfKey(), last = MTF.data && MTF.data.length ? MTF.data[MTF.data.length - 1].time : 0;
  const stale = !MTF.data || MTF.key !== key || Date.now() / 1000 >= last + TF_SEC[tf];   // a new higher-timeframe candle has started
  if ((!force && !stale) || MTF.loading) return;
  MTF.loading = true;
  try {
    const mm = Object.assign({}, S.m); delete mm.src;                          // do not disturb the main chart's data source
    const data = await PROV[S.m.p].klines(mm, tf, 0, 500);
    if (key !== mtfKey()) return;
    if ((S.adj != null && S.m.ref) || S.cal) adjustBars(data, (S.m.ref && S.adj != null ? S.adj : 0) - S.cal);
    MTF.data = data; MTF.key = key; MTF.trend = computeTrend(data, S.bcfg.pv); dirty = true;
  } catch { /* try again on the next tick */ } finally { MTF.loading = false; }
}
setInterval(() => loadMtf(false), 30000);
// The high / low of the previous (last closed) higher-timeframe candle, drawn only across that candle's own time window.
function drawOwnWindows(H, sec, lab) {
  const r = ts.getVisibleLogicalRange(); if (!r || H.length < 2) return;
  const t0 = l2t(Math.max(0, r.from)), t1 = l2t(r.to), lastClosed = Date.now() / 1000 >= H[H.length - 1].time + sec ? H.length - 1 : H.length - 2;
  ctx.save(); ctx.lineWidth = 1.8; ctx.lineCap = 'butt'; ctx.setLineDash([8, 6]); ctx.strokeStyle = '#ffd600';
  for (let k = S.mtf.all ? 1 : lastClosed; k <= lastClosed; k++) {
    const b = H[k]; if (b.time + sec < t0 || b.time > t1) continue;
    const x1 = t2x(b.time), x2 = t2x(b.time + sec), yH = p2y(b.high), yL = p2y(b.low); if (x1 == null || x2 == null || yH == null || yL == null) continue;
    for (const y of [yH, yL]) { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); }
    if (k === lastClosed) { ctx.setLineDash([]); const lx = Math.max(x1, 4) + 2; tag(`${lab} high ${fmtP(b.high)}`, lx, yH - 11, '#a88a00'); tag(`${lab} low ${fmtP(b.low)}`, lx, yL + 11, '#a88a00'); ctx.setLineDash([8, 6]); }
  }
  ctx.restore();
}
function drawMtf() {
  if (!mtfActive() || !MTF.data || MTF.key !== mtfKey()) return;
  const H = MTF.data, sec = TF_SEC[S.mtf.tf], lab = S.mtf.tf.toUpperCase();
  if (S.mtf.hl && S.mtf.mode === 'own') drawOwnWindows(H, sec, lab);
  else if (S.mtf.hl) {
    const r = ts.getVisibleLogicalRange();
    if (r) {
      const t0 = l2t(Math.max(0, r.from)), t1 = l2t(r.to);
      ctx.save(); ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      let px = null;
      for (let k = 1; k < H.length; k++) {
        const b = H[k], isLast = k === H.length - 1;
        if (!S.mtf.all && !isLast) continue;                // default: only the previous candle's high / low, applied to the current candle
        if (b.time + sec < t0 || b.time > t1) { px = null; continue; }
        const x1 = t2x(b.time), x2 = isLast && S.mtf.mode === 'extend' ? cw : t2x(b.time + sec),   // default: only within the candle's own time window
               yH = p2y(H[k - 1].high), yL = p2y(H[k - 1].low);
        if (x1 == null || x2 == null || yH == null || yL == null) { px = null; continue; }
        if (px) { ctx.strokeStyle = 'rgba(160,170,185,.35)'; ctx.lineWidth = 1; for (const [a, c] of [[px.yH, yH], [px.yL, yL]]) { ctx.beginPath(); ctx.moveTo(x1, a); ctx.lineTo(x1, c); ctx.stroke(); } ctx.lineWidth = 1.7; }
        if (isLast && S.mtf.mode !== 'extend') {                            // faint box = the candle's own time window, between the previous high and low
          ctx.fillStyle = 'rgba(160,170,185,.07)'; ctx.fillRect(x1, Math.min(yH, yL), x2 - x1, Math.abs(yL - yH));
          ctx.strokeStyle = 'rgba(160,170,185,.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
          for (const x of [x1, x2]) { ctx.beginPath(); ctx.moveTo(x, yH); ctx.lineTo(x, yL); ctx.stroke(); }
          ctx.setLineDash([]); ctx.lineWidth = 1.7;
        }
        ctx.strokeStyle = '#ff7043'; ctx.beginPath(); ctx.moveTo(x1, yH); ctx.lineTo(x2, yH); ctx.stroke();
        ctx.strokeStyle = '#29b6f6'; ctx.beginPath(); ctx.moveTo(x1, yL); ctx.lineTo(x2, yL); ctx.stroke();
        if (isLast) { const lx = Math.min(x2, cw) - 4; tag(`${lab} prev H ${fmtP(H[k - 1].high)}`, lx, yH - 11, '#e64a19', 'right'); tag(`${lab} prev L ${fmtP(H[k - 1].low)}`, lx, yL + 11, '#0288d1', 'right'); }
        px = { yH, yL };
      }
      ctx.restore();
    }
  }
  if (S.mtf.trend && MTF.trend) drawTrendOn(MTF.trend, H, { w: 2.6, wBroken: 3, res: '#ffb74d', sup: '#4fc3f7', label: lab });
}
/* ======================================================================
   BTL + FBO + Boxes (merged): pivot trendline breakouts, false breakouts (SFP), breakout boxes and confirmed BUY / SELL
   Port of "Pivot Trendlines with Breaks" (HoanGhetti), "False Breakouts" (TradingFinder) and "Breakout Boxes" (ChartPrime)
   with the confluence rules of the "Confirmed Buy/Sell Labels" inputs.
   ====================================================================== */
const BTL_FIELDS = [
  ['h', 'Trendline breakout'],
  ['tOn', 'Show trendline breakouts', 'chk'], ['pLen', 'Pivot length', 'num', 1, 1], ['pType', 'Pivot type', 'sel', ['Normal', 'Fast']],
  ['repaint', 'Repainting (use the forming candle)', 'chk'], ['targets', 'Target levels', 'chk'], ['extend', 'Extend', 'sel', ['none', 'right', 'left', 'both']],
  ['h', 'False breakout (SFP)'],
  ['fOn', 'Show false breakouts', 'chk'], ['swing', 'Swing period', 'num', 1, 1], ['maxMethod', 'Max swing back method', 'sel', ['All', 'Custom']], ['maxBack', 'Max swing back', 'num', 1, 1],
  ['back', 'Back to break-even period', 'num', 1, 1], ['sfpType', 'SFP type', 'sel', ['All', 'Real SFP', 'Considerable SFP']], ['showH', 'Show high SFP', 'chk'], ['showL', 'Show low SFP', 'chk'],
  ['h', 'Breakout boxes'],
  ['bOn', 'Show breakout boxes', 'chk'], ['bpLen', 'Pivot detection length', 'num', 1, 1], ['wUp', 'Upper box width', 'num', 1, 1], ['wDn', 'Lower box width', 'num', 1, 1], ['volLook', 'Volume lookback bars', 'num', 50, 1],
  ['h', 'Confirmed Buy / Sell'],
  ['sOn', 'Show BUY / SELL labels', 'chk'], ['quality', 'Signal quality', 'sel', ['Strong', 'Any Signal']], ['nextCandle', 'Alert on new candle after confirmation', 'chk'],
  ['look', 'Confluence lookback bars', 'num', 0, 1], ['minConf', 'Minimum confirmations (1-3)', 'num', 1, 1], ['side', 'Require close above / below break line', 'chk'],
  ['emaOn', 'Require EMA direction', 'chk'], ['emaLen', 'EMA length', 'num', 1, 1], ['candleOn', 'Require strong candle body', 'chk'], ['minBody', 'Minimum body (x ATR)', 'num', 0, 0.05],
  ['size', 'Label size', 'sel', ['Tiny', 'Small', 'Normal']],
];
const BTL_DEF = { tOn: true, pLen: 20, pType: 'Normal', repaint: true, targets: false, extend: 'none',
  fOn: true, swing: 50, maxMethod: 'All', maxBack: 100, back: 4, sfpType: 'Considerable SFP', showH: true, showL: true,
  bOn: true, bpLen: 5, wUp: 5, wDn: 5, volLook: 500,
  sOn: true, quality: 'Strong', nextCandle: true, look: 3, minConf: 2, side: true, emaOn: true, emaLen: 50, candleOn: true, minBody: 0.15, size: 'Small' };

function btlPivots(d, left, right) {                     // pivot highs / lows (Pine ta.pivothigh / ta.pivotlow), known `right` bars later
  const hi = [], lo = [];
  for (let p = left; p < d.length - right; p++) {
    let H = true, L = true;
    for (let j = 1; j <= left; j++) { if (d[p].high <= d[p - j].high) H = false; if (d[p].low >= d[p - j].low) L = false; }
    for (let j = 1; j <= right; j++) { if (d[p].high < d[p + j].high) H = false; if (d[p].low > d[p + j].low) L = false; }
    if (H) hi.push({ i: p, p: d[p].high, conf: p + right });
    if (L) lo.push({ i: p, p: d[p].low, conf: p + right });
  }
  return { hi, lo };
}
function btlTrend(d, c, end) {
  const cl = d.map(b => b.close), P = btlPivots(d, c.pType === 'Fast' ? 1 : c.pLen, c.pLen), all = [], marks = [];
  for (const [kind, piv] of [['sup', P.lo], ['res', P.hi]]) {
    let active = null, pi = 0;
    for (let i = 1; i < end; i++) {
      while (pi < piv.length && piv[pi].conf <= i) {                 // a new pivot is confirmed on this bar
        const cur = piv[pi], prev = pi > 0 ? piv[pi - 1] : null; pi++;
        if (!prev || !(kind === 'sup' ? cur.p > prev.p : cur.p < prev.p)) continue;      // rising lows -> support line, falling highs -> resistance line
        const slope = (cur.p - prev.p) / (cur.i - prev.i); let ok = true;
        for (let j = prev.i; j <= i; j++) { const v = prev.p + slope * (j - prev.i); if (kind === 'sup' ? cl[j] < v : cl[j] > v) { ok = false; break; } }
        if (!ok) continue;                                           // strict mode: price must not have closed through the line
        if (active && active.endI == null) active.replaced = true;
        active = { kind, i1: prev.i, p1: prev.p, i2: cur.i, p2: cur.p, start: i, endI: null, dir: 0, replaced: false }; all.push(active);
      }
      if (active && active.endI == null) {
        const v = active.p1 + (active.p2 - active.p1) / (active.i2 - active.i1) * (i - active.i1);
        if (kind === 'sup' ? cl[i] < v : cl[i] > v) {
          active.endI = i; active.dir = kind === 'sup' ? -1 : 1;
          let hh = -Infinity, ll = Infinity; for (let j = active.i1; j <= i; j++) { hh = Math.max(hh, d[j].high); ll = Math.min(ll, d[j].low); }
          active.target = active.dir > 0 ? v + (hh - ll) : v - (hh - ll);
          marks.push({ i, dir: active.dir, src: 'T', level: v });
        }
      }
    }
  }
  const lines = all.filter(l => !l.replaced);
  const brokenS = lines.filter(l => l.endI != null && l.kind === 'sup').slice(-5), brokenR = lines.filter(l => l.endI != null && l.kind === 'res').slice(-5);
  const act = lines.filter(l => l.endI == null);
  return { lines: act.concat(brokenS, brokenR), marks };
}
function btlFBO(d, c, end) {
  const P = btlPivots(d, c.swing, c.swing), out = [];
  for (const [kind, piv] of [['H', P.hi], ['L', P.lo]]) {
    for (const s of piv) {
      let j = -1;
      for (let k = s.conf + 1; k < end; k++) if (kind === 'H' ? d[k].high > s.p : d[k].low < s.p) { j = k; break; }
      if (j < 0) continue;
      if (c.maxMethod === 'Custom' && j - s.i > c.maxBack) continue;
      const real = kind === 'H' ? d[j].close < s.p : d[j].close > s.p;
      let at = -1, type = '';
      if (real) { at = j; type = 'Real'; }
      else for (let k = j + 1; k <= Math.min(j + c.back, end - 1); k++) if (kind === 'H' ? d[k].close < s.p : d[k].close > s.p) { at = k; type = 'Considerable'; break; }
      if (at < 0) continue;
      if (c.sfpType === 'Real SFP' && type !== 'Real') continue;
      if (c.sfpType === 'Considerable SFP' && type !== 'Considerable') continue;
      out.push({ kind, level: s.p, i1: s.i, ib: j, i: at, type, dir: kind === 'H' ? -1 : 1, src: 'F' });
    }
  }
  out.sort((a, b) => a.i - b.i);
  return out;
}
function btlBoxes(d, c, end) {
  const A = atr(d, 14), n = d.length, boxes = [];
  const act = { up: [], dn: [] };
  for (let i = 1; i < end; i++) {
    const p = i - c.bpLen, sw = swingAt(d, p, c.bpLen);
    if (A[i] != null) {
      if (sw.H) { const t = c.wUp / 10 * A[i], b = { side: 'up', i1: p, top: d[p].high + t / 2, bot: d[p].high - t / 2, ib: null, dir: 0 }; act.up.push(b); boxes.push(b); }
      if (sw.L) { const t = c.wDn / 10 * A[i], b = { side: 'dn', i1: p, top: d[p].low + t / 2, bot: d[p].low - t / 2, ib: null, dir: 0 }; act.dn.push(b); boxes.push(b); }
    }
    for (const side of ['up', 'dn']) for (let k = act[side].length - 1; k >= 0; k--) {
      const b = act[side][k];
      if (side === 'up' ? d[i].close > b.top : d[i].close < b.bot) {            // upper box broken up = bullish, lower box broken down = bearish
        b.ib = i; b.dir = side === 'up' ? 1 : -1;
        let buy = 0, sell = 0; for (let j = b.i1; j <= i; j++) { const v = d[j].volume > 0 ? d[j].volume : 1; if (d[j].close >= d[j].open) buy += v; else sell += v; }
        b.buy = buy; b.sell = sell; act[side].splice(k, 1);
      }
    }
  }
  const marks = boxes.filter(b => b.ib != null).map(b => ({ i: b.ib, dir: b.dir, src: 'B', level: b.dir > 0 ? b.top : b.bot }));
  const open = ['up', 'dn'].flatMap(sd => boxes.filter(b => b.side === sd && b.ib == null).slice(-2)), done = boxes.filter(b => b.ib != null).slice(-6);
  return { boxes: done.concat(open), marks };
}
function computeBTL(d, c) {
  const n = d.length, end = c.repaint && S.m.p !== 'fx' ? n : (S.m.p === 'fx' ? n : n - 1);
  const T = c.tOn ? btlTrend(d, c, end) : { lines: [], marks: [] }, F = c.fOn ? btlFBO(d, c, end) : [], B = c.bOn ? btlBoxes(d, c, end) : { boxes: [], marks: [] };
  // ---- confluence: >= minConf different kinds of breakout / false-breakout inside the lookback window, then the quality filters ----
  const events = T.marks.concat(F.map(f => ({ i: f.i, dir: f.dir, src: 'F', level: f.level })), B.marks).sort((a, b) => a.i - b.i);
  const A = atr(d, 14), E = ema(d.map(b => b.close), c.emaLen), sigs = [];
  let lastSig = { 1: -1e9, '-1': -1e9 };
  for (let i = 1; i < end; i++) {
    if (!events.some(e => e.i === i)) continue;
    for (const dir of [1, -1]) {
      const win = events.filter(e => e.dir === dir && e.i <= i && e.i >= i - c.look), kinds = new Set(win.map(e => e.src));
      if (kinds.size < c.minConf || !win.some(e => e.i === i) || i - lastSig[dir] <= c.look) continue;
      const b = d[i], lvl = win[win.length - 1].level, body = Math.abs(b.close - b.open);
      if (c.quality === 'Strong') {
        if (c.side && !(dir > 0 ? b.close > lvl : b.close < lvl)) continue;
        if (c.emaOn && E[i] != null && !(dir > 0 ? b.close > E[i] : b.close < E[i])) continue;
        if (c.candleOn && A[i] != null && !(body >= c.minBody * A[i] && (dir > 0 ? b.close > b.open : b.close < b.open))) continue;
      }
      sigs.push({ i, dir, kinds: [...kinds] }); lastSig[dir] = i;
    }
  }
  const sz = { Tiny: 0.6, Small: 1, Normal: 1.5 }[c.size] || 1;
  const markers = c.sOn ? sigs.slice(-20).map(s => ({ time: d[s.i].time, position: s.dir > 0 ? 'belowBar' : 'aboveBar', color: s.dir > 0 ? '#00e676' : '#ff1744', shape: s.dir > 0 ? 'arrowUp' : 'arrowDown', text: s.dir > 0 ? 'BUY' : 'SELL', size: sz })) : [];
  return { T, F, B, sigs, markers, end };
}

// ---- drawing ----
function drawBTL() {
  const g = S.btl; if (!g || !S.ind.btl) return; const d = S.data, c = S.btc;
  ctx.save();
  // boxes (behind the lines)
  for (const b of g.B.boxes) {
    if (!d[b.i1]) continue;
    const x1 = t2x(d[b.i1].time), x2 = b.ib != null ? t2x(d[b.ib].time) : cw, yT = p2y(b.top), yB = p2y(b.bot); if (x1 == null || x2 == null || yT == null || yB == null) continue;
    const rgb = b.side === 'up' ? '206,28,123' : '30,216,126', h = Math.abs(yB - yT);
    ctx.fillStyle = `rgba(${rgb},${b.ib != null ? 0.20 : 0.10})`; ctx.fillRect(Math.max(x1, 0), Math.min(yT, yB), x2 - Math.max(x1, 0), h);
    ctx.strokeStyle = `rgba(${rgb},.9)`; ctx.lineWidth = 1; ctx.setLineDash(b.ib != null ? [] : [4, 3]); ctx.strokeRect(Math.max(x1, 0), Math.min(yT, yB), x2 - Math.max(x1, 0), h); ctx.setLineDash([]);
    if (b.ib != null && x2 > 0) {                                         // buy / sell volume split of the bars inside the box
      const tot = b.buy + b.sell || 1, bw = Math.max(0, x2 - Math.max(x1, 0)), bh = Math.max(3, Math.min(h * 0.35, 8)), y0 = Math.min(yT, yB) + h / 2 - bh / 2;
      ctx.fillStyle = 'rgba(0,230,118,.85)'; ctx.fillRect(Math.max(x1, 0), y0, bw * b.buy / tot, bh);
      ctx.fillStyle = 'rgba(255,23,68,.85)'; ctx.fillRect(Math.max(x1, 0) + bw * b.buy / tot, y0, bw * b.sell / tot, bh);
      if (bw > 70) { ctx.fillStyle = '#fff'; ctx.font = '10.5px system-ui,sans-serif'; ctx.textBaseline = 'bottom'; ctx.textAlign = 'left'; ctx.fillText(`B ${Math.round(b.buy / tot * 100)}% · S ${Math.round(b.sell / tot * 100)}%`, Math.max(x1, 0) + 3, y0 - 1); }
    }
  }
  // trendlines
  for (const ln of g.T.lines) {
    if (!d[ln.i1] || !d[ln.i2]) continue;
    const x1 = t2x(d[ln.i1].time), y1 = p2y(ln.p1), x2 = t2x(d[ln.i2].time), y2 = p2y(ln.p2); if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
    const slopeAt = i => ln.p1 + (ln.p2 - ln.p1) / (ln.i2 - ln.i1) * (i - ln.i1);
    const col = ln.endI == null ? (ln.kind === 'sup' ? '#ff1744' : '#00c853') : (ln.dir < 0 ? '#ff1744' : '#00e676');   // support = bear colour, resistance = bull colour
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([]);
    if (ln.endI != null) {                                              // broken: anchor -> break
      const xe = t2x(d[ln.endI].time), ye = p2y(slopeAt(ln.endI)); if (xe == null || ye == null) continue;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(xe, ye); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(xe, ye, 4, 0, 6.283); ctx.fill();
      if (c.targets && ln.target != null) { const xt = t2x(d[ln.endI].time + 30 * iv()), yt = p2y(ln.target); if (xt != null && yt != null) { ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(xe, yt); ctx.lineTo(xt, yt); ctx.stroke(); ctx.setLineDash([]); tag('Target ' + fmtP(ln.target), xt + 4, yt, col); } }
    } else {                                                            // active: anchors, then projected dotted line (to the last bar, or further with Extend)
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const lastI = S.data.length - 1, xl = t2x(d[lastI].time), yl = p2y(slopeAt(lastI));
      ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(x2, y2);
      if (c.extend === 'right' || c.extend === 'both') { const e = extendRay({ x: x1, y: y1 }, { x: x2, y: y2 }); ctx.lineTo(e.x, e.y); } else if (xl != null && yl != null) ctx.lineTo(xl, yl);
      ctx.stroke();
      if (c.extend === 'left' || c.extend === 'both') { const e = extendRay({ x: x2, y: y2 }, { x: x1, y: y1 }); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(e.x, e.y); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    ctx.fillStyle = col; for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.283); ctx.fill(); }
  }
  // false breakouts (SFP)
  if (c.fOn) for (const f of g.F.slice(-10)) {
    if ((f.kind === 'H' && !c.showH) || (f.kind === 'L' && !c.showL) || !d[f.i1]) continue;
    const x1 = t2x(d[f.i1].time), x2 = t2x(d[f.i].time), y = p2y(f.level); if (x1 == null || x2 == null || y == null) continue;
    ctx.strokeStyle = f.kind === 'H' ? 'rgba(185,0,0,.75)' : 'rgba(6,146,6,.7)'; ctx.lineWidth = 1.6; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(Math.max(x1, 0), y); ctx.lineTo(x2, y); ctx.stroke();
    tag(f.kind === 'H' ? 'SFP High' : 'SFP Low', x2, y + (f.kind === 'H' ? -12 : 12), f.kind === 'H' ? '#870505' : '#014f07');
  }
  ctx.restore();
}
function fireBTL(s) {
  const b = S.data[s.i], buy = s.dir > 0, el = $('#sig-banner'); if (!el) return;
  const names = { T: 'Trendline break', F: 'False breakout', B: 'Breakout box' };
  el.className = buy ? 'buy' : 'sell';
  el.innerHTML = `<div><b>${buy ? '▲ BUY' : '▼ SELL'}</b> confirmed · ${S.symbol} ${S.tf}<span class="sg-levels">Price ${fmtP(b.close)}</span><small>${s.kinds.map(k => names[k]).join(' + ')} · BTL + FBO + Boxes</small></div><button aria-label="Dismiss">✕</button>`;
  el.hidden = false; clearTimeout(sigTimer); sigTimer = setTimeout(() => { el.hidden = true; }, 10 * 60000);
  beepSig(buy);
  if (S.sgc.notify && window.Notification && Notification.permission === 'granted') { try { new Notification(`${buy ? 'BUY' : 'SELL'} confirmed ${S.symbol} ${S.tf}`, { body: `${fmtP(b.close)} · ${s.kinds.map(k => names[k]).join(' + ')}` }); } catch {} }
}
function notifyBTL(g) {
  const n = S.data.length, tgt = S.btc.nextCandle ? (S.m.p === 'fx' ? n - 1 : n - 2) : g.end - 1;      // alert on the candle after confirmation (closed candle) or right away
  const s = g.sigs[g.sigs.length - 1], key = s && s.i === tgt ? S.symbol + S.tf + S.data[s.i].time + s.dir : null;
  if (S.btlSeen === undefined) { S.btlSeen = key; return; }
  if (key && key !== S.btlSeen) { S.btlSeen = key; fireBTL(s); }
}

S.btc = Object.assign({}, BTL_DEF, store.get('btc', {}));

function bbands(c, n = 20, m = 2) {
  const mid = sma(c, n), up = [], lo = [];
  for (let i = 0; i < c.length; i++) {
    if (mid[i] == null) { up.push(null); lo.push(null); continue; }
    let s = 0; for (let j = i - n + 1; j <= i; j++) s += (c[j] - mid[i]) ** 2;
    const sd = Math.sqrt(s / n); up.push(mid[i] + m * sd); lo.push(mid[i] - m * sd);
  }
  return { mid, up, lo };
}
function rsi(c, n = 14) {
  const o = Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += u; l += dn; if (i === n) { g /= n; l /= n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
    else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return o;
}
function macd(c, a = 12, b = 26, s = 9) {
  const ea = ema(c, a), eb = ema(c, b);
  const line = c.map((_, i) => ea[i] != null && eb[i] != null ? ea[i] - eb[i] : null);
  const sig = ema(line, s);
  const hist = line.map((v, i) => v != null && sig[i] != null ? v - sig[i] : null);
  return { line, sig, hist };
}
function atr(d, n = 14) {
  const o = Array(d.length).fill(null); let a = 0;
  for (let i = 0; i < d.length; i++) {
    const tr = i === 0 ? d[i].high - d[i].low : Math.max(d[i].high - d[i].low, Math.abs(d[i].high - d[i - 1].close), Math.abs(d[i].low - d[i - 1].close));
    if (i < n) { a += tr; if (i === n - 1) { a /= n; o[i] = a; } } else { a = (a * (n - 1) + tr) / n; o[i] = a; }
  }
  return o;
}
const pts = (arr, key = 'value') => { const o = []; for (let i = 0; i < arr.length; i++) if (arr[i] != null) o.push({ time: S.data[i].time, [key]: arr[i] }); return o; };
const decimals = p => { const a = Math.abs(p); return a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : a >= 0.01 ? 6 : 8; };
const fmtP = p => p == null ? '--' : (+p).toFixed(decimals(p));
const fmtVol = v => v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(2);

/* ======================================================================
   Indicator series management
   ====================================================================== */
function line(color, extra = {}, pane = 0) {
  return chart.addSeries(LineSeries, Object.assign({ color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, extra), pane);
}
function ensure(key, on, make) {
  if (on && !IS[key]) IS[key] = make();
  if (!on && IS[key]) { const v = IS[key]; (Array.isArray(v) ? v : [v]).forEach(s => { try { chart.removeSeries(s); } catch {} }); delete IS[key]; }
}
const st1 = f => f[3] === 1;
function dropInd(key) { const v = IS[key]; if (!v) return; (Array.isArray(v) ? v : [v]).forEach(x => { try { chart.removeSeries(x); } catch {} }); delete IS[key]; }
function syncIndicators() {
  ensure('sma20', S.ind.sma20, () => line('#f5a623'));
  ensure('ema50', S.ind.ema50, () => line('#42a5f5'));
  ensure('ema200', S.ind.ema200, () => line('#ab47bc', { lineWidth: 2 }));
  ensure('bb', S.ind.bb, () => [line('#7c8cff', { lineWidth: 1 }), line('#7c8cff', { lineStyle: 2, lineWidth: 1 }), line('#7c8cff', { lineWidth: 1 })]);
  ensure('vol', S.ind.vol, () => {
    const s = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    return s;
  });
  ensure('rsi', S.ind.rsi, () => {
    const p = chart.panes().length;
    const s = line('#ba68c8', { lineWidth: 1.5, lastValueVisible: true, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }, p);
    s.createPriceLine({ price: 70, color: '#ef535088', lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
    s.createPriceLine({ price: 30, color: '#26a69a88', lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
    return s;
  });
  ensure('macd', S.ind.macd, () => {
    const p = chart.panes().length;
    const h = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, p);
    return [h, line('#26c6da', { lineWidth: 1.5 }, p), line('#ff9800', { lineWidth: 1.5 }, p)];
  });
  ensure('scalp', S.ind.scalp, () => [line('#ffa500', { lineWidth: 1.5 }), line('#2962ff', { lineWidth: 1.5 })]);
  ensure('zz', S.ind.zz, () => line('#ffb300', { lineWidth: 2, lastValueVisible: true, title: 'ZigZag' }));
  ensure('stoch', S.ind.stoch, () => {
    const p = chart.panes().length, rng = { autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) };
    const k = line('#42a5f5', Object.assign({ lastValueVisible: true }, rng), p), dl = line('#ff9800', rng, p);
    k.createPriceLine({ price: S.cfg.slo, color: '#26a69acc', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
    k.createPriceLine({ price: S.cfg.shi, color: '#ef5350cc', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
    const arr = [k, dl]; arr.star = new StarPrimitive(); k.attachPrimitive(arr.star);
    return arr;
  });
  ensure('sig', S.ind.sig, () => {
    const p = chart.panes().length, rng = { autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) };
    const k = line('#42a5f5', Object.assign({ lastValueVisible: true }, rng), p), dl = line('#ff9800', rng, p);
    k.createPriceLine({ price: S.sgc.lo, color: '#26a69acc', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
    k.createPriceLine({ price: S.sgc.hi, color: '#ef5350cc', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: '' });
    const m = line('#ffd54f', { lineWidth: 1.5, lastValueVisible: true, title: 'Mom' + S.sgc.ml }, p + 1);
    m.createPriceLine({ price: 0, color: '#8693a5aa', lineStyle: 2, lineWidth: 1, axisLabelVisible: false, title: '' });
    return [k, dl, m];
  });
  const np = chart.panes().length;
  chart.panes().forEach((p, i) => p.setStretchFactor(i === 0 ? (np === 1 ? 1 : np === 2 ? 3 : 3.2) : 1));
  fillIndicators();
  requestAnimationFrame(() => { sizeCheck(true); });
}
function fillIndicators() {
  const d = S.data; if (!d.length) return;
  const c = d.map(b => b.close);
  if (IS.sma20) IS.sma20.setData(pts(sma(c, 20)));
  if (IS.ema50) IS.ema50.setData(pts(ema(c, 50)));
  if (IS.ema200) IS.ema200.setData(pts(ema(c, 200)));
  if (IS.bb) { const b = bbands(c); IS.bb[0].setData(pts(b.up)); IS.bb[1].setData(pts(b.mid)); IS.bb[2].setData(pts(b.lo)); }
  if (IS.vol) IS.vol.setData(d[d.length - 1].volume > 0 || d[0].volume > 0 ? d.map(volPoint) : []);
  if (IS.rsi) IS.rsi.setData(pts(rsi(c)));
  if (IS.zz) {
    const c = S.cfg, point = Math.pow(10, -decimals(d[d.length - 1].close)), piv = zigzag(d, c.zzd, c.zzv, c.zzb, point);
    IS.zz.applyOptions({ title: `ZigZag ${c.zzd}/${c.zzv}/${c.zzb}` });
    // a segment takes the colour of the point it STARTS at: up leg green, down leg red
    IS.zz.setData(piv.map((q, k) => { const nx = piv[k + 1] || q, pv2 = piv[k - 1]; const up = piv[k + 1] ? nx.p >= q.p : (pv2 ? q.p >= pv2.p : true); return { time: d[q.i].time, value: q.p, color: up ? GREEN_ZZ : RED_ZZ }; }));
  }
  if (IS.stoch) { const st = stoch(d); IS.stoch[0].setData(pts(st.k)); IS.stoch[1].setData(pts(st.d)); }
  // stochastic stars: green when %K reaches the low level (default 2), red when it reaches the high level (default 98)
  const mk = [];
  if (IS.stoch) {
    const k = stoch(d).k, onChart = [], onPane = [];
    for (let i = 1; i < k.length; i++) {
      if (k[i] == null) continue;
      const wasLo = k[i - 1] != null && k[i - 1] <= S.cfg.slo, wasHi = k[i - 1] != null && k[i - 1] >= S.cfg.shi;
      if (k[i] <= S.cfg.slo && !wasLo) { onChart.push({ time: d[i].time, price: d[i].low, dy: 15, color: GSTAR }); onPane.push({ time: d[i].time, price: k[i], dy: 0, color: GSTAR }); }
      else if (k[i] >= S.cfg.shi && !wasHi) { onChart.push({ time: d[i].time, price: d[i].high, dy: -15, color: RSTAR }); onPane.push({ time: d[i].time, price: k[i], dy: 0, color: RSTAR }); }
    }
    starsMain.setItems(onChart); IS.stoch.star.setItems(onPane);
  } else starsMain.setItems([]);
  if (IS.scalp) {
    const sc = S.sc = computeScalp(d, S.scfg);
    IS.scalp[0].setData(pts(sc.eF)); IS.scalp[1].setData(pts(sc.eS));
    mk.push(...sc.markers); renderScalpUI(sc); notifyScalp(sc);
  } else { S.sc = null; hideScalpUI(); }
  if (S.ind.btl) { const g = S.btl = computeBTL(d, S.btc); mk.push(...g.markers); notifyBTL(g); dirty = true; } else S.btl = null;
  if (S.ind.mtf) loadMtf(false); else { MTF.data = MTF.trend = null; }
  if (IS.sig) {
    const g = S.sg = computeSig(d, S.sgc);
    IS.sig[0].setData(pts(g.K)); IS.sig[1].setData(pts(g.D)); IS.sig[2].setData(pts(g.M));
    mk.push(...g.markers); notifySig(g);
  } else S.sg = null;
  if (S.ind.liq) S.liq = computeLiquidity(d, S.bcfg.pv, S.mcfg.tol); else S.liq = null;
  if (S.ind.ob) S.ob = computeOB(d, S.mcfg, S.bcfg.pv); else S.ob = null;
  if (S.ind.weak) { const w = S.weak = computeWeak(d, S.bcfg.pv); mk.push(...w.markers); } else S.weak = null;
  S.vpKey = null; dirty = true;
  mk.sort((a, b) => a.time - b.time);
  markers.setMarkers(mk); dirty = true;
  if (IS.macd) {
    const m = macd(c);
    IS.macd[0].setData(m.hist.map((v, i) => v == null ? null : { time: d[i].time, value: v, color: v >= 0 ? UP + 'bb' : DOWN + 'bb' }).filter(Boolean));
    IS.macd[1].setData(pts(m.line)); IS.macd[2].setData(pts(m.sig));
  }
}
const volPoint = b => ({ time: b.time, value: b.volume, color: b.close >= b.open ? UP + '66' : DOWN + '66' });
let indTimer = 0;
function scheduleInd() { if (indTimer) return; indTimer = setTimeout(() => { indTimer = 0; fillIndicators(); }, 700); }

/* ======================================================================
   Data providers (Binance spot, Bitget market data, Frankfurter/ECB)
   ====================================================================== */
const TO = 7000;
async function getJSON(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), TO);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(t); }
}
const anyOf = ps => new Promise((res, rej) => { let n = ps.length, last; ps.forEach(p => p.then(res, e => { last = e; if (--n === 0) rej(last); })); });
// Run the functions in order: the next one starts after `gap` ms or as soon as the previous one fails. First success wins.
function staggered(fns, gap = 1500) {
  return new Promise((resolve, reject) => {
    let started = 0, failed = 0, done = false, timer = 0, lastErr;
    const next = () => {
      if (done || started >= fns.length) return;
      const i = started++; clearTimeout(timer); if (started < fns.length) timer = setTimeout(next, gap);
      Promise.resolve().then(fns[i]).then(
        r => { if (!done) { done = true; clearTimeout(timer); resolve(r); } },
        e => { lastErr = e; if (done) return; if (++failed >= fns.length) { done = true; clearTimeout(timer); reject(lastErr); } else next(); });
    };
    next();
  });
}
const parseK = a => a.map(k => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
const bySec = (a, b) => a.time - b.time;
const ALL_TFS = TFS.map(t => t[0]);
const fxCache = new Map();

/* ---- Raw sources (each returns candles ascending). "…p" variants go through our own domain (/x/*, see render.yaml)
        so they still work when a network blocks the exchange domains directly. ---- */
const PX = '/x';
const BN_BASES = ['https://data-api.binance.vision', 'https://api.binance.com'];
const OKX = 'https://www.okx.com';
const OKX_B = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1D', '1w': '1W' };
const BGS_G = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1d': '1day', '1w': '1week' };
const okxSpot = s => { const m = /^(.+?)(USDT|USDC|FDUSD|BTC|ETH|EUR)$/.exec(s); return m ? m[1] + '-' + m[2] : s; };
const okxSwap = s => s.replace(/USDT$/, '') + '-USDT-SWAP';
const mkBn = bases => ({
  klines: async (s, tf, end, limit = 1000) => parseK(await anyOf(bases.map(b => getJSON(`${b}/api/v3/klines?symbol=${s}&interval=${tf}&limit=${limit}${end ? `&endTime=${end * 1000 - 1}` : ''}`)))),
  ticker: async s => { const t = await anyOf(bases.map(b => getJSON(`${b}/api/v3/ticker/24hr?symbol=${s}`))); return { chg: +t.priceChangePercent, hi: +t.highPrice, lo: +t.lowPrice, vol: +t.volume }; },
});
const mkOkx = (base, id) => ({
  klines: async (s, tf, end, limit = 300) => {
    const j = await getJSON(`${base}/api/v5/market/${end ? 'history-candles' : 'candles'}?instId=${id(s)}&bar=${OKX_B[tf]}&limit=${end ? 100 : Math.min(limit, 300)}${end ? `&after=${end * 1000}` : ''}`);
    if (j.code !== '0') throw new Error(j.msg || 'bad response');
    return j.data.map(k => ({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })).sort(bySec);
  },
  ticker: async s => { const t = (await getJSON(`${base}/api/v5/market/ticker?instId=${id(s)}`)).data[0]; return { chg: (+t.last - +t.open24h) / +t.open24h * 100, hi: +t.high24h, lo: +t.low24h, vol: +t.vol24h }; },
});
const bgCandles = async (base, q, end, limit) => {
  const j = await getJSON(`${base}/api/v2/${q}&limit=${limit}${end ? `&endTime=${end * 1000 - 1}` : ''}`);
  if (j.code !== '00000') throw new Error(j.msg || 'bad response');
  return j.data.map(k => ({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })).sort(bySec);
};
const mkBgs = base => ({
  klines: (s, tf, end, limit = 1000) => bgCandles(base, `spot/market/candles?symbol=${s}&granularity=${BGS_G[tf]}`, end, limit),
  ticker: async s => { const t = (await getJSON(`${base}/api/v2/spot/market/tickers?symbol=${s}`)).data[0]; return { chg: (+t.lastPr - +t.open) / +t.open * 100, hi: +t.high24h, lo: +t.low24h, vol: +t.baseVolume }; },
});
const mkBgf = base => ({
  klines: (s, tf, end, limit = 1000) => bgCandles(base, `mix/market/candles?symbol=${s}&productType=USDT-FUTURES&granularity=${BG_G[tf]}`, end, limit),
  ticker: async s => { const t = (await getJSON(`${base}/api/v2/mix/market/ticker?symbol=${s}&productType=USDT-FUTURES`)).data[0]; return { chg: +t.change24h * 100, hi: +t.high24h, lo: +t.low24h, vol: +t.baseVolume }; },
});
const SRC = {
  bn: mkBn(BN_BASES), bnp: mkBn([PX + '/binance']),
  bgs: mkBgs(BG), bgsp: mkBgs(PX + '/bitget'),
  okx: mkOkx(OKX, okxSpot), okxp: mkOkx(PX + '/okx', okxSpot),
  bgf: mkBgf(BG), bgfp: mkBgf(PX + '/bitget'),
  okxs: mkOkx(OKX, okxSwap), okxsp: mkOkx(PX + '/okx', okxSwap),
};
const SRC_NAME = { bn: 'Binance', bnp: 'Binance (proxy)', bgs: 'Bitget', bgsp: 'Bitget (proxy)', okx: 'OKX', okxp: 'OKX (proxy)', bgf: 'Bitget', bgfp: 'Bitget (proxy)', okxs: 'OKX', okxsp: 'OKX (proxy)', fx: 'ECB rates', fxp: 'ECB rates (proxy)' };
const lastWin = {}, srcErrs = {};
const errText = e => e && e.name === 'AbortError' ? 'timed out' : e && /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? 'blocked / unreachable' : (e && e.message) || 'error';

async function multiKlines(m, pk, keys, tf, endSec, limit) {
  if (endSec) return SRC[m.src || keys[0]].klines(m.s, tf, endSec, limit);       // older candles: stay on the source in use
  const order = lastWin[pk] && keys.includes(lastWin[pk]) ? [lastWin[pk], ...keys.filter(k => k !== lastWin[pk])] : keys;
  Object.keys(srcErrs).forEach(k => delete srcErrs[k]);
  const r = await staggered(order.map(k => async () => {
    try { const d = await SRC[k].klines(m.s, tf, 0, limit); if (!d.length) throw new Error('no data'); return { k, d }; }
    catch (e) { srcErrs[k] = errText(e); throw e; }
  }));
  m.src = lastWin[pk] = r.k; return r.d;
}
function pollLive(m, tf, cb, ms = 1500, until = () => false) {
  let dead = false, timer = 0;
  const tick = async () => { try { if (!until()) (await SRC[m.src].klines(m.s, tf, 0, 3)).forEach(cb); } catch {} if (!dead) timer = setTimeout(tick, ms); };
  timer = setTimeout(tick, ms / 2);
  return () => { dead = true; clearTimeout(timer); };
}

const PROV = {
  bn: {
    tfs: ALL_TFS,
    klines: (m, tf, endSec, limit = 1000) => multiKlines(m, 'bn', ['bn', 'bnp', 'bgs', 'okx', 'bgsp', 'okxp'], tf, endSec, limit),
    live(m, tf, cb) {
      if (m.src !== 'bn') return pollLive(m, tf, cb);
      let ws, dead = false, retry = 0, timer = 0, got = false, stopPoll = null;
      const startPoll = () => { if (!stopPoll && !dead) stopPoll = pollLive(m, tf, cb, 2000, () => got); };
      const open = () => {
        // candle stream (authoritative OHLC) + trade stream (every trade -> price moves tick by tick)
        ws = new WebSocket(WSBASE.replace('/ws/', '/stream?streams=') + m.s.toLowerCase() + '@kline_' + tf + '/' + m.s.toLowerCase() + '@aggTrade');
        ws.onopen = () => { retry = 0; };
        ws.onmessage = ev => {
          let j; try { j = JSON.parse(ev.data); } catch { return; } j = j.data || j; got = true;
          if (j.e === 'aggTrade') cb({ tick: +j.p, t: j.T });
          else if (j.k) { const k = j.k; cb({ time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }); }
        };
        ws.onclose = () => { if (dead) return; if (++retry >= 2) startPoll(); timer = setTimeout(open, Math.min(15000, 1500 * retry)); };
        ws.onerror = () => { try { ws.close(); } catch {} };
      };
      try { open(); } catch { startPoll(); }
      const guard = setTimeout(() => { if (!got) startPoll(); }, 8000);   // websocket blocked / silent -> fall back to polling
      return () => { dead = true; clearTimeout(timer); clearTimeout(guard); if (stopPoll) stopPoll(); try { ws.close(); } catch {} };
    },
    ticker: m => SRC[m.src || 'bn'].ticker(m.s),
  },
  bg: {
    tfs: ALL_TFS,
    klines: (m, tf, endSec, limit = 1000) => multiKlines(m, 'bg', ['bgf', 'bgfp', 'okxs', 'okxsp'], tf, endSec, limit),
    live(m, tf, cb) {
      if (m.src !== 'bgf') return pollLive(m, tf, cb);
      let ws, dead = false, retry = 0, timer = 0, ping = 0, got = false, stopPoll = null;
      const startPoll = () => { if (!stopPoll && !dead) stopPoll = pollLive(m, tf, cb, 1200, () => got); };
      const open = () => {
        const w = ws = new WebSocket('wss://ws.bitget.com/v2/ws/public');
        w.onopen = () => {
          retry = 0;
          w.send(JSON.stringify({ op: 'subscribe', args: [{ instType: 'USDT-FUTURES', channel: 'candle' + BG_G[tf], instId: m.s }, { instType: 'USDT-FUTURES', channel: 'trade', instId: m.s }] }));
          clearInterval(ping); ping = setInterval(() => { try { w.send('ping'); } catch {} }, 25000);
        };
        w.onmessage = ev => {
          if (ev.data === 'pong') return; let j; try { j = JSON.parse(ev.data); } catch { return; }
          if (!j.arg || !j.data) return; got = true;
          if (j.arg.channel === 'trade') { const t = j.data[j.data.length - 1]; if (t) cb({ tick: +t.price, t: +t.ts }); }
          else j.data.forEach(k => cb({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
        };
        w.onclose = w.onerror = () => { if (w._gone) return; w._gone = true; clearInterval(ping); if (dead) return; if (++retry >= 2) startPoll(); timer = setTimeout(open, Math.min(15000, 1500 * retry)); };
      };
      try { open(); } catch { startPoll(); }
      const guard = setTimeout(() => { if (!got) startPoll(); }, 8000);       // websocket blocked / silent -> fast polling
      return () => { dead = true; clearTimeout(timer); clearTimeout(guard); clearInterval(ping); if (stopPoll) stopPoll(); try { ws.close(); } catch {} };
    },
    ticker: m => SRC[m.src || 'bgf'].ticker(m.s),
  },
  fx: {
    tfs: ['1d', '1w'],
    async klines(m, tf, endSec) {
      if (endSec) return [];
      const b = m.s.slice(0, 3), q = m.s.slice(3);
      let days = fxCache.get(m.s);
      if (!days) {
        const path = `/v1/1999-01-04..?base=${b}&symbols=${q}`;
        const j = await staggered([() => getJSON('https://api.frankfurter.dev' + path), () => getJSON(PX + '/frankfurter' + path)], 2500);
        days = Object.keys(j.rates).sort().map(d => [Date.parse(d + 'T00:00:00Z') / 1000, j.rates[d][q]]).filter(x => x[1] > 0);
        fxCache.set(m.s, days);
      }
      const out = days.map(([t, c], i) => { const o = i ? days[i - 1][1] : c; return { time: t, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 0 }; });
      if (tf === '1d') return out;
      const wk = [];
      for (const d of out) {
        const ws = d.time - ((new Date(d.time * 1000).getUTCDay() + 6) % 7) * 86400, w = wk[wk.length - 1];
        if (w && w.time === ws) { w.high = Math.max(w.high, d.high); w.low = Math.min(w.low, d.low); w.close = d.close; }
        else wk.push({ time: ws, open: d.open, high: d.high, low: d.low, close: d.close, volume: 0 });
      }
      return wk;
    },
    live() { return () => {}; },
    async ticker() { return null; },
  },
};

let loadTok = 0, loadingMore = false, noMore = false, stopLive = null;

async function load(first = false) {
  const tok = ++loadTok; stopFeed(); noMore = false;
  showLoading(true); syncTfButtons(); showErr(null);
  try {
    const data = await PROV[S.m.p].klines(S.m, S.tf);
    if (tok !== loadTok) return;
    if (!data.length) throw new Error('empty');
    S.adj = null; stopSpot();
    if (S.m.ref) {                                                        // gold / silver: align to the spot index
      try {
        const spot = await Promise.race([fetchSpot(S.m.ref), new Promise((_, rej) => setTimeout(() => rej(new Error('spot timeout')), 3000))]);
        if (tok !== loadTok) return;
        const raw = data[data.length - 1].close, a = raw - spot;
        if (Math.abs(a) < raw * 0.03) { S.adj = a; adjustBars(data, a); }
      } catch { /* no spot feed: keep the futures prices */ }
    }
    S.cal = +store.get('cal.' + S.symbol, 0) || 0; if (S.cal) adjustBars(data, -S.cal);
    S.data = data;
    store.set('symbol', S.symbol); store.set('tf', S.tf);
    if (!EMBED) history.replaceState(null, '', `#${S.symbol}/${S.tf}`);
    document.title = `${S.symbol} ${S.tf} – Mardychart`;
    const last = S.data[S.data.length - 1].close, dp = decimals(last);
    candle.applyOptions({ priceFormat: { type: 'price', precision: dp, minMove: Math.pow(10, -dp) } });
    candle.setData(S.data);
    fillIndicators();
    fitView();
    shownPrice = null; S.scSeen = undefined; S.btlSeen = undefined; S.sigSeen = undefined; S.sigResSeen = undefined; loadDrawings(); updateLegend(); dirty = true;
    startFeed(); loadTicker(); MTF.warned = false; loadMtf(true);
    $('#symbol').value = S.symbol;
    if (S.m.p === 'fx') toast('Daily ECB reference rates – intraday data isn’t available for this pair');
    if (S.panelOpen) renderPanel();
  } catch (e) {
    if (tok !== loadTok) return;
    if (!first && S.prevM) {
      toast(`No data for "${S.m.id}". Try a symbol from the list.`);
      S.m = S.prevM; S.symbol = S.m.id; S.prevM = null; $('#symbol').value = S.symbol; if (S.m.p === 'fx' && S.tf !== '1w') S.tf = '1d'; load(true);
    } else { S.data = []; candle.setData([]); Object.values(IS).flat().forEach(x => x.setData([])); markers.setMarkers([]); showErr(S.m.p); }
  } finally { if (tok === loadTok) showLoading(false); }
}
function fitView() {
  const w = ts.width() || chartEl.clientWidth - 60, bars = w < 520 ? 70 : 120;
  ts.applyOptions({ barSpacing: Math.max(3, w / (bars + 8)) });
  ts.scrollToRealTime();
  chart.priceScale('right').applyOptions({ autoScale: true });
}
function showErr(kind) {
  const el = $('#err'); if (!el) return;
  if (!kind) { el.hidden = true; return; }
  const who = kind === 'bn' ? 'Binance, Bitget and OKX' : kind === 'fx' ? 'The ECB rates service (Frankfurter)' : 'Bitget and OKX';
  const det = Object.entries(srcErrs).map(([k, v]) => `${SRC_NAME[k] || k}: ${v}`).join(' · ');
  $('#err-msg').innerHTML = `${who} did not respond. Your network, firewall, ad-blocker or region may be blocking the data source. Try again, switch network / turn VPN on or off, or pick another market.` +
    (det ? `<br><small>${det.replace(/[<>&]/g, '')}</small>` : '') + `<br><small><a href="diag.html" target="_blank" rel="noopener">Run connection test</a></small>`;
  el.hidden = false;
}
function showLoading(on) { chartEl.style.opacity = on ? .55 : 1; }
function syncTfButtons() {
  const ok = PROV[S.m.p].tfs;
  document.querySelectorAll('#tfs button').forEach(b => { b.disabled = !ok.includes(b.dataset.tf); b.classList.toggle('on', b.dataset.tf === S.tf); });
}

async function loadMore() {
  if (loadingMore || noMore || !S.data.length || S.data.length > 20000) return;
  loadingMore = true; const tok = loadTok;
  try {
    const older = await PROV[S.m.p].klines(S.m, S.tf, S.data[0].time);
    if (tok !== loadTok) return;
    if (S.adj != null || S.cal) adjustBars(older, (S.adj || 0) - S.cal);
    if (!older.length) { noMore = true; return; }
    const r = ts.getVisibleLogicalRange();
    S.data = older.concat(S.data);
    candle.setData(S.data); fillIndicators();
    if (r) ts.setVisibleLogicalRange({ from: r.from + older.length, to: r.to + older.length });
    dirty = true;
  } catch { noMore = true; } finally { loadingMore = false; }
}
ts.subscribeVisibleLogicalRangeChange(r => { if (r && r.from < 15) loadMore(); });

function stopFeed() { stopSpot(); clearTimeout(tickerT); if (stopLive) { stopLive(); stopLive = null; } }
function startFeed() { stopLive = PROV[S.m.p].live(S.m, S.tf, onBar); if (S.adj != null) startSpot(S.m); }
/* ---- Spot alignment (gold, silver) ----
   The futures price runs a few dollars above / below the spot price that MT5 and TradingView show. We read the live spot index
   (OKX XAU-USD / XAG-USD), shift the history by the measured difference so the chart stays continuous, and drive the live
   candle and header price from the spot ticks. If the spot feed stops, the futures ticks (shifted by the same difference) are used. */
const SPOT = { price: null, t: 0, stop: null };
const spotFresh = () => SPOT.price != null && Date.now() - SPOT.t < 5000;
function adjustBars(arr, a) { for (const b of arr) { b.open -= a; b.high -= a; b.low -= a; b.close -= a; } }
async function fetchSpot(ref) {
  const j = await staggered([() => getJSON(`${OKX}/api/v5/market/index-tickers?instId=${ref}`), () => getJSON(`${PX}/okx/api/v5/market/index-tickers?instId=${ref}`)], 1200);
  const p = +j.data[0].idxPx; if (!(p > 0)) throw new Error('bad spot'); return p;
}
function stopSpot() { if (SPOT.stop) { SPOT.stop(); SPOT.stop = null; } SPOT.price = null; SPOT.t = 0; }
function startSpot(m) {
  stopSpot(); if (!m.ref) return;
  let ws, dead = false, retry = 0, timer = 0, ping = 0, poll = 0;
  const push = p => { if (dead || !(p > 0)) return; SPOT.price = p; SPOT.t = Date.now(); if (S.adj != null) onTick(p + (S.cal || 0), 0); };
  const open = () => {
    const w = ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
    w.onopen = () => { retry = 0; w.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'index-tickers', instId: m.ref }] })); clearInterval(ping); ping = setInterval(() => { try { w.send('ping'); } catch {} }, 20000); };
    w.onmessage = ev => { if (ev.data === 'pong') return; let j; try { j = JSON.parse(ev.data); } catch { return; } if (j.data && j.data[0] && j.data[0].idxPx) push(+j.data[0].idxPx); };
    w.onclose = w.onerror = () => { if (w._gone) return; w._gone = true; clearInterval(ping); if (!dead) timer = setTimeout(open, Math.min(15000, 1500 * ++retry)); };
  };
  try { open(); } catch {}
  const tick = async () => { if (!spotFresh()) { try { push(await fetchSpot(m.ref)); } catch {} } if (!dead) poll = setTimeout(tick, 2000); };   // REST fallback while the stream is silent
  poll = setTimeout(tick, 4000);
  SPOT.stop = () => { dead = true; clearTimeout(timer); clearTimeout(poll); clearInterval(ping); try { ws.close(); } catch {} };
}
function onTick(price, tMs) {                     // every trade: move the last candle's close (and high / low) and the header price immediately
  const n = S.data.length; if (!n || !(price > 0)) return;
  const last = S.data[n - 1]; if (tMs && tMs / 1000 >= last.time + iv()) return;     // belongs to a candle that has not been announced yet
  if (price === last.close) return;
  last.close = price; if (price > last.high) last.high = price; if (price < last.low) last.low = price;
  scheduleInd(); liveRender();
}
/* ---- Update speed: "steady" shows the live candle + header price at most once per S.steady ms (the data itself still updates every tick) ---- */
let liveTimer = 0, liveLast = 0;
function doLiveRender() {
  liveLast = performance.now(); liveTimer = 0;
  const last = S.data[S.data.length - 1]; if (!last) return;
  candle.update({ time: last.time, open: last.open, high: last.high, low: last.low, close: last.close });
  if (IS.vol) IS.vol.update(volPoint(last));
  updatePrice(last.close); if (!hoverBar) updateLegend();
}
function liveRender() {
  if (!S.steady) return doLiveRender();
  const wait = S.steady - (performance.now() - liveLast);
  if (wait <= 0) doLiveRender(); else if (!liveTimer) liveTimer = setTimeout(doLiveRender, wait);
}
function onBar(bar) {
  const shift = (S.cal || 0) - (S.adj || 0);                              // raw feed -> displayed prices (spot alignment + your own match)
  if (bar.tick != null) { if (S.adj != null && spotFresh()) return; return onTick(bar.tick + shift, bar.t); }   // aligned symbols follow the spot ticks
  if (!S.data.length) return;
  if (shift) bar = { time: bar.time, open: bar.open + shift, high: bar.high + shift, low: bar.low + shift, close: bar.close + shift, volume: bar.volume };
  if (S.adj != null) {
    const cur = S.data[S.data.length - 1], sp = SPOT.price == null ? null : SPOT.price + (S.cal || 0);
    if (spotFresh() && cur) {
      if (bar.time === cur.time) { cur.volume = bar.volume; if (IS.vol) IS.vol.update(volPoint(cur)); return; }   // price comes from the spot ticks, only volume from the futures candle
      if (bar.time > cur.time) { bar.close = sp; bar.high = Math.max(bar.high, sp); bar.low = Math.min(bar.low, sp); }
    }
  }
  const last = S.data[S.data.length - 1];
  if (bar.time === last.time) S.data[S.data.length - 1] = bar;
  else if (bar.time > last.time) S.data.push(bar);
  else { // an earlier bar re-sent by polling: refresh it if it changed
    const i = S.data.length - 1 - Math.round((last.time - bar.time) / iv(0));
    const o = S.data[i];
    if (o && o.time === bar.time && (o.close !== bar.close || o.high !== bar.high || o.low !== bar.low)) { S.data[i] = bar; candle.setData(S.data); scheduleInd(); }
    return;
  }
  scheduleInd(); liveRender();
}
let tickerT = 0, t24 = null;
async function loadTicker() {
  clearTimeout(tickerT); const tok = loadTok;
  try { const t = await PROV[S.m.p].ticker(S.m); if (tok !== loadTok) return; if (t && S.data.length && t.chg > -99) t.base = S.data[S.data.length - 1].close / (1 + t.chg / 100); t24 = t; } catch { if (tok !== loadTok) return; t24 = null; }
  renderTicker();
  tickerT = setTimeout(loadTicker, 30000);
}
function renderTicker() {
  const d = S.data, last = d.length ? d[d.length - 1].close : null; if (last == null) return;
  let t = t24, ch = null, tip = '';
  if (S.m.p === 'fx') { const prev = d.length > 1 ? d[d.length - 2].close : last; ch = (last - prev) / prev * 100; tip = 'Change vs previous ECB reference rate'; }
  else if (t && !isNaN(t.chg)) { ch = t.chg; tip = `24h high ${fmtP(t.hi)} · low ${fmtP(t.lo)} · volume ${fmtVol(t.vol)}`; }
  else { const ref = d[Math.max(0, d.length - 1 - Math.round(86400 / iv()))]; ch = (last - ref.close) / ref.close * 100; tip = 'Change over the last 24h'; }
  const el = $('#tk-chg'), pe = $('#tk-price');
  pe.textContent = fmtP(S.steady && shownPrice != null ? shownPrice : last);     // steady mode: keep the paced price
  if (ch == null || isNaN(ch)) { el.textContent = ''; pe.className = 'tk-price'; return; }
  el.textContent = `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`; el.className = 'tk-chg ' + (ch >= 0 ? 'up' : 'down');
  pe.className = 'tk-price ' + (ch >= 0 ? 'up' : 'down'); $('#ticker').title = tip;
}
/* ---- "Match to MT5 / TradingView": you type the price your platform shows; we save the difference for this symbol ---- */
function applyCal(delta) {
  const last = S.data[S.data.length - 1]; if (!last) return;
  if (!delta || !isFinite(delta)) return;
  if (Math.abs(delta) > last.close * 0.03) { toast('That price is too far from this chart to be the same market'); return false; }
  adjustBars(S.data, -delta); if (MTF.data) { adjustBars(MTF.data, -delta); MTF.trend = computeTrend(MTF.data, S.bcfg.pv); }
  S.cal = Math.round(((S.cal || 0) + delta) * 1e8) / 1e8; store.set('cal.' + S.symbol, S.cal);
  S.drawings.forEach(d => d.pts.forEach(pt => { pt.p += delta; })); saveDrawings();           // keep your drawings on the same candles
  candle.setData(S.data); fillIndicators(); updatePrice(S.data[S.data.length - 1].close); updateLegend(); dirty = true;
  return true;
}
function buildCal() {
  const btn = $('#btn-cal'); if (!btn) return;
  const pop = document.createElement('div'); pop.id = 'cal-pop'; pop.hidden = true;
  pop.innerHTML = `<strong>Match price &amp; speed</strong>
    <p>Type the price your MT5 or TradingView shows for <b id="cal-sym"></b> <u>right now</u>. The whole chart shifts by the difference and the shift is remembered for this symbol.</p>
    <div class="cal-row"><input id="cal-in" type="number" step="any" inputmode="decimal" placeholder="price on MT5 / TradingView"><button id="cal-go" class="btn primary">Match</button></div>
    <div class="cal-info">Chart price now: <b id="cal-ours"></b> · shift in use: <b id="cal-cur"></b> <button id="cal-reset" class="btn">Reset</button></div>
    <div class="cal-speed"><label>Price update speed <select id="cal-speed"><option value="0">Real-time (every tick)</option><option value="1000">Steady (once per second)</option><option value="3000">Calm (every 3 seconds)</option></select></label></div>
    <small>Brokers' gold / forex feeds differ from each other by a small fixed amount, so each platform needs its own match. Candles move together with the live price afterwards.</small>`;
  document.body.appendChild(pop);
  const refresh = () => { $('#cal-sym').textContent = S.symbol; const l = S.data[S.data.length - 1]; $('#cal-ours').textContent = l ? fmtP(l.close) : '-'; $('#cal-cur').textContent = S.cal ? (S.cal > 0 ? '+' : '') + fmtP(S.cal) : 'none'; };
  btn.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) { const r = btn.getBoundingClientRect(); pop.style.top = r.bottom + 6 + 'px'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 348)) + 'px'; refresh(); $('#cal-in').focus(); } });
  pop.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('click', () => { pop.hidden = true; });
  const go = () => { const v = parseFloat($('#cal-in').value), l = S.data[S.data.length - 1]; if (!isFinite(v) || !l) return toast('Type the price you see on MT5 / TradingView'); if (applyCal(v - l.close)) { toast(`Matched: chart now shows ${fmtP(S.data[S.data.length - 1].close)}`); $('#cal-in').value = ''; refresh(); } };
  $('#cal-speed').value = String(S.steady || 0);
  $('#cal-speed').addEventListener('change', e => { S.steady = +e.target.value; store.set('steady', S.steady); doLiveRender(); toast(S.steady ? `Steady: price shown once every ${S.steady / 1000}s` : 'Real-time: every tick'); });
  $('#cal-go').addEventListener('click', go);
  $('#cal-in').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $('#cal-reset').addEventListener('click', () => { if (!S.cal) return toast('No shift in use'); applyCal(-S.cal); S.cal = 0; store.set('cal.' + S.symbol, 0); toast('Shift removed'); refresh(); });
}
let shownPrice = null;
function updatePrice(p) {
  const el = $('#tk-price'); el.textContent = fmtP(p);
  if (shownPrice != null && p !== shownPrice) { el.classList.remove('tk-up', 'tk-dn'); void el.offsetWidth; el.classList.add(p > shownPrice ? 'tk-up' : 'tk-dn'); }
  shownPrice = p;
  if (S.m.p !== 'fx' && t24 && t24.base) {                            // 24h change follows the live price
    const ch = (p / t24.base - 1) * 100, c = $('#tk-chg');
    c.textContent = `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`; c.className = 'tk-chg ' + (ch >= 0 ? 'up' : 'down');
  }
}

/* ======================================================================
   Legend (OHLC)
   ====================================================================== */
let hoverBar = null;
chart.subscribeCrosshairMove(p => { hoverBar = p.time ? (p.seriesData.get(candle) || null) : null; if (hoverBar) hoverBar.volume = S.data.find(b => b.time === p.time)?.volume; updateLegend(); });
function updateLegend() {
  const b = hoverBar || S.data[S.data.length - 1]; if (!b) return;
  const cls = b.close >= b.open ? 'up' : 'down';
  const chg = ((b.close - b.open) / b.open * 100);
  $('#legend').innerHTML = `<b>${S.symbol} · ${S.tf}</b>` + (S.cal ? `<span class="muted" title="Price shifted by ${fmtP(S.cal)} to match your MT5 / TradingView (click the target button next to the price to change)">matched</span>` : '') + (S.adj != null ? `<span class="muted" title="Price aligned to the live spot index (OKX ${S.m.ref}), like MT5 / TradingView. The raw futures price runs ${fmtP(S.adj)} away from spot.">≈ spot</span>` : '') +
    `<span><span class="k">O</span><span class="${cls}">${fmtP(b.open)}</span></span>` +
    `<span><span class="k">H</span><span class="${cls}">${fmtP(b.high)}</span></span>` +
    `<span><span class="k">L</span><span class="${cls}">${fmtP(b.low)}</span></span>` +
    `<span><span class="k">C</span><span class="${cls}">${fmtP(b.close)}</span></span>` +
    `<span class="${cls}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>` +
    (b.volume > 0 ? `<span><span class="k">Vol</span>${fmtVol(b.volume)}</span>` : '');
}

/* ======================================================================
   Overlay canvas – coordinate mapping
   ====================================================================== */
let cw = 0, ch = 0, dpr = 1, dirty = true, lastSig = '';
const iv = () => TF_SEC[S.tf];
// time <-> logical bar index; interpolates across gaps (weekends) and extrapolates past both ends
function t2l(t) {
  const d = S.data, n = d.length; if (!n) return null;
  if (t <= d[0].time) return (t - d[0].time) / iv();
  if (t >= d[n - 1].time) return n - 1 + (t - d[n - 1].time) / iv();
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d[mid].time <= t) lo = mid; else hi = mid; }
  return lo + (t - d[lo].time) / (d[lo + 1].time - d[lo].time);
}
function l2t(l) {
  const d = S.data, n = d.length; if (!n) return null;
  if (l <= 0) return d[0].time + l * iv();
  if (l >= n - 1) return d[n - 1].time + (l - (n - 1)) * iv();
  const i = Math.floor(l); return d[i].time + (l - i) * (d[i + 1].time - d[i].time);
}
// logicalToCoordinate only understands whole bar indexes (fractions return 0), so interpolate between neighbouring bars
const t2x = t => {
  const l = t2l(t); if (l == null) return null;
  const i = Math.floor(l), f = l - i, a = ts.logicalToCoordinate(i); if (a == null) return null;
  if (f < 1e-6) return a;
  const b = ts.logicalToCoordinate(i + 1); return b == null ? a : a + f * (b - a);
};
const x2t = x => { const l = ts.coordinateToLogical(x); return l == null ? null : l2t(l); };
const p2y = p => candle.priceToCoordinate(p);
const y2p = y => candle.coordinateToPrice(y);
const px = pt => ({ x: t2x(pt.t), y: p2y(pt.p) });

function sizeCheck(force) {
  const psw = chart.priceScale('right').width();
  const w = Math.max(0, wrap.clientWidth - psw), h = chart.panes()[0] ? chart.panes()[0].getHeight() : wrap.clientHeight;
  const r = window.devicePixelRatio || 1;
  if (force || w !== cw || h !== ch || r !== dpr) {
    cw = w; ch = h; dpr = r;
    canvas.width = Math.max(1, Math.round(cw * dpr)); canvas.height = Math.max(1, Math.round(ch * dpr));
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; placeScalpUI();
    dirty = true;
  }
}
function signature() {
  const lc = S.data.length ? S.data[S.data.length - 1].close : 1;
  return [ts.logicalToCoordinate(0), ts.logicalToCoordinate(100), candle.priceToCoordinate(lc), candle.priceToCoordinate(lc * 1.37), S.data.length].join('|');
}
function frame() {
  requestAnimationFrame(frame);
  sizeCheck();
  const sg = signature();
  if (dirty || sg !== lastSig) { lastSig = sg; dirty = false; render(); }
}

/* ======================================================================
   Drawings
   ====================================================================== */
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIBC = ['#9aa5b4', '#ef5350', '#ff9800', '#66bb6a', '#26c6da', '#5c8dff', '#9aa5b4'];
const NEEDS = { trend: 2, ray: 2, hline: 1, vline: 1, rect: 2, fib: 2, measure: 2, text: 1, brush: 0 };
let undoStack = [], creating = null, drag = null;
const uid = () => Math.random().toString(36).slice(2, 9);
const dkey = () => 'draw.' + S.symbol;
function loadDrawings() { S.drawings = store.get(dkey(), []); S.selected = null; undoStack = []; syncStyleUI(); }
function saveDrawings() { store.set(dkey(), S.drawings); }
function pushUndo() { undoStack.push(JSON.stringify(S.drawings)); if (undoStack.length > 60) undoStack.shift(); }
function undo() { if (!undoStack.length) return toast('Nothing to undo'); S.drawings = JSON.parse(undoStack.pop()); S.selected = null; saveDrawings(); dirty = true; }
function select(id) { S.selected = id; syncStyleUI(); dirty = true; }
function delSelected() { if (!S.selected) return; pushUndo(); S.drawings = S.drawings.filter(d => d.id !== S.selected); S.selected = null; saveDrawings(); dirty = true; }
function clearAll() { if (!S.drawings.length) return; if (!confirm(`Delete all ${S.drawings.length} drawings on ${S.symbol}?`)) return; pushUndo(); S.drawings = []; S.selected = null; saveDrawings(); dirty = true; }

function snapPt(x, y) {
  const l = ts.coordinateToLogical(x); if (l == null) return null;
  const i = Math.round(l), b = S.data[i]; if (!b) return null;
  const bx = ts.logicalToCoordinate(i); if (bx == null || Math.abs(bx - x) > 24) return null;
  let best = null, bd = 20;
  for (const v of [b.open, b.high, b.low, b.close]) { const vy = p2y(v); if (vy == null) continue; const dd = Math.abs(vy - y); if (dd < bd) { bd = dd; best = v; } }
  return best == null ? null : { t: b.time, p: best };
}
function toPt(x, y, useSnap) {
  if (useSnap && S.snap) { const s = snapPt(x, y); if (s) return s; }
  const t = x2t(x), p = y2p(y);
  return t == null || p == null ? null : { t, p };
}

/* --- rendering --- */
function render() { try { renderInner(); } catch (e) { console.warn('draw error', e); ctx.restore(); } }
function renderInner() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
  drawVP(); drawMtf(); drawSigBoxes(); drawOB(); drawLiq(); drawNewsLines(); drawBTL(); drawScalpLines();
  for (const d of S.drawings) drawShape(d, d.id === S.selected);
  if (creating) drawShape(creating.d, true, true);
  ctx.restore();
}
function seg(a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
function extendRay(a, b) { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return { x: a.x + dx / L * 20000, y: a.y + dy / L * 20000 }; }
function tag(text, x, y, color, align = 'left') {
  ctx.font = '11.5px system-ui,sans-serif'; const w = ctx.measureText(text).width + 10, h = 18;
  const rx = align === 'right' ? x - w : x;
  ctx.fillStyle = color; ctx.globalAlpha = .92; ctx.beginPath(); ctx.roundRect(rx, y - h / 2, w, h, 4); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(text, rx + 5, y + .5);
}
function fmtDur(sec) {
  sec = Math.abs(sec); const m = sec / 60, h = m / 60, d = h / 24;
  return d >= 1 ? `${d.toFixed(d < 10 ? 1 : 0)}d` : h >= 1 ? `${h.toFixed(1)}h` : `${Math.round(m)}m`;
}
function drawShape(d, sel, preview) {
  const P = d.pts.map(px);
  if (!P.length || P.some(p => p.x == null || p.y == null)) return;
  const c = ctx, lab = THEMES[S.theme].label;
  c.save();
  c.lineWidth = d.width || 2; c.strokeStyle = d.color; c.fillStyle = d.color; c.lineJoin = c.lineCap = 'round';
  if (d.dash) c.setLineDash([6, 5]);
  const a = P[0], b = P[1] || P[0];
  switch (d.type) {
    case 'trend': seg(a, b); break;
    case 'ray': seg(a, extendRay(a, b)); break;
    case 'hline': seg({ x: 0, y: a.y }, { x: cw, y: a.y }); c.setLineDash([]); tag(fmtP(d.pts[0].p), cw - 2, a.y, d.color, 'right'); break;
    case 'vline': seg({ x: a.x, y: 0 }, { x: a.x, y: ch }); break;
    case 'rect': {
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
      c.globalAlpha = .14; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h); break;
    }
    case 'fib': {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x) < x1 + 60 ? x1 + 60 : Math.max(a.x, b.x);
      const pr = l => d.pts[1].p - (d.pts[1].p - d.pts[0].p) * l;
      let prevY = null;
      FIB.forEach((l, i) => {
        const y = p2y(pr(l)); if (y == null) return;
        c.strokeStyle = FIBC[i]; c.lineWidth = 1.3;
        if (prevY != null) { c.globalAlpha = .07; c.fillStyle = FIBC[i]; c.fillRect(x1, Math.min(y, prevY), x2 - x1, Math.abs(y - prevY)); c.globalAlpha = 1; }
        seg({ x: x1, y }, { x: x2, y });
        c.fillStyle = FIBC[i]; c.font = '11.5px system-ui,sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
        c.fillText(`${l}  (${fmtP(pr(l))})`, x1 + 4, y - 2);
        prevY = y;
      });
      c.setLineDash([4, 4]); c.strokeStyle = d.color; c.lineWidth = 1; seg(a, b); break;
    }
    case 'measure': {
      const dp = d.pts[1].p - d.pts[0].p, pc = dp / d.pts[0].p * 100, up = dp >= 0, col = up ? UP : DOWN;
      c.strokeStyle = col; c.fillStyle = col;
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
      c.globalAlpha = .13; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.setLineDash([]);
      seg({ x: (a.x + b.x) / 2, y: a.y }, { x: (a.x + b.x) / 2, y: b.y }); seg({ x: a.x, y: (a.y + b.y) / 2 }, { x: b.x, y: (a.y + b.y) / 2 });
      const bars = Math.round(t2l(d.pts[1].t) - t2l(d.pts[0].t));
      const txt = `${up ? '+' : ''}${fmtP(dp)} (${up ? '+' : ''}${pc.toFixed(2)}%)  ·  ${bars} bars  ·  ${fmtDur(d.pts[1].t - d.pts[0].t)}`;
      c.font = '12px system-ui,sans-serif'; const tw = c.measureText(txt).width + 14;
      const tx = Math.min(Math.max((a.x + b.x) / 2 - tw / 2, 4), Math.max(4, cw - tw - 4)), ty = up ? y - 14 : y + h + 14;
      c.globalAlpha = .95; c.beginPath(); c.roundRect(tx, ty - 11, tw, 22, 5); c.fill(); c.globalAlpha = 1;
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(txt, tx + 7, ty + .5); break;
    }
    case 'text': {
      c.font = `600 ${14 + (d.width - 2) * 2}px system-ui,sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
      const w = c.measureText(d.text).width; c.fillStyle = THEMES[S.theme].bg; c.globalAlpha = .6; c.fillRect(a.x - 3, a.y - 11, w + 6, 22); c.globalAlpha = 1;
      c.fillStyle = d.color; c.fillText(d.text, a.x, a.y + 1); break;
    }
    case 'brush': {
      c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); break;
    }
  }
  c.restore();
  if (sel && !preview) {
    c.save(); c.lineWidth = 2; c.fillStyle = THEMES[S.theme].bg; c.strokeStyle = d.color;
    for (const h of handles(d, P)) { c.beginPath(); c.arc(h.x, h.y, 5.5, 0, 6.283); c.fill(); c.stroke(); }
    c.restore();
  }
}
function handles(d, P) {
  if (d.type === 'brush') return [P[0], P[P.length - 1]];
  if (d.type === 'hline') return [{ x: Math.max(20, Math.min(cw - 70, cw * .3)), y: P[0].y }];
  if (d.type === 'vline') return [{ x: P[0].x, y: Math.min(ch - 20, ch * .3) }];
  return P;
}

/* --- hit testing --- */
function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  let t = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function hitBody(d, P, x, y) {
  const T = 8, p = { x, y }, a = P[0], b = P[1] || P[0];
  switch (d.type) {
    case 'trend': return distSeg(p, a, b) <= T;
    case 'ray': return distSeg(p, a, extendRay(a, b)) <= T;
    case 'hline': return Math.abs(y - a.y) <= T;
    case 'vline': return Math.abs(x - a.x) <= T;
    case 'rect': case 'measure': {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      return x >= x1 - T && x <= x2 + T && y >= y1 - T && y <= y2 + T;
    }
    case 'fib': {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x) < x1 + 60 ? x1 + 60 : Math.max(a.x, b.x);
      if (x < x1 - T || x > x2 + T) return false;
      return FIB.some(l => { const yy = p2y(d.pts[1].p - (d.pts[1].p - d.pts[0].p) * l); return yy != null && Math.abs(y - yy) <= T; });
    }
    case 'text': { ctx.font = `600 ${14 + (d.width - 2) * 2}px system-ui,sans-serif`; const w = ctx.measureText(d.text).width; return x >= a.x - 6 && x <= a.x + w + 6 && Math.abs(y - a.y) <= 14; }
    case 'brush': for (let i = 1; i < P.length; i++) if (distSeg(p, P[i - 1], P[i]) <= T) return true; return false;
  }
  return false;
}
function hitAny(x, y) {
  const sel = S.drawings.find(d => d.id === S.selected);
  if (sel) {
    const P = sel.pts.map(px);
    if (!P.some(p => p.x == null || p.y == null)) {
      const H = handles(sel, P);
      for (let i = 0; i < H.length; i++) if (Math.hypot(H[i].x - x, H[i].y - y) <= 11) {
        const idx = sel.type === 'brush' ? (i ? sel.pts.length - 1 : 0) : i;
        return { d: sel, handle: (sel.type === 'hline' || sel.type === 'vline' || sel.type === 'brush') ? null : idx };
      }
    }
  }
  for (let i = S.drawings.length - 1; i >= 0; i--) {
    const d = S.drawings[i], P = d.pts.map(px);
    if (P.some(p => p.x == null || p.y == null)) continue;
    if (hitBody(d, P, x, y)) return { d, handle: null };
  }
  return null;
}

/* --- interaction --- */
const evXY = e => { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e; const r = canvas.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
const inside = ({ x, y }) => x >= 0 && y >= 0 && x <= cw && y <= ch;

function onDown(e) {
  if (e.type === 'mousedown' && e.button !== 0) return;
  const m = evXY(e);
  if (S.tool === 'cursor') {
    if (!inside(m)) return;
    const h = hitAny(m.x, m.y);
    if (!h) { if (S.selected) select(null); return; }
    e.stopPropagation(); e.preventDefault();
    select(h.d.id); pushUndo();
    drag = { id: h.d.id, handle: h.handle, sx: m.x, sy: m.y, orig: h.d.pts.map(px), moved: false };
    addWin();
    return;
  }
  e.stopPropagation(); e.preventDefault();
  if (!inside(m)) return;
  const pt = toPt(m.x, m.y, true); if (!pt) return;
  if (creating && creating.mode === 'click') { creating.d.pts[1] = pt; finishCreate(); return; }
  if (S.tool === 'text') {
    const txt = prompt('Text note:'); if (txt && txt.trim()) { pushUndo(); addDrawing({ type: 'text', pts: [pt], text: txt.trim().slice(0, 80) }); }
    endTool(); return;
  }
  const n = NEEDS[S.tool];
  if (n === 1) { pushUndo(); addDrawing({ type: S.tool, pts: [pt] }); endTool(); return; }
  creating = { d: newDraw(S.tool, n === 2 ? [pt, pt] : [pt]), mode: 'drag', sx: m.x, sy: m.y, moved: false };
  addWin();
}
function onMove(e) {
  const m = evXY(e);
  if (drag) {
    if (e.cancelable) e.preventDefault();
    const dx = m.x - drag.sx, dy = m.y - drag.sy; if (Math.hypot(dx, dy) > 2) drag.moved = true;
    const d = S.drawings.find(z => z.id === drag.id); if (!d) return;
    if (drag.handle != null) {
      const pt = toPt(drag.orig[drag.handle].x + dx, drag.orig[drag.handle].y + dy, true); if (pt) d.pts[drag.handle] = pt;
    } else {
      const np = drag.orig.map(o => toPt(o.x + dx, o.y + dy, false)); if (np.every(Boolean)) d.pts = np;
    }
    dirty = true; return;
  }
  if (creating) {
    if (e.cancelable) e.preventDefault();
    const pt = toPt(Math.max(0, Math.min(cw, m.x)), Math.max(0, Math.min(ch, m.y)), creating.d.type !== 'brush'); if (!pt) return;
    if (Math.hypot(m.x - creating.sx, m.y - creating.sy) > 6) creating.moved = true;
    if (creating.d.type === 'brush') { if (creating.moved) creating.d.pts.push(pt); } else creating.d.pts[1] = pt;
    dirty = true;
  }
}
function onUp() {
  if (drag) { const moved = drag.moved; if (!moved) undoStack.pop(); drag = null; saveDrawings(); removeWin(); dirty = true; return; }
  if (creating) {
    if (creating.moved || creating.d.type === 'brush') { if (creating.d.type === 'brush' && creating.d.pts.length < 2) { cancelCreate(); return; } finishCreate(); }
    else { creating.mode = 'click'; toast('Now click where it should end'); }
  }
}
function addWin() { removeWin(); window.addEventListener('mousemove', onMove, { passive: false }); window.addEventListener('mouseup', onUp); window.addEventListener('touchmove', onMove, { passive: false }); window.addEventListener('touchend', onUp); window.addEventListener('touchcancel', onUp); }
function removeWin() { if (drag || (creating && creating.mode === 'drag')) { /* keep until finished */ } if (!drag && !creating) { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp); window.removeEventListener('touchcancel', onUp); } }
function newDraw(type, pts) { return { id: uid(), type, pts, color: S.color, width: S.width, dash: false }; }
function addDrawing(o) { const d = Object.assign(newDraw(o.type, o.pts), o); S.drawings.push(d); S.selected = d.id; saveDrawings(); syncStyleUI(); dirty = true; return d; }
function finishCreate() { pushUndo(); const d = creating.d; creating = null; removeWin(); S.drawings.push(d); S.selected = d.id; saveDrawings(); endTool(); dirty = true; }
function cancelCreate() { creating = null; removeWin(); dirty = true; }
function endTool() { if (!S.lock) setTool('cursor'); else dirty = true; }

wrap.addEventListener('mousedown', onDown, { capture: true, passive: false });
wrap.addEventListener('touchstart', onDown, { capture: true, passive: false });
wrap.addEventListener('mousemove', e => {
  if (S.tool !== 'cursor' || drag) return;
  const m = evXY(e); wrap.classList.toggle('hovering', inside(m) && !!hitAny(m.x, m.y));
});
wrap.addEventListener('mouseleave', () => wrap.classList.remove('hovering'));
wrap.addEventListener('dblclick', e => {
  if (S.tool !== 'cursor') return; const m = evXY(e); const h = inside(m) && hitAny(m.x, m.y);
  if (h && h.d.type === 'text') { const t = prompt('Edit text:', h.d.text); if (t && t.trim()) { pushUndo(); h.d.text = t.trim().slice(0, 80); saveDrawings(); dirty = true; } }
});

window.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === 'Escape') { if (creating) cancelCreate(); setTool('cursor'); select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && S.selected) { e.preventDefault(); delSelected(); }
  else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
    const hot = { v: 'cursor', t: 'trend', r: 'ray', h: 'hline', l: 'vline', b: 'rect', f: 'fib', p: 'brush', n: 'text', m: 'measure' };
    if (hot[e.key.toLowerCase()] && document.activeElement.tagName !== 'INPUT') setTool(hot[e.key.toLowerCase()]);
  }
});

/* ======================================================================
   Toolbar UI
   ====================================================================== */
const I = {
  cursor: '<path d="M6 3l12 7-5.5 1.8L16 19l-2.6 1.2-3.5-7.2L6 17z"/>',
  trend: '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M6.6 17.4L17.4 6.6"/>',
  ray: '<circle cx="5" cy="18" r="2"/><path d="M6.7 16.8L21 6"/><path d="M16 5.5l5 .5-.6 5"/>',
  hline: '<path d="M3 12h18"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  vline: '<path d="M12 3v18"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
  fib: '<path d="M3 5h18M3 10h18M3 15h18M3 20h18" /><path d="M6 20L18 5" stroke-dasharray="2 2"/>',
  brush: '<path d="M3 17c3-7 5 3 8-2.5s5-5.5 10-7.5"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  measure: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  clear: '<path d="M5 5l14 14M19 5L5 19"/>',
  magnet: '<path d="M5 4v8a7 7 0 0014 0V4h-4v8a3 3 0 01-6 0V4z"/><path d="M5 8h4M15 8h4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  log: '<path d="M4 20c4 0 5-12 9-12 3 0 3 5 7 5"/><path d="M4 4v16"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" class="ic">${I[k]}</svg>`;
const TOOLS = [['cursor','Select / move (V)'],['trend','Trend line (T)'],['ray','Ray (R)'],['hline','Horizontal line (H)'],['vline','Vertical line (L)'],['rect','Rectangle (B)'],['fib','Fib retracement (F)'],['brush','Brush (P)'],['text','Text note (N)'],['measure','Measure (M)']];
function buildTools() {
  const box = $('#tools'); let h = '';
  TOOLS.forEach(([k, t], i) => { h += `<button class="tbtn" data-tool="${k}" title="${t}" aria-label="${t}">${ico(k)}</button>`; if (i === 0) h += '<div class="tsep"></div>'; });
  h += '<div class="tsep"></div>';
  h += `<input type="color" id="t-color" class="tcolor" title="Drawing color" aria-label="Drawing color" value="${S.color}">`;
  h += `<select id="t-width" class="twidth" title="Line width" aria-label="Line width">${[1,2,3,4].map(w => `<option value="${w}">${w}px</option>`).join('')}</select>`;
  h += '<div class="tsep"></div>';
  h += `<button class="tbtn" id="a-undo" title="Undo (Ctrl+Z)" aria-label="Undo">${ico('undo')}</button>`;
  h += `<button class="tbtn" id="a-del" title="Delete selected (Del)" aria-label="Delete selected">${ico('trash')}</button>`;
  h += `<button class="tbtn" id="a-clear" title="Remove all drawings" aria-label="Remove all drawings">${ico('clear')}</button>`;
  h += '<div class="tsep"></div>';
  h += `<button class="tbtn" id="a-snap" title="Magnet: snap to candle highs/lows" aria-label="Magnet">${ico('magnet')}</button>`;
  h += `<button class="tbtn" id="a-lock" title="Keep drawing mode on" aria-label="Keep tool active">${ico('lock')}</button>`;
  h += `<button class="tbtn" id="a-log" title="Log scale" aria-label="Log scale">${ico('log')}</button>`;
  h += `<button class="tbtn" id="a-fit" title="Reset view" aria-label="Reset view">${ico('fit')}</button>`;
  box.innerHTML = h;
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) return setTool(S.tool === b.dataset.tool && b.dataset.tool !== 'cursor' ? 'cursor' : b.dataset.tool);
    switch (b.id) {
      case 'a-undo': undo(); break;
      case 'a-del': delSelected(); break;
      case 'a-clear': clearAll(); break;
      case 'a-snap': S.snap = !S.snap; store.set('snap', S.snap); toast('Magnet ' + (S.snap ? 'on' : 'off')); break;
      case 'a-lock': S.lock = !S.lock; toast(S.lock ? 'Drawing mode stays on (Esc to stop)' : 'Tool resets after each drawing'); break;
      case 'a-log': S.log = !S.log; store.set('log', S.log); applyLog(); break;
      case 'a-fit': fitView(); break;
    }
    syncToggles();
  });
  $('#t-color').addEventListener('input', e => { S.color = e.target.value; store.set('color', S.color); const d = sel(); if (d) { d.color = S.color; saveDrawings(); dirty = true; } });
  $('#t-width').addEventListener('change', e => { S.width = +e.target.value; store.set('width', S.width); const d = sel(); if (d) { d.width = S.width; saveDrawings(); dirty = true; } });
  $('#t-width').value = S.width;
  syncToggles(); setTool('cursor');
}
const sel = () => S.drawings.find(d => d.id === S.selected);
function setTool(t) {
  if (creating && t !== S.tool) cancelCreate();
  S.tool = t;
  document.querySelectorAll('.tbtn[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  wrap.classList.toggle('drawing', t !== 'cursor');
  if (t !== 'cursor') { select(null); const hint = { measure: 'Click and drag to measure a move', brush: 'Press and drag to draw freehand', text: 'Click where the note goes', hline: 'Click to place a price level', vline: 'Click to place a time marker' }[t]; toast(hint || 'Click (or press and drag) from start to end'); }
}
function syncToggles() {
  $('#a-snap').classList.toggle('on', S.snap); $('#a-lock').classList.toggle('on', S.lock); $('#a-log').classList.toggle('on', S.log);
}
function syncStyleUI() {
  const d = sel(); if (d) { $('#t-color').value = d.color.length === 7 ? d.color : S.color; $('#t-width').value = d.width; }
  $('#a-del').disabled = !d;
}
function applyLog() { chart.priceScale('right').applyOptions({ mode: S.log ? 1 : 0 }); dirty = true; }

/* ======================================================================
   Scalp signals: stats tables, on-chart TP/SL lines, notifications
   ====================================================================== */
function drawNewsLines() {   // upcoming / recent high-impact news (see news.js), times in Cambodia
  const L = window.MCNews && window.MCNews.lines(); if (!L || !L.length) return;
  ctx.save(); ctx.lineWidth = 1.2;
  for (const l of L) {
    const x = t2x(l.t); if (x == null || x < 0 || x > cw) continue;
    const col = l.hot ? '#ff9800' : '#b07a3a';
    ctx.strokeStyle = col; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke(); ctx.setLineDash([]);
    tag((l.hot ? '🔥 ' : '') + l.text, x > cw - 150 ? x - 3 : x + 3, 12, col, x > cw - 150 ? 'right' : 'left');
  }
  ctx.restore();
}
function drawScalpLines() {
  const L = S.sc && S.sc.lines; if (!L || !IS.scalp) return;
  ctx.save(); ctx.lineWidth = 1.5;
  for (const l of L) {
    const x1 = t2x(l.t1), x2 = t2x(l.t2), y = p2y(l.p); if (x1 == null || x2 == null || y == null) continue;
    ctx.strokeStyle = l.col; ctx.setLineDash(l.dash ? [5, 4] : []);
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    if (l.text) { ctx.setLineDash([]); tag(l.text, x2 + 3, y, l.tag); }
  }
  ctx.restore();
}
const f2 = v => v == null ? '-' : v.toFixed(2);
function renderScalpUI(sc) {
  const a = $('#sc-stats'), b = $('#sc-sess'), g = i => sc.st[i];
  const ec = sc.expect == null ? '' : sc.expect >= 0 ? 'up' : 'down';
  a.innerHTML = `<table>
    <tr><td>Wins / Losses</td><td>${sc.wins} / ${sc.losses}</td></tr>
    <tr><td>Win rate</td><td>${sc.wr == null ? '-' : sc.wr.toFixed(1) + '%'}</td></tr>
    <tr><td>Avg win (pts)</td><td class="up">${sc.avgWin == null ? '-' : '+' + f2(sc.avgWin)}</td></tr>
    <tr><td>Avg loss (pts)</td><td class="down">${sc.avgLoss == null ? '-' : '-' + f2(sc.avgLoss)}</td></tr>
    <tr><td>Expectancy/trade</td><td class="${ec}">${sc.expect == null ? '-' : f2(sc.expect) + ' pts'}</td></tr>
    <tr><td>Profit factor</td><td class="${ec}">${f2(sc.pf)}</td></tr>
    <tr><td>TP/SL ratio</td><td>${+(S.scfg.tp / S.scfg.sl).toFixed(2)} : 1</td></tr></table>`;
  b.innerHTML = `Long W/L ${g(0)}/${g(1)}<br>Short W/L ${g(2)}/${g(3)}<br>Asia 00-07 ${g(4)}/${g(8)}<br>London 07-13 ${g(5)}/${g(9)}<br>NY 13-21 ${g(6)}/${g(10)}<br>Late 21-24 ${g(7)}/${g(11)}`;
  a.hidden = b.hidden = false; placeScalpUI();
}
function hideScalpUI() { $('#sc-stats').hidden = $('#sc-sess').hidden = true; }
function placeScalpUI() { for (const el of [$('#sc-stats'), $('#sc-sess')]) if (!el.hidden) el.style.top = Math.max(40, ch - el.offsetHeight - 8) + 'px'; }
function drawTrendOn(T, d, o) {
  ctx.save(); ctx.lineCap = 'round';
  for (const ln of T.lines) {
    if (!d[ln.i1] || !d[ln.i2]) continue;
    const x1 = t2x(d[ln.i1].time), y1 = p2y(ln.p1), x2 = t2x(d[ln.i2].time), y2 = p2y(ln.p2); if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
    let ex, ey;
    if (ln.endI == null) { const e = extendRay({ x: x1, y: y1 }, { x: x2, y: y2 }); ex = e.x; ey = e.y; }        // active line: extend to the current price and beyond
    else { ex = t2x(d[ln.endI].time); ey = p2y(ln.p1 + (ln.p2 - ln.p1) / (ln.i2 - ln.i1) * (ln.endI - ln.i1)); if (ex == null || ey == null) continue; }
    const falling = ln.p2 < ln.p1;
    // default style: falling resistance line = red, rising support line = green (thick); others orange / blue
    ctx.strokeStyle = ln.endI == null ? (o.res ? (ln.kind === 'res' ? o.res : o.sup) : ln.kind === 'res' ? (falling ? '#ff1744' : '#ff9800') : (!falling ? '#00e676' : '#42a5f5')) : (ln.dir > 0 ? UP : DOWN);
    ctx.lineWidth = ln.endI == null ? (o.w || (!o.res && ((ln.kind === 'res' && falling) || (ln.kind === 'sup' && !falling)) ? 3 : 1.8)) : (o.wBroken || 2.4); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle; for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 6.283); ctx.fill(); }
    if (o.label && x2 > 0 && x2 < cw) tag(o.label + (ln.kind === 'res' ? ' trend R' : ' trend S') + (ln.endI == null ? '' : ln.dir > 0 ? ' ↑' : ' ↓'), x2 + 8, y2 + (ln.kind === 'res' ? -12 : 12), ctx.strokeStyle);
  }
  ctx.restore();
}
function beepSig(buy) {
  if (!S.sgc.sound) return;
  try {
    const A = window.AudioContext || window.webkitAudioContext, c = new A(), g = c.createGain(); g.connect(c.destination);
    [buy ? 660 : 880, buy ? 880 : 660].forEach((f, k) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g);
      const t = c.currentTime + k * 0.22; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.start(t); o.stop(t + 0.21);
    });
  } catch {}
}
let sigTimer = 0;
function fireSig(x) {
  const b = S.data[x.i], buy = x.dir > 0, g = S.sg, tr = g.trades.find(z => z.i === x.i), tm = new Date(b.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const el = $('#sig-banner'); if (!el) return;
  el.className = buy ? 'buy' : 'sell';
  el.innerHTML = `<div><b>${buy ? '▲ BUY' : '▼ SELL'}</b> signal · ${S.symbol} ${S.tf}<span class="sg-levels">Entry ${fmtP(tr.entry)} · <i class="dn">SL ${fmtP(tr.sl)}</i> · <i class="up">TP ${fmtP(tr.tp)}</i> · R:R ${S.sgc.rr}</span><small>Stoch ${S.sgc.kl},${S.sgc.ks},${S.sgc.ds} (${g.K[x.i].toFixed(1)}) crossed ${buy ? 'up' : 'down'} from the ${buy ? S.sgc.lo : S.sgc.hi} zone · Momentum ${S.sgc.ml} ${buy ? 'rising' : 'falling'} · candle closed ${tm}</small></div><button aria-label="Dismiss">✕</button>`;
  el.hidden = false; clearTimeout(sigTimer); sigTimer = setTimeout(() => { el.hidden = true; }, 10 * 60000);
  beepSig(buy);
  if (S.sgc.notify && window.Notification && Notification.permission === 'granted') { try { new Notification(`${buy ? 'BUY' : 'SELL'} signal ${S.symbol} ${S.tf}`, { body: `Entry ${fmtP(tr.entry)} · SL ${fmtP(tr.sl)} · TP ${fmtP(tr.tp)} (R:R ${S.sgc.rr})` }); } catch {} }
}
function notifySig(g) {                          // alert when a signal prints on the newest closed candle
  const x = g.sigs[g.sigs.length - 1], key = x && x.i === g.end - 1 ? S.symbol + S.tf + S.data[x.i].time : null;
  if (S.sigSeen === undefined) { S.sigSeen = key; return; }
  if (key && key !== S.sigSeen) { S.sigSeen = key; fireSig(x); }
  const t = g.trades[g.trades.length - 1], rk = t && t.ri === g.end - 1 ? S.symbol + S.tf + S.data[t.ri].time : null;     // a trade just hit its TP / SL
  if (S.sigResSeen === undefined) S.sigResSeen = rk;
  else if (rk && rk !== S.sigResSeen && S.sgc.showBoxes) { S.sigResSeen = rk; toast(`${t.res === 'win' ? 'TP hit ✓' : 'SL hit ✗'} · ${t.dir > 0 ? 'BUY' : 'SELL'} ${S.symbol} ${S.tf} (entry ${fmtP(t.entry)})`); }
}
const SG_FIELDS = [['kl', 'Stochastic %K length', 2, 1], ['ks', '%K smoothing', 1, 1], ['ds', '%D smoothing', 1, 1], ['lo', 'Oversold level', 0, 1], ['hi', 'Overbought level', 50, 1], ['ml', 'Momentum length', 1, 1], ['look', 'Zone lookback (bars)', 1, 1], ['slLook', 'Stop-loss: lookback (bars)', 1, 1], ['slBuf', 'Stop-loss: buffer (x ATR)', 0, 0.05], ['slMin', 'Stop-loss: minimum size (x ATR)', 0.1, 0.1], ['rr', 'Take-profit R:R (reward : risk)', 0.5, 0.1], ['showN', 'Show last N trades', 1, 1]];
const SM_FIELDS = [['obk', 'Order block: impulse >= x ATR', 0.5, 0.1], ['strongK', 'Strong OB: impulse >= x ATR', 1, 0.1], ['tol', 'Equal highs/lows tolerance (x ATR)', 0.05, 0.05], ['bins', 'Volume profile rows', 10, 1]];
const BK_FIELDS = [['pv', 'Swing strength (bars each side)', 2, 1]];
function notifyScalp(sc) {                       // toast when a fresh signal appears on the newest closed candle
  const t = sc.trades[sc.trades.length - 1], key = t && t.i === S.data.length - (S.m.p === 'fx' ? 1 : 2) ? S.symbol + S.tf + S.data[t.i].time : null;
  if (S.scSeen === undefined) { S.scSeen = key; return; }
  if (key && key !== S.scSeen) { S.scSeen = key; toast(`${t.dir === 1 ? 'BUY' : 'SELL'} signal ${S.symbol} ${S.tf} @ ${fmtP(t.entry)} · TP ${fmtP(t.tp)} · SL ${fmtP(t.sl)}`); }
}
const SC_FIELDS = [['ef', 'Fast EMA', 2, 1], ['es', 'Slow EMA', 5, 1], ['atr', 'ATR length', 1, 1], ['sl', 'Stop loss (×ATR)', 0.1, 0.1], ['tp', 'Take profit (×ATR)', 0.1, 0.1],
  ['adx', 'ADX length', 1, 1], ['adxMin', 'Min ADX', 0, 1], ['rsi', 'RSI length', 2, 1], ['cool', 'Min bars between signals', 1, 1],
  ['lineBars', 'Bars to draw lines', 3, 1], ['showLast', 'Show last N signals', 1, 1], ['spread', 'Spread cost (points)', 0, 0.1]];

/* ======================================================================
   Header UI
   ====================================================================== */
function buildHeader() {
  $('#symbol').value = S.symbol;
  $('#tfs').innerHTML = TFS.map(([k]) => `<button data-tf="${k}">${k}</button>`).join('');
  $('#tfs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled || b.dataset.tf === S.tf) return; S.tf = b.dataset.tf; load(); });
  syncTfButtons();
  buildPicker(); buildCal();

  // indicators menu
  const menu = $('#ind-menu'), btn = $('#btn-ind');
  menu.querySelectorAll('input[data-ind]').forEach(i => { i.checked = !!S.ind[i.dataset.ind]; });
  btn.addEventListener('click', e => { e.stopPropagation(); menu.hidden = !menu.hidden; const r = btn.getBoundingClientRect(); menu.style.top = r.bottom + 6 + 'px'; menu.style.right = Math.max(8, innerWidth - r.right) + 'px'; btn.setAttribute('aria-expanded', String(!menu.hidden)); });
  menu.addEventListener('click', e => e.stopPropagation());
  menu.addEventListener('change', e => {
    const t = e.target, k = t.dataset.ind;
    if (k) { S.ind[k] = t.checked; store.set('ind', S.ind); syncIndicators(); return; }
    if (t.dataset.cfg) {
      const R = { slo: [0, 49, 2, 0], shi: [51, 100, 98, 0], zzd: [2, 200, 10, 1], zzv: [0, 100000, 5, 0], zzb: [0, 50, 3, 1] }[t.dataset.cfg];
      let v = parseFloat(t.value); if (isNaN(v)) v = R[2]; v = Math.max(R[0], Math.min(R[1], v)); if (R[3]) v = Math.round(v);
      S.cfg[t.dataset.cfg] = v; t.value = v; store.set('cfg', S.cfg);
      if ((t.dataset.cfg === 'slo' || t.dataset.cfg === 'shi') && IS.stoch) dropInd('stoch');
      syncIndicators();
    }
  });
  $('#sc-grid').innerHTML = SC_FIELDS.map(([k, l, mn, st]) => `<label>${l}<input type="number" data-sc="${k}" min="${mn}" step="${st}" value="${S.scfg[k]}"></label>`).join('') +
    `<label class="chk"><input type="checkbox" data-sc="longs"${S.scfg.longs ? ' checked' : ''}> Allow longs</label><label class="chk"><input type="checkbox" data-sc="shorts"${S.scfg.shorts ? ' checked' : ''}> Allow shorts</label>`;
  $('#sc-grid').addEventListener('change', e => {
    const t = e.target, k = t.dataset.sc; if (!k) return;
    if (t.type === 'checkbox') S.scfg[k] = t.checked;
    else { const f = SC_FIELDS.find(x => x[0] === k); let v = parseFloat(t.value); if (isNaN(v) || v < f[2]) v = f[2]; if (k === 'showLast') v = Math.min(50, Math.round(v)); if (st1(f)) v = Math.round(v); S.scfg[k] = v; t.value = v; }
    store.set('scfg', S.scfg); fillIndicators();
  });
  $('#mtf-grid').innerHTML = `<label>Timeframe<select data-mtf="tf">${['1h', '4h', '1d'].map(t => `<option value="${t}"${S.mtf.tf === t ? ' selected' : ''}>${t.toUpperCase()}</option>`).join('')}</select></label>` +
    `<label class="chk"><input type="checkbox" data-mtf="trend"${S.mtf.trend ? ' checked' : ''}> Trend lines (resistance / support)</label><label class="chk"><input type="checkbox" data-mtf="hl"${S.mtf.hl ? ' checked' : ''}> Previous candle high / low</label><label class="chk"><input type="checkbox" data-mtf="all"${S.mtf.all ? ' checked' : ''}> Also show earlier candles (history)</label><label>High / low drawn<select data-mtf="mode">${[['own', "On the previous candle's own time"], ['current', 'Across the current candle'], ['extend', 'Extended to the right edge']].map(([v, t]) => `<option value="${v}"${S.mtf.mode === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  $('#mtf-grid').addEventListener('change', e => {
    const t = e.target, k = t.dataset.mtf; if (!k) return;
    if (t.type === 'checkbox') S.mtf[k] = t.checked; else { S.mtf[k] = t.value; if (k === 'tf') { MTF.data = MTF.trend = null; MTF.warned = false; } }
    store.set('mtf', S.mtf); dirty = true; loadMtf(true);
  });
  $('#sg-grid').innerHTML = SG_FIELDS.map(([k, l, mn, st]) => `<label>${l}<input type="number" data-sg="${k}" min="${mn}" step="${st}" value="${S.sgc[k]}"></label>`).join('') +
    `<label class="chk"><input type="checkbox" data-sg="needMom"${S.sgc.needMom ? ' checked' : ''}> Require momentum to confirm</label><label class="chk"><input type="checkbox" data-sg="showBoxes"${S.sgc.showBoxes ? ' checked' : ''}> Draw SL / TP boxes on the chart (off)</label><label class="chk"><input type="checkbox" data-sg="sound"${S.sgc.sound ? ' checked' : ''}> Alert sound</label><label class="chk"><input type="checkbox" data-sg="notify"${S.sgc.notify && window.Notification && Notification.permission === 'granted' ? ' checked' : ''}> Browser notification</label>`;
  $('#sg-grid').addEventListener('change', e => {
    const t = e.target, k = t.dataset.sg; if (!k) return;
    if (t.type === 'checkbox') {
      S.sgc[k] = t.checked;
      if (k === 'notify' && t.checked) {
        if (!('Notification' in window)) { S.sgc.notify = t.checked = false; }
        else if (Notification.permission === 'denied') { S.sgc.notify = t.checked = false; toast('Notifications are blocked for this site in your browser settings'); }
        else if (Notification.permission === 'default') Notification.requestPermission().then(p => { S.sgc.notify = t.checked = p === 'granted'; store.set('sgc', S.sgc); });
      }
    } else { const f = SG_FIELDS.find(x => x[0] === k); let v = parseFloat(t.value); if (isNaN(v) || v < f[2]) v = f[2]; if (k === 'lo') v = Math.min(v, 49); if (k === 'hi') v = Math.min(v, 100); S.sgc[k] = f[3] === 1 ? Math.round(v) : Math.round(v * 100) / 100; t.value = S.sgc[k]; if (k === 'lo' || k === 'hi' || k === 'ml') dropInd('sig'); }
    store.set('sgc', S.sgc); S.sigSeen = undefined; syncIndicators();
  });
  (function buildBtlGrid() {
    const g = $('#btl-grid'); if (!g) return;
    g.innerHTML = BTL_FIELDS.map(f => {
      if (f[0] === 'h') return `<div class="sg-h">${f[1]}</div>`;
      const [k, l, t, a, b] = f, v = S.btc[k];
      if (t === 'chk') return `<label class="chk"><input type="checkbox" data-bt="${k}"${v ? ' checked' : ''}> ${l}</label>`;
      if (t === 'sel') return `<label>${l}<select data-bt="${k}">${a.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
      return `<label>${l}<input type="number" data-bt="${k}" min="${a}" step="${b}" value="${v}"></label>`;
    }).join('');
    g.addEventListener('change', e => {
      const t = e.target, k = t.dataset.bt; if (!k) return;
      const f = BTL_FIELDS.find(x => x[0] === k);
      if (t.type === 'checkbox') S.btc[k] = t.checked;
      else if (f[2] === 'sel') S.btc[k] = t.value;
      else { let v = parseFloat(t.value); if (isNaN(v) || v < f[3]) v = f[3]; if (k === 'minConf') v = Math.min(3, v); if (k === 'look') v = Math.min(20, v); if (k === 'volLook') v = Math.min(5000, v); if (f[4] === 1) v = Math.round(v); S.btc[k] = v; t.value = v; }
      store.set('btc', S.btc); S.btlSeen = undefined; fillIndicators();
    });
  })();
  $('#sm-grid').innerHTML = SM_FIELDS.map(([k, l, mn, st]) => `<label>${l}<input type="number" data-sm="${k}" min="${mn}" step="${st}" value="${S.mcfg[k]}"></label>`).join('') +
    `<label class="chk"><input type="checkbox" data-sm="onlyStrong"${S.mcfg.onlyStrong ? ' checked' : ''}> Show only strong order blocks</label>`;
  $('#sm-grid').addEventListener('change', e => {
    const t = e.target, k = t.dataset.sm; if (!k) return;
    if (t.type === 'checkbox') S.mcfg[k] = t.checked;
    else { const f = SM_FIELDS.find(x => x[0] === k); let v = parseFloat(t.value); if (isNaN(v) || v < f[2]) v = f[2]; if (k === 'bins') v = Math.min(120, Math.round(v)); S.mcfg[k] = v; t.value = v; }
    store.set('mcfg', S.mcfg); fillIndicators();
  });
  $('#bk-grid').innerHTML = BK_FIELDS.map(([k, l, mn, st]) => `<label>${l}<input type="number" data-bk="${k}" min="${mn}" step="${st}" value="${S.bcfg[k]}"></label>`).join('') +
    '';
  $('#bk-grid').addEventListener('change', e => {
    const t = e.target, k = t.dataset.bk; if (!k) return;
    if (t.type === 'checkbox') S.bcfg[k] = t.checked;
    else { const f = BK_FIELDS.find(x => x[0] === k); let v = parseFloat(t.value); if (isNaN(v) || v < f[2]) v = f[2]; if (f[3] === 1) v = Math.round(v); S.bcfg[k] = v; t.value = v; }
    store.set('bcfg', S.bcfg); fillIndicators();
  });
  menu.querySelectorAll('input[data-cfg]').forEach(i => { const v = S.cfg[i.dataset.cfg]; i.value = v == null ? '' : v; });
  $('#err-retry').addEventListener('click', () => load(true));
  $('#sig-banner').addEventListener('click', e => { if (e.target.closest('button')) $('#sig-banner').hidden = true; });
  document.addEventListener('click', () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); });

  $('#btn-theme').addEventListener('click', () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; store.set('theme', S.theme); applyTheme(); });
  $('#btn-shot').addEventListener('click', screenshot);
  $('#btn-analyze').addEventListener('click', () => togglePanel());
  $('#panel-close').addEventListener('click', () => togglePanel(false));
}

/* --- symbol picker --- */
function setSymbol(id, notify) {
  const m = resolve(id);
  if (!m || m.id === S.symbol) return;
  S.prevM = S.m; S.m = m; S.symbol = m.id; $('#symbol').value = m.id;
  if (!PROV[m.p].tfs.includes(S.tf)) S.tf = '1d';
  load();
  if (notify && EMBED) parent.postMessage({ type: 'symbol', id: m.id }, location.origin);   // multi.html keeps the other screens in sync
}
function buildPicker() {
  const symEl = $('#symbol'), pk = $('#picker'); let cat = 'All', q = '';
  const clean = v => v.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
  const matches = () => {
    const w = clean(q).trim(), nw = w.replace(/ /g, '');
    return CATALOG.filter(c => (cat === 'All' || c.cat === cat) && (!w || c.id.includes(nw) || clean(c.name).includes(w))).slice(0, 80);
  };
  const render = () => {
    const list = matches();
    pk.innerHTML = `<div class="pk-tabs">${CATS.map(c => `<button data-cat="${c}" class="${c === cat ? 'on' : ''}">${c}</button>`).join('')}</div>` +
      `<div class="pk-list">${list.map(c => `<button class="pk-row" data-id="${c.id}"><b>${c.id}</b><span>${c.name}</span><em>${c.cat}</em></button>`).join('') ||
        `<div class="pk-empty">No match. Press Enter to try “${clean(q).trim()}” as a Binance symbol or forex pair (e.g. EUR/JPY).</div>`}</div>`;
  };
  const open = () => { const r = symEl.getBoundingClientRect(); pk.style.left = Math.max(8, Math.min(r.left, innerWidth - 368)) + 'px'; pk.style.top = r.bottom + 6 + 'px'; pk.hidden = false; render(); };
  const close = () => { pk.hidden = true; q = ''; symEl.value = S.symbol; };
  const choose = id => { pk.hidden = true; q = ''; symEl.blur(); symEl.value = S.symbol; setSymbol(id, true); };
  symEl.addEventListener('focus', () => { symEl.select(); q = ''; open(); });
  symEl.addEventListener('click', () => { if (pk.hidden) open(); });
  symEl.addEventListener('input', () => { q = symEl.value; if (pk.hidden) open(); else render(); });
  symEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const w = clean(symEl.value).replace(/ /g, ''); const exact = CATALOG.find(c => c.id === w); choose(exact ? exact.id : (matches()[0] && q ? matches()[0].id : w)); }
    else if (e.key === 'Escape') { close(); symEl.blur(); }
  });
  pk.addEventListener('click', e => {
    e.stopPropagation();
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.cat) { cat = t.dataset.cat; render(); } else if (t.dataset.id) choose(t.dataset.id);
  });
  document.addEventListener('click', e => { if (!pk.hidden && e.target !== symEl && !pk.contains(e.target)) close(); });
  window.addEventListener('resize', () => { if (!pk.hidden) open(); });
}
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

function screenshot() {
  try {
    const shot = chart.takeScreenshot(false, false);
    const out = document.createElement('canvas'); out.width = shot.width; out.height = shot.height;
    const c = out.getContext('2d'); c.drawImage(shot, 0, 0);
    const r = shot.width / wrap.clientWidth; c.drawImage(canvas, 0, 0, cw * r, ch * r);
    c.font = `${Math.round(12 * r)}px system-ui,sans-serif`; c.fillStyle = THEMES[S.theme].text; c.globalAlpha = .6; c.textAlign = 'right';
    c.fillText('Mardychart', shot.width - 70 * r, 20 * r);
    out.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${S.symbol}-${S.tf}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  } catch (e) { toast('Could not save image'); }
}

/* ======================================================================
   Analysis
   ====================================================================== */
function swings(d, look = 5, span = 400) {
  const hi = [], lo = [], from = Math.max(look, d.length - span);
  for (let i = from; i < d.length - look; i++) {
    let isH = true, isL = true;
    for (let j = 1; j <= look; j++) {
      if (d[i].high <= d[i - j].high || d[i].high < d[i + j].high) isH = false;
      if (d[i].low >= d[i - j].low || d[i].low > d[i + j].low) isL = false;
    }
    if (isH) hi.push({ i, p: d[i].high }); if (isL) lo.push({ i, p: d[i].low });
  }
  return { hi, lo };
}
function cluster(list, tol) {
  const out = [];
  list.slice().sort((a, b) => a.p - b.p).forEach(s => { const g = out.find(o => Math.abs(o.p - s.p) <= tol); if (g) { g.p = (g.p * g.n + s.p) / (g.n + 1); g.n++; g.last = Math.max(g.last, s.i); } else out.push({ p: s.p, n: 1, last: s.i }); });
  return out;
}
function analyze() {
  const d = S.data; if (d.length < 60) return null;
  const c = d.map(b => b.close), n = c.length - 1, price = c[n];
  const e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), R = rsi(c), M = macd(c), A = atr(d), B = bbands(c), V = sma(d.map(b => b.volume), 20);
  const sigs = []; let score = 0, cnt = 0;
  const add = (name, text, bias, scored = true) => { sigs.push({ name, text, bias }); if (scored) { score += bias; cnt++; } };

  add('Price vs EMA 50', price > e50[n] ? `Above (${fmtP(e50[n])})` : `Below (${fmtP(e50[n])})`, price > e50[n] ? 1 : -1);
  if (e200[n] != null) add('EMA 50 vs EMA 200', e50[n] > e200[n] ? 'Golden alignment (50 > 200)' : 'Death alignment (50 < 200)', e50[n] > e200[n] ? 1 : -1);
  const slope = (e20[n] - e20[n - 5]) / e20[n - 5] * 100;
  add('EMA 20 slope (5 bars)', `${slope >= 0 ? '+' : ''}${slope.toFixed(2)}%`, Math.abs(slope) < 0.05 ? 0 : slope > 0 ? 1 : -1);
  const r = R[n]; let rt = 'Neutral', rb = 0;
  if (r >= 70) rt = 'Overbought – pullback risk'; else if (r <= 30) rt = 'Oversold – bounce possible'; else if (r > 55) { rt = 'Bullish momentum'; rb = 1; } else if (r < 45) { rt = 'Bearish momentum'; rb = -1; }
  add('RSI (14)', `${r.toFixed(1)} · ${rt}`, rb);
  const h = M.hist[n], hp = M.hist[n - 1]; let crossed = false; for (let k = 0; k < 5; k++) if (M.hist[n - k] != null && M.hist[n - k - 1] != null && Math.sign(M.hist[n - k]) !== Math.sign(M.hist[n - k - 1])) crossed = true;
  add('MACD histogram', `${h >= 0 ? 'Positive' : 'Negative'}, ${Math.abs(h) > Math.abs(hp) ? 'strengthening' : 'weakening'}${crossed ? ' · recent cross' : ''}`, h >= 0 ? 1 : -1);

  const ST = stoch(d), sk = ST.k[n], sdv = ST.d[n];
  if (sk != null) add('Stochastic (14,3,3)', `%K ${sk.toFixed(1)} · %D ${sdv.toFixed(1)}${sk <= S.cfg.slo ? ` · swing-low zone (≤${S.cfg.slo})` : sk >= S.cfg.shi ? ` · swing-high zone (≥${S.cfg.shi})` : sk > sdv ? ' · %K above %D' : ' · %K below %D'}`, 0, false);
  if (MTF.data && MTF.key === mtfKey() && MTF.data.length > 1 && mtfActive()) { const pb = MTF.data[MTF.data.length - 2]; add(`${S.mtf.tf.toUpperCase()} previous candle`, `High ${fmtP(pb.high)} · Low ${fmtP(pb.low)} · price ${price > pb.high ? 'above the high' : price < pb.low ? 'below the low' : 'inside the range'}`, 0, false); }
  const sg = computeSig(d, S.sgc), lastSig = sg.sigs[sg.sigs.length - 1];
  add(`Stoch ${S.sgc.kl},${S.sgc.ks},${S.sgc.ds} + Mom ${S.sgc.ml}`, `%K ${sg.K[n] == null ? '-' : sg.K[n].toFixed(1)} · %D ${sg.D[n] == null ? '-' : sg.D[n].toFixed(1)} · Mom ${sg.M[n] == null ? '-' : fmtP(sg.M[n])} · ${lastSig ? 'last ' + (lastSig.dir > 0 ? 'BUY' : 'SELL') + ' ' + (n - lastSig.i) + ' bars ago' : 'no signal yet'} (${sg.sigs.filter(x => x.dir > 0).length} buy / ${sg.sigs.filter(x => x.dir < 0).length} sell loaded · SL/TP sim ${sg.wins}W / ${sg.losses}L)`, 0, false);
  const vp = computeVP(d, Math.max(0, n - 199), n, 40, 70);
  if (vp) add('Volume profile (200 bars)', `POC ${fmtP(vp.pocP)} · VAH ${fmtP(vp.vah)} · VAL ${fmtP(vp.val)} · ${price > vp.vah ? 'price above value area' : price < vp.val ? 'price below value area' : price >= vp.pocP ? 'inside, above POC' : 'inside, below POC'}`, 0, false);
  const strongOB = computeOB(d, S.mcfg, S.bcfg.pv).list.filter(o => o.strong), obAbove = strongOB.filter(o => o.lo > price).sort((a, b) => a.lo - b.lo)[0], obBelow = strongOB.filter(o => o.hi < price).sort((a, b) => b.hi - a.hi)[0];
  add('Strong order blocks', `${obAbove ? 'above ' + fmtP(obAbove.lo) + '–' + fmtP(obAbove.hi) + ' (' + obAbove.type + ')' : 'none above'} · ${obBelow ? 'below ' + fmtP(obBelow.lo) + '–' + fmtP(obBelow.hi) + ' (' + obBelow.type + ')' : 'none below'}`, 0, false);
  const pools = computeLiquidity(d, S.bcfg.pv, S.mcfg.tol).pools, lqUp = pools.filter(c => c.p > price).sort((a, b) => a.p - b.p)[0], lqDn = pools.filter(c => c.p < price).sort((a, b) => b.p - a.p)[0];
  add('Nearest liquidity', `${lqUp ? 'above ' + fmtP(lqUp.p) + ' (EQH ×' + lqUp.n + ')' : 'none above'} · ${lqDn ? 'below ' + fmtP(lqDn.p) + ' (EQL ×' + lqDn.n + ')' : 'none below'}`, 0, false);
  const bt = computeBTL(d, S.btc), lastB = bt.sigs[bt.sigs.length - 1];
  add('BTL + FBO + Boxes', `${lastB ? 'last ' + (lastB.dir > 0 ? 'BUY' : 'SELL') + ' ' + (n - lastB.i) + ' bars ago (' + lastB.kinds.length + ' confirmations)' : 'no confirmed signal'} · ${bt.T.marks.length} trendline breaks · ${bt.F.length} SFP · ${bt.B.marks.length} box breaks`, 0, false);
  const pb = (price - B.lo[n]) / (B.up[n] - B.lo[n]);
  const bw = B.up.map((u, i) => u == null ? null : (u - B.lo[i]) / B.mid[i]).filter(x => x != null).slice(-120);
  const bwNow = bw[bw.length - 1], rank = bw.filter(x => x <= bwNow).length / bw.length;
  add('Bollinger %B', `${(pb * 100).toFixed(0)}%${pb > 1 ? ' · above upper band' : pb < 0 ? ' · below lower band' : ''}${rank < 0.2 ? ' · squeeze (low volatility)' : rank > 0.85 ? ' · expansion' : ''}`, 0, false);
  if (V[n] > 0) { const vr = d[n].volume / V[n]; add('Volume vs 20-bar avg', `${vr.toFixed(2)}×${vr > 1.5 ? ' · high' : vr < 0.6 ? ' · low' : ''}`, 0, false); }
  add('Volatility (ATR 14)', `${fmtP(A[n])} · ${(A[n] / price * 100).toFixed(2)}% of price`, 0, false);

  // levels
  const sw = swings(d), tol = A[n] * 0.6;
  const cl = cluster(sw.hi.concat(sw.lo), tol).filter(x => x.n >= 2 || n - x.last < 80);
  const sup = cl.filter(x => x.p < price).sort((a, b) => b.p - a.p).slice(0, 3), res = cl.filter(x => x.p > price).sort((a, b) => a.p - b.p).slice(0, 3);
  const pct = score / (cnt || 1);
  const label = pct >= .6 ? 'Bullish' : pct >= .2 ? 'Leaning bullish' : pct <= -.6 ? 'Bearish' : pct <= -.2 ? 'Leaning bearish' : 'Neutral / mixed';
  return { price, sigs, sup, res, label, pct, score, cnt, atrv: A[n] };
}
function renderPanel() {
  const body = $('#panel-body'), a = analyze();
  $('#panel-sub').textContent = `${S.symbol} · ${S.tf}`;
  if (!a) { body.innerHTML = '<div class="card">Not enough candles loaded yet.</div>'; return; }
  const col = a.pct > .15 ? 'up' : a.pct < -.15 ? 'down' : '';
  const lv = (arr, kind) => arr.length ? arr.map(x => `<div class="lv"><span class="${kind === 'r' ? 'down' : 'up'}">${fmtP(x.p)}</span><small>${x.n} touch${x.n > 1 ? 'es' : ''} · ${((x.p - a.price) / a.price * 100).toFixed(2)}%</small></div>`).join('') : '<div class="note">None detected nearby</div>';
  body.innerHTML = `
    <div class="card">
      <h4>Overall bias</h4>
      <div class="bias"><span class="big ${col}">${a.label}</span><span class="muted">${a.score > 0 ? '+' : ''}${a.score} / ${a.cnt}</span></div>
      <div class="meter"><i style="left:${50 + a.pct * 50}%"></i></div>
      <div class="note" style="margin-top:8px">Based on trend, momentum and MACD readings from the last ${S.data.length} candles.</div>
    </div>
    <div class="card"><h4>Signals</h4>${a.sigs.map(s => `<div class="sig"><span>${s.name}</span><span class="${s.bias > 0 ? 'up' : s.bias < 0 ? 'down' : ''}">${s.text}</span></div>`).join('')}</div>
    <div class="card">
      <h4>Key levels</h4>
      <div class="note" style="margin-bottom:4px">Resistance</div>${lv(a.res.slice().reverse(), 'r')}
      <div class="lv"><b>${fmtP(a.price)}</b><small>current price</small></div>
      <div class="note" style="margin:4px 0">Support</div>${lv(a.sup, 's')}
      <div class="row"><button class="btn" id="p-levels">Draw levels on chart</button><button class="btn" id="p-fib">Auto Fibonacci</button><button class="btn" id="p-clear">Remove auto</button></div>
    </div>
    <div class="note">Educational tool using standard indicators. Not financial advice – markets are risky and signals can be wrong.</div>`;
  $('#p-levels').onclick = () => drawLevels(a);
  $('#p-fib').onclick = autoFib;
  $('#p-clear').onclick = () => { pushUndo(); S.drawings = S.drawings.filter(d => !d.auto); saveDrawings(); dirty = true; };
}
function drawLevels(a) {
  pushUndo(); S.drawings = S.drawings.filter(d => d.auto !== 'lvl');
  a.res.forEach(x => S.drawings.push(Object.assign(newDraw('hline', [{ t: S.data[S.data.length - 1].time, p: x.p }]), { color: DOWN, width: 1, dash: true, auto: 'lvl' })));
  a.sup.forEach(x => S.drawings.push(Object.assign(newDraw('hline', [{ t: S.data[S.data.length - 1].time, p: x.p }]), { color: UP, width: 1, dash: true, auto: 'lvl' })));
  saveDrawings(); dirty = true; toast('Levels drawn');
}
function autoFib() {
  const d = S.data, from = Math.max(0, d.length - 150); let hi = from, lo = from;
  for (let i = from; i < d.length; i++) { if (d[i].high > d[hi].high) hi = i; if (d[i].low < d[lo].low) lo = i; }
  pushUndo(); S.drawings = S.drawings.filter(x => x.auto !== 'fib');
  const first = lo < hi ? [{ t: d[lo].time, p: d[lo].low }, { t: d[hi].time, p: d[hi].high }] : [{ t: d[hi].time, p: d[hi].high }, { t: d[lo].time, p: d[lo].low }];
  S.drawings.push(Object.assign(newDraw('fib', first), { color: '#9aa5b4', width: 1, auto: 'fib' }));
  saveDrawings(); dirty = true; toast('Fibonacci drawn on the last 150 candles');
}
function togglePanel(force) {
  const p = $('#panel'); const open = force == null ? p.hidden : force;
  p.hidden = !open; S.panelOpen = open; $('#btn-analyze').classList.toggle('on', open);
  if (open) renderPanel();
  setTimeout(() => sizeCheck(true), 60);
}

/* ======================================================================
   Boot
   ====================================================================== */
buildHeader(); buildTools(); applyTheme(); applyLog(); syncIndicators();
if (!EMBED) $('#wrap').insertAdjacentHTML('afterend', '<footer class="credit">Data: Binance, Bitget &amp; ECB public APIs · Charts: <a href="https://github.com/tradingview/lightweight-charts" target="_blank" rel="noopener">TradingView Lightweight Charts™</a> · Not financial advice</footer>');
new ResizeObserver(() => sizeCheck(true)).observe(wrap);
load(true).then(() => { if (!store.get('seen', false)) { store.set('seen', true); setTimeout(() => toast('Pick a tool on the left and click on the chart to draw'), 800); } });
requestAnimationFrame(frame);
window.addEventListener('mcnews', () => { dirty = true; });
// drawings stay in sync between screens (and tabs) that show the same symbol
window.addEventListener('storage', e => {
  if (e.key === 'mc.' + dkey() && e.newValue != null) { try { S.drawings = JSON.parse(e.newValue); S.selected = null; dirty = true; } catch {} }
});
if (EMBED) window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.type === 'theme' && THEMES[e.data.theme]) { S.theme = e.data.theme; applyTheme(); }
  else if (e.data.type === 'setSymbol') setSymbol(String(e.data.id), false);
});
const lyEl = $('#layouts');
if (lyEl && window.mountLayouts) window.mountLayouts(lyEl, 1, n => { location.href = n === 1 ? 'index.html' : `multi.html?n=${n}&s=${encodeURIComponent(S.symbol)}`; });
window.__mc = { S, chart, candle, t2x, fireSig, fireBTL, MTF, getCw: () => cw, getCh: () => ch };   // handy for debugging
})();
