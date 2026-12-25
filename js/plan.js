// 오늘 할 일 계산: 테스트할 카드와 새 단어 (홈과 학습 화면이 함께 쓴다)
import { words, kanjiFront, stories } from './data.js';
import { settings } from './state.js';
import { getMeta, setMeta, reviewsOn } from './db.js';
import { dueTests, newQuota, pickNew, addDays, TOTAL_GUARD } from './srs.js';
import { secPerQuestion, newQuestions, reviewBudget, capDue } from './today.js';
import { dueReading } from './reading.js';
import { makeSession, progress, reviewedToday } from './session.js';

// 최근 7일 기록 (한 문제에 걸린 시간을 어림한다)
export async function recentReviews(today) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  return (await Promise.all(days.map(reviewsOn))).flat();
}

// start: 학습을 시작할 때만 오늘 목록을 저장한다. 저장한 뒤에는 하루 종일 같은 목록을 쓴다
export async function plan(cards, today, { start = false } = {}) {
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
  const old = all.filter((c) => c.start !== today);
  const log = recent.filter((r) => r.day === today);

  // 오늘 이미 정한 목록이 있으면 그대로 쓴다. 하루 단어 수·목표 시간을 바꾸거나 '더 하기'를 누르면 이어 붙여 다시 정한다
  const sig = [settings.newPerDay, settings.dailyMinutes, uncapped].join('|');
  let session = await getMeta('session');
  if (session?.day !== today || session.sig !== sig) {
    // 새 단어 몫은 오늘 하루치(이미 본 것 + 남은 것)로 잡고, 오늘 이미 푼 복습은 한도에서 뺀다
    const todayWords = [...fresh, ...[...new Set(live.filter((c) => c.start === today).map((c) => c.wid))].map((id) => words.get(id))];
    const budget = uncapped ? null : reviewBudget({ minutes: settings.dailyMinutes, sec, fresh: todayWords.length, freshQ: newQuestions(todayWords, kanjiFront) });
    const did = new Set(reviewedToday(live, log, today));
    const { due } = capDue(old.filter((c) => !did.has(c.id)), budget == null ? null : Math.max(0, budget - did.size));
    // 지난 화 독해 문제 (하루 1개). 시간 한도와 상관없이 낸다
    const reading = dueReading(stories, live, (await getMeta('reading')) || {}, today);
    session = makeSession({ today, sig, cards: live, log, due: due.map((c) => c.id), fresh: fresh.map((w) => w.id), reading: reading.map((x) => x.q.id) });
    if (start) await setMeta('session', session);
  }
  const byId = new Map(live.map((c) => [c.id, c])), mine = new Set(session.review);
  const st = progress(session, { cards: byId, log, words, isKanji: kanjiFront });
  return { session, st, log, sec, throttled, deferred: old.filter((c) => !mine.has(c.id)).length,
    fresh: session.fresh.filter((id) => words.has(id) && !started.has(id)).map((id) => words.get(id)), noMore: pickNew(ws, started, 1).length === 0 };
}
