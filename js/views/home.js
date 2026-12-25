// 홈: 큰 버튼 하나로 3분만. 한 세트를 마치면 오늘은 성공이고, 더 하기는 고르는 것
// 밀린 수·남은 시간·빠진 날은 보여 주지 않는다. 언제 와도 가볍게 시작하게
import { words, total, esc } from '../data.js';
import { allCards, studyDays, getMeta } from '../db.js';
import { dayKey } from '../srs.js';
import { ICON } from '../ui.js';
import { plan } from '../plan.js';
import { nextGoal, weekDots } from '../today.js';
import { INTRO_V } from './intro.js';

const WEEK = ['월', '화', '수', '목', '금', '토', '일'];

export async function enter(app, alive) {
  const today = dayKey();
  const [cards, days, lastBackup, intro] = await Promise.all([allCards(), studyDays(), getMeta('lastBackup'), getMeta('introSeen')]);
  if (intro !== INTRO_V) { location.replace('#/intro'); return; } // 안내가 바뀌면 한 번 더 보여 준다
  const p = await plan(cards, today);
  if (!alive()) return;

  const { unread, next } = p.story;
  const read = Object.values(p.done).includes(today), ok = p.sets > 0 || read; // 한 세트나 이야기 한 편이면 오늘은 성공
  const fresh = new Set(cards.filter((c) => c.start === today).map((c) => c.wid)).size;
  const hit = new Set(p.log.filter((r) => r.ok === true && words.has(r.wid)).map((r) => r.wid)).size;
  const got = [fresh && `새 단어 ${fresh}개`, hit && `떠올린 단어 ${hit}개`, read && '이야기 읽기'].filter(Boolean).join(' · ');

  const big = (href, label) => `<a class="primary" href="${href}">${label}</a>`, small = (href, label) => `<a class="quiet" href="${href}">${label}</a>`;
  const story = unread && `📖 ${unread.no}화 이야기 읽기`;
  const n = p.fresh.length;
  let title, sub, main = '', more = '';
  if (p.state === 'doing') {
    title = ok ? '오늘 한 걸음 했어요' : '하던 곳에서 이어서 해요';
    sub = ok ? `${got}. 여기서 멈춰도 괜찮아요.` : '답한 것은 모두 저장되어 있어요.';
    main = big('#/learn', '이어서 하기');
    if (story) more = small(`#/story/${unread.no}`, story);
  } else if (ok) {
    title = '오늘 한 걸음 했어요';
    sub = `${got}. 오늘은 이것으로 충분해요.`;
    main = story ? big(`#/story/${unread.no}`, story) : '';
    more = p.canMore ? small('#/learn/more', '조금 더 하기') : '';
  } else if (p.canMore && p.session.warm) {
    title = '다시 와서 반가워요';
    sub = `아는 단어 ${p.session.review.length}개로 가볍게 몸부터 풀까요? 배운 것은 모두 그대로 있어요.`;
    main = big('#/learn', '가볍게 시작하기');
    if (story) more = small(`#/story/${unread.no}`, story);
  } else if (p.canMore) {
    title = '3분만 해 볼까요?';
    sub = `${p.session.review.length ? `짧은 복습${n ? `과 새 단어 ${n}개` : ''}예요` : n ? `새 단어 ${n}개예요` : '배우던 단어를 마저 확인해요'}. 이것만 해도 오늘은 충분해요.`;
    main = big('#/learn', '3분만 하기');
    if (story) more = small(`#/story/${unread.no}`, story);
  } else {
    title = '오늘은 쉬어도 돼요';
    sub = '지금 할 문제가 없어요.';
    main = story ? big(`#/story/${unread.no}`, story) : '';
    more = small('#/story', '📖 이야기 다시 듣기');
  }

  const live = cards.filter((c) => words.has(c.wid));
  const started = new Set(live.filter((c) => !words.get(c.wid).group).map((c) => c.wid)).size;
  const all = total[5] + total[4] + total[3], g = nextGoal(started, all);
  const week = weekDots(days, today);
  const stale = days.length >= 7 && (!lastBackup || Date.now() - Date.parse(lastBackup) > 14 * 864e5);

  app.className = 'home';
  app.innerHTML = `
    <div class="bar"><h1 class="num">${days.length ? `지금까지 ${days.length}일 공부했어요` : '반가워요'}</h1>
      <a class="icon" href="#/settings" aria-label="설정" style="color:inherit">${ICON.gear}</a></div>
    <section class="today${ok ? ' ok' : ''}" aria-label="오늘">
      <h2>${ok ? '<span class="mk" aria-hidden="true">✓</span>' : ''}${title}</h2>
      <p class="sub num">${sub}</p>
      ${main}${more ? `<div class="more">${more}</div>` : ''}
    </section>
    ${next ? `<section class="goal" aria-label="다음 이야기">
      <p><b class="num">${next.ep.no}화</b> <span lang="ja">${esc(next.ep.title)}</span> <span class="sub num">· 단어 ${next.left}개를 더 배우면 열려요</span></p>
      <span class="track"><i style="width:${((next.ep.words.length - next.left) / next.ep.words.length) * 100}%"></i></span></section>` : ''}
    <section class="goal" aria-label="내 진도">
      <p><b>내 진도</b> <span class="num">${started.toLocaleString()} / ${all.toLocaleString()}단어</span>
        <span class="sub num">${g.left ? ` · ${g.goal.toLocaleString()}까지 ${g.left}개` : ' · 완주'}</span></p>
      ${journeyHTML(started, all)}
      <ol class="week" aria-label="이번 주 공부한 날">${week.map((d, i) => `<li class="${d.done ? 'on' : ''} ${d.today ? 'is-today' : ''}"><span>${WEEK[i]}</span><i${d.done ? ' role="img" aria-label="공부함"' : ''}></i></li>`).join('')}</ol>
    </section>
    <nav class="links" aria-label="더 보기">
      <a href="#/stats">📊 학습 진척</a><a href="#/days">📅 날짜별</a><a href="#/story">📖 이야기 목록</a>
    </nav>
    ${stale ? '<p class="foot sub"><a href="#/settings" style="color:inherit">백업한 지 오래되었습니다</a></p>' : ''}`;
}
// 전체 여정 위의 내 위치: 300 → 1,000 → 2,000 → 전체. 막대는 시작한 단어 수
function journeyHTML(n, all) {
  const at = (m) => Math.min(100, (m / all) * 100);
  return `<div class="journey" role="img" aria-label="전체 ${all}단어 중 ${n}단어">
    <span class="track"><i style="width:${at(n)}%"></i></span>
    ${[300, 1000, 2000, all].map((m) => `<span class="mark${n >= m ? ' ok' : ''}${m === all ? ' end' : ''}" style="left:${at(m)}%"><i></i><b class="num">${m === all ? m.toLocaleString() : m >= 1000 ? `${m / 1000}천` : m}</b></span>`).join('')}
    <span class="me" style="left:${at(n)}%"><b>나</b></span></div>`;
}
