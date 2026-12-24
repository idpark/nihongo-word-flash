#!/usr/bin/env python3
"""개발 진척 대시보드(Claude 아티팩트)에 올릴 스냅숏을 만든다.
사용법: dev_progress.py 출력폴더   → summary.json levels.json features.json episodes.json commits.json grammar.json"""
import json, re, subprocess, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

words = [e for l in (5, 4, 3) for e in json.loads((ROOT / f"data/n{l}.json").read_text("utf8"))]
learn = [e for e in words if not e.get("group")]
stories = json.loads((ROOT / "data/stories.json").read_text("utf8"))
audio = json.loads((ROOT / "audio/index.json").read_text("utf8"))
run = subprocess.run(["npm", "test", "--silent"], cwd=ROOT, capture_output=True, text=True).stdout
tests = int(re.search(r"^# pass (\d+)", run, re.M).group(1))  # 통과한 테스트 수
log = subprocess.run(["git", "log", "--format=%ad\t%h\t%s", "--date=short"], cwd=ROOT, capture_output=True, text=True).stdout.strip().splitlines()

EP_TOTAL = -(-len(learn) // 15)
# 음성 비용: 일레븐랩스 사용 기록에서 합친 값(대략). 150단어(10화)마다 약 $0.3
COST = 1.3
summary = [
    {"metric": "완성 단어", "key": "words", "value": sum("ex" in e for e in learn), "total": len(learn), "unit": "개"},
    {"metric": "한국어 뜻", "key": "meanings", "value": sum("m" in e for e in learn), "total": len(learn), "unit": "개"},
    {"metric": "이야기", "key": "episodes", "value": len(stories), "total": EP_TOTAL, "unit": "화"},
    {"metric": "오늘의 문형", "key": "grammar", "value": sum(len(s["grammar"]) for s in stories), "total": None, "unit": "개"},
    {"metric": "음성 파일", "key": "audio", "value": sum(len(v["files"]) for v in audio.values()), "total": None, "unit": "개"},
    {"metric": "음성 비용(누적, 대략)", "key": "cost", "value": COST, "total": None, "unit": "$"},
    {"metric": "자동 테스트", "key": "tests", "value": tests, "total": None, "unit": "개"},
    {"metric": "커밋", "key": "commits", "value": len(log), "total": None, "unit": "개"},
]
# 레벨별 JLPT 문법: 목록(content/grammar.txt) 가운데 오늘의 문형으로 짚은 것
gram = json.loads((ROOT / "data/grammar.json").read_text("utf8"))
seen_g = {g for s in stories for x in s["grammar"] for g in x.get("g", [])}
grammar = [{"level": f"N{l}", "total": sum(g["level"] == l for g in gram),
            "covered": sum(g["level"] == l and g["id"] in seen_g for g in gram)} for l in (5, 4, 3)]
levels = [{"level": f"N{l}", "total": sum(e["level"] == l for e in learn),
           "done": sum(e["level"] == l and "ex" in e for e in learn),
           "meanings": sum(e["level"] == l and "m" in e for e in learn)} for l in (5, 4, 3)]

# 기획서 11장 로드맵과 구현하며 더한 기능. status: done | partial | todo
F = [
    ("Phase 1", "단어 기본 데이터 3,526개 (빈도·악센트)", "done", ""),
    ("Phase 1", "뜻·예문·이모지·음성 (콘텐츠)", "partial", "150단어씩 만드는 중"),
    ("Phase 1", "홈 · 플래시카드 화면", "done", ""),
    ("Phase 1", "카드 A·B·E, 레벨 비율 섞기, SRS", "done", "12월 23일 보기 → 바로 테스트로 바꿈"),
    ("Phase 1", "악센트·박 표시, 로마자·글자 탭", "done", ""),
    ("Phase 1", "음성", "done", "일레븐랩스로 미리 만든 음성 (Phase 4에서 앞당김)"),
    ("Phase 1", "JSON 백업·복원", "done", ""),
    ("Phase 1", "GitHub Pages 배포·오프라인(PWA)", "done", ""),
    ("추가", "날짜별 보기", "done", ""),
    ("추가", "한자 앞면 카드 · 아는 것만 누르기 채점", "done", ""),
    ("추가", "단어 메모 (히라가나로 쓰는 단어, 다른 읽기)", "done", ""),
    ("추가", "미나와 켄 이야기 읽기 화면", "done", ""),
    ("추가", "오늘의 문형", "done", ""),
    ("추가", "보기 → 바로 테스트 (4지선다 자동 채점, 단계 사다리)", "done", "기존 카드 자동으로 옮기고 백업, 스스로 채점 옵션"),
    ("추가", "JLPT 형식 매일 테스트 (문맥 빈칸·한자 읽기·표기)", "done", "2단계부터, '이것도 답' 표시"),
    ("추가", "JLPT N5~N3 문법 목록과 오늘의 문형 번호", "done", "317개, 40화까지 82개 짚음"),
    ("추가", "홈 화면 오늘의 길 (복습 → 새 단어 → 이야기)", "done", "하루 목표 시간, 처음 안내"),
    ("Phase 2", "나만의 연상 메모", "done", ""),
    ("Phase 2", "카드 편집 (예문 바꾸기, 카드 종류 켜고 끄기)", "todo", ""),
    ("Phase 2", "내 사진으로 그림 바꾸기", "todo", ""),
    ("Phase 2", "단어 탐색 (검색·필터)", "todo", ""),
    ("Phase 2", "한자 중심 전환과 읽기 카드(C)", "partial", "설정에서 직접 전환만 됨"),
    ("Phase 2", "히라가나·가타카나 덱", "todo", ""),
    ("Phase 2", "주간 시험 (JLPT 형식)과 약한 단어 되돌리기", "todo", ""),
    ("Phase 3", "학습 진척 화면 (앱)", "done", ""),
    ("Phase 3", "500단어 체크포인트 시험", "todo", ""),
    ("Phase 3", "비슷한 말 문제, 듣기 카드(D)", "partial", "듣기 테스트는 됨, 비슷한 말은 아직"),
    ("Phase 3", "장음·촉음·악센트 듣기 훈련", "todo", ""),
    ("Phase 3", "예문 후보와 i+1 선택", "todo", ""),
    ("Phase 4", "nihongo-n5 연동", "todo", ""),
]
features = [{"phase": p, "feature": f, "status": s, "note": n} for p, f, s, n in F]
episodes = [{"no": s["no"], "title": s["title"], "kr": s["kr"], "lines": len(s["lines"]),
             "news": sum(l["who"] == "news" for l in s["lines"]), "grammar": len(s["grammar"])} for s in stories]
commits = [dict(zip(("date", "hash", "message"), c.split("\t", 2))) for c in log]

for name, rows in [("summary", summary), ("levels", levels), ("grammar", grammar), ("features", features), ("episodes", episodes), ("commits", commits)]:
    (out / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), "utf8")
print(datetime.now(timezone.utc).isoformat(timespec="seconds"), {r["key"]: r["value"] for r in summary})
