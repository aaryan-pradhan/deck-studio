#!/usr/bin/env python3
"""deck-studio: one HTML deck, edited in the browser, explained to Claude.

  studio.py open <deck> [N]   (re)start the server for <deck> and show slide N in the one deck tab
  studio.py serve <deck>      serve <deck>/index.html at http://localhost:8765
  studio.py slide <deck> [N]  print slide N (default: the one open in Chrome) as plain text

While served, the deck saves E/Esc edits into index.html, and the sidebar's Send
appends "--- slide N" plus the text to <deck>/.inbox, which Claude watches.
"""
import html, http.server, os, pathlib, re, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
PORT = int(os.environ.get('STUDIO_PORT', 8765))


def serve(deck):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=deck, **k)

        def translate_path(self, path):
            if path.split('?')[0] == '/studio.js':
                return str(HERE / 'studio.js')
            return super().translate_path(path)

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')  # Claude edits the file too: never show a stale copy
            super().end_headers()

        def body(self):
            return self.rfile.read(int(self.headers['Content-Length']))

        def do_PUT(self):
            if self.path.split('?')[0] not in ('/', '/index.html'):
                return self.send_error(403)
            (deck / 'index.html').write_bytes(self.body())
            self.send_response(204)
            self.end_headers()

        def do_POST(self):
            if self.path != '/send':
                return self.send_error(404)
            with open(deck / '.inbox', 'a') as f:
                f.write(self.body().decode() + '\n')
            self.send_response(204)
            self.end_headers()

        def log_message(self, *a):
            pass

    print(f'http://localhost:{PORT}/index.html', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()


def open_deck(deck, n):
    """Restart the server for this deck, then point Chrome's localhost deck tab at slide n (or open one)."""
    subprocess.run(f'lsof -ti tcp:{PORT} | xargs kill', shell=True, stderr=subprocess.DEVNULL)
    time.sleep(0.2)
    subprocess.Popen([sys.executable, __file__, 'serve', deck], stdout=subprocess.DEVNULL, start_new_session=True)
    time.sleep(0.3)
    url = f'http://localhost:{PORT}/index.html#{n}'
    subprocess.run(['osascript', '-e', f'''tell application "Google Chrome"
        repeat with w in windows
            repeat with t in tabs of w
                if URL of t contains "localhost:{PORT}" then
                    set URL of t to "{url}"
                    reload t
                    return
                end if
            end repeat
        end repeat
        open location "{url}"
    end tell'''])
    print(url)


def open_slide():
    """Number of the slide open in Chrome's deck tab (its URL ends in #N), else 1."""
    urls = subprocess.run(['osascript', '-e', 'tell application "Google Chrome" to get URL of tabs of windows'],
                          capture_output=True, text=True).stdout
    m = re.search(rf'localhost:{PORT}/[^,]*#(\d+)', urls)
    return int(m[1]) if m else 1


def text(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()


def slide(deck, n):
    s = re.findall(r'<section.*?</section>', (deck / 'index.html').read_text(), re.S)[n - 1]
    script = re.search(r'<aside class="script">(.*?)</aside>', s, re.S)
    print(f'Slide {n}\n{text(re.sub(r"<aside.*?</aside>", "", s, flags=re.S))}\n'
          f'Script: {text(script[1]) if script else "none"}')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    cmd, deck = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
    if cmd == 'open':
        open_deck(deck, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
    elif cmd == 'serve':
        serve(deck)
    elif cmd == 'slide':
        slide(deck, int(sys.argv[3]) if len(sys.argv) > 3 else open_slide())
    else:
        sys.exit(__doc__)
