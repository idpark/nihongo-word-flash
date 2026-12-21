#!/usr/bin/env python3
"""개발용 서버: http://localhost:8801
파일을 고친 뒤 브라우저가 예전 파일을 섞어 쓰지 않도록 캐시를 끈다. 학습 기록(IndexedDB)은 건드리지 않는다."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if self.path.split("?")[0] in ("/", "/index.html"):
            self.send_header("Clear-Site-Data", '"cache"')
        super().end_headers()


ROOT = Path(__file__).resolve().parent.parent
print("http://localhost:8801", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8801), partial(Handler, directory=str(ROOT))).serve_forever()
