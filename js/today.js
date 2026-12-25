// 시간 어림, 다음 목표, 이번 주. 화면과 저장소에 기대지 않는 순수 함수만 둔다 (테스트에서 바로 부른다)
import { addDays } from './srs.js';

export const SEE_SEC = 12;     // 새 단어 하나를 보는 데 드는 시간(초) 어림
export const DEFAULT_SEC = 6;  // 기록이 없을 때 한 문제에 드는 시간(초)
export const READ_SEC = 60;    // 지난 화 독해 문제 하나 (이야기를 다시 읽고 답하기)
export const MILESTONES = [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 2500, 3000];

// 최근 기록에서 한 문제에 걸린 시간의 가운데 값(초). 너무 짧거나 긴 값은 2~20초로 자른다
export function secPerQuestion(reviews) {
  const ms = reviews.filter((r) => typeof r.ok === 'boolean' && r.ms > 0 && r.kind !== 'reading').map((r) => r.ms).sort((a, b) => a - b);
  if (ms.length < 10) return DEFAULT_SEC;
  return Math.min(20, Math.max(2, ms[Math.floor(ms.length / 2)] / 1000));
}

// 시작한 단어 수 n에서 다음 목표
export function nextGoal(n, total) {
  const marks = [...MILESTONES.filter((m) => m < total), total];
  const goal = marks.find((m) => m > n) ?? total;
  return { goal, left: Math.max(0, goal - n) };
}

// 이번 주(월~일) 7칸: 공부한 날과 오늘. 빠진 날은 따로 표시하지 않는다
export function weekDots(days, today) {
  const [y, m, d] = today.split('-').map(Number);
  const back = (new Date(y, m - 1, d).getDay() + 6) % 7; // 월요일 = 0
  const set = new Set(days);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - back);
    return { day, done: set.has(day), today: day === today };
  });
}
