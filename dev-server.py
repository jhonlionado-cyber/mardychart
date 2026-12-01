#!/usr/bin/env python3
"""Local dev server: serves ./public and mimics the Render proxy routes in render.yaml (/x/<name>/* -> upstream).
Usage: python3 dev-server.py [port]"""
import http.server, os, sys, urllib.request, urllib.error

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
PROXY = {
    "/x/binance/": "https://data-api.binance.vision/",
    "/x/bitget/": "https://api.bitget.com/",
    "/x/okx/": "https://www.okx.com/",
    "/x/frankfurter/": "https://api.frankfurter.dev/",
    "/x/news/": "https://nfs.faireconomy.media/",
}

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def do_GET(self):
        for prefix, target in PROXY.items():
            if self.path.startswith(prefix):
                url = target + self.path[len(prefix):]
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "mardychart-dev"})
                    with urllib.request.urlopen(req, timeout=20) as r:
                        body = r.read()
                        self.send_response(r.status)
                        self.send_header("Content-Type", r.headers.get("Content-Type", "application/json"))
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                except urllib.error.HTTPError as e:
                    self.send_error(e.code)
                except Exception:
                    self.send_error(502)
                return
        super().do_GET()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5188
    http.server.ThreadingHTTPServer(("", port), Handler).serve_forever()
