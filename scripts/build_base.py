#!/usr/bin/env python3
"""sources/ 의 공개 데이터 → data/n5.json, n4.json, n3.json (기본 데이터).

필드: id level w r altW altR en rank rankSrc acc accs accSrc group
- rank   : 3,526단어 안에서의 사용 빈도 순위(1이 가장 흔함). 빈도표에 없으면 null
- acc    : 대표 악센트 핵 위치(0 = 평판). accs 는 후보가 여럿일 때만
- rankSrc: 빈도표에 통째로 없는 단어. "parts" = 구성 요소로 추정, "manual" = 손으로 매긴 단계
- accSrc : "reading" = 표기로는 못 찾고 읽기로 추정한 값 (검수 대상)
- group  : "func"(기능어) / "affix"(～가 붙는 접사·조수사) / 없음(일반 단어)
"""
import csv, json, lzma, re, unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "sources", ROOT / "data"
EXPECT = {5: 718, 4: 668, 3: 2140}
FUNC_POS = ("助詞", "助動詞", "代名詞", "連体詞", "接続詞")
TIER = {"A": 60000, "B": 8000, "C": 1000}  # 買う 약 8만 · 綺麗 약 3만 · 傘 약 2천
FUNC_WORDS = {"する", "為る", "ある", "有る", "いる", "居る", "なる", "成る"}


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def forms(text):
    """'～ころ; ～ごろ' → ['ころ', 'ごろ']  /  '～(に) ついて' → ['について', 'ついて']"""
    out = []
    for part in re.split(r"[;/、；,]", text):
        part = part.replace("～", "").replace("~", "").replace(" ", "").strip()
        for v in (re.sub(r"[()（）]", "", part), re.sub(r"[(（].*?[)）]", "", part)):
            if v and v not in out:
                out.append(v)
    return out


def load_freq():
    """단어 → (횟수, 가장 흔한 품사). base형과 lemma형 중 큰 값을 쓴다.
    lemma형은 有る/ある 같은 표기 차이를 합쳐 주고, base형은 lemma가 갈라진 私 같은 단어를 살린다."""
    freq = {}
    for kind in ("base", "lemma"):
        path = SRC / f"tubelex/tubelex-ja-{kind}-pos_nfkc.tsv.xz"
        with lzma.open(path, "rt", encoding="utf8") as f:
            next(f)
            for line in f:
                c = line.rstrip("\n").split("\t")
                n = int(c[1])
                if n > freq.get(c[0], (0, ""))[0]:
                    freq[c[0]] = (n, c[4])
    return freq


def load_accents():
    exact, by_reading = {}, defaultdict(set)
    for line in open(SRC / "kanjium/accents.txt", encoding="utf8"):
        w, r, a = line.rstrip("\n").split("\t")
        nums = tuple(dict.fromkeys(int(x) for x in re.findall(r"\d+", a)))
        if not nums:
            continue
        r = hira(r or w)
        exact.setdefault((w, r), nums)
        by_reading[r].add(nums)
    return exact, by_reading


def find_accent(ws, rs, exact, by_reading):
    for w in ws:
        for r in rs:
            if (w, hira(r)) in exact:
                return exact[w, hira(r)], None
    for r in rs:  # 읽기가 같은 단어가 전부 같은 악센트일 때만 추정
        if len(by_reading.get(hira(r), ())) == 1:
            return next(iter(by_reading[hira(r)])), "reading"
    return None, None


def estimate(word, freq):
    """빈도표는 짧은 단위로 쪼개져 있어 お金·誕生日 같은 단어가 없다.
    나눈 조각 중 가장 드문 조각의 횟수 × 0.3 을 추정치로 쓴다."""
    best = {0: float("inf")}
    for j in range(1, len(word) + 1):
        cand = [min(best[i], freq.get(word[i:j], (0,))[0]) for i in range(j) if i in best and (i, j) != (0, len(word))]
        best[j] = max(cand, default=0)
    return int(best[len(word)] * 0.3)


def main():
    freq = load_freq()
    exact, by_reading = load_accents()
    fixes = json.loads((ROOT / "scripts/base-fixes.json").read_text("utf8"))
    words = []
    for level, expect in EXPECT.items():
        rows = list(csv.DictReader(open(SRC / f"jlpt/n{level}.csv", encoding="utf8")))
        assert len(rows) == expect, (level, len(rows))
        for i, row in enumerate(rows, 1):
            wid = f"n{level}-{i:04d}"
            fix = fixes.get(wid, {})
            w = row["expression"].strip()
            assert fix.get("_w", w) == w, f"base-fixes 의 {wid} 가 다른 단어를 가리킴: {w}"
            w = fix.get("w", w)
            r = fix.get("r", row["reading"].strip() or w)
            affix = "～" in w or "～" in r
            if r.endswith("する") and len(r) > 3 and not w.endswith("する"):
                w += "する"  # 運動 / うんどうする → 運動する
            ws, rs = forms(w), forms(r)
            e = {"id": wid, "level": level, "w": w, "r": r, "en": row["meaning"].strip()}
            for key, alt in (("w", "altW"), ("r", "altR")):  # 'A; B' → 대표 표기 + 다른 표기
                parts = [x.strip() for x in e[key].split(";")]
                if len(parts) > 1:
                    e[key], e[alt] = parts[0], parts[1:]
            stem = [x[:-2] for x in ws if x.endswith("する") and len(x) > 3]
            n, pos = max(freq.get(unicodedata.normalize("NFKC", x), (0, "")) for x in ws + stem)
            if not n and "_tier" in fix:  # 히라가나뿐인 단어는 조각 추정이 맞지 않아 손으로 단계를 매긴다
                n = TIER[fix["_tier"]]
                e["rankSrc"] = "manual"
            elif not n:
                n = max(estimate(unicodedata.normalize("NFKC", x), freq) for x in ws)
                if n:
                    e["rankSrc"] = "parts"
            e["_n"] = n * fix.get("_freqScale", 1)
            aw = [fix["_accAs"]] if "_accAs" in fix else ws
            nums, src = find_accent(aw, rs, exact, by_reading)
            if stem and (nums is None or src):  # する동사는 앞 명사의 악센트를 따른다
                nums, src = find_accent(stem, [x[:-2] for x in rs], exact, by_reading)
            e["acc"] = nums[0] if nums else None
            if nums and len(nums) > 1:
                e["accs"] = list(nums)
            if src:
                e["accSrc"] = src
            if affix:
                e["group"] = "affix"
            elif pos.startswith(FUNC_POS) or set(ws) & FUNC_WORDS:
                e["group"] = "func"
            if "group" in fix:
                e.pop("group", None)
                if fix["group"]:
                    e["group"] = fix["group"]
            words.append(e)
    order = sorted((e for e in words if e["_n"]), key=lambda e: (-e["_n"], e["id"]))
    rank = {e["id"]: k for k, e in enumerate(order, 1)}
    for e in words:
        e["rank"] = rank.get(e["id"])
        del e["_n"]
    OUT.mkdir(exist_ok=True)
    for level in EXPECT:
        rows = [e for e in words if e["level"] == level]
        body = ",\n".join(json.dumps(e, ensure_ascii=False) for e in rows)
        (OUT / f"n{level}.json").write_text(f"[\n{body}\n]\n", "utf8")
        print(f"N{level}: {len(rows)}단어 · 빈도 {sum(e['rank'] is not None for e in rows)}"
              f" (추정 {sum('rankSrc' in e for e in rows)})"
              f" · 악센트 {sum(e['acc'] is not None for e in rows)}"
              f" (읽기 추정 {sum('accSrc' in e for e in rows)})")


if __name__ == "__main__":
    main()
