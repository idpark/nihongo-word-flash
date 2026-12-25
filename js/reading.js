// 지난 화 독해 문제: 매일 테스트에 하루 1개씩 섞는다. DOM·DB를 모르는 순수 함수 (테스트에서 그대로 부른다)
// 한 화의 15단어를 모두 시작한 날부터 '나중' 문제 1번은 3일 뒤, 2번은 14일 뒤에 낸다.
// 맞히면 끝, 틀리면 7일 뒤에 한 번 더. 기록은 meta 'reading' = { 문제 id: { day, ok } }
import { addDays } from './srs.js';

export const LATER = [3, 14], RETRY = 7, PER_DAY = 1;

// 화마다 다 배운 날 (15단어 중 마지막으로 시작한 날). 덜 배운 화는 없음
export function learnedOn(stories, cards) {
  const start = new Map();
  for (const c of cards) if (!start.has(c.wid) || c.start < start.get(c.wid)) start.set(c.wid, c.start);
  const out = new Map();
  for (const ep of stories) {
    const days = ep.words.map((id) => start.get(id));
    if (days.length && days.every(Boolean)) out.set(ep.no, days.sort().at(-1));
  }
  return out;
}

// 오늘 낼 독해 문제: 오래 기다린 것부터 PER_DAY개. 오늘 이미 푼 만큼 뺀다
export function dueReading(stories, cards, log, today) {
  const learned = learnedOn(stories, cards), list = [];
  const doneToday = Object.values(log).filter((x) => x.day === today).length;
  for (const ep of stories) {
    const day = learned.get(ep.no);
    if (!day) continue;
    (ep.quiz || []).filter((q) => q.when === 'later').forEach((q, k) => {
      const r = log[q.id], from = r ? (r.ok ? null : addDays(r.day, RETRY)) : addDays(day, LATER[k] ?? LATER.at(-1));
      if (from && from <= today) list.push({ q, ep, from });
    });
  }
  return list.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.ep.no - b.ep.no)).slice(0, Math.max(0, PER_DAY - doneToday));
}

// 이야기 열기: 그 화의 15단어를 모두 시작하면 열린다. done = meta 'storyDone' { 화 번호: 읽은 날 }
// unread: 열렸지만 아직 안 읽은 첫 화, next: 아직 안 열린 첫 화와 남은 단어 수
export function storyState(stories, cards, done) {
  const open = learnedOn(stories, cards), started = new Set(cards.map((c) => c.wid));
  const next = stories.find((s) => !open.has(s.no));
  return { unread: stories.find((s) => open.has(s.no) && !done[s.no]) || null,
    next: next ? { ep: next, left: next.words.filter((id) => !started.has(id)).length } : null };
}
// 처음 한 번: 예전에 하루 한 화씩 읽던 기록을 옮긴다. 오늘 전에 다 배운 화는 읽은 것으로 친다
export function seedDone(stories, cards, today, lastRead) {
  return Object.fromEntries([...learnedOn(stories, cards)].filter(([no, day]) => day < today || no <= (lastRead?.no || 0)));
}
