// 오늘 할 일 계산: 테스트할 카드와 새 단어 (홈과 학습 화면이 함께 쓴다)
import { words } from './data.js';
import { settings } from './state.js';
import { getMeta, setMeta } from './db.js';
import { dueTests, newQuota, pickNew, TOTAL_GUARD } from './srs.js';

export async function plan(cards, today) {
  const live = cards.filter((c) => words.has(c.wid));
  const due = dueTests(live, today);
  // 줄이기로 한 날은 복습을 줄인 뒤에도 하루 종일 유지한다
  const saved = await getMeta('throttled');
  const throttled = saved === today || due.length > TOTAL_GUARD;
  if (throttled && saved !== today) await setMeta('throttled', today);
  const started = new Set(live.map((c) => c.wid));
  const all = [...words.values()];
  const quota = newQuota({ limit: settings.newPerDay, throttled, cards: live, today });
  const fresh = pickNew(all, started, quota);
  return { due, fresh, throttled, touched: live.some((c) => c.last === today), noMore: pickNew(all, started, 1).length === 0 };
}
