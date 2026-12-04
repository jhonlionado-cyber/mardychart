# Mardychart

Free, no-sign-up charting site for crypto, gold, silver, forex, indices and stocks, with drawing tools and a one-click technical analysis summary.
Pure static site (HTML/CSS/JS), so it hosts for free on Render.

- **Markets:** crypto (Binance, live WebSocket; any Binance symbol works), gold / silver / platinum / palladium / copper, EUR/USD, GBP/USD, S&P 500, Nasdaq 100, DXY and a few stocks (Bitget public market data, polled every 3s), plus **any forex cross of 30 ECB currencies** as daily candles (Frankfurter API). Searchable symbol picker.
- **Drawing tools:** trend line, ray, horizontal/vertical line, rectangle, Fibonacci retracement, brush, text, measure. Magnet snap, undo, move/resize, color/width. Drawings are saved per symbol in the browser.
- **Indicators:** SMA, EMA 50/200, Bollinger Bands, Volume, RSI, MACD, Stochastic (14,3,3) with adjustable swing-low/high levels (default 2 / 98) and green ★ / red ★ markers when %K reaches them, ZigZag (classic Depth 10 / Deviation 5 / Backstep 3, adjustable; up legs green, down legs red), and **Gold 5m Scalp Signals** (EMA-pullback BUY/SELL entries with ATR take-profit / stop-loss lines, WIN/LOSS labels, running win-rate / expectancy / profit-factor and per-session stats; every input adjustable).
- **Analyze:** trend / momentum / volatility signals, support and resistance levels, one-click auto levels and auto Fibonacci.
- **Smart-money tools:** liquidity (equal highs / lows + sweeps), order blocks (★ strong = big displacement or heavy volume, kept until price closes through them), weak buyer / weak seller at swing points (tagged "@line" on an automatic trend line), and a volume profile with POC and value area (VAH / VAL). Also summarised in the Analyze panel.
- **Buy / Sell signals:** Stochastic (7,3,3 with 12 / 93 levels) + Momentum 7. BUY = %K was at or below 12 in the last 3 candles, crosses up through %D and momentum is rising; SELL is the mirror at 93. Closed candles only (no repaint). Every signal gets a **stop-loss and take-profit**: SL beyond the last 5 candles' extreme (+0.25 ATR buffer, at least 0.8 ATR), TP at R:R 2. Shown in the on-screen banner, sound and optional browser notification; every input adjustable.
- **Higher-timeframe overlay:** on 1m–1H charts it keeps the **4H** automatic trend lines (extended to the current price) and shows the previous 4H candle's **high / low** as yellow dashed lines on that candle's own time window (or across the current candle / to the right edge). Timeframe (1H / 4H / 1D) and parts are adjustable.
- **Users online:** a live "● N online" chip with a country breakdown (flags, names, counts). No backend: each visitor sends a tiny presence message (random anonymous id + country code from Cloudflare's `/cdn-cgi/trace`) over two free public MQTT-over-WebSocket brokers (`online.js`) and everyone counts what they hear. No IP address or personal data is stored. Counts one visitor per browser; entries expire ~80 s after a visitor leaves.
- **Live prices:** every trade moves the last candle and the header price (Binance trade stream for crypto, Bitget WebSocket for gold / silver / forex / indices); the 24h % follows the live price. Falls back to 1.2–2 s polling if a WebSocket is blocked.
- **Spot-aligned gold & silver:** the Bitget futures price runs a few dollars away from the spot price MT5 / TradingView show. Gold and silver are aligned to the live OKX spot index (`XAU-USD`, `XAG-USD`): history is shifted by the measured difference, the live candle and header follow the spot ticks, and the futures ticks (same shift) take over if the spot feed drops. The legend shows "≈ spot".
- **Match to MT5 / TradingView:** the target button next to the live price. Type the price your MT5 / TradingView shows right now; the whole chart (history, live ticks, 4H overlay, your drawings) shifts by the difference and the shift is remembered per symbol (Reset removes it). Every broker feed differs slightly, so this is the exact fix.
- **Update speed:** in the target-button popover choose Real-time (every tick, default), Steady (live candle + price once per second, like TradingView) or Calm (every 3 s). The data itself still updates on every tick.
- **BTL + FBO + Boxes (merged indicator):** pivot trendline breakouts (rising lows → support line, falling highs → resistance line; red / green on break, optional targets), false breakouts / SFP (swing period, max swing back, back-to-break-even, Real / Considerable), breakout boxes with buy / sell volume split, and **confirmed BUY / SELL** when 2+ of the 3 agree within the lookback (EMA direction, candle body, close beyond the break line). Every input is adjustable. It replaces the earlier "Auto trend lines" and "Breakout lines" indicators, and the liquidity sweep arrows (covered by SFP).
- **Screen layouts:** 1 (normal), 2, 4 or 6 live charts at once (`multi.html`). Every screen has its own timeframe, symbol, drawing tools, indicators and Analyze panel; the symbol can follow across screens, and drawings on the same symbol show on all its screens.
- **News alerts:** high-impact USD events that move gold (NFP, CPI, FOMC, PCE, GDP…) from the Forex Factory calendar, shown in **Cambodia time (UTC+7)** with countdown, forecast/previous and a gold-direction hint. On-screen banner + optional sound / browser notification 30 min, 5 min and at release; event lines on the chart. The calendar is cached by a GitHub Action (`.github/workflows/news.yml`, every 30 min, `data` branch) so visitors never hit the rate-limited upstream.
- Dark/light theme, mobile friendly, save chart as PNG.

**Reliability:** crypto candles try Binance first, then Bitget spot, then OKX (some regions/ISPs block Binance); live updates fall back from WebSocket to polling; a clear error + retry is shown if every source is blocked.

Charts by [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0, attribution kept in the footer and chart).
Educational tool, not financial advice.

## Deploy on Render (free)

1. Push this folder to a GitHub repo.
2. Render dashboard → **New → Blueprint** → pick the repo. `render.yaml` sets everything up as a Static Site (free).
   (Or **New → Static Site**, publish directory `public`, no build command.)

## Run locally

```bash
python3 dev-server.py 5188   # serves ./public and mimics the /x/* proxy routes
```
