// 학습 일정: 단계 사다리 테스트. DOM·DB를 모르는 순수 함수만 둔다.
export const TOTAL_GUARD = 150; // 복습 테스트가 이보다 많이 밀리면 신규를 줄인다
const ROLLOVER = 4 * 3600e3;    // 새벽 4시까지는 전날 공부로 친다

export function dayKey(t = Date.now()) {
  const d = new Date(t - ROLLOVER);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const toUTC = (k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
export const addDays = (k, n) => new Date(toUTC(k) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 864e5);

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// 테스트 카드: 단어마다 뜻(mean)·읽기(read, 한자가 있을 때)·듣기(listen) 카드가 하나씩 있다.
// 맞히면 한 단계 오르고 다음 테스트까지 간격이 길어진다. 틀리면 1단계(오늘 공부 끝날 때 다시)로 돌아간다
export const GAPS = [0, 0, 1, 3, 7, 14, 30, 60]; // 단계별 다음 테스트까지 날 수 (0단계 바로, 1단계 공부 끝날 때)
export const MAX_STEP = GAPS.length - 1;
export const LEARNED_STEP = 4;  // 뜻·읽기가 모두 이 단계(7일 간격) 이상이면 '익힌 단어'
export const SLOW_MS = 10000;   // 이보다 오래 걸려 맞히면 단계를 올리지 않는다 (2단계 이상)
export const TESTS = ['mean', 'read', 'listen'];

const card = (wid, type, today, step, due) => ({ id: `${wid}:${type}`, wid, type, start: today, due, last: null, step, reps: 0, lapses: 0 });
// 새 단어를 보고 나면 만드는 카드. 뜻·읽기는 오늘 바로 테스트하고, 듣기는 내일부터
export function newTests(w, today, kanji) {
  return [card(w.id, 'mean', today, 0, today), ...(kanji ? [card(w.id, 'read', today, 0, today)] : []), card(w.id, 'listen', today, 2, addDays(today, 1))];
}

export function answer(c, ok, today, { ms } = {}) {
  const n = { ...c, last: today, reps: c.reps + 1 };
  if (!ok) {
    if (c.step >= 2) n.lapses++;
    n.step = 1;
    n.due = today;
    return n;
  }
  n.step = Math.min(MAX_STEP, ms > SLOW_MS && c.step >= 2 ? c.step : c.step + 1);
  n.due = addDays(today, GAPS[n.step]);
  return n;
}

// 오늘 풀 테스트: 예전 단어 복습(2단계 이상)을 먼저 섞어 내고, 오늘 배우다 남긴 것(0·1단계)은 뒤에
export function dueTests(cards, today) {
  const key = (c) => hash(c.id + today);
  return cards.filter((c) => c.due <= today && TESTS.includes(c.type))
    .sort((a, b) => (a.step < 2) - (b.step < 2) || key(a) - key(b));
}

// 예전 카드(A·B·E, SM-2)를 테스트 카드로 옮긴다. 복습 간격으로 시작 단계를 정한다
export const stepOfIvl = (ivl) => (ivl < 1 ? 1 : ivl < 3 ? 2 : ivl < 7 ? 3 : ivl < 14 ? 4 : ivl < 30 ? 5 : ivl < 60 ? 6 : 7);
export function fromOld(old, isKanji, today) {
  const by = new Map();
  for (const c of old) (by.get(c.wid) ?? by.set(c.wid, []).get(c.wid)).push(c);
  const out = [];
  for (const [wid, cs] of by) {
    const a = cs.find((c) => c.type === 'A') || cs[0];
    const step = a.known ? 6 : a.relearn ? 1 : stepOfIvl(a.ivl);
    const due = a.due < today && step >= 2 ? today : a.due;
    const base = { start: a.start, last: a.last, reps: a.reps, lapses: a.lapses };
    out.push({ ...card(wid, 'mean', a.start, step, due), ...base });
    if (isKanji(wid)) out.push({ ...card(wid, 'read', a.start, step, due), ...base });
    out.push(card(wid, 'listen', a.start, 2, addDays(today, 1)));
  }
  return out;
}

const byRank = (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (a.id < b.id ? -1 : 1);

// 신규 단어 고르기: 진행률(시작한 수/전체 수)이 가장 낮은 레벨에서 하나씩 뽑는다.
// 이렇게 하면 늘 남은 단어 비율대로 섞이고 세 레벨이 거의 같은 날 끝난다. 레벨 안에서는 빈도 순.
export function pickNew(words, startedIds, count) {
  const lv = new Map();
  for (const w of words) {
    if (w.group) continue;
    if (!lv.has(w.level)) lv.set(w.level, { level: w.level, total: 0, started: 0, ready: [] });
    const l = lv.get(w.level);
    l.total++;
    if (startedIds.has(w.id)) l.started++;
    else if (w.ex) l.ready.push(w);
  }
  for (const l of lv.values()) l.ready.sort(byRank).reverse();
  const out = [];
  while (out.length < count) {
    const open = [...lv.values()].filter((l) => l.ready.length);
    if (!open.length) break;
    open.sort((a, b) => (a.started + 0.5) / a.total - (b.started + 0.5) / b.total || b.level - a.level);
    out.push(open[0].ready.pop());
    open[0].started++;
  }
  return out;
}

// 오늘 새로 시작한 단어 수만큼 뺀다
export function newQuota({ limit, throttled, cards, today }) {
  const started = new Set(cards.filter((c) => c.start === today).map((c) => c.wid)).size;
  return Math.max(0, (throttled ? Math.min(3, limit) : limit) - started);
}

// 그날 처음 배운 단어(배운 순서)와 복습한 단어를 나눈다
export function dayWords(cards, reviews, day) {
  const mine = new Set(cards.filter((c) => c.start === day).map((c) => c.wid));
  const order = [...new Set(reviews.map((r) => r.wid))];
  return {
    fresh: [...new Set([...order.filter((id) => mine.has(id)), ...mine])],
    reviewed: order.filter((id) => !mine.has(id)),
  };
}

export function streak(days, today) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
