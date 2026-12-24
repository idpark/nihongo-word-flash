// 홈 '오늘의 길': 하루를 ① 복습 ② 새 단어 ③ 이야기로 나누고, 문제 수·걸릴 시간·다음 목표를 계산한다
// 화면과 저장소에 기대지 않는 순수 함수만 둔다 (테스트에서 바로 부른다)
import { addDays } from './srs.js';

export const SEE_SEC = 12;     // 새 단어 하나를 보는 데 드는 시간(초) 어림
export const DEFAULT_SEC = 6;  // 기록이 없을 때 한 문제에 드는 시간(초)
export const LINE_SEC = 8;     // 이야기 한 문장을 읽고 듣는 시간(초)
export const STORY_SEC = 120;   // 이야기 한 화 어림 (복습 한도를 정할 때 미리 뺀다)
export const READ_SEC = 60;     // 지난 화 독해 문제 하나 (이야기를 다시 읽고 답하기)
export const MILESTONES = [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 2500, 3000];

// 최근 기록에서 한 문제에 걸린 시간의 가운데 값(초). 너무 짧거나 긴 값은 2~20초로 자른다
export function secPerQuestion(reviews) {
  const ms = reviews.filter((r) => typeof r.ok === 'boolean' && r.ms > 0 && r.kind !== 'reading').map((r) => r.ms).sort((a, b) => a - b);
  if (ms.length < 10) return DEFAULT_SEC;
  return Math.min(20, Math.max(2, ms[Math.floor(ms.length / 2)] / 1000));
}

// 새 단어의 그날 테스트 수: 뜻(+ 한자 단어는 읽기)을 0단계와 1단계에서 한 번씩
export const newQuestions = (ws, isKanji) => ws.reduce((n, w) => n + (isKanji(w) ? 4 : 2), 0);

// 하루 목표 시간 안에 풀 수 있는 복습 수. 새 단어와 이야기 몫을 먼저 빼고, 적어도 20문제는 남긴다. 0분 = 제한 없음
export function reviewBudget({ minutes, sec, fresh, freshQ }) {
  if (!minutes) return null;
  return Math.max(20, Math.floor((minutes * 60 - STORY_SEC - fresh * SEE_SEC - freshQ * sec) / sec));
}

// 복습이 한도를 넘으면 오래 밀린 것(due가 이른 것)부터 남기고 나머지는 다음 날로. 고른 카드는 원래 순서를 지킨다
export function capDue(due, budget) {
  if (budget == null || due.length <= budget) return { due, left: 0 };
  const keep = new Set([...due].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)).slice(0, budget).map((c) => c.id));
  return { due: due.filter((c) => keep.has(c.id)), left: due.length - budget };
}

// 시작한 단어 수 n에서 다음 목표. prev는 막대의 출발점
export function nextGoal(n, total, perDay) {
  const marks = [...MILESTONES.filter((m) => m < total), total];
  const goal = marks.find((m) => m > n) ?? total;
  const prev = [0, ...marks].filter((m) => m <= n && m < goal).pop();
  return { goal, prev, left: Math.max(0, goal - n), days: perDay > 0 ? Math.ceil(Math.max(0, goal - n) / perDay) : null };
}

// 이번 주(월~일) 7칸: 공부한 날, 오늘, 아직 오지 않은 날
export function weekDots(days, today) {
  const [y, m, d] = today.split('-').map(Number);
  const back = (new Date(y, m - 1, d).getDay() + 6) % 7; // 월요일 = 0
  const set = new Set(days);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - back);
    return { day, done: set.has(day), today: day === today, future: day > today };
  });
}

// 세 단계의 상태. due: 오늘 낼 테스트(한도 적용 뒤), fresh: 아직 보지 않은 새 단어
export function stages({ due, fresh, cards, today, isKanji, sec, storyNo, storyLines, storyRead, noMore, reading = 0 }) {
  const review = due.filter((c) => c.start !== today), mine = due.filter((c) => c.start === today);
  const startedToday = new Set(cards.filter((c) => c.start === today).map((c) => c.wid)).size;
  const freshQ = newQuestions(fresh, isKanji) + mine.length;
  return [
    { key: 'review', count: review.length + reading, sec: review.length * sec + reading * READ_SEC, done: review.length + reading === 0 },
    { key: 'new', words: fresh.length + startedToday, left: fresh.length, count: freshQ, sec: fresh.length * SEE_SEC + freshQ * sec,
      done: fresh.length === 0 && mine.length === 0, started: startedToday > 0, none: noMore && startedToday === 0 },
    { key: 'story', no: storyNo, sec: storyLines * LINE_SEC, done: !storyNo || storyRead },
  ];
}

// 초를 '약 N분'으로. 1분 아래는 1분
export const minutes = (sec) => Math.max(1, Math.round(sec / 60));
