// 오프라인 캐시. 파일 목록과 버전은 scripts/build_app.py 가 만든다
importScripts('sw-assets.js');
const CACHE = `word-flash-${self.ASSETS.version}`;
const AUDIO = 'audio-files'; // 앱 버전이 바뀌어도 받은 음성은 남긴다
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(self.ASSETS.files.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('word-flash-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/audio/') && e.request.url.includes('.mp3?')) return e.respondWith(audio(e));
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});

// 음성은 처음 들을 때 받아 저장한다. 주소 뒤의 값이 바뀌면(다시 만든 음성) 옛 파일을 지우고 새로 받는다
async function audio(e) {
  const req = e.request, c = await caches.open(AUDIO), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.status === 200) {
    const copy = r.clone();
    await c.delete(req, { ignoreSearch: true });
    await c.put(req, copy).catch(() => {}); // 저장 공간이 없어도 소리는 낸다
  }
  return r;
}
