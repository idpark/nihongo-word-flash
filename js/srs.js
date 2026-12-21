// 간격 반복 스케줄러 (SM-2 변형). DOM·DB를 모르는 순수 함수만 둔다.
export const TOTAL_GUARD = 100; // 복습이 이보다 많이 밀리면 신규를 줄인다
const ROLLOVER = 4 * 3600e3;    // 새벽 4시까지는 전날 공부로 친다
const MAX_IVL = 365;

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

export const newCard = (wid, type, today, due = today) =>
  ({ id: `${wid}:${type}`, wid, type, start: today, due, last: null, ivl: 0, ease: 2.5, reps: 0, lapses: 0, relearn: false });

// grade: again | hard | good | easy
export function grade(card, g, today) {
  const c = { ...card, last: today, reps: card.reps + 1 };
  const fresh = card.ivl === 0;
  if (g === 'again') {
    if (!fresh && !card.relearn) {
      c.lapses++;
      c.ease = Math.max(1.3, c.ease - 0.2);
      c.ivl = Math.max(1, Math.floor(c.ivl * 0.3));
    }
    c.relearn = true;
    c.due = today;
    delete c.known;
    return c;
  }
  if (fresh) {
    c.ivl = g === 'easy' ? 3 : 1;
  } else if (card.relearn) {
    c.ivl = g === 'hard' ? 1 : g === 'good' ? card.ivl : card.ivl + 1;
  } else {
    const late = Math.max(0, diffDays(today, card.due));
    const hard = Math.max(card.ivl + 1, Math.round(card.ivl * 1.2));
    const good = Math.max(hard + 1, Math.round((card.ivl + late / 2) * card.ease));
    const easy = Math.max(good + 1, Math.round((card.ivl + late) * card.ease * 1.3));
    c.ivl = { hard, good, easy }[g];
  }
  if (g === 'hard') c.ease = Math.max(1.3, c.ease - 0.15);
  if (g === 'easy') c.ease = Math.min(3, c.ease + 0.15);
  c.ivl = Math.min(MAX_IVL, c.ivl);
  c.relearn = false;
  c.due = addDays(today, c.ivl);
  return c;
}

export const secondType = (word) => (word.emoji ? 'B' : 'E');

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

// 오늘 복습할 카드. 같은 단어의 카드는 하루에 한 장만 낸다.
export function dueCards(cards, today) {
  const byWord = new Map();
  for (const c of cards) (byWord.get(c.wid) ?? byWord.set(c.wid, []).get(c.wid)).push(c);
  const out = [];
  for (const sib of byWord.values()) {
    const due = sib.filter((c) => c.due <= today && !sib.some((o) => o !== c && o.last === today));
    if (!due.length) continue;
    due.sort((a, b) => b.relearn - a.relearn || (a.due < b.due ? -1 : a.due > b.due ? 1 : a.reps - b.reps));
    out.push(due[0]);
  }
  const key = (c) => hash(c.id + today);
  return out.sort((a, b) => a.relearn - b.relearn || (a.due < b.due ? -1 : a.due > b.due ? 1 : key(a) - key(b)));
}

// known: 예전 버전의 건너뛰기 버튼으로 표시한 카드. 배운 것으로 세지 않는다
export function newQuota({ limit, throttled, cards, today }) {
  const started = cards.filter((c) => c.type === 'A' && c.start === today && !c.known).length;
  return Math.max(0, (throttled ? Math.min(3, limit) : limit) - started);
}

// 그날 처음 배운 단어(배운 순서), 복습한 단어, '이미 외운 단어'로 건너뛴 단어를 나눈다
export function dayWords(cards, reviews, day) {
  const mine = new Map(cards.filter((c) => c.type === 'A' && c.start === day).map((c) => [c.wid, c]));
  const order = [...new Set(reviews.map((r) => r.wid))];
  const all = [...new Set([...order.filter((id) => mine.has(id)), ...mine.keys()])];
  return {
    fresh: all.filter((id) => !mine.get(id).known),
    reviewed: order.filter((id) => !mine.has(id)),
    skipped: all.filter((id) => mine.get(id).known),
  };
}

export function streak(days, today) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
