// 학습 진척 계산. DOM·DB를 모르는 순수 함수 (테스트에서 그대로 부른다)
import { addDays, diffDays } from './srs.js';

export const LEARNED_IVL = 7; // 복습 간격이 이만큼 넘으면 '익힌 단어'
const GRADED = new Set(['again', 'hard', 'good', 'easy']);

// cards·reviews: IndexedDB 그대로, words: 단어 배열, itemsOf(카드 id) → 그 카드에서 고를 수 있던 항목
export function learningStats({ cards, reviews, words, today, perDay, itemsOf = () => [] }) {
  const byId = new Map(words.map((w) => [w.id, w]));
  const live = cards.filter((c) => byId.has(c.wid) && !byId.get(c.wid).group);
  const sib = new Map();
  for (const c of live) (sib.get(c.wid) ?? sib.set(c.wid, []).get(c.wid)).push(c);

  const started = new Set(), learned = new Set();
  for (const [wid, cs] of sib) {
    if (cs.every((c) => c.known)) continue; // 예전 '건너뜀' 표시는 배운 것으로 세지 않는다
    started.add(wid);
    if (cs.every((c) => c.ivl >= LEARNED_IVL && !c.relearn)) learned.add(wid);
  }

  const level = {};
  for (const w of words) {
    if (w.group) continue;
    const l = (level[w.level] ??= { total: 0, ready: 0, started: 0, learned: 0 });
    l.total++;
    if (w.ex) l.ready++;
    if (started.has(w.id)) l.started++;
    if (learned.has(w.id)) l.learned++;
  }
  const total = Object.values(level).reduce((s, l) => s + l.total, 0);
  const ready = Object.values(level).reduce((s, l) => s + l.ready, 0);

  const graded = reviews.filter((r) => GRADED.has(r.g));
  const since = (n) => graded.filter((r) => diffDays(today, r.day) < n);
  const week = since(7);
  const acc7 = week.length ? week.filter((r) => r.g !== 'again').length / week.length : null;

  // 최근 30일 채점 결과와 항목별로 아는 비율(한자·히라가나·발음 …)
  const month = since(30);
  const verdict = { good: 0, hard: 0, again: 0 };
  const items = {};
  for (const r of month) {
    verdict[r.g === 'easy' ? 'good' : r.g]++;
    if (!r.knew) continue;
    for (const k of itemsOf(r.cid)) {
      const it = (items[k] ??= { shown: 0, knew: 0 });
      it.shown++;
      if (r.knew.includes(k)) it.knew++;
    }
  }

  // 공부한 날: 하루 채점 수 (달력)
  const perDayCount = {};
  for (const r of graded) perDayCount[r.day] = (perDayCount[r.day] || 0) + 1;

  // 앞으로 7일 복습 예보: 단어마다 가장 이른 복습일 (밀린 것은 오늘)
  const forecast = Array.from({ length: 7 }, (_, i) => ({ day: addDays(today, i), n: 0 }));
  for (const [wid, cs] of sib) {
    if (!started.has(wid)) continue;
    const due = cs.reduce((m, c) => (c.due < m ? c.due : m), cs[0].due);
    const i = Math.max(0, diffDays(due, today));
    if (i < 7) forecast[i].n++;
  }

  // 자주 틀리는 단어: '모름'이 많은 순, 같으면 최근에 틀린 순
  const miss = new Map();
  for (const r of graded) if (r.g === 'again' && started.has(r.wid)) {
    const m = miss.get(r.wid) ?? { wid: r.wid, n: 0, last: '' };
    m.n++;
    if (r.day > m.last) m.last = r.day;
    miss.set(r.wid, m);
  }
  const weak = [...miss.values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).slice(0, 12);

  const left = total - started.size;
  const finish = perDay > 0 ? addDays(today, Math.ceil(left / perDay)) : null;
  return { started: started.size, learned: learned.size, total, ready, level, acc7, week: week.length, verdict, items, perDayCount, forecast, weak, left, finish, startedIds: started };
}
