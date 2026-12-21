"""일레븐랩스 음성 합성. 키는 macOS 키체인(word-flash-elevenlabs)에서만 읽고 어디에도 쓰거나 출력하지 않는다."""
import json, subprocess, time, urllib.error, urllib.request

MODEL = "eleven_v4"
_cached = None


def _key():
    global _cached
    if _cached:
        return _cached
    r = subprocess.run(["security", "find-generic-password", "-s", "word-flash-elevenlabs", "-w"], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip():
        raise SystemExit("키체인에 word-flash-elevenlabs 키가 없습니다.")
    _cached = r.stdout.strip()
    return _cached


def tts(voice, text, fmt="mp3_44100_64", seed=7):
    key = _key()
    body = json.dumps({"text": text, "model_id": MODEL, "language_code": "ja", "seed": seed}).encode()
    for attempt in range(6):
        req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format={fmt}", body,
                                     {"xi-api-key": key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf8", "replace")[:300].replace(key, "***")
            if e.code in (429, 500, 502, 503) and attempt < 5:
                time.sleep(2 ** attempt)
                continue
            raise SystemExit(f"일레븐랩스 오류 {e.code}: {msg}")
