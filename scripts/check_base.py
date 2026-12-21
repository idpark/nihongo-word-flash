#!/usr/bin/env python3
"""기본 데이터 점검. 문제가 있으면 종료 코드 1."""
import json, re, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
W = {l: json.loads((DATA / f"n{l}.json").read_text("utf8")) for l in (5, 4, 3)}
allw, bad = [e for v in W.values() for e in v], []
order = json.loads((DATA / "order.json").read_text("utf8"))


def need(ok, msg):
    if not ok:
        bad.append(msg)


need([len(W[l]) for l in (5, 4, 3)] == [718, 668, 2140], "레벨별 단어 수")
need(len({e["id"] for e in allw}) == 3526, "id 중복")
need(sorted(order) == sorted(e["id"] for e in allw if "group" not in e), "학습 순서 누락·중복")
for e in allw:
    kana = e["r"].replace("～", "")
    need(re.fullmatch(r"[ぁ-ゖァ-ヺー]+", kana), f"읽기에 가나가 아닌 글자: {e['id']} {e['w']} / {e['r']}")
    need(not re.search(r"[;；(（]", e["w"]), f"표기 정리 필요: {e['id']} {e['w']}")
    morae = len(re.sub(r"[ゃゅょぁぃぅぇぉャュョァィゥェォ]", "", kana))
    need(e["acc"] is None or e["acc"] <= morae, f"악센트가 박 수보다 큼: {e['id']} {e['w']}")
    need(e["en"], f"영어 뜻 없음: {e['id']}")
# 외부 기준으로 아는 악센트 표본
for w, r, a in [("傘", "かさ", 1), ("橋", "はし", 2), ("箸", "はし", 1), ("見る", "みる", 1), ("思う", "おもう", 2), ("今日", "きょう", 1)]:
    need([e["acc"] for e in allw if (e["w"], e["r"]) == (w, r)] == [a], f"악센트 표본 {w}")
print("\n".join(bad) or f"통과 · 악센트 없음 {sum(e['acc'] is None for e in allw)} · 순위 추정 {sum('rankSrc' in e for e in allw)}")
sys.exit(bool(bad))
