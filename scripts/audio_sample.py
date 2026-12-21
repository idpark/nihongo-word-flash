#!/usr/bin/env python3
"""목소리 비교용 샘플 10단어 → audio-sample/index.html (git에 올리지 않는다). 이미 만든 파일은 다시 만들지 않는다."""
import html, json, subprocess
from pathlib import Path
from eleven import tts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio-sample"
VOICES = {"sayuri": ("Sayuri · 여성", "WKYIuCgykBLoGeI89mzJ"), "shu": ("Shu · 남성", "GBiMwj5NmtmYX3OqW745")}
IDS = "n4-0200 n5-0230 n4-0231 n3-1926 n3-1943 n3-1509 n4-0406 n3-2133 n4-0092 n3-0157".split()
PAIRS = [("ここ", "여기"), ("くく", "구구단"), ("ほね", "뼈"), ("ふね", "배")]

words = {e["id"]: e for l in (5, 4, 3) for e in json.loads((ROOT / f"data/n{l}.json").read_text("utf8"))}
items = []
for i in IDS:
    w = words[i]
    T = w["ex"]["tokens"]
    items.append((f"{i}-w", w["w"], w["r"], w["m"], w["r"]))
    # 일레븐랩스에는 원문을, 한자를 건너뛰는 기기 음성에는 가나를 준다
    kana = "".join("わ" if t.get("pos") == "particle" and t["jp"] == "は" else t.get("kana", t["jp"]) for t in T)
    items.append((f"{i}-x", "".join(t["jp"] for t in T), kana, w["ex"]["kr"], None))
items += [(f"pair-{n}", k, k, m, k) for n, (k, m) in enumerate(PAIRS)]

OUT.mkdir(exist_ok=True)
spent = 0
for name, text, kana, _, word in items:
    for v, (_, vid) in VOICES.items():
        f = OUT / f"{name}-{v}.mp3"
        if not f.exists():
            f.write_bytes(tts(vid, word or text))
            spent += len(word or text)
    f = OUT / f"{name}-kyoko.m4a"
    if not f.exists():
        subprocess.run(["say", "-v", "Kyoko", "--file-format=m4af", "--data-format=aac", "-o", str(f), kana], check=True)

cols = {**{k: v[0] for k, v in VOICES.items()}, "kyoko": "지금 기기 음성"}
rows = "".join(f'<tr><td lang="ja"><b>{html.escape(t)}</b><br><small>{html.escape(k)}</small></td><td>{html.escape(m)}</td>' + "".join(
    f'<td><button data-s="{n}-{v}.{"m4a" if v == "kyoko" else "mp3"}" aria-label="{cols[v]} {html.escape(t)}">▶</button></td>' for v in cols) + "</tr>" for n, t, k, m, _ in items)
(OUT / "index.html").write_text(f"""<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>목소리 비교</title>
<style>:root{{color-scheme:light dark}}body{{font:16px/1.5 system-ui;max-width:46rem;margin:1.5rem auto;padding:0 1rem}}table{{width:100%;border-collapse:collapse}}td,th{{padding:.5rem .3rem;border-top:1px solid #8884;text-align:left}}small{{opacity:.7}}button{{width:3rem;height:2.75rem;font-size:1rem}}button.on{{background:#0b62b8;color:#fff}}</style>
<h1>목소리 비교</h1><table><tr><th>일본어<th>뜻{"".join(f"<th>{c}" for c in cols.values())}</tr>{rows}</table>
<script>const a=new Audio();let on;const off=()=>on?.classList.remove('on');a.onended=off;document.onclick=e=>{{const b=e.target.closest('button');if(!b)return;off();on=b;b.classList.add('on');a.src=b.dataset.s;a.play()}}</script></html>""", "utf8")
print(f"항목 {len(items)} · 이번에 쓴 글자 {spent}자 (약 ${spent * 0.00008:.3f})")
