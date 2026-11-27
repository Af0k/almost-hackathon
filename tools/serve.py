"""Local dev server: like `py -m http.server 8000 --bind 127.0.0.1`, but with Cache-Control: no-store,
so a browser (e.g. VS Code's Simple Browser) never mixes stale and fresh ES modules after an update."""
import http.server

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

http.server.ThreadingHTTPServer(('127.0.0.1', 8000), NoCache).serve_forever()
