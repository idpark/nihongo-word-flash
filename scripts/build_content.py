#!/usr/bin/env python3
"""content/*.txt(손으로 쓴 뜻·예문·이모지) → data/n*.json 에 합치고, 예문 토큰과 단어 연결을 계산한다.
형식이 틀리거나 단어장에 없는 단어를 쓰면 전부 모아 보여 주고 아무것도 저장하지 않는다."""
import json, re, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
# 문법 목록의 번호 (오늘의 문형이 가리킴)
GRAMMAR = {l.split(" | ")[0].strip() for l in (ROOT / "content/grammar.txt").read_text("utf8").splitlines() if re.match(r"g[345]-\d{3} \| ", l)}
PARTICLE = {"は": "~은/는", "が": "~이/가", "を": "~을/를", "に": "~에, ~에게", "で": "~에서, ~(으)로",
            "と": "~와/과", "も": "~도", "の": "~의", "へ": "~(으)로", "から": "~부터, ~에서", "まで": "~까지",
            "か": "~까? (질문)", "よ": "~요 (강조)", "ね": "~네요", "な": "~한 (명사를 꾸밈)"}
COPULA = {"です": "~입니다", "でした": "~이었습니다", "だ": "~이다"}
FORMS = [("ませんでした", "ませんでした(과거 부정·정중)"), ("ました", "ました(과거·정중)"),
         ("ません", "ません(부정·정중)"), ("ます", "ます(정중)")]
POS = {"n", "v", "adj-i", "adj-na", "adv", "pron", "int", "adn", "suf"}
KANJI = r"[一-鿿々]"
TOKEN = re.compile(r"^([^{}=<]+)(?:\{([^}]+)\})?(?:=([^<]+))?(?:<([^()]+)(?:\(([^)]+)\))?)?$")


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def ruby(jp, kana):
    """買いました/かいました → [["買","か"], "いました"]"""
    parts = re.findall(rf"{KANJI}+|[^一-鿿々]+", jp)
    pat = "".join("(.+)" if re.match(KANJI, p) else f"({re.escape(hira(p))})" for p in parts)
    m = re.fullmatch(pat, hira(kana))
    if not m:
        return None
    return [[p, g] if re.match(KANJI, p) else p for p, g in zip(parts, m.groups())]


def main():
    levels = {l: json.loads((DATA / f"n{l}.json").read_text("utf8")) for l in (5, 4, 3)}
    words = {e["id"]: e for v in levels.values() for e in v}
    index = defaultdict(list)
    for e in words.values():
        for k in ("pos", "m", "emoji", "tags", "ex", "links", "uk", "note"):
            e.pop(k, None)
        for w in [e["w"], *e.get("altW", [])]:
            index[w].append(e)
    errors, seen = [], {}

    # 단어 메모: 평소 히라가나로 쓰는 단어(uk)와 다른 읽기 설명(note). 예문 토큰을 읽기 전에 읽어 둔다
    noted = {}
    for path in sorted((ROOT / "content").glob("notes-*.txt")):
        for no, line in enumerate(path.read_text("utf8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            where = f"{path.name}:{no}"
            cols = [c.strip() for c in line.split(" | ")]
            wid, _, w = cols[0].partition(" ")
            e = words.get(wid)
            if len(cols) != 3 or not e or e["w"] != w or cols[1] not in ("kana", "kanji") or not cols[2]:
                errors.append(f"{where}: 형식·표기 확인 {line}")
                continue
            if not re.search(KANJI, w):
                errors.append(f"{where}: 한자가 없는 단어 {w}")
            if wid in noted:
                errors.append(f"{where}: {wid} 중복 ({noted[wid]})")
            noted[wid] = where
            if cols[1] == "kana" and w not in cols[2]:
                errors.append(f"{where}: kana 단어는 메모에 한자 표기 {w} 를 적어야 함")
            if cols[1] == "kana":
                e["uk"] = True
                index[e["r"]].append(e)
            if cols[2] != "-":
                e["note"] = cols[2]

    # 평소 가나로 쓰는데 단어장에는 한자로 실린 말(居る, 沢山 등)을 가나로 찾을 때 쓴다
    by_reading = defaultdict(list)
    for e in words.values():
        if re.search(KANJI, e["w"]):
            by_reading[hira(e["r"])].append(e)

    def resolve(base, reading, where):
        hits = index.get(base, [])
        if not hits and not re.search(KANJI, base) and not reading:
            # 같은 읽기가 여럿이면 가장 자주 쓰는 말
            hits = sorted(by_reading.get(hira(base), []), key=lambda e: e.get("rank") or 1e9)[:1]
        if reading:
            hits = [e for e in hits if hira(reading) in map(hira, [e["r"], *e.get("altR", [])])]
        plain = [e for e in hits if "～" not in e["w"]] or hits
        if len(plain) > 1:  # 같은 표기·같은 읽기가 두 레벨에 있으면 쉬운 쪽
            if len({e["r"] for e in plain}) > 1:
                errors.append(f"{where}: 읽기를 정해야 함 {base} {[e['r'] for e in plain]}")
            plain.sort(key=lambda e: -e["level"])
        if not plain:
            errors.append(f"{where}: 단어장에 없음 {base}" + (f"({reading})" if reading else ""))
            return None
        return plain[0]["id"]

    PUNCT = set("、。？！")

    def parse(toks, where):
        """토큰 줄 → 토큰 목록. 끝에 문장부호가 없으면 。를 붙인다"""
        out, prev = [], None
        for raw in toks.split():
            if raw in PUNCT:
                out.append({"jp": raw})
                prev = None
                continue
            g = TOKEN.match(raw)
            if not g:
                errors.append(f"{where}: 토큰 형식 {raw}")
                continue
            jp, kana, mean, base, breading = g.groups()
            t = {"jp": jp}
            if mean is None and base is None and (jp in PARTICLE or jp in COPULA):
                t.update(m=PARTICLE.get(jp) or COPULA[jp], pos="particle" if jp in PARTICLE else "copula")
                if jp == "です" and prev and prev["jp"].endswith("い") and prev["jp"][:-1] + "う" not in index:  # 형용사 + です
                    t["m"] = "(정중)"
                out.append(t)
                prev = t
                continue
            if re.search(KANJI, jp):
                if not kana:
                    errors.append(f"{where}: 읽기 없음 {jp}")
                    continue
                t["kana"] = kana
                t["ruby"] = ruby(jp, kana)
                if t["ruby"] is None:
                    errors.append(f"{where}: 후리가나를 나눌 수 없음 {jp}/{kana}")
            t["m"] = (mean or "").replace("_", " ")
            if not mean:
                errors.append(f"{where}: 뜻 없음 {jp}")
            if t["m"].endswith("!"):  # 단어장 밖의 말: 뜻만 보여 준다
                t["m"] = t["m"][:-1]
                out.append(t)
                prev = t
                continue
            if base:
                form = next((f for s, f in FORMS if jp.endswith(s)), None)
                if base != jp:
                    t["base"] = base.replace("～", "")
                if form:
                    t["form"] = form
                if t.get("base") == jp:
                    del t["base"]
            rid = resolve(base or jp, breading or (None if base else kana), where)
            if rid and words[rid].get("uk") and re.search(KANJI, jp):
                errors.append(f"{where}: {jp} 는 보통 히라가나로 쓰는 단어 ({words[rid]['r']})")
            if rid:
                t["id"] = rid
            out.append(t)
            prev = t
        if not out or out[-1]["jp"] not in PUNCT:
            out.append({"jp": "。"})
        return out

    # 미나와 켄 이야기 (content/story-*.txt). 학습 순서 15단어마다 한 화이고, 카드 예문은 이야기 속 문장을 쓴다
    WHO = {"narr", "ミナ", "ケン", "news"}
    order = json.loads((DATA / "order.json").read_text("utf8"))
    stories, first_line = [], {}
    for path in sorted((ROOT / "content").glob("story-*.txt")):
        ep = None
        for no, line in enumerate(path.read_text("utf8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            where = f"{path.name}:{no}"
            if line.startswith("= "):
                cols = [c.strip() for c in line[2:].split(" | ")]
                if len(cols) != 3 or not cols[0].isdigit() or int(cols[0]) != len(stories) + 1:
                    errors.append(f"{where}: 화 머리 형식·번호 {line}")
                    ep = None
                    continue
                ep = {"no": int(cols[0]), "title": cols[1], "kr": cols[2], "lines": [], "grammar": [], "quiz": []}
                stories.append(ep)
                continue
            if line.startswith("+ ") and ep is not None:  # 오늘의 문형: 형태 | 뜻 | 설명 | 줄:글자 | 문법 번호(content/grammar.txt) 또는 표현
                cols = [c.strip() for c in line[2:].split(" | ")]
                if len(cols) != 5 or not all(cols):
                    errors.append(f"{where}: 문형 형식 {line}")
                    continue
                at = []
                for spot in cols[3].split():
                    n, _, text = spot.partition(":")
                    l = ep["lines"][int(n) - 1] if n.isdigit() and 0 < int(n) <= len(ep["lines"]) else None
                    if not l or not text or text not in "".join(t["jp"] for t in l["tokens"]):
                        errors.append(f"{where}: 문형 위치 {spot} (그 줄에 글자가 그대로 있어야 함)")
                        continue
                    at.append({"line": l["id"], "text": text})
                gids = [] if cols[4] == "표현" else cols[4].split()
                for g in gids:
                    if g not in GRAMMAR:
                        errors.append(f"{where}: 문법 번호 {g}가 content/grammar.txt에 없음 (문법이 아니면 '표현')")
                ep["grammar"].append({"p": cols[0], "m": cols[1], "note": cols[2], "at": at, "g": gids})
                continue
            if line.startswith("? ") and ep is not None:  # 독해: 그날|나중 | 질문 | 정답 | 오답 ×3 | 근거 줄 | 해설
                cols = [c.strip() for c in line[2:].split(" | ")]
                if len(cols) != 8 or not all(cols) or cols[0] not in ("그날", "나중"):
                    errors.append(f"{where}: 독해 형식 {line}")
                    continue
                when, q, *choice, spots, note = cols
                if len(set(choice)) != 4:
                    errors.append(f"{where}: 독해 보기가 겹침")
                for text in (q, *choice):
                    bare = re.sub(r"\{[^{}]+\}", "", text)
                    if "{" in bare or "}" in bare or re.search(r"(^|[^一-鿿々〆ヶ])\{", text):
                        errors.append(f"{where}: 후리가나 {{}}는 한자 바로 뒤에: {text}")
                at = []
                for n in spots.split():
                    if not n.isdigit() or not 0 < int(n) <= len(ep["lines"]):
                        errors.append(f"{where}: 독해 근거 줄 {n}")
                        continue
                    at.append(ep["lines"][int(n) - 1]["id"])
                ep["quiz"].append({"id": f"r{ep['no']:02d}-{len(ep['quiz']) + 1}", "when": "day" if when == "그날" else "later",
                                   "q": q, "a": choice, "at": at, "note": note})
                continue
            cols = [c.strip() for c in line[2:].split(" | ")]
            if not line.startswith("- ") or ep is None or len(cols) != 4 or cols[1] not in WHO or not all(cols):
                errors.append(f"{where}: 줄 형식 {line}")
                continue
            emoji, who, kr, toks = cols
            ep["lines"].append({"id": f"s{ep['no']:02d}-{len(ep['lines']) + 1:02d}", "emoji": emoji, "who": who,
                                "kr": kr, "tokens": parse(toks, where)})
    for ep in stories:
        ep["words"] = order[(ep["no"] - 1) * 15: ep["no"] * 15]
        for wid in ep["words"]:
            line = next((l for l in ep["lines"] if wid in [t.get("id") for t in l["tokens"]]), None)
            if line:
                first_line[wid] = line
            else:
                errors.append(f"{ep['no']}화: {wid} {words[wid]['w']} 가 이야기에 없음")

    for path in sorted((ROOT / "content").glob("batch-*.txt")):
        for no, line in enumerate(path.read_text("utf8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            where = f"{path.name}:{no}"
            cols = [c.strip() for c in line.split(" | ")]
            if len(cols) != 7:
                errors.append(f"{where}: 칸 수 {len(cols)}")
                continue
            head, pos, m, emoji, tags, kr, toks = cols
            wid, w = head.split(" ", 1)
            e = words.get(wid)
            if not e or e["w"] != w:
                errors.append(f"{where}: {wid} 는 {e and e['w']} (적힌 표기 {w})")
                continue
            if wid in seen:
                errors.append(f"{where}: {wid} 중복 ({seen[wid]})")
            seen[wid] = where
            if pos not in POS:
                errors.append(f"{where}: 품사 {pos}")
            if toks == "-":  # 이야기 속 문장
                line = first_line.get(wid)
                if not line:
                    errors.append(f"{where}: 예문이 없고 이야기에도 없음")
                    continue
                ex = {"kr": line["kr"], "tokens": line["tokens"], "ref": line["id"], "who": line["who"]}
            else:
                out = parse(toks, where)
                if wid not in [t.get("id") for t in out]:
                    errors.append(f"{where}: 예문에 {w} 가 없음")
                ex = {"kr": kr, "tokens": out}
            e.update(pos=pos, m=m, tags=[] if tags == "-" else tags.split(","), ex=ex)
            if emoji != "-":
                e["emoji"] = emoji

    # 뜻만 먼저 넣는 단어. 예문까지 쓴 단어는 batch 쪽 내용을 그대로 둔다
    only = {}
    for path in sorted((ROOT / "content").glob("meanings-*.txt")):
        for no, line in enumerate(path.read_text("utf8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            where = f"{path.name}:{no}"
            cols = [c.strip() for c in line.split(" | ")]
            wid, _, w = cols[0].partition(" ")
            e = words.get(wid)
            if len(cols) != 3 or not all(cols) or cols[1] not in POS or not e or e["w"] != w:
                errors.append(f"{where}: 형식·품사·표기 확인 {line}")
                continue
            if wid in only:
                errors.append(f"{where}: {wid} 중복 ({only[wid]})")
            only[wid] = where
            if wid not in seen:
                e.update(pos=cols[1], m=cols[2])
    for wid, where in noted.items():
        if "m" not in words[wid]:
            errors.append(f"{where}: 뜻이 없는 단어에 메모 {wid}")
    for ep in stories:
        for l in ep["lines"]:
            for t in l["tokens"]:
                if t.get("id") and "m" not in words[t["id"]]:
                    errors.append(f"{ep['no']}화 {l['id']}: 이야기 단어의 뜻이 없음 {t['id']} {words[t['id']]['w']} (meanings-*.txt 에 추가)")
    for wid in seen:
        for t in words[wid]["ex"]["tokens"]:
            if t.get("id") and "m" not in words[t["id"]]:
                errors.append(f"{seen[wid]}: 예문 단어의 뜻이 없음 {t['id']} {words[t['id']]['w']} (meanings-*.txt 에 추가)")

    if errors:
        print("\n".join(errors))
        print(f"문제 {len(errors)}건 · 저장하지 않음")
        sys.exit(1)
    used = defaultdict(list)
    for wid in seen:
        ids = [t["id"] for t in words[wid]["ex"]["tokens"] if t.get("id") and t["id"] != wid]
        words[wid]["links"] = {"inExample": list(dict.fromkeys(ids))}
        for i in dict.fromkeys(ids):
            used[i].append(wid)
    for i, by in used.items():
        words[i].setdefault("links", {})["usedIn"] = by
    (DATA / "stories.json").write_text(json.dumps(stories, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
    for l, rows in levels.items():
        body = ",\n".join(json.dumps(e, ensure_ascii=False) for e in rows)
        (DATA / f"n{l}.json").write_text(f"[\n{body}\n]\n", "utf8")
    print(f"{len(seen)}단어 저장 · 뜻만 {len(only.keys() - seen.keys())} · 이모지 {sum('emoji' in words[i] for i in seen)} · 예문에서 연결된 단어 {len(used)}")


if __name__ == "__main__":
    main()
