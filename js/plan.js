// 지금 할 한 세트와 이야기 상태를 계산한다 (홈·학습·날짜별 화면이 함께 쓴다)
import { words, kanjiFront, stories } from './data.js';
import { settings } from './state.js';
import { getMeta, setMeta, reviewsOn, studyDays } from './db.js';
import { newQuota, pickNew, addDays, TESTS } from './srs.js';
import { secPerQuestion } from './today.js';
import { dueReading, storyState, seedDone } from './reading.js';
import { makeSet, makeWarm, isEmpty, progress } from './session.js';
import { backAfter } from './coach.js';

// 최근 7일 기록 (한 문제에 걸린 시간을 어림한다)
export async function recentReviews(today) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  return (await Promise.all(days.map(reviewsOn))).flat();
}

// 읽은 이야기 { 화 번호: 읽은 날 }
export async function storyDone(cards, today) {
  let done = await getMeta('storyDone');
  if (!done) {
    done = seedDone(stories, cards, today, await getMeta('storyRead'));
    await setMeta('storyDone', done);
  }
  return done;
}

// 새 단어 순서: 이야기 화 순서대로 (15단어가 모이면 그 화가 열린다). 이야기에 없는 단어는 그 뒤에
function freshWords(started, quota) {
  const inStory = stories.flatMap((s) => s.words).filter((id) => words.has(id) && !started.has(id)).slice(0, quota);
  const skip = new Set([...started, ...inStory]);
  return [...inStory.map((id) => words.get(id)), ...pickNew([...words.values()], skip, quota - inStory.length)];
}

// start: 학습을 시작할 때만 세트를 저장한다. more: 지금 세트를 마쳤으면 다음 세트를 만든다
// state: 'none' 오늘 아직 안 함, 'doing' 하는 중, 'done' 마침
export async function plan(cards, today, { start = false, more = false } = {}) {
  const live = cards.filter((c) => words.has(c.wid) && TESTS.includes(c.type)), byId = new Map(live.map((c) => [c.id, c]));
  const recent = await recentReviews(today), log = recent.filter((r) => r.day === today);
  const look = (s) => progress(s, { cards: byId, log, words, isKanji: kanjiFront });

  const saved = await getMeta('session'), mine = saved?.day === today && saved.carry ? saved : null; // carry가 없으면 예전 방식의 목록
  const back = mine || log.length ? 0 : backAfter(await studyDays(), today); // 며칠 만에 왔나 (아니면 0)
  const make = async () => {
    if (back) { const warm = makeWarm({ today, cards: live }); if (!isEmpty(warm)) return warm; }
    const started = new Set(live.map((c) => c.wid));
    return makeSet({ today, n: (mine?.n || 0) + 1, cards: live, log, sec: secPerQuestion(recent), isKanji: kanjiFront,
      fresh: freshWords(started, newQuota({ limit: settings.newPerDay, cards: live, today })),
      reading: dueReading(stories, live, (await getMeta('reading')) || {}, today).map((x) => x.q.id) });
  };
  let session = mine, st = mine && look(mine), next = null;
  if (!mine || !st.now) next = await make();
  if (!mine || (more && !st.now && !isEmpty(next))) {
    session = next;
    st = look(session);
    if (start && !isEmpty(session)) await setMeta('session', session);
  }
  const state = !mine && !start ? 'none' : st.now ? 'doing' : 'done';
  const done = await storyDone(live, today);
  return { session, st, log, state, back, sets: mine ? mine.n - (look(mine).now ? 1 : 0) : 0, canMore: next ? !isEmpty(next) : true,
    fresh: session.fresh.filter((id) => words.has(id) && !byId.has(`${id}:mean`)).map((id) => words.get(id)),
    done, story: storyState(stories, live, done) };
}
