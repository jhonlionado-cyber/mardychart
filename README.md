# ChartLite

Free, no-sign-up crypto charting site with drawing tools and a one-click technical analysis summary.
Pure static site (HTML/CSS/JS), so it hosts for free on Render.

- **Live data:** Binance public market-data API (REST + WebSocket), 30 popular pairs or type any Binance symbol.
- **Drawing tools:** trend line, ray, horizontal/vertical line, rectangle, Fibonacci retracement, brush, text, measure. Magnet snap, undo, move/resize, color/width. Drawings are saved per symbol in the browser.
- **Indicators:** SMA, EMA 50/200, Bollinger Bands, Volume, RSI, MACD.
- **Analyze:** trend / momentum / volatility signals, support and resistance levels, one-click auto levels and auto Fibonacci.
- Dark/light theme, mobile friendly, save chart as PNG.

Charts by [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0, attribution kept in the footer and chart).
Educational tool, not financial advice.

## Deploy on Render (free)

1. Push this folder to a GitHub repo.
2. Render dashboard → **New → Blueprint** → pick the repo. `render.yaml` sets everything up as a Static Site (free).
   (Or **New → Static Site**, publish directory `public`, no build command.)

## Run locally

```bash
cd public && python3 -m http.server 5188
```
