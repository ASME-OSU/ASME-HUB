from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import sys


class BrowserTestServer(ThreadingHTTPServer):
    # Chromium requests stylesheets and ES modules in a burst on page load.
    request_queue_size = 64


if __name__ == "__main__":
    with BrowserTestServer(("127.0.0.1", int(sys.argv[1])), SimpleHTTPRequestHandler) as server:
        server.serve_forever()
