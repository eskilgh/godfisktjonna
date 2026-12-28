"""Local dev server for the game: like `python -m http.server`, but tells the
browser never to cache, so a normal reload always picks up the latest files."""
import http.server
import socketserver
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', port), NoCache) as httpd:
    print(f'Serving on http://127.0.0.1:{port}/game/index.html', flush=True)
    httpd.serve_forever()
