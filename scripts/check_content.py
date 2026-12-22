#!/usr/bin/env python3
"""예문 검수 (Sudachi 형태소 분석기 필요: .venv/bin/python scripts/check_content.py)
① 손으로 쓴 읽기가 분석기의 읽기와 같은가  ② 활용형의 기본형이 맞는가
③ 문법이 〜です/〜ます 수준인가  ④ 어절 수  ⑤ 이모지가 겹치지 않는가
분석기가 틀린 것으로 사람이 확인한 항목은 OK 에 적는다."""
import json, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path
from sudachipy import Dictionary, SplitMode

DATA = Path(__file__).resolve().parent.parent / "data"
OK = json.loads((Path(__file__).parent / "check-ok.json").read_text("utf8"))
PLAIN_OK = {"対する", "関する"}  # 명사를 꾸미는 꼴로만 쓰는 동사


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


words = {e["id"]: e for l in (5, 4, 3) for e in json.loads((DATA / f"n{l}.json").read_text("utf8"))}
tok = Dictionary().create()
issues, emoji = [], defaultdict(list)
done = [e for e in words.values() if "ex" in e]
stories = json.loads((DATA / "stories.json").read_text("utf8")) if (DATA / "stories.json").exists() else []
# 이야기 문장은 이야기 쪽에서 한 번만 검사한다 (카드 예문으로 쓰여도)
lines = [(l["id"], {"id": l["id"], "w": l["who"], "ex": l}) for ep in stories for l in ep["lines"]]
for key, e in [(e["id"], e) for e in done if "ref" not in e["ex"]] + lines:
    story = key.startswith("s")
    T = e["ex"]["tokens"]
    text = "".join(t["jp"] for t in T)
    ms = list(tok.tokenize(text, SplitMode.C))

    def flag(kind, msg):
        if kind not in OK.get(key, []):
            issues.append(f"{e['id']} {e['w']} [{kind}] {text}  {msg}")

    mine = hira("".join(t.get("kana", t["jp"]) for t in T))
    theirs = hira("".join(m.reading_form() if re.search(r"[一-鿿々]", m.surface()) else m.surface() for m in ms))
    theirs = theirs.replace("えーあい", "AI")
    if mine != theirs:
        flag("읽기", f"작성 {mine} / 분석 {theirs}")
    pos = 0
    starts = {}
    for m in ms:
        starts[m.begin()] = m
    for t in T:
        m = starts.get(pos)
        if "form" in t:
            base = t.get("base", "")
            ent = words[t["id"]]
            if m is None:
                flag("경계", t["jp"])
            elif hira(m.dictionary_form()) not in {hira(x) for x in (base, ent["w"], ent["r"])} \
                    and m.normalized_form() not in (base, ent["w"]) and len(m.surface()) < len(t["jp"]):
                nf = m.dictionary_form()
                if not (nf[:1] == base[:1] and nf[-1:] == base[-1:]):
                    flag("기본형", f"{t['jp']}: 작성 {base} / 분석 {nf}")
        elif not story and m is not None and m.part_of_speech()[0] == "動詞" and t["jp"] not in PLAIN_OK:
            flag("문법", f"보통체 동사 {t['jp']}")
        pos += len(t["jp"])
    if story:  # 이야기는 대화라 보통체·〜ている도 쓴다. 너무 긴 문장만 잡는다
        if len(text) > 30:
            flag("길이", f"{len(text)}자")
        continue
    if re.search(r"ている|ています|ていま|たり(?!ま)|ながら|ので|けど|たい(です)?。|ましょう", text):
        flag("문법", "〜ます 수준을 넘는 표현")
    phrases = sum(t.get("pos") not in ("particle", "copula") and t["jp"] not in "、。" for t in T)
    if phrases > 6 or len(text) > 22:
        flag("길이", f"{phrases}어절 {len(text)}자")
    if e["pos"] == "adj-i" and not e["w"].endswith("い"):
        flag("품사", e["pos"])
    if e["pos"] == "v" and hira(e["r"])[-1] not in "うくぐすつぬぶむる":
        flag("품사", e["pos"])
    if "emoji" in e:
        emoji[e["emoji"]].append(e["w"])
        if not any(unicodedata.category(c) in ("So", "Sm", "Po", "Ll", "Nd") for c in e["emoji"]):
            flag("이모지", e["emoji"])
for k, v in emoji.items():
    if len(v) > 1:
        issues.append(f"이모지 겹침 {k} {v}")
order = json.loads((DATA / "order.json").read_text("utf8"))
n = next((i for i, w in enumerate(order) if "ex" not in words[w]), len(order))
print("\n".join(issues) or "문제 없음")
print(f"검수 {len(done)}단어 · 문제 {len(issues)}건 · 학습 순서 앞에서부터 {n}단어({n // 15}일치) 완성")
sys.exit(bool(issues))
