// 미리 만든 음성 파일(일레븐랩스). 목소리 고르기, 내려받기, 재생
import { settings } from './state.js';
import { morae, hira } from './kana.js';
import { hash } from './srs.js';

let index = {};
export const voices = () => Object.entries(index).map(([id, v]) => ({ id, label: v.label }));
export async function loadIndex() {
  try { const r = await fetch('audio/index.json'); if (r.ok) index = await r.json(); } catch { /* 음성 파일 없이도 기기 음성으로 동작한다 */ }
}

// 섞어 듣기: 단어마다 목소리를 하나로 고정한다. 앱을 다시 열어도 같아야 미리 받아 둔 음성이 오프라인에서 나온다
export const pickVoice = (wid, ids) => ids[(hash(wid) >>> 8) % ids.length];
export function voiceFor(wid) {
  const ids = Object.keys(index);
  if (settings.voice === 'device' || !ids.length) return null;
  if (ids.includes(settings.voice)) return settings.voice;
  return pickVoice(wid, ids);
}

// 이야기는 말하는 사람마다 목소리가 정해져 있다 (scripts/build_audio.py 의 CAST 와 같다)
const CAST = { narr: 'sayuri', ミナ: 'sayuri', ケン: 'shu', news: 'shu' };
export function lineVoice(who) {
  if (settings.voice === 'device' || !index[CAST[who]]) return null;
  return CAST[who];
}

export function urlOf(voice, name) {
  const h = index[voice]?.files[name];
  return h ? `audio/${voice}/${name}.mp3?${h}` : null;
}
export const moraFile = (h) => `k-${[...h].map((c) => c.codePointAt(0).toString(16)).join('-')}`;

const el = new Audio();
el.preservesPitch = true;
let blobUrl;
// iOS는 화면을 한 번 누른 뒤에야 소리를 허락한다. 첫 터치에 빈 소리를 틀어 풀어 둔다
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
addEventListener('pointerup', () => { if (el.paused && !el.src) { el.src = SILENT; el.play().catch(() => {}); } }, { once: true, capture: true });

export const stopFile = () => el.pause();
// 지금 나는 소리가 끝나거나 멈출 때까지 기다린다 (이야기 이어 듣기)
export const ended = () => new Promise((ok) => {
  if (el.paused) return ok();
  const f = () => { el.removeEventListener('ended', f); el.removeEventListener('pause', f); ok(); };
  el.addEventListener('ended', f);
  el.addEventListener('pause', f);
});
// alive(): 내려받는 사이 다른 소리가 시작됐으면 틀지 않는다. 못 틀면 false
export async function playFile(url, alive) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`음성 ${r.status}`);
  const blob = await r.blob();
  if (!alive()) return;
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = URL.createObjectURL(new Blob([blob], { type: 'audio/mpeg' }));
  el.src = blobUrl;
  el.defaultPlaybackRate = settings.rate;
  el.playbackRate = settings.rate;
  await el.play();
}

// 오늘 카드의 음성을 미리 받아 두어 바로 나오고 오프라인에서도 들리게 한다
let run = 0;
export async function prefetch(list) {
  const my = ++run;
  if (navigator.connection?.saveData) return;
  const names = (w) => [`${w.id}-w`, ...(w.ex?.ref ? [] : [`${w.id}-x`]), ...morae(hira(w.r), w.pos).map((m) => moraFile(m.k ?? m))];
  const urls = new Set(list.flatMap((w) => names(w).map((n) => urlOf(voiceFor(w.id), n))));
  for (const w of list) if (w.ex?.ref) urls.add(urlOf(lineVoice(w.ex.who), w.ex.ref));
  // 예문에서 눌러 볼 단어의 발음
  for (const id of list.flatMap((w) => w.links?.inExample || [])) urls.add(urlOf(voiceFor(id), `${id}-w`));
  const todo = [...urls].filter(Boolean), tries = new Map();
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length && my === run && navigator.onLine) {
      const u = todo.shift();
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error(`음성 ${r.status}`);
        await r.blob();
      } catch {
        const n = (tries.get(u) || 0) + 1;
        tries.set(u, n);
        if (n < 3) { todo.push(u); await new Promise((ok) => setTimeout(ok, 500 * n)); }
      }
    }
  }));
}
