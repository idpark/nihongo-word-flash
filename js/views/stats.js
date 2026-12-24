// 학습 진척: 시작·익힌 단어, 정답률, 완주 예상, 레벨별 진도, 달력, 테스트 예보, 테스트별 정답률, 자주 틀리는 단어
import { words, esc, faces } from '../data.js';
import { settings } from '../state.js';
import { allCards, allReviews } from '../db.js';
import { dayKey, addDays, diffDays } from '../srs.js';
import { ICON } from '../ui.js';
import { learningStats } from '../stats.js';

const WEEKS = 12;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const pct = (x) => `${Math.round(x * 100)}%`;
const num = (n) => n.toLocaleString();
const dateOf = (k) => new Date(`${k}T12:00:00`);
const md = (k) => { const d = dateOf(k); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

export async function enter(app, alive) {
  const today = dayKey();
  const [cards, reviews] = await Promise.all([allCards(), allReviews()]);
  if (!alive()) return;
  const s = learningStats({ cards, reviews, words: [...words.values()], today, perDay: settings.newPerDay });
  app.className = 'stats';
  const head = `<div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.back}</a><h1>학습 진척</h1></div>`;
  if (!s.started) {
    app.innerHTML = `${head}<section class="card empty"><p>아직 공부한 기록이 없습니다.</p><p class="sub">오늘의 학습을 시작하면 여기에 진척이 쌓입니다.</p>
      <a class="primary" href="#/learn">오늘의 학습 시작</a></section>${levelsHTML(s)}`;
    return;
  }
  app.innerHTML = `${head}
    <div class="tiles">
      ${tile('시작한 단어', num(s.started), `전체 ${num(s.total)} 중 ${pct(s.started / s.total)}`)}
      ${tile('익힌 단어', num(s.learned), '뜻·읽기 테스트 7일 간격 이상')}
      ${tile('최근 7일 정답률', s.acc7 == null ? '–' : pct(s.acc7), s.week ? `${num(s.week)}문제` : '이번 주 기록 없음')}
      ${tile('완주 예상', s.finish ? md(s.finish) : '–', s.finish ? `${s.finish.slice(0, 4) === today.slice(0, 4) ? '' : `${s.finish.slice(0, 4)}년 · `}하루 ${settings.newPerDay}개 · ${num(diffDays(s.finish, today))}일 남음` : '')}
    </div>
    ${s.ready - s.started < settings.newPerDay * 3 ? `<p class="note sub">앱에 준비된 단어 ${num(s.ready)}개 중 ${num(s.started)}개를 시작했습니다. 새 단어가 곧 바닥나니 다음 분량을 만들어야 합니다.</p>` : ''}
    ${levelsHTML(s)}
    <section class="sec"><h2>공부한 날 <span class="sub">최근 ${WEEKS}주</span></h2>${calendarHTML(s.perDayCount, today)}</section>
    <section class="sec"><h2>앞으로 7일 테스트</h2>${forecastHTML(s.forecast, today)}</section>
    ${tallyHTML(s.tally)}
    ${testsHTML(s.tests)}
    ${s.weak.length ? `<section class="sec"><h2>자주 틀리는 단어</h2><div class="chips">${s.weak.map((m) => { const w = words.get(m.wid);
      return `<button class="chip" lang="ja" data-act="open" data-id="${w.id}">${esc(faces(w, settings.script).big)}<small class="sub num"> ${m.n}</small></button>`; }).join('')}</div>
      <p class="sub" style="margin-top:.5rem">숫자는 틀린 횟수입니다.</p></section>` : ''}`;
}

const tile = (label, value, sub) => `<div class="tile"><span class="sub">${label}</span><b class="num">${value}</b><span class="sub num">${sub}</span></div>`;

function levelsHTML(s) {
  return `<section class="sec"><h2>레벨별 진도</h2><ul class="lv">${[5, 4, 3].map((l) => { const v = s.level[l];
    return `<li><b>N${l}</b><span class="track two" role="img" aria-label="N${l} 전체 ${v.total}개 중 시작 ${v.started}개, 익힘 ${v.learned}개"><i class="st" style="width:${(v.started / v.total) * 100}%"></i><i class="ln" style="width:${(v.learned / v.total) * 100}%"></i></span>
      <span class="sub num">${num(v.learned)} · ${num(v.started)} / ${num(v.total)}</span></li>`; }).join('')}</ul>
    <p class="legend sub"><i class="ln"></i>익힘 <i class="st"></i>시작</p></section>`;
}

function calendarHTML(count, today) {
  const end = addDays(today, 6 - dateOf(today).getDay()); // 이번 주 토요일까지
  const start = addDays(end, -WEEKS * 7 + 1);
  const max = Math.max(1, ...Object.values(count));
  const cells = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const n = count[d] || 0, lv = d > today ? -1 : n ? Math.ceil((n / max) * 4) : 0;
    cells.push(`<i class="c${lv}" title="${md(d)} · ${n}문제"></i>`);
  }
  const days = Object.keys(count).filter((d) => d >= start).length;
  return `<div class="cal" role="img" aria-label="최근 ${WEEKS}주 동안 ${days}일 공부함">${cells.join('')}</div>
    <p class="legend sub">적음 <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> 많음 · ${days}일 공부</p>`;
}

function forecastHTML(f, today) {
  const max = Math.max(1, ...f.map((x) => x.n));
  return `<ul class="fc">${f.map((x, i) => `<li><span class="bar-v"><i style="height:${(x.n / max) * 100}%"></i></span><b class="num">${x.n}</b>
    <span class="sub">${i === 0 ? '오늘' : i === 1 ? '내일' : DOW[dateOf(x.day).getDay()]}</span></li>`).join('')}</ul>
    <p class="sub" style="margin-top:.4rem">테스트할 문제 수입니다. 오늘에는 밀린 것도 들어 있습니다. 새 단어는 빼고 셉니다.</p>`;
}

function tallyHTML(v) {
  const sum = v.ok + v.miss;
  if (!sum) return '';
  return `<section class="sec"><h2>최근 30일 테스트 <span class="sub">${num(sum)}문제</span></h2>
    <div class="stack" role="img" aria-label="맞음 ${v.ok}, 틀림 ${v.miss}">${v.ok ? `<i class="v-good" style="flex:${v.ok}"></i>` : ''}${v.miss ? `<i class="v-again" style="flex:${v.miss}"></i>` : ''}</div>
    <p class="legend sub"><i class="v-good"></i>맞음 ${pct(v.ok / sum)} <i class="v-again"></i>틀림 ${pct(v.miss / sum)}</p></section>`;
}

// 테스트 종류별 정답률. 가장 낮은 것이 지금 약한 부분
const TEST = { mean: ['뜻', '새 단어 당일, 한글 뜻 고르기'], blank: ['문맥 빈칸', '이야기 문장의 빈칸에 맞는 말'], read: ['한자 읽기', '한자 보고 히라가나 고르기'], write: ['표기', '히라가나를 한자로'], listen: ['듣기', '소리 듣고 단어 고르기'], reading: ['독해', '지난 화 이야기를 읽고 답하기'] };
function testsHTML(tests) {
  const keys = Object.keys(TEST).filter((k) => tests[k]?.shown);
  if (!keys.length) return '';
  return `<section class="sec"><h2>테스트별 정답률 <span class="sub">최근 30일</span></h2><ul class="lv items">${keys.map((k) => { const it = tests[k];
    return `<li><b>${TEST[k][0]}</b><span class="track"><i style="width:${(it.ok / it.shown) * 100}%"></i></span><span class="sub num">${pct(it.ok / it.shown)} <small>${num(it.shown)}문제</small></span></li>`; }).join('')}</ul>
    <p class="sub" style="margin-top:.5rem">${keys.map((k) => `${TEST[k][0]}: ${TEST[k][1]}`).join(' · ')}</p></section>`;
}
