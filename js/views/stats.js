// 학습 진척: 시작·익힌 단어, 정답률, 완주 예상, 레벨별 진도, 달력, 복습 예보, 아는 항목, 자주 틀리는 단어
import { words, esc, faces } from '../data.js';
import { settings } from '../state.js';
import { allCards, allReviews } from '../db.js';
import { dayKey, addDays, diffDays } from '../srs.js';
import { ICON, ITEM, cardItems } from '../ui.js';
import { learningStats, LEARNED_IVL } from '../stats.js';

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
  const s = learningStats({ cards, reviews, words: [...words.values()], today, perDay: settings.newPerDay, itemsOf: cardItems });
  app.className = 'stats';
  const head = `<div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.back}</a><h1>학습 진척</h1></div>`;
  if (!s.started) {
    app.innerHTML = `${head}<section class="card empty"><p>아직 공부한 기록이 없습니다.</p><p class="sub">오늘의 플래시카드를 시작하면 여기에 진척이 쌓입니다.</p>
      <a class="primary" href="#/flash">오늘의 플래시카드 시작</a></section>${levelsHTML(s)}`;
    return;
  }
  app.innerHTML = `${head}
    <div class="tiles">
      ${tile('시작한 단어', num(s.started), `전체 ${num(s.total)} 중 ${pct(s.started / s.total)}`)}
      ${tile('익힌 단어', num(s.learned), `복습 간격 ${LEARNED_IVL}일 이상`)}
      ${tile('최근 7일 정답률', s.acc7 == null ? '–' : pct(s.acc7), s.week ? `${num(s.week)}장 채점` : '이번 주 기록 없음')}
      ${tile('완주 예상', s.finish ? md(s.finish) : '–', s.finish ? `${s.finish.slice(0, 4) === today.slice(0, 4) ? '' : `${s.finish.slice(0, 4)}년 · `}하루 ${settings.newPerDay}개 · ${num(diffDays(s.finish, today))}일 남음` : '')}
    </div>
    ${s.ready - s.started < settings.newPerDay * 3 ? `<p class="note sub">앱에 준비된 단어 ${num(s.ready)}개 중 ${num(s.started)}개를 시작했습니다. 새 단어가 곧 바닥나니 다음 분량을 만들어야 합니다.</p>` : ''}
    ${levelsHTML(s)}
    <section class="sec"><h2>공부한 날 <span class="sub">최근 ${WEEKS}주</span></h2>${calendarHTML(s.perDayCount, today)}</section>
    <section class="sec"><h2>앞으로 7일 복습</h2>${forecastHTML(s.forecast, today)}</section>
    ${verdictHTML(s.verdict)}
    ${itemsHTML(s.items)}
    ${s.weak.length ? `<section class="sec"><h2>자주 틀리는 단어</h2><div class="chips">${s.weak.map((m) => { const w = words.get(m.wid);
      return `<button class="chip" lang="ja" data-act="open" data-id="${w.id}">${esc(faces(w, settings.script).big)}<small class="sub num"> ${m.n}</small></button>`; }).join('')}</div>
      <p class="sub" style="margin-top:.5rem">숫자는 '모름'으로 채점한 횟수입니다.</p></section>` : ''}`;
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
    cells.push(`<i class="c${lv}" title="${md(d)} · ${n}장"></i>`);
  }
  const days = Object.keys(count).filter((d) => d >= start).length;
  return `<div class="cal" role="img" aria-label="최근 ${WEEKS}주 동안 ${days}일 공부함">${cells.join('')}</div>
    <p class="legend sub">적음 <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> 많음 · ${days}일 공부</p>`;
}

function forecastHTML(f, today) {
  const max = Math.max(1, ...f.map((x) => x.n));
  return `<ul class="fc">${f.map((x, i) => `<li><span class="bar-v"><i style="height:${(x.n / max) * 100}%"></i></span><b class="num">${x.n}</b>
    <span class="sub">${i === 0 ? '오늘' : i === 1 ? '내일' : DOW[dateOf(x.day).getDay()]}</span></li>`).join('')}</ul>
    <p class="sub" style="margin-top:.4rem">복습할 단어 수입니다. 오늘에는 밀린 복습도 들어 있습니다. 새 단어는 빼고 셉니다.</p>`;
}

function verdictHTML(v) {
  const sum = v.good + v.hard + v.again;
  if (!sum) return '';
  const part = (k, label) => v[k] ? `<i class="v-${k}" style="flex:${v[k]}" title="${label} ${v[k]}"></i>` : '';
  return `<section class="sec"><h2>최근 30일 채점 <span class="sub">${num(sum)}장</span></h2>
    <div class="stack" role="img" aria-label="다 앎 ${v.good}, 일부만 ${v.hard}, 모름 ${v.again}">${part('good', '다 앎')}${part('hard', '일부만')}${part('again', '모름')}</div>
    <p class="legend sub"><i class="v-good"></i>다 앎 ${pct(v.good / sum)} <i class="v-hard"></i>일부만 ${pct(v.hard / sum)} <i class="v-again"></i>모름 ${pct(v.again / sum)}</p></section>`;
}

// 항목마다 '안다'고 고른 비율. 한자 앞면 카드의 한자·히라가나·발음을 나눠 보여 준다
function itemsHTML(items) {
  const keys = ['kanji', 'kana', 'mean', 'recall', 'write', 'sound'].filter((k) => items[k]?.shown);
  if (!keys.length) return '';
  return `<section class="sec"><h2>아는 항목 <span class="sub">최근 30일</span></h2><ul class="lv items">${keys.map((k) => { const it = items[k];
    return `<li><b>${ITEM[k][0]}</b><span class="track"><i style="width:${(it.knew / it.shown) * 100}%"></i></span><span class="sub num">${pct(it.knew / it.shown)} <small>${ITEM[k][1]}</small></span></li>`; }).join('')}</ul>
    <p class="sub" style="margin-top:.5rem">카드에서 그 항목을 '안다'고 누른 비율입니다. 낮은 항목이 지금 약한 부분입니다.</p></section>`;
}
