// 오늘 할 일 계산: 테스트할 카드와 새 단어 (홈과 학습 화면이 함께 쓴다)
import { words, kanjiFront, stories } from './data.js';
import { settings } from './state.js';
import { getMeta, setMeta, reviewsOn } from './db.js';
import { dueTests, newQuota, pickNew, addDays, TOTAL_GUARD } from './srs.js';
import { secPerQuestion, newQuestions, reviewBudget, capDue } from './today.js';
import { dueReading } from './reading.js';

// 최근 7일 기록 (한 문제에 걸린 시간을 어림한다)
export async function recentReviews(today) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  return (await Promise.all(days.map(reviewsOn))).flat();
}

export async function plan(cards, today) {
  const live = cards.filter((c) => words.has(c.wid));
  const all = dueTests(live, today);
  // 줄이기로 한 날은 복습을 줄인 뒤에도 하루 종일 유지한다
  const saved = await getMeta('throttled');
  const throttled = saved === today || all.length > TOTAL_GUARD;
  if (throttled && saved !== today) await setMeta('throttled', today);
  const started = new Set(live.map((c) => c.wid));
  const ws = [...words.values()];
  const quota = newQuota({ limit: settings.newPerDay, throttled, cards: live, today });
  const fresh = pickNew(ws, started, quota);

  // 하루 목표 시간: 넘치는 복습은 오래 밀린 것부터 남기고 나머지는 내일로. 오늘 배운 단어의 테스트는 늘 낸다
  const recent = await recentReviews(today);
  const sec = secPerQuestion(recent);
  const uncapped = (await getMeta('noCap')) === today;
  const mine = all.filter((c) => c.start === today), old = all.filter((c) => c.start !== today);
  // 새 단어 몫은 오늘 하루치(이미 본 것 + 남은 것)로 잡아, 새 단어를 보는 동안 한도가 늘지 않게 한다
  const todayWords = [...fresh, ...[...new Set(live.filter((c) => c.start === today).map((c) => c.wid))].map((id) => words.get(id))];
  const budget = uncapped ? null : reviewBudget({ minutes: settings.dailyMinutes, sec, fresh: todayWords.length, freshQ: newQuestions(todayWords, kanjiFront) });
  // 오늘 이미 푼 복습은 한도에서 뺀다 (안 그러면 복습을 마치고 돌아올 때마다 미룬 것이 다시 나온다)
  const startOf = new Map(live.map((c) => [c.id, c.start]));
  const doneOld = recent.filter((r) => r.day === today && typeof r.ok === 'boolean' && startOf.get(r.cid) !== today).length;
  const { due: kept, left } = capDue(old, budget == null ? null : Math.max(0, budget - doneOld));
  const keep = new Set([...kept, ...mine].map((c) => c.id));
  const due = all.filter((c) => keep.has(c.id));

  // 지난 화 독해 문제 (하루 1개). 시간 한도와 상관없이 낸다
  const reading = dueReading(stories, live, (await getMeta('reading')) || {}, today);

  return { due, fresh, sec, reading, deferred: left, throttled, touched: live.some((c) => c.last === today), noMore: pickNew(ws, started, 1).length === 0 };
}
