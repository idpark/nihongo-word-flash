// 홈 '오늘의 길': 오늘 할 일을 ① 복습 ② 새 단어 ③ 마무리 확인 ④ 이야기 단계로 보여 주고, 큰 버튼은 늘 다음 단계만 연다
import { words, total, stories, epOf, esc } from '../data.js';
import { settings } from '../state.js';
import { allCards, studyDays, getMeta, setMeta, reviewsOn } from '../db.js';
import { dayKey, addDays, streak, dueTests } from '../srs.js';
import { ICON } from '../ui.js';
import { plan } from '../plan.js';
import { stages, nextGoal, weekDots, minutes } from '../today.js';
import { INTRO_V } from './intro.js';

const WEEK = ['월', '화', '수', '목', '금', '토', '일'];

// 오늘 읽을 이야기: 오늘 배운(또는 배울) 단어의 화. 새 단어가 없는 날은 마지막으로 배운 화
function storyOf(cards, fresh, today) {
  const ep = (ids) => Math.max(0, ...ids.map((id) => epOf.get(id) || 0));
  return ep([...cards.filter((c) => c.start === today).map((c) => c.wid), ...fresh.map((w) => w.id)]) || ep(cards.map((c) => c.wid));
}

export async function enter(app, alive) {
  const today = dayKey();
  const [cards, days, lastBackup, read, intro, log] = await Promise.all([allCards(), studyDays(), getMeta('lastBackup'), getMeta('storyRead'), getMeta('introSeen'), reviewsOn(today)]);
  if (intro !== INTRO_V) { location.replace('#/intro'); return; } // 안내가 바뀌면 한 번 더 보여 준다
  const p = await plan(cards, today);
  if (!alive()) return;

  const no = storyOf(cards, p.fresh, today), ep = stories[no - 1];
  const [rev, neu, fin, sto] = stages({ st: p.st, sec: p.sec, storyNo: ep ? no : 0,
    storyLines: ep?.lines.length || 0, storyRead: read?.day === today && read.no === no, noMore: p.noMore });
  const studied = days.includes(today) || log.length > 0;
  const dayNo = days.length + (studied ? 0 : 1), run = streak(days, today);
  const steps = [rev, neu, fin, sto], now = steps.find((s) => !s.done);
  const left = steps.filter((s) => !s.done).reduce((n, s) => n + s.sec, 0);

  // 큰 버튼: 지금 할 단계 하나
  const go = !now ? null
    : now.key === 'story' ? { href: `#/story/${sto.no}`, label: `${sto.no}화 이야기 읽기` }
    : { href: '#/learn', label: `${{ review: '복습', new: '새 단어', final: '마무리 확인' }[now.key]} ${now.started ? '이어서 하기' : '시작'}` };

  const row = (s, n, title, info) => `<li class="${s.done ? 'ok' : s === now ? 'now' : ''}"><span class="mk" aria-hidden="true">${s.done ? '✓' : n}</span>
    <span class="tt">${title}</span><span class="sub num">${info}</span></li>`;
  const revInfo = rev.done ? (rev.total ? '마침' : '오늘은 없음') : `${rev.count}문제 · 약 ${minutes(rev.sec)}분`;
  const neuInfo = neu.none ? '준비된 단어를 다 배움' : neu.done ? `${neu.words}개 마침` : `${neu.left ? `보기 ${neu.left} · ` : ''}테스트 ${neu.count} · 약 ${minutes(neu.sec)}분`;
  const finInfo = fin.done && neu.done && rev.done ? '마침' : `오늘 배운 단어와 틀린 문제 ${fin.count}개${now === fin ? ` · 약 ${minutes(fin.sec)}분` : ''}`;
  const stoInfo = !ep ? '' : sto.done ? '읽음' : `약 ${minutes(sto.sec)}분`;

  // 다 끝낸 날: 오늘 결과와 내일, 더 해 볼 것
  const graded = log.filter((r) => typeof r.ok === 'boolean'), ok = graded.filter((r) => r.ok).length;
  const live = cards.filter((c) => words.has(c.wid));
  const tomorrow = dueTests(live, addDays(today, 1)).length;
  const doneHTML = `<p class="done-t">오늘 학습을 마쳤습니다</p>
    <p class="sub num">${graded.length ? `오늘 ${graded.length}문제 · 정답률 ${Math.round((ok / graded.length) * 100)}% · ` : ''}내일 테스트 ${tomorrow}문제</p>
    <div class="more">${p.deferred ? `<a class="primary" href="#/learn" data-uncap>남은 복습 ${p.deferred}문제 더 하기</a>` : ''}
      ${ep ? `<a class="quiet" href="#/story/${no}">📖 ${no}화 다시 듣기</a>` : ''}
      ${graded.length ? '<a class="quiet" href="#/days">오늘 단어 다시 보기</a>' : ''}</div>`;

  // 다음 목표: 시작한 단어 수 기준. 레벨별 진도는 학습 진척 화면에 있다
  const started = new Set(live.filter((c) => !words.get(c.wid).group).map((c) => c.wid)).size;
  const all = total[5] + total[4] + total[3];
  const g = nextGoal(started, all, settings.newPerDay);
  const week = weekDots(days.concat(studied ? [today] : []), today);
  const stale = days.length >= 7 && (!lastBackup || Date.now() - Date.parse(lastBackup) > 14 * 864e5);

  app.className = 'home';
  app.innerHTML = `
    <div class="bar"><h1 class="num">${dayNo}일째</h1>${run > 1 ? `<span class="sub num">연속 ${run}일</span>` : ''}
      <a class="icon" href="#/settings" aria-label="설정" style="color:inherit">${ICON.gear}</a></div>
    <section class="today" aria-label="오늘 할 일">
      ${now ? `<p class="sub num">오늘 남은 시간 약 ${minutes(left)}분</p>` : ''}
      <ol class="path">
        ${row(rev, 1, '복습 테스트', revInfo)}
        ${row(neu, 2, `새 단어${neu.words ? ` ${neu.words}개` : ''}`, neuInfo)}
        ${fin.total ? row(fin, 3, '마무리 확인', finInfo) : ''}
        ${ep ? row(sto, fin.total ? 4 : 3, `${no}화 이야기 <span lang="ja">${esc(ep.title)}</span>`, stoInfo) : ''}
      </ol>
      ${go ? `<a class="primary" href="${go.href}">${go.label}</a>` : doneHTML}
      ${now?.key === 'story' ? '<p class="sub hint">오늘 배운 단어를 이야기 속에서 다시 만나 봅니다.</p>' : ''}
      ${now && (p.throttled || p.deferred) ? `<p class="sub hint">${[p.throttled && '복습이 많이 밀려 오늘은 새 단어를 3개로 줄였습니다.', p.deferred && `하루 목표 ${settings.dailyMinutes}분에 맞춰 오래 밀린 복습부터 내고, ${p.deferred}문제는 내일로 미뤘습니다.`].filter(Boolean).join(' ')}</p>` : ''}
    </section>
    <section class="goal" aria-label="다음 목표">
      <p><b>내 진도</b> <span class="num">${started.toLocaleString()} / ${all.toLocaleString()}단어</span>
        <span class="sub num">${g.left ? ` · ${g.goal.toLocaleString()}까지 ${g.left}개` : ' · 완주'}</span></p>
      ${journeyHTML(started, all)}
      ${started < all ? `<p class="sub num">지금 속도(하루 ${settings.newPerDay}개)면 완주까지 약 ${Math.ceil((all - started) / Math.max(1, settings.newPerDay))}일</p>` : ''}
      <ol class="week" aria-label="이번 주 공부한 날">${week.map((d, i) => `<li class="${d.done ? 'on' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'later' : ''}"><span>${WEEK[i]}</span><i aria-label="${d.done ? '공부함' : d.future ? '' : '안 함'}"></i></li>`).join('')}</ol>
    </section>
    <nav class="links" aria-label="더 보기">
      <a href="#/stats">📊 학습 진척</a><a href="#/days">📅 날짜별</a><a href="#/story">📖 이야기 목록</a>
    </nav>
    ${stale ? '<p class="foot sub"><a href="#/settings" style="color:inherit">백업한 지 오래되었습니다</a></p>' : ''}`;

  app.onclick = async (e) => {
    if (e.target.closest('[data-uncap]')) { e.preventDefault(); await setMeta('noCap', today); location.hash = '#/learn'; }
  };
}
// 225일 여정 위의 내 위치: 300 → 1,000 → 2,000 → 전체. 막대는 시작한 단어 수
function journeyHTML(n, all) {
  const at = (m) => Math.min(100, (m / all) * 100);
  return `<div class="journey" role="img" aria-label="전체 ${all}단어 중 ${n}단어">
    <span class="track"><i style="width:${at(n)}%"></i></span>
    ${[300, 1000, 2000, all].map((m) => `<span class="mark${n >= m ? ' ok' : ''}${m === all ? ' end' : ''}" style="left:${at(m)}%"><i></i><b class="num">${m === all ? m.toLocaleString() : m >= 1000 ? `${m / 1000}천` : m}</b></span>`).join('')}
    <span class="me" style="left:${at(n)}%"><b>나</b></span></div>`;
}
export function leave() { const a = document.getElementById('app'); if (a) a.onclick = null; }
