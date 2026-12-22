// 날짜별 보기: 공부한 날 목록(#/days) → 그날 단어(#/days/날짜) → 채점 없는 다시 보기(#/days/날짜/cards)
// 보기만으로는 카드도 채점 기록도 바뀌지 않는다. '다시 배우기'만 건너뛴 단어를 새 단어로 되돌린다
import { words, esc, faces, epOf, stories } from '../data.js';
import { settings } from '../state.js';
import { allCards, reviewsOn, studyDays, getUser, unskip } from '../db.js';
import { dayKey, dayWords } from '../srs.js';
import { ICON, wordHTML, exampleHTML, emojiHTML, noteHTML, kanjiFront, kanjiHTML, readHTML, detailHTML, sayEx, toast } from '../ui.js';
import { speakWord, stop } from '../tts.js';
import { prefetch } from '../audio.js';
import { plan } from '../plan.js';

let app, day, list, at, side, memo, seq = 0, hideMean = false;

const dateText = (k) => new Intl.DateTimeFormat('ko', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short',
  ...(k.slice(0, 4) === dayKey().slice(0, 4) ? {} : { year: 'numeric' }) }).format(new Date(`${k}T00:00Z`));
const back = (href, label) => `<a class="icon" href="${href}" aria-label="${label}" style="color:inherit">${ICON.back}</a>`;

export async function enter(el, alive) {
  app = el;
  const [, , d, mode] = location.hash.split('/');
  const today = dayKey();
  const [studied, cards] = await Promise.all([studyDays(), allCards()]);
  const live = cards.filter((c) => words.has(c.wid));
  // 오늘은 아직 시작하지 않았어도 보여 준다. 남은 새 단어는 플래시카드에 나올 것과 같다
  const days = studied.includes(today) ? studied : [...studied, today];
  const left = (await plan(cards, today)).fresh.map((w) => w.id);
  if (!days.includes(d)) { if (alive()) showDays(days, live, left.length); return; }
  const w = dayWords(live, (await reviewsOn(d)).filter((r) => words.has(r.wid)), d);
  list = (w.fresh.length ? w.fresh : w.reviewed).map((id) => words.get(id));
  if (!alive()) return;
  day = d;
  if (mode === 'cards' && list.length) return startCards(alive);
  const canUndo = new Set(live.filter((c) => c.known && c.reps === 1).map((c) => c.wid));
  showDay(days.indexOf(d) + 1, w, w.skipped.filter((id) => canUndo.has(id)), d === today ? left : []);
}
export function leave() {
  seq++;
  stop();
  document.removeEventListener('keydown', onKey);
  if (app) app.onclick = null;
}

function showDays(days, cards, left) {
  const today = dayKey();
  const summary = (d) => {
    const mine = cards.filter((c) => c.type === 'A' && c.start === d), skipped = mine.filter((c) => c.known).length, n = mine.length - skipped;
    if (d === today && left) return `새 단어 ${n} / ${n + left}`;
    return [n && `새 단어 ${n}`, skipped && `건너뜀 ${skipped}`].filter(Boolean).join(' · ') || '복습만';
  };
  app.className = 'days';
  app.innerHTML = `<div class="bar">${back('#/', '홈으로')}<h1>날짜별 보기</h1></div>
    <ul class="set rows-day">${days.map((d, i) => `<li><a href="#/days/${d}"><b class="num">${i + 1}일차</b><span class="t">${dateText(d)}${d === today ? ' · 오늘' : ''}</span><span class="sub num">${summary(d)}</span></a></li>`).reverse().join('')}</ul>`;
}

const row = (w, undo) => {
  const f = faces(w, settings.script);
  return `<li data-word="${w.id}"><button class="w" data-act="open" data-id="${w.id}"><span lang="ja">${esc(f.big)}${f.small ? ` <span class="sub">${esc(f.small)}</span>` : ''}</span><span class="m">${esc(w.m)}</span></button>${undo ? `<button class="quiet" data-unskip="${w.id}">다시 배우기</button>` : ''}
    <button class="icon" data-act="say" aria-label="${esc(f.big)} 발음 듣기">🔊</button></li>`;
};
function showDay(no, w, undoable, left) {
  const rows = (title, ids) => (ids.length ? `<h2>${title} <span class="num">${ids.length}</span></h2><ul class="set words">${ids.map((id) => row(words.get(id), undoable.includes(id))).join('')}</ul>` : '');
  app.className = `days${hideMean ? ' hide-mean' : ''}`;
  app.innerHTML = `<div class="bar">${back('#/days', '날짜 목록으로')}<h1 class="num">${no}일차 <span class="sub">${dateText(day)}</span></h1>
      <button class="quiet" data-do="mean" aria-pressed="${hideMean}">뜻 가리기</button></div>
    ${left.length ? `<a class="primary go" href="#/flash">${w.fresh.length ? '이어서 배우기' : '오늘의 플래시카드 시작'}</a>` : ''}
    ${list.length ? `<a class="${left.length ? 'quiet' : 'primary'} go" href="#/days/${day}/cards">카드로 다시 보기</a><p class="sub note">채점하지 않으므로 복습 일정은 바뀌지 않습니다.</p>` : ''}
    ${[...new Set([...w.fresh, ...left].map((id) => epOf.get(id)).filter(Boolean))].sort((a, b) => a - b).map((no) => `<a class="daylink" href="#/story/${no}"><span>📖 미나와 켄 ${no}화 <span lang="ja">${esc(stories[no - 1].title)}</span></span>${ICON.next}</a>`).join('')}
    ${rows('새로 배운 단어', w.fresh)}${rows('아직 안 한 단어', left)}${rows('복습한 단어', w.reviewed)}${rows('이미 외운 단어로 건너뜀', w.skipped)}
    ${undoable.length > 1 ? '<button class="quiet all" data-unskip="*">건너뛴 단어 모두 다시 배우기</button>' : ''}`;
  app.onclick = (e) => {
    const u = e.target.closest('[data-unskip]');
    if (u) return relearn(u.dataset.unskip === '*' ? undoable : [u.dataset.unskip]);
    const b = e.target.closest('[data-do=mean]');
    if (!b) return;
    hideMean = !hideMean;
    app.classList.toggle('hide-mean', hideMean);
    b.setAttribute('aria-pressed', hideMean);
  };
}

async function relearn(ids) {
  app.onclick = null; // 두 번 눌리지 않게
  const here = ++seq;
  try {
    const n = await unskip(ids, day);
    toast(`${n}개를 새 단어로 되돌렸습니다. 오늘의 플래시카드에 다시 나옵니다.`);
  } catch (e) { console.error(e); toast('되돌리지 못했습니다. 다시 눌러 주세요.'); }
  if (here === seq) await enter(app, () => here === seq);
}

// 카드로 다시 보기
const SIDE = { kanji: '한자', read: '읽기', word: '단어', pic: '그림', ex: '예문', mean: '뜻' };
const sides = (w) => (kanjiFront(w) ? ['kanji', 'read', 'mean'] : ['word', w.emoji ? 'pic' : 'ex', 'mean']);

async function startCards(alive) {
  at = 0;
  app.className = 'flash';
  app.onclick = onClick;
  document.addEventListener('keydown', onKey);
  await show();
  if (alive()) prefetch(list);
}
async function show() {
  const my = ++seq, w = list[at];
  stop();
  const u = await getUser(w.id);
  if (my !== seq) return;
  side = sides(w)[0]; memo = u.memo || '';
  render();
  if (settings.autoplay && side === 'word') speakWord(w, { quiet: true });
}
function sideHTML(w) {
  if (side === 'word') return `<div class="face" data-wordface>${wordHTML(w)}</div>`;
  if (side === 'kanji') return `<div class="face">${kanjiHTML(w)}</div>`;
  if (side === 'read') return `<div class="face">${readHTML(w)}</div>`;
  if (side === 'pic') return `<div class="face">${emojiHTML(w)}${noteHTML(w)}</div>`;
  if (side === 'ex') return `<div class="face">${exampleHTML(w)}${sayEx(w)}${noteHTML(w)}</div>`;
  return `<div data-stop>${detailHTML(w, null, { open: true, example: !!w.emoji })}${memo ? `<div class="sec"><h2>나만의 연상</h2><p class="memo">${esc(memo)}</p></div>` : ''}</div>`;
}
function render() {
  const w = list[at], last = at === list.length - 1;
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/days/${day}" aria-label="그날 단어 목록으로" style="color:inherit">${ICON.close}</a>
      <div class="progress num"><span class="track"><i style="width:${((at + 1) / list.length) * 100}%"></i></span>${at + 1} / ${list.length}</div></div>
    <div class="deck"><section class="card" data-word="${w.id}" data-side="${side}"><span class="kind">다시 보기 · N${w.level}</span>
      <div class="turn" style="flex:1;display:flex;flex-direction:column">${sideHTML(w)}</div></section></div>
    <div class="actions"><div class="nav"><button class="step" data-do="prev" ${at ? '' : 'disabled'}>${ICON.back}이전</button>
      <div class="seg" role="group" aria-label="볼 면 고르기">${sides(w).map((s) => `<button data-side-to="${s}" aria-pressed="${s === side}">${SIDE[s]}</button>`).join('')}</div>
      <button class="step" data-do="next">${last ? '마침' : '다음'}${ICON.next}</button></div></div>`;
}
function turnTo(s) {
  if (s === side) return;
  const wasKanji = side === 'kanji', seg = document.activeElement?.matches('[data-side-to]');
  side = s;
  render();
  scrollTo(0, 0);
  if (seg) app.querySelector(`[data-side-to="${s}"]`).focus({ preventScroll: true });
  if (wasKanji && s === 'read' && settings.autoplay) speakWord(list[at], { quiet: true });
}
const flip = () => { const [front, back] = sides(list[at]); turnTo(side === front ? back : front); };
function move(n) {
  if (at + n < 0) return;
  if (at + n >= list.length) { location.hash = `#/days/${day}`; return; }
  at += n;
  show();
}
function onClick(e) {
  const s = e.target.closest('[data-side-to]');
  if (s) return turnTo(s.dataset.sideTo);
  const d = e.target.closest('[data-do]');
  if (d) return move(d.dataset.do === 'next' ? 1 : -1);
  if (e.target.closest('.card[data-side]') && !e.target.closest('button,a,[data-stop]')) flip();
}
function onKey(e) {
  if (document.getElementById('sheet').open || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key === 'ArrowLeft') move(-1);
  else if (e.key === 'ArrowRight') move(1);
  else if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); flip(); }
}
