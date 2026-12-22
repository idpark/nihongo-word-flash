#!/usr/bin/env python3
"""뜻이 있는 단어의 발음과 예문 음성을 일레븐랩스로 만든다 → audio/<목소리>/*.mp3, audio/index.json
사용법: build_audio.py [--dry] [--max-chars 6000]
글이 바뀌지 않은 파일은 다시 만들지 않는다(요금이 들지 않는다). 한 번에 --max-chars 를 넘으면 시작하지 않는다."""
import argparse, hashlib, json, re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from eleven import MODEL, tts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio"
VOICES = {"sayuri": ("Sayuri (여성)", "WKYIuCgykBLoGeI89mzJ"), "shu": ("Shu (남성)", "GBiMwj5NmtmYX3OqW745")}
# 단어장에는 읽기가 하나뿐이지만 실제로는 여러 가지로 읽히는 표기
AMBIGUOUS = {"一", "七", "八", "家", "何か", "今日", "描く", "昨日", "一日", "今夜"}

ap = argparse.ArgumentParser()
ap.add_argument("--dry", action="store_true")
ap.add_argument("--max-chars", type=int, default=6000)
args = ap.parse_args()

words = [e for l in (5, 4, 3) for e in json.loads((ROOT / f"data/n{l}.json").read_text("utf8"))]
by_id = {e["id"]: e for e in words}
readings = defaultdict(set)
for e in words:
    readings[e["w"].replace("～", "")].add(e["r"].replace("～", ""))


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def say(tokens):
    """예문은 원문 그대로 주되, 읽기가 갈리는 단어와 단어장 밖의 한자말(이름 등)은 가나로 적어 잘못 읽지 않게 한다."""
    out = ""
    for t in tokens:
        if t["jp"] == "AI":
            out += "エーアイ"
            continue
        base = by_id[t["id"]]["w"].replace("～", "") if t.get("id") else t["jp"]
        out += t["kana"] if t.get("kana") and (not t.get("id") or len(readings[base]) > 1 or base in AMBIGUOUS) else t["jp"]
    return out


def example(e):
    return say(e["ex"]["tokens"])


# 이야기는 말하는 사람마다 목소리가 정해져 있다 (js/audio.js 의 CAST 와 같다)
CAST = {"narr": "sayuri", "ミナ": "sayuri", "ケン": "shu", "news": "shu"}
stories = json.loads((ROOT / "data/stories.json").read_text("utf8")) if (ROOT / "data/stories.json").exists() else []
story_jobs = defaultdict(dict)
for ep in stories:
    for l in ep["lines"]:
        story_jobs[CAST[l["who"]]][l["id"]] = say(l["tokens"])


jobs = {}
for e in words:
    if "m" in e:
        jobs[f"{e['id']}-w"] = e["r"].replace("～", "")
    if "ex" in e and "ref" not in e["ex"]:  # 이야기 문장인 예문은 이야기 음성을 쓴다
        jobs[f"{e['id']}-x"] = example(e)
# 글자를 눌렀을 때의 소리
for e in words:
    for m in re.findall(r".[ゃゅょぁぃぅぇぉ]*", hira(e["r"].replace("～", ""))):
        if m not in "っー":
            jobs["k-" + "-".join(f"{ord(c):x}" for c in m)] = m

index_file = OUT / "index.json"
index = json.loads(index_file.read_text("utf8")) if index_file.exists() else {}
todo = []
for v, (label, vid) in VOICES.items():
    files = index.setdefault(v, {"files": {}})["files"]
    index[v]["label"] = label
    want = {**jobs, **story_jobs[v]}
    for name in [n for n in files if n not in want]:
        del files[name]
        (OUT / v / f"{name}.mp3").unlink(missing_ok=True)
    for name, text in want.items():
        h = hashlib.sha256(f"{MODEL}|{vid}|{text}".encode()).hexdigest()[:8]
        if files.get(name) != h or not (OUT / v / f"{name}.mp3").exists():
            todo.append((v, vid, name, text, h))
chars = sum(len(t[3]) for t in todo)
print(f"만들 파일 {len(todo)}개 · {chars}자 · 약 ${chars * 0.00008:.2f}", flush=True)
if args.dry:
    raise SystemExit(print("\n".join(f"{n} {t}" for v, _, n, t, _ in todo if v == "sayuri" and n.endswith("-x") and t != "".join(x["jp"] for x in by_id[n[:-2]]["ex"]["tokens"]))))
if chars > args.max_chars:
    raise SystemExit(f"한도 {args.max_chars}자를 넘어 시작하지 않습니다. --max-chars 로 늘리세요.")


def save():
    OUT.mkdir(exist_ok=True)
    index_file.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")


def run(job):
    v, vid, name, text, h = job
    body = tts(vid, text)
    assert len(body) > 1000, name
    (OUT / v).mkdir(parents=True, exist_ok=True)
    (OUT / v / f"{name}.mp3").write_bytes(body)
    return v, name, h


failed = 0
with ThreadPoolExecutor(3) as pool:  # 종량제의 동시 요청 한도
    for i, f in enumerate(as_completed([pool.submit(run, j) for j in todo]), 1):
        try:
            v, name, h = f.result()
            index[v]["files"][name] = h
        except (Exception, SystemExit) as err:
            failed += 1
            if failed <= 3:
                print("실패:", err, flush=True)
        if i % 50 == 0:
            save()
            print(f"{i}/{len(todo)}", flush=True)
save()
print(f"완료 {len(todo) - failed} · 실패 {failed}" + (" · 다시 실행하면 실패한 것만 만든다" if failed else ""))
raise SystemExit(bool(failed))
