#!/usr/bin/env python3
"""Loopback-only static server for the single-file Impostor game.

Serves impostor-game.html (read fresh from disk on every request, so
edits go live on the next page load) for any path. Exposes nothing else:
no directory listing, no sibling files, no .git. Intended to be fronted
by `tailscale serve --set-path /impostor http://127.0.0.1:8792`, which
keeps it tailnet-only.
"""
import http.server
import os

HOST, PORT = "127.0.0.1", 8792
GAME_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "impostor-game.html")


class GameHandler(http.server.BaseHTTPRequestHandler):
    def _serve(self):
        if self.path.split("?", 1)[0].endswith("/favicon.ico"):
            self.send_response(204)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        with open(GAME_FILE, "rb") as fh:
            body = fh.read()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(body)

    do_GET = _serve
    do_HEAD = _serve

    def log_message(self, fmt, *args):  # quiet by default; systemd captures stderr
        pass


if __name__ == "__main__":
    http.server.ThreadingHTTPServer((HOST, PORT), GameHandler).serve_forever()
