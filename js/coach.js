// 코치의 한마디: 실제 기록에서 근거가 있는 말만 고른다. 근거가 없으면 결과만 담담히 말한다
// DOM·DB를 모르는 순수 함수. 말 = { key, wid?, text } (wid가 있으면 화면에서 그 단어를 앞에 붙인다)
import { diffDays, LEARNED_STEP } from './srs.js';

export const HISTORY_DAYS = 70; // 가장 긴 간격(60일)을 볼 수 있을 만큼
export const BACK_DAYS = 3;     // 마지막으로 공부한 날에서 이만큼 지나면 '오랜만'
const ago = (n) => (n === 1 ? '어제' : `${n}일 전에`);

// 오늘 이 카드들을 처음 풀었을 때의 결과
export function firstTries(log, ids) {
  const want = new Set(ids), out = new Map();
  for (const r of log) if (typeof r.ok === 'boolean' && want.has(r.cid) && !out.has(r.cid)) out.set(r.cid, r);
  return [...out.values()];
}

// 칭찬할 거리. 좋은 것부터: 전에 틀린 것을 맞힘 → 이제 익힌 단어 → 오래 지나도 기억함 → 모두 맞힘
export function praises({ tries, history, cards, today }) {
  const past = new Map(), lastSeen = new Map(); // lastSeen: 어떤 문제로든 이 단어를 마지막으로 본 날
  for (const r of history) if (r.day < today && r.wid && !(lastSeen.get(r.wid) > r.day)) lastSeen.set(r.wid, r.day);
  for (const r of history) if (r.day < today && typeof r.ok === 'boolean') (past.get(r.cid) ?? past.set(r.cid, []).get(r.cid)).push(r);
  const back = [], learned = [], long = [], right = tries.filter((r) => r.ok), seen = new Set();
  for (const r of right) {
    const old = past.get(r.cid) || [], miss = old.filter((x) => !x.ok);
    if (miss.length) {
      const days = new Set(miss.map((x) => x.day)), d = diffDays(today, miss.at(-1).day);
      back.push({ n: days.size, d, key: `back:${r.wid}`, wid: r.wid, text: days.size > 1 ? `전에 ${days.size}번 헷갈렸는데, 오늘은 바로 맞혔어요.` : `${ago(d)} 틀렸는데, 오늘은 바로 맞혔어요.` });
    }
    // 뜻·읽기가 모두 7일 간격에 오른 단어. 오늘 이 답으로 막 오른 것만
    const core = ['mean', 'read'].map((t) => cards.get(`${r.wid}:${t}`)).filter(Boolean);
    if (!r.cid.endsWith(':listen') && r.prev < LEARNED_STEP && r.step >= LEARNED_STEP && core.every((c) => c.step >= LEARNED_STEP)) learned.push({ key: `learned:${r.wid}`, wid: r.wid, text: '이제 익힌 단어가 됐어요.' });
    const gap = lastSeen.has(r.wid) ? diffDays(today, lastSeen.get(r.wid)) : 0;
    if (gap >= 7) long.push({ gap, key: `long:${r.wid}`, wid: r.wid, text: `${gap}일 만에 봤는데도 기억하고 있었어요.` });
  }
  back.sort((a, b) => b.n - a.n || a.d - b.d);
  long.sort((a, b) => b.gap - a.gap);
  const all = tries.length >= 5 && right.length === tries.length ? [{ key: 'all', text: `${tries.length}문제를 모두 한 번에 맞혔어요.` }] : [];
  return [...back, ...learned, ...long, ...all].filter((x) => !x.wid || (!seen.has(x.wid) && seen.add(x.wid))).map(({ key, wid, text }) => ({ key, wid, text }));
}

// 이번 세트로 넘은 단어 수 이정표, 오늘로 채운 공부한 날 수
const DAYS = [3, 7, 10, 20, 30, 50, 100, 150, 200, 300, 365];
export function milestones({ words, added, marks, days, firstToday }) {
  const m = marks.filter((x) => words - added < x && x <= words).at(-1);
  return [...(m ? [{ key: `words:${m}`, text: `배운 단어가 ${m.toLocaleString()}개를 ${words === m ? '채웠어요' : '넘었어요'}.` }] : []),
    ...(firstToday && DAYS.includes(days) ? [{ key: `days:${days}`, text: `오늘로 ${days}일 공부했어요.` }] : [])];
}

// 단계 결과 한 줄. 많이 틀렸으면 개수를 앞세우지 않고 다음에 할 일을 말한다
export function result(tries, { stage }) {
  const n = tries.length, ok = tries.filter((r) => r.ok).length;
  if (!n) return '';
  if (ok * 2 < n) return stage === 'new' ? '처음 보는 단어라 헷갈릴 만해요. 바로 이어서 한 번 더 볼게요.' : '이번엔 어려운 문제가 많았어요. 틀린 것은 끝나기 전에 한 번 더 나와요.';
  return stage === 'new' ? `방금 본 단어를 ${n}문제 중 ${ok}문제 맞혔어요.` : `${n}문제 중 ${ok}문제를 기억했어요.`;
}

export const comfort = (stage) => (stage === 'final' ? '괜찮아요. 조금 뒤에 다시 나와요.' : '괜찮아요. 끝나기 전에 한 번 더 나와요.');

// 며칠 만에 왔나. 오늘 이미 했거나 처음이면 0
export function backAfter(days, today) {
  if (!days.length || days.includes(today)) return 0;
  const n = diffDays(today, days.at(-1));
  return n >= BACK_DAYS ? n : 0;
}
