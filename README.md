# nihongo-word-flash

JLPT N5~N3 단어 3,526개를 《Fluent Forever》 방식으로 외우는 플래시카드 PWA. (Phase 1)

## 앱 열기

**👉 https://idpark.github.io/nihongo-word-flash/**

휴대폰에서 열고 홈 화면에 추가하면 앱처럼 쓸 수 있고, 인터넷이 없어도 동작한다.

- 아이폰: Safari → 공유 → `홈 화면에 추가`
- 안드로이드: Chrome → 메뉴(⋮) → `홈 화면에 추가` 또는 `앱 설치`

## 개발용으로 실행하기

빌드 도구가 없는 정적 웹앱이다.

    python3 scripts/serve.py         # http://localhost:8801
    npm test                        # 간격 반복·로마자·악센트·백업 테스트 (Node 22)

localhost에서는 오프라인 캐시를 끈다. 시험하려면 주소 뒤에 `?sw=1`을 붙인다.

**배포 전에는 꼭** `python3 scripts/build_app.py`를 실행한다. 새 이모지를 받고 캐시 버전을 바꿔서, 이미 설치한 기기도 새 버전을 받게 한다.

학습 기록은 브라우저의 IndexedDB에만 저장된다. 설정 화면에서 JSON으로 백업하고 복원한다.

## 기본 데이터 다시 만들기

Python 3.9 이상이면 되고 추가 패키지는 필요 없다.

    scripts/fetch-sources.sh        # 공개 데이터 → sources/
    python3 scripts/build_base.py   # → data/n5.json, n4.json, n3.json
    python3 scripts/plan_days.py    # → data/order.json (학습 순서), 앞 10일 출력
    python3 scripts/check_base.py   # 점검
    python3 scripts/build_content.py  # content/*.txt 의 뜻·예문·이모지를 data/ 에 합치기

`build_base.py`를 다시 돌리면 뜻·예문이 지워지므로 `build_content.py`까지 이어서 실행한다.

## 뜻·예문·이모지 추가하기

`content/batch-NNN.txt`에 한 줄에 한 단어씩 쓴다(형식은 파일 맨 위 설명). 예문에는 단어장에 있는 단어만 쓸 수 있다.
예문에 나오지만 아직 배우지 않는 단어는 `content/meanings-NNN.txt`에 뜻만 쓴다. 뜻이 빠지면 합치기가 멈추고 알려 준다.

    python3 -m venv .venv && .venv/bin/pip install sudachipy sudachidict_core   # 처음 한 번
    .venv/bin/python scripts/check_content.py   # 읽기·활용·문법·이모지 검수

분석기가 틀린 것으로 확인한 항목은 `scripts/check-ok.json`에 적는다.

원본의 오타, 드문 읽기, 빈도표에 없는 단어는 `scripts/base-fixes.json`에서 고친다.

## 음성 만들기

    python3 scripts/build_audio.py --dry   # 만들 분량과 요금 보기
    python3 scripts/build_audio.py         # audio/ 에 만들기 (바뀐 것만)
    python3 scripts/check_audio.py         # 빠진 파일과 이상한 길이 찾기
    python3 scripts/build_app.py

일레븐랩스 키는 macOS 키체인의 `word-flash-elevenlabs`에서 읽는다. 파일이나 git에 넣지 않는다.

## Credits

- 단어 목록: [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) (MIT)
- 사용 빈도: [TUBELEX-JA](https://github.com/naist-nlp/tubelex) (BSD-3-Clause)
- 이모지: [Twemoji](https://github.com/jdecked/twemoji) (CC BY 4.0)
- 음성: [ElevenLabs](https://elevenlabs.io)로 생성 (Sayuri, Shu)
- 악센트: [Kanjium](https://github.com/mifunetoshiro/kanjium) (CC BY-SA 4.0). `data/`의 악센트 값(`acc`, `accs`)은 같은 라이선스로 공개한다.
