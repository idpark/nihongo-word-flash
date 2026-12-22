#!/usr/bin/env python3
"""앱 배포 준비: data/ 에서 쓰는 Twemoji를 emoji/ 로 받고, 오프라인 캐시 목록(sw-assets.js)을 만든다.
앱 파일이나 데이터를 바꾼 뒤에는 꼭 다시 실행한다. 그래야 설치한 기기가 새 버전을 받는다."""
import hashlib, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://raw.githubusercontent.com/jdecked/twemoji/main/assets/svg/"


def code(e):  # js/data.js 의 emojiSrc 와 같은 규칙
    c = [f"{ord(x):x}" for x in e]
    return "-".join(c if "200d" in c else [x for x in c if x != "fe0f"])


def fetch(name):
    with urllib.request.urlopen(BASE + name, timeout=20) as r:
        body = r.read()
    assert body.lstrip().startswith(b"<svg"), name
    (ROOT / "emoji" / name).write_bytes(body)


words = [e for l in (5, 4, 3) for e in json.loads((ROOT / f"data/n{l}.json").read_text("utf8"))]
need = {code(e["emoji"]) + ".svg" for e in words if "emoji" in e}
have = {p.name for p in (ROOT / "emoji").glob("*.svg")}
with ThreadPoolExecutor(8) as pool:
    list(pool.map(fetch, sorted(need - have)))

files = ["index.html", "manifest.json", "css/app.css", "audio/index.json", "data/stories.json", *(f"data/n{l}.json" for l in (5, 4, 3))]
files += sorted(str(p.relative_to(ROOT)) for p in [*ROOT.glob("js/**/*.js"), *ROOT.glob("icons/*")])
files += sorted("emoji/" + n for n in need)
h = hashlib.sha256((ROOT / "sw.js").read_bytes())
for f in files:
    h.update(f.encode() + (ROOT / f).read_bytes())
assets = {"version": h.hexdigest()[:12], "files": ["./", *files]}
(ROOT / "sw-assets.js").write_text("self.ASSETS = " + json.dumps(assets, indent=1) + ";\n")
print(f"이모지 {len(need)}개 (새로 받음 {len(need - have)}) · 캐시 파일 {len(files) + 1}개 · 버전 {assets['version']}")
