// 학습 진척 계산. DOM·DB를 모르는 순수 함수 (테스트에서 그대로 부른다)
import { addDays, diffDays, LEARNED_STEP, TESTS } from './srs.js';

// 기록 한 줄이 맞음인지: 테스트 기록은 ok, 예전 스스로 채점 기록은 '모름'이 아니면 맞음. 보기·건너뜀은 채점이 아님
const OLD = new Set(['again', 'hard', 'good', 'easy']);
export const okOf = (r) => (typeof r.ok === 'boolean' ? r.ok : OLD.has(r.g) ? r.g !== 'again' : null);

// cards·reviews: IndexedDB 그대로, words: 단어 배열
export function learningStats({ cards, reviews, words, today, perDay }) {
  const byId = new Map(words.map((w) => [w.id, w]));
  const live = cards.filter((c) => byId.has(c.wid) && !byId.get(c.wid).group && TESTS.includes(c.type));
  const sib = new Map();
  for (const c of live) (sib.get(c.wid) ?? sib.set(c.wid, []).get(c.wid)).push(c);

  // 익힌 단어: 뜻·읽기 카드가 모두 4단계(7일 간격) 이상. 듣기는 세지 않는다
  const started = new Set(sib.keys()), learned = new Set();
  for (const [wid, cs] of sib) {
    const core = cs.filter((c) => c.type !== 'listen');
    if (core.length && core.every((c) => c.step >= LEARNED_STEP)) learned.add(wid);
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

  const graded = reviews.filter((r) => okOf(r) !== null);
  const since = (n) => graded.filter((r) => diffDays(today, r.day) < n);
  const week = since(7);
  const acc7 = week.length ? week.filter(okOf).length / week.length : null;

  // 최근 30일 맞음·틀림과 테스트 종류별 정답률
  const month = since(30);
  const tally = { ok: 0, miss: 0 };
  const tests = {};
  for (const r of month) {
    const ok = okOf(r);
    tally[ok ? 'ok' : 'miss']++;
    const k = r.kind || r.q; // 문제 종류 (문맥 빈칸·표기 등). 예전 기록은 카드 종류
    if (!k) continue;
    const t = (tests[k] ??= { shown: 0, ok: 0 });
    t.shown++;
    if (ok) t.ok++;
  }

  // 공부한 날: 하루 문제 수 (달력)
  const perDayCount = {};
  for (const r of graded) perDayCount[r.day] = (perDayCount[r.day] || 0) + 1;

  // 앞으로 7일 테스트 예보 (밀린 것은 오늘)
  const forecast = Array.from({ length: 7 }, (_, i) => ({ day: addDays(today, i), n: 0 }));
  for (const c of live) {
    const i = Math.max(0, diffDays(c.due, today));
    if (i < 7) forecast[i].n++;
  }

  // 자주 틀리는 단어: 틀린 횟수가 많은 순, 같으면 최근에 틀린 순
  const miss = new Map();
  for (const r of graded) if (!okOf(r) && started.has(r.wid)) {
    const m = miss.get(r.wid) ?? { wid: r.wid, n: 0, last: '' };
    m.n++;
    if (r.day > m.last) m.last = r.day;
    miss.set(r.wid, m);
  }
  const weak = [...miss.values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).slice(0, 12);

  const left = total - started.size;
  const finish = perDay > 0 ? addDays(today, Math.ceil(left / perDay)) : null;
  return { started: started.size, learned: learned.size, total, ready, level, acc7, week: week.length, tally, tests, perDayCount, forecast, weak, left, finish, startedIds: started };
}
