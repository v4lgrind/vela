"""Proxy HTTP vers le Jellyfin de test qui ne répond jamais aux requêtes d'images.

Usage : python3 -I scripts/e2e/stall-proxy.py <port_écoute> <port_jellyfin>

Simule une connexion morte (changement de réseau, relais Plex) : la requête
est acceptée puis reste sans réponse. Le reste passe tel quel, en flux.
"""
import http.client
import http.server
import re
import sys
import threading

STALLED = re.compile(r'^/Items/[^/]+/Images/')
HOP_BY_HOP = {'connection', 'keep-alive', 'transfer-encoding', 'proxy-connection', 'te', 'upgrade'}
LISTEN, UPSTREAM = int(sys.argv[1]), int(sys.argv[2])


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self): self.forward()
    def do_HEAD(self): self.forward()
    def do_POST(self): self.forward()
    def do_PUT(self): self.forward()
    def do_DELETE(self): self.forward()
    def do_OPTIONS(self): self.forward()

    def forward(self):
        if STALLED.match(self.path):
            print('stalled', self.path.split('?')[0], flush=True)
            threading.Event().wait()  # jusqu'à l'arrêt du proxy
        length = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(length) if length else None
        upstream = http.client.HTTPConnection('127.0.0.1', UPSTREAM, timeout=120)
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_BY_HOP | {'host'}}
        upstream.request(self.command, self.path, body=body, headers=headers)
        response = upstream.getresponse()
        chunked = response.getheader('Content-Length') is None and self.command != 'HEAD' and response.status not in (204, 304)
        self.send_response(response.status)
        for k, v in response.getheaders():
            if k.lower() not in HOP_BY_HOP:
                self.send_header(k, v)
        if chunked:
            self.send_header('Transfer-Encoding', 'chunked')
        self.end_headers()
        while self.command != 'HEAD':
            data = response.read(65536)
            if not data:
                break
            self.wfile.write(b'%x\r\n%s\r\n' % (len(data), data) if chunked else data)
        if chunked:
            self.wfile.write(b'0\r\n\r\n')
        upstream.close()

    def log_message(self, *args):
        pass


http.server.ThreadingHTTPServer(('127.0.0.1', LISTEN), Handler).serve_forever()
