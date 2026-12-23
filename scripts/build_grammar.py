#!/usr/bin/env python3
"""문법 목록 빌드: content/grammar.txt → data/grammar.json
줄 형식: 번호 | 형태 | 뜻 | 설명. 번호는 g{레벨}-{세 자리}. 줄 순서가 가르치는 순서다.
검사: 번호 형식·레벨 일치, 번호와 형태가 겹치지 않음, 칸이 비지 않음."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = ROOT / "content/grammar.txt"
items, errs, level = [], [], None
for no, line in enumerate(src.read_text("utf8").splitlines(), 1):
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    if m := re.fullmatch(r"= N([345])", line):
        level = int(m.group(1))
        continue
    cols = [c.strip() for c in line.split("|")]
    if len(cols) != 4 or not all(cols):
        errs.append(f"{no}행: 칸이 4개가 아니거나 빈 칸이 있음")
        continue
    gid, form, mean, note = cols
    if not re.fullmatch(rf"g{level}-\d{{3}}", gid):
        errs.append(f"{no}행: 번호 {gid}가 N{level} 형식(g{level}-000)이 아님")
    items.append({"id": gid, "level": level, "order": len(items) + 1, "p": form, "m": mean, "note": note})

for key, name in (("id", "번호"), ("p", "형태")):
    seen = {}
    for it in items:
        if it[key] in seen:
            errs.append(f"{name} 겹침: {it[key]} ({seen[it[key]]}, {it['id']})")
        seen[it[key]] = it["id"]

if errs:
    print("\n".join(errs))
    sys.exit(1)
(ROOT / "data/grammar.json").write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
count = {l: sum(i["level"] == l for i in items) for l in (5, 4, 3)}
print(f"문법 {len(items)}개 · N5 {count[5]} · N4 {count[4]} · N3 {count[3]} → data/grammar.json")
