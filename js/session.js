// 오늘의 학습 목록과 진행: ① 복습 → ② 새 단어(5개씩 보기 → 바로 테스트) → ③ 마무리 확인
// 무엇을 할지는 하루에 한 번 정해 meta 'session'에 저장하고, 어디까지 했는지는 답 기록과 카드에서 계산한다.
// 그래서 언제 나갔다 와도 같은 자리, 같은 숫자에서 이어진다. DOM·DB를 모르는 순수 함수만 둔다
import { newTests, hash } from './srs.js';

export const CHUNK = 5; // 한 번에 보는 새 단어 수

const graded = (log) => log.filter((r) => typeof r.ok === 'boolean' && r.kind !== 'reading');
// 오늘 이미 푼 예전 카드 (푼 순서)
export function reviewedToday(cards, log, today) {
  const start = new Map(cards.map((c) => [c.id, c.start]));
  return [...new Set(graded(log).map((r) => r.cid))].filter((id) => start.has(id) && start.get(id) !== today);
}

// 오늘 목록 만들기. 하루 중간에 만들어도(설정을 바꿨을 때 등) 이미 한 것을 앞에 넣어 진행이 이어진다
export function makeSession({ today, sig, cards, log, due, fresh, reading }) {
  const did = reviewedToday(cards, log, today), seen = new Set(did);
  const seenAt = new Map(log.filter((r) => r.q === 'see').map((r, i) => [r.wid, i]));
  const started = [...new Set(cards.filter((c) => c.start === today).map((c) => c.wid))].sort((a, b) => (seenAt.get(a) ?? 0) - (seenAt.get(b) ?? 0));
  const readDone = log.filter((r) => r.kind === 'reading').map((r) => r.cid);
  return {
    day: today, sig,
    review: [...did, ...due.filter((id) => !seen.has(id))],
    reading: [...new Set([...readDone, ...reading])],
    fresh: [...started, ...fresh.filter((id) => !started.includes(id))],
  };
}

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

  // 마무리 확인: 오늘 배운 단어 한 번 더 + 오늘 처음 풀 때 틀린 복습. 맞힐 때까지 남는다
  const again = [...ws.flatMap(testIds), ...old.filter((id) => first.get(id)?.step < 2)];
  const final = stage('final', again.sort((a, b) => (tests.get(a) || 0) - (tests.get(b) || 0) || order(a, b)).map((id) => ({ t: 'test', id })),
    (x) => tests.has(x.id) && cards.get(x.id)?.due > today);

  const now = [review, ...chunks, final].find((x) => x.items.length) || null;
  return { review, chunks, final, now, words: ws.length, left: ws.filter((w) => !cards.has(`${w.id}:mean`)).length };
}
