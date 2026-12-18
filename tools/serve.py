"""Dev server: an app's web root at /, this kit at /kit/, nothing cached.

    python tools/serve.py ../Aind.Behavior.Device.Olfactometer.Viewer/web --port 8771

Apps load the kit from /kit/ when served from localhost (see the import-map
snippet in README.md), so edits to either side show on reload.
"""

import argparse
import functools
import http.server
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent / "kit"


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, app: Path, **kwargs):
        self.app = app
        super().__init__(*args, directory=str(app), **kwargs)

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean == "/kit" or clean.startswith("/kit/"):
            rel = clean[len("/kit/") :]
            return str((KIT / rel).resolve())
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, *args):
        pass


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("app", type=Path, help="the app's built web root")
    parser.add_argument("--port", type=int, default=8770)
    args = parser.parse_args()
    handler = functools.partial(Handler, app=args.app.resolve())
    print(f"http://localhost:{args.port}/  (app: {args.app}, kit: {KIT})")
    http.server.ThreadingHTTPServer(("", args.port), handler).serve_forever()


if __name__ == "__main__":
    main()
