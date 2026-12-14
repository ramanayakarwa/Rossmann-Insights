"""Run the Rossmann dashboard from this folder using Python's standard library."""
import argparse
import functools
import http.server
from pathlib import Path
import sys
import threading
import webbrowser

APP_ROOT = Path(__file__).resolve().parent / "public"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000, help="Local port, default 8000")
    parser.add_argument("--open", action="store_true", help="Open the dashboard in a browser")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Choose a port between 1 and 65535.")
    if not (APP_ROOT / "index.html").is_file():
        parser.error("The public folder is missing. Extract the complete team folder first.")

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(APP_ROOT))
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except OSError as error:
        print(f"Could not start the local app on port {args.port}. {error}", file=sys.stderr)
        print("Close the existing server or use: python start_local.py --port 8001", file=sys.stderr)
        return 1

    url = f"http://localhost:{args.port}/"
    print(f"Serving Rossmann Insights at {url}", flush=True)
    print("Keep this terminal open. Press Ctrl+C to stop.", flush=True)
    if args.open:
        threading.Timer(0.5, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nRossmann Insights stopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
