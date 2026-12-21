#!/usr/bin/env python3
"""학습 순서 미리보기: 레벨별 남은 단어 비율로 섞고, 레벨 안에서는 빈도 순.
사용법: plan_days.py [일수=10] [하루 단어=15]  → data/order.json 에 전체 순서 저장
기능어(func)와 접사(affix)는 따로 묶어 순서에서 뺀다."""
import json, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def plan(words, per_day):
    q = {l: sorted((e for e in words if e["level"] == l and "group" not in e),
                   key=lambda e: (e["rank"] is None, e["rank"] or 0, e["id"])) for l in (5, 4, 3)}
    # 남은 비율의 소수점은 누적해서 다음 날로 넘긴다
    debt, days = {l: 0.0 for l in q}, []
    while any(q.values()):
        total = sum(map(len, q.values()))
        size = min(per_day, total)
        for l in q:
            debt[l] += size * len(q[l]) / total
        take = {l: min(max(int(debt[l]), 0), len(q[l])) for l in q}
        while sum(take.values()) != size:
            up = sum(take.values()) < size
            pick = [l for l in q if (take[l] < len(q[l]) if up else take[l] > 0)]
            l = (max if up else min)(pick, key=lambda l: debt[l] - take[l])
            take[l] += 1 if up else -1
        day = []
        for l in q:
            debt[l] -= take[l]
            day += [q[l].pop(0) for _ in range(take[l])]
        days.append(day)
    return days


if __name__ == "__main__":
    show = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    per = int(sys.argv[2]) if len(sys.argv) > 2 else 15
    words = [e for l in (5, 4, 3) for e in json.loads((DATA / f"n{l}.json").read_text("utf8"))]
    days = plan(words, per)
    (DATA / "order.json").write_text(json.dumps([e["id"] for d in days for e in d]) + "\n", "utf8")
    for i, d in enumerate(days[:show], 1):
        print(f"{i}일차", " ".join(f"{e['level']}:{e['w']}" + (f"({e['r']})" if e['r'] != e['w'] else "") for e in d))
    grouped = sum("group" in e for e in words)
    print(f"일반 단어 {sum(map(len, days))} = {len(days)}일 · 따로 묶은 단어 {grouped}")
