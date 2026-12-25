// 3분 한 세트: ① 복습 → ② 새 단어(보기 → 바로 테스트) → ③ 마무리 확인
// 한 세트에서 무엇을 할지는 시작할 때 정해 meta 'session'에 저장하고, 어디까지 했는지는 답 기록과 카드에서 계산한다.
// 그래서 언제 나갔다 와도 같은 자리, 같은 숫자에서 이어진다. DOM·DB를 모르는 순수 함수만 둔다
import { newTests, hash } from './srs.js';
import { SEE_SEC, READ_SEC } from './today.js';

export const CHUNK = 5;      // 한 번에 보는 새 단어 수
export const SET_SEC = 180;  // 한 세트의 길이(초) 어림

const graded = (log) => log.filter((r) => typeof r.ok === 'boolean' && r.kind !== 'reading');

// 한 세트 고르기. 새 단어는 3개, 복습이 쌓였으면 2개·1개로 줄인다. 복습은 오래 기다린 것부터 남은 시간만큼
// cards: 내 카드 전부, fresh: 오늘 더 배울 수 있는 단어(순서대로), reading: 낼 수 있는 독해 문제 번호
export function makeSet({ today, n, cards, log, fresh, reading, sec, isKanji }) {
  const did = new Set(graded(log).map((r) => r.cid)), due = cards.filter((c) => c.due <= today);
  // 오늘 배우다 만 단어와 오늘 틀리고 아직 못 맞힌 복습은 마무리 확인으로 (예전 방식으로 하다 만 날 등)
  const carry = due.filter((c) => c.start === today || did.has(c.id)).map((c) => c.id);
  const old = due.filter((c) => c.start !== today && !did.has(c.id))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || hash(a.id + today) - hash(b.id + today));
  const read = reading.slice(0, 1);
  const words = fresh.slice(0, Math.min(old.length > 80 ? 1 : old.length > 30 || read.length ? 2 : 3, fresh.length));
  const cost = words.reduce((s, w) => s + SEE_SEC + (isKanji(w) ? 4 : 2) * sec, 0) + read.length * READ_SEC;
  const room = Math.max(5, Math.min(old.length > 30 || !words.length ? 20 : 15, Math.floor((SET_SEC - cost) / sec)));
  // 한 세트에는 같은 단어를 한 번만. 모자라면 같은 단어의 다른 문제로 채운다
  const seen = new Set(), one = old.filter((c) => !seen.has(c.wid) && seen.add(c.wid)), rest = old.filter((c) => !one.includes(c));
  const pick = new Set([...one, ...rest].slice(0, room).map((c) => c.id));
  const review = [...pick].sort((a, b) => hash(a + today) - hash(b + today));
  return { day: today, n, review, reading: read, fresh: words.map((w) => w.id), carry };
}
// 오랜만에 온 날의 첫 세트: 새 단어 없이, 가장 잘 알던 단어 5개로 몸 풀기
export const WARM = 5;
export function makeWarm({ today, cards }) {
  const seen = new Set();
  const review = cards.filter((c) => c.due <= today && c.step >= 2).sort((a, b) => b.step - a.step || a.lapses - b.lapses || hash(a.id + today) - hash(b.id + today))
    .filter((c) => !seen.has(c.wid) && seen.add(c.wid)).slice(0, WARM).map((c) => c.id);
  return { day: today, n: 1, warm: true, review, reading: [], fresh: [], carry: [] };
}
export const isEmpty = (s) => !(s.review.length + s.reading.length + s.fresh.length + s.carry.length);

// 지금 어디까지 했나. 단계마다 total은 도중에 늘지 않고, 틀린 문제는 마무리 확인에서만 다시 낸다
export function progress(s, { cards, log, words, isKanji }) {
  const today = s.day, tests = new Map(), first = new Map();
  for (const r of graded(log)) {
    tests.set(r.cid, (tests.get(r.cid) || 0) + 1);
    if (!first.has(r.cid)) first.set(r.cid, r);
  }
  const readDone = new Set(log.filter((r) => r.kind === 'reading').map((r) => r.cid));
  const order = (a, b) => hash(a + today) - hash(b + today);
  const stage = (key, all, isDone, extra) => {
    const items = all.filter((x) => !isDone(x));
    return { key, total: all.length, done: all.length - items.length, items, ...extra };
  };

  const old = s.review.filter((id) => cards.has(id) && words.has(cards.get(id).wid));
  const review = stage('review', [...old.map((id) => ({ t: 'test', id })), ...s.reading.map((qid) => ({ t: 'read', qid }))],
    (x) => (x.t === 'read' ? readDone.has(x.qid) : tests.has(x.id)));

  const ws = s.fresh.filter((id) => words.has(id)).map((id) => words.get(id));
  const testIds = (w) => newTests(w, today, isKanji(w)).filter((c) => c.due === today).map((c) => c.id)
    .filter((id) => !cards.has(`${w.id}:mean`) || cards.has(id)); // 본 단어는 실제로 있는 카드만 (단어 데이터가 바뀌어도 멈추지 않게)
  const chunks = [];
  for (let i = 0; i < ws.length; i += CHUNK) {
    const part = ws.slice(i, i + CHUNK);
    chunks.push(stage('new', [...part.map((w) => ({ t: 'see', wid: w.id })), ...part.flatMap(testIds).sort(order).map((id) => ({ t: 'test', id }))],
      (x) => (x.t === 'see' ? cards.has(`${x.wid}:mean`) : tests.has(x.id)), { no: chunks.length + 1, words: part.length }));
  }

  // 마무리 확인: 이번에 배운 단어 한 번 더 + 처음 풀 때 틀린 복습. 맞힐 때까지 남는다
  const again = [...new Set([...ws.flatMap(testIds), ...old.filter((id) => first.get(id)?.step < 2), ...s.carry.filter((id) => cards.has(id))])];
  const final = stage('final', again.sort((a, b) => (tests.get(a) || 0) - (tests.get(b) || 0) || order(a, b)).map((id) => ({ t: 'test', id })),
    (x) => tests.has(x.id) && cards.get(x.id)?.due > today);

  const now = [review, ...chunks, final].find((x) => x.items.length) || null;
  return { review, chunks, final, now, words: ws.length, left: ws.filter((w) => !cards.has(`${w.id}:mean`)).length };
}
