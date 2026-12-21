#!/usr/bin/env python3
"""음성 파일 검사(macOS): 목록과 파일이 맞는지, 길이가 박 수에 맞는지 본다. 발음이 맞는지는 알 수 없다."""
import json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
index = json.loads((ROOT / "audio/index.json").read_text("utf8"))
words = {e["id"]: e for l in (5, 4, 3) for e in json.loads((ROOT / f"data/n{l}.json").read_text("utf8"))}
need = {f"{i}-w" for i, e in words.items() if "m" in e} | {f"{i}-x" for i, e in words.items() if "ex" in e}
morae = lambda s: len(re.findall(r"[ぁ-ゖァ-ヺー]", s)) - len(re.findall(r"[ゃゅょぁぃぅぇぉャュョァィゥェォ]", s))


def check(job):
    v, name = job
    f = ROOT / "audio" / v / f"{name}.mp3"
    if not f.exists():
        return f"{v}/{name}: 파일 없음"
    m = re.search(r"estimated duration: ([\d.]+)", subprocess.run(["afinfo", str(f)], capture_output=True, text=True).stdout)
    if not m:
        return f"{v}/{name}: 열 수 없음"
    d = float(m[1])
    if name.startswith("k-"):
        n, lo, hi = 1, .2, 1.8
    else:
        e = words[name[:-2]]
        n = morae(e["r"] if name.endswith("-w") else "".join(t.get("kana", t["jp"]) for t in e["ex"]["tokens"]))
        lo, hi = n * .09 + .1, n * .26 + 1
    if not lo <= d <= hi:
        return f"{v}/{name}: 길이 {d:.2f}초, {n}박"


bad = [f"{v}: 목록에 없음 {sorted(need - set(x['files']))[:5]}" for v, x in index.items() if need - set(x["files"])]
bad += [f"{v}: 목록 밖 파일 {p.name}" for v, x in index.items() for p in (ROOT / "audio" / v).glob("*.mp3") if p.stem not in x["files"]]
jobs = [(v, n) for v, x in index.items() for n in x["files"]]
with ThreadPoolExecutor(4) as pool:
    bad += [r for r in pool.map(check, jobs) if r]
print("\n".join(bad))
print(f"파일 {len(jobs)}개 · 문제 {len(bad)}건")
sys.exit(bool(bad))
