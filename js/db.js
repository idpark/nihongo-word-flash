// IndexedDB: 학습 카드, 채점 기록, 내 메모, 설정
const NAME = 'nihongo-word-flash', VERSION = 1;
const STORES = ['cards', 'reviews', 'userCards', 'meta'];
let dbp;

function open() {
  dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('cards', { keyPath: 'id' });
      db.createObjectStore('reviews', { keyPath: 'key', autoIncrement: true }).createIndex('day', 'day');
      db.createObjectStore('userCards', { keyPath: 'wid' });
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => no(r.error);
  });
  return dbp;
}
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

// fn 안의 쓰기는 전부 되거나 전부 안 된다
async function tx(stores, mode, fn) {
  const t = (await open()).transaction(stores, mode);
  const done = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error); });
  const out = await fn((s) => t.objectStore(s));
  await done;
  return out;
}

export const allCards = () => tx(['cards'], 'readonly', (s) => req(s('cards').getAll()));
export const allReviews = () => tx(['reviews'], 'readonly', (s) => req(s('reviews').getAll()));
export const reviewsOn = (day) => tx(['reviews'], 'readonly', (s) => req(s('reviews').index('day').getAll(day)));
export async function studyDays() {
  return tx(['reviews'], 'readonly', (s) => new Promise((ok, no) => {
    const out = [], r = s('reviews').index('day').openKeyCursor(null, 'nextunique');
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const c = r.result; if (c) { out.push(c.key); c.continue(); } else ok(out); };
  }));
}

// 채점 저장: 바뀐 카드들과 기록 한 줄을 함께 쓴다. 되돌리기에 쓸 기록 번호를 돌려준다
export const saveReview = (cards, review) => tx(['cards', 'reviews'], 'readwrite', (s) => {
  cards.forEach((c) => s('cards').put(c));
  return req(s('reviews').add(review));
});
export const undoReview = (key, restore, remove) => tx(['cards', 'reviews'], 'readwrite', (s) => {
  restore.forEach((c) => s('cards').put(c));
  remove.forEach((id) => s('cards').delete(id));
  return req(s('reviews').delete(key));
});

// 건너뛴 단어를 처음 상태로: 카드와 '건너뜀' 기록을 지워 새 단어로 다시 나오게 한다.
// 그 뒤에 한 번이라도 채점한 단어(reps > 1)는 건드리지 않는다
export const unskip = (wids, day) => tx(['cards', 'reviews'], 'readwrite', async (s) => {
  const undo = new Set();
  for (const wid of wids) {
    const c = await req(s('cards').get(`${wid}:A`));
    if (c?.known && c.reps === 1) { undo.add(wid); s('cards').delete(c.id); }
  }
  for (const r of await req(s('reviews').index('day').getAll(day))) if (r.g === 'known' && undo.has(r.wid)) s('reviews').delete(r.key);
  return undo.size;
});

export const getUser = async (wid) => (await tx(['userCards'], 'readonly', (s) => req(s('userCards').get(wid)))) || { wid };
export const putUser = (u) => tx(['userCards'], 'readwrite', (s) => req(s('userCards').put(u)));
export const getMeta = async (key) => (await tx(['meta'], 'readonly', (s) => req(s('meta').get(key))))?.value;
export const setMeta = (key, value) => tx(['meta'], 'readwrite', (s) => req(s('meta').put({ key, value })));

export async function exportAll() {
  const data = await tx(STORES, 'readonly', async (s) =>
    Object.fromEntries(await Promise.all(STORES.map(async (n) => [n, await req(s(n).getAll())]))));
  return { app: NAME, version: 1, exportedAt: new Date().toISOString(), data };
}

const DAY = /^\d{4}-\d\d-\d\d$/;
export function checkBackup(b, isWord) {
  if (b?.app !== NAME || b.version !== 1 || !b.data) throw new Error('이 앱의 백업 파일이 아닙니다.');
  if (!STORES.every((n) => Array.isArray(b.data[n]))) throw new Error('백업 파일이 손상되었습니다.');
  const okCard = (c) => isWord(c?.wid) && /^[ABCDE]$/.test(c.type) && c.id === `${c.wid}:${c.type}` && DAY.test(c.due) && DAY.test(c.start)
    && (c.last === null || DAY.test(c.last)) && [c.ivl, c.ease, c.reps, c.lapses].every(Number.isFinite);
  if (!b.data.cards.every(okCard)) throw new Error('백업 파일에 읽을 수 없는 카드가 있습니다.');
  if (!b.data.reviews.every((r) => DAY.test(r?.day)) || !b.data.userCards.every((u) => isWord(u?.wid)) || !b.data.meta.every((m) => typeof m?.key === 'string')) throw new Error('백업 파일이 손상되었습니다.');
  return b;
}
export const importAll = (b) => tx(STORES, 'readwrite', (s) => {
  for (const n of STORES) { s(n).clear(); b.data[n].forEach((row) => s(n).put(row)); }
});
