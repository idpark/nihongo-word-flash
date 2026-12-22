import { words, esc, faces, epOf, stories } from '../data.js';
import { settings } from '../state.js';
import { allCards, reviewsOn, saveReview, undoReview, getUser, putUser } from '../db.js';
import { dayKey, addDays, diffDays, grade, newCard, secondType, dueCards } from '../srs.js';
import { ICON, wordHTML, exampleHTML, emojiHTML, noteHTML, kanjiFront, kanjiHTML, readHTML, detailHTML, sayEx, sheeted, toast, openSheet, closeSheet } from '../ui.js';
import { speakWord, stop } from '../tts.js';
import { prefetch } from '../audio.js';
import { plan } from '../plan.js';

// 뒤집은 뒤 아는 것만 누른다. 다 알면 알맞음, 하나도 모르면 다시, 일부만 알면 어려움으로 채점한다
const LABEL = { good: '다 앎', hard: '일부만', again: '모름' };
const ITEM = {
  kanji: ['한자', '뜻을 앎'], kana: ['히라가나', '읽기를 앎'], sound: ['발음', '소리대로 말함'],
  mean: ['뜻', '뜻을 앎'], recall: ['히라가나', '단어가 떠오름'], write: ['한자', '한자도 앎'],
};
const items = (c) => {
  const k = kanjiFront(words.get(c.wid));
  if (c.type === 'A') return k ? ['kanji', 'kana', 'sound'] : ['mean', 'sound'];
  return k ? ['recall', 'write', 'sound'] : ['recall', 'sound'];
};
const verdict = (c) => (knew.size === 0 ? 'again' : knew.size === items(c).length ? 'good' : 'hard');
let knew = new Set(), app, today, cards, queue, done, history, side, flipped, memo, busy, active = false, renderSeq = 0;

export async function enter(el, alive) {
  app = el;
  today = dayKey();
  const list = await allCards();
  const p = await plan(list, today);
  const log = await reviewsOn(today);
  if (!alive()) return;
  cards = new Map(list.map((c) => [c.id, c]));
  queue = [...p.due, ...p.fresh.map((w) => newCard(w.id, 'A', today))];
  done = new Set(log.map((r) => r.cid)).size - p.due.filter((c) => c.relearn && c.last === today).length;
  history = [];
  busy = false;
  active = true;
  document.addEventListener('keydown', onKey);
  app.className = 'flash';
  app.onclick = onClick;
  await show();
  prefetch(queue.map((c) => words.get(c.wid)));
}
export function leave() {
  active = false;
  renderSeq++;
  saveMemo();
  stop();
  document.removeEventListener('keydown', onKey);
  if (app) app.onclick = null;
}

const cur = () => queue[0];
const isNew = (c) => c.reps === 0 && c.type === 'A';

async function show() {
  const my = ++renderSeq;
  stop();
  if (!queue.length) return finish();
  side = sides(cur())[0]; flipped = false; knew = new Set();
  const u = await getUser(cur().wid);
  if (my !== renderSeq) return;
  memo = u.memo || '';
  render();
  if (settings.autoplay && side === 'word') speakWord(words.get(cur().wid), { quiet: true });
}

// 카드에서 볼 수 있는 면: 첫째가 앞면, 둘째가 뒷면, 뜻은 언제나 마지막
const SIDE = { kanji: '한자', read: '읽기', word: '단어', pic: '그림', ex: '예문', blank: '문제', mean: '뜻' };
const sides = (c) => (c.type === 'A' ? (kanjiFront(words.get(c.wid)) ? ['kanji', 'read', 'mean'] : ['word', words.get(c.wid).emoji ? 'pic' : 'ex', 'mean']) : [c.type === 'B' ? 'pic' : 'blank', 'word', 'mean']);

function sideHTML(c, w) {
  const note = memo && !flipped ? `<p class="memo">${esc(memo)}</p>` : '';
  const nt = side === sides(c)[0] ? '' : noteHTML(w); // 앞면에는 메모를 보여 주지 않는다
  if (side === 'word') return `<div class="face"><div data-wordface style="display:contents">${wordHTML(w)}</div>${nt}</div>`;
  if (side === 'kanji') return `<div class="face">${kanjiHTML(w)}</div>`;
  if (side === 'read') return `<div class="face">${readHTML(w)}</div>`;
  if (side === 'pic') return `<div class="face">${emojiHTML(w)}${nt && c.type === 'A' ? nt : ''}${c.type === 'B' && !flipped ? `<p class="ask">일본어로 떠올려 보세요</p>${note}${sheeted(w.m, '뜻 힌트')}` : ''}</div>`;
  if (side === 'ex') return `<div class="face">${exampleHTML(w)}${sayEx(w)}${nt}</div>`;
  if (side === 'blank') return `<div class="face"><p class="ask">빈칸에 들어갈 단어는?</p>${exampleHTML(w, { blank: true })}${note}</div>`;
  return `<div data-stop>${detailHTML(w, memo, { open: true, example: !sides(c).includes('ex') && !(sides(c).includes('read') && !w.emoji) })}</div>`;
}
const KIND = { A: '이해', B: '말하기', E: '예문 빈칸' };

function render() {
  const c = cur(), w = words.get(c.wid), all = done + queue.length;
  const when = (g) => { const d = diffDays(grade(c, g, today).due, today); return d === 0 ? '오늘 또' : d === 1 ? '내일' : d < 60 ? `${d}일 뒤` : `${Math.round(d / 30)}달 뒤`; };
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/" aria-label="그만하고 홈으로" style="color:inherit">${ICON.close}</a>
      <div class="progress num"><span class="track"><i style="width:${(done / all) * 100}%"></i></span>${done} / ${all}</div>
      <button class="icon" data-do="list" aria-label="남은 카드 목록">${ICON.list}</button></div>
    <div class="deck"><section class="card" data-word="${w.id}" data-side="${side}">
      <span class="kind">${isNew(c) ? '새 단어' : KIND[c.type]} · N${w.level}</span>
      <div class="turn" style="flex:1;display:flex;flex-direction:column">${sideHTML(c, w)}</div>
    </section></div>
    <div class="actions">
      <div class="nav"><button class="step" data-do="undo" ${history.length ? '' : 'disabled'}>${ICON.back}이전</button>
        ${flipped
    ? `<div class="seg" role="group" aria-label="볼 면 고르기">${sides(c).map((s) => `<button data-side-to="${s}" aria-pressed="${s === side}">${SIDE[s]}</button>`).join('')}</div>`
    : '<button class="primary" data-do="flip">뒤집기</button>'}
        <button class="step" data-do="skip" ${queue.length > 1 ? '' : 'disabled'}>다음${ICON.next}</button></div>
      ${flipped
    ? `<div class="checks" role="group" aria-label="아는 것만 눌러 주세요" style="--n:${items(c).length}">${items(c).map((k, i) => `<button data-knew="${k}" aria-pressed="${knew.has(k)}"><span class="box" aria-hidden="true">${knew.has(k) ? '✓' : i + 1}</span>${ITEM[k][0]}<small>${ITEM[k][1]}</small></button>`).join('')}</div>
      <button class="primary rate" data-rate>${LABEL[verdict(c)]} · ${when(verdict(c))} <small>${knew.size ? '' : '아는 것만 눌러 주세요'}</small></button>`
    : `<div class="under sub">${side === 'kanji' ? '읽는 법과 뜻을 떠올린 뒤 뒤집어 보세요' : '뜻을 먼저 떠올린 뒤 뒤집어 보세요'}</div>`}</div>`;
}

function turnTo(s) {
  if (!queue.length || s === side) return;
  saveMemo();
  const first = !flipped, wasKanji = side === 'kanji', seg = document.activeElement?.matches('[data-side-to]');
  side = s;
  flipped = true;
  render();
  scrollTo(0, 0);
  if (seg) app.querySelector(`[data-side-to="${s}"]`).focus({ preventScroll: true });
  if (first && (cur().type !== 'A' || wasKanji) && settings.autoplay) speakWord(words.get(cur().wid), { quiet: true });
}
// 카드를 누르면 앞면과 뒷면을 오간다
function flip() {
  if (!queue.length) return;
  const [front, back] = sides(cur());
  turnTo(side === front ? back : front);
}

// 채점하지 않고 다음 카드로. 넘긴 카드는 오늘 카드의 맨 뒤로 간다
function skip() {
  if (busy || queue.length < 2) return;
  saveMemo();
  history.push({ queue: [...queue], done });
  queue.push(queue.shift());
  return show();
}

// 메모는 칸을 벗어나면 저장되지만(app.js), 칸에 커서를 둔 채 넘겨도 잃지 않게 한 번 더 저장한다
function saveMemo() {
  const t = app?.querySelector?.('[data-memo]');
  if (!t || t.value.trim() === memo) return;
  memo = t.value.trim();
  const wid = t.dataset.memo;
  getUser(wid).then((u) => putUser({ ...u, memo: t.value.trim() })).catch(() => toast('메모를 저장하지 못했습니다.'));
}

async function commit(changed, g, { requeue = null } = {}) {
  if (busy) return;
  busy = true;
  saveMemo();
  const c = cur(), before = changed.map((x) => cards.get(x.id));
  try {
    const key = await saveReview(changed, { day: today, ts: Date.now(), cid: c.id, wid: c.wid, g, ivl: c.ivl, knew: [...knew] });
    history.push({ key, queue: [...queue], done, ids: changed.map((x) => x.id), before });
    changed.forEach((x) => cards.set(x.id, x));
    queue = queue.slice(1);
    if (requeue) queue.splice(Math.min(7, queue.length), 0, requeue);
    else done++;
    if (active) await show();
  } catch (e) {
    console.error(e);
    toast('채점을 저장하지 못했습니다. 다시 눌러 주세요.');
  } finally { busy = false; }
}

function toggleKnew(k) {
  knew.has(k) ? knew.delete(k) : knew.add(k);
  render();
  app.querySelector(`[data-knew="${k}"]`)?.focus({ preventScroll: true });
}

function answer(g) {
  const c = cur(), next = grade(c, g, today), changed = [next];
  if (g !== 'again' && c.type === 'A' && !next.known) {
    const w = words.get(c.wid), t = secondType(w);
    if (!cards.has(`${c.wid}:${t}`)) changed.push(newCard(c.wid, t, today, addDays(today, 1)));
  }
  return commit(changed, g, { requeue: g === 'again' ? next : null });
}

// 이전: 한 걸음 되돌아간다. 채점한 카드로 돌아가면 그 채점은 취소된다
async function undo() {
  if (busy || !history.length) return;
  busy = true;
  saveMemo();
  const h = history[history.length - 1];
  try {
    if (h.key !== undefined) {
      await undoReview(h.key, h.before.filter(Boolean), h.ids.filter((_, i) => !h.before[i]));
      h.ids.forEach((id, i) => (h.before[i] ? cards.set(id, h.before[i]) : cards.delete(id)));
      toast('이 카드의 채점을 취소했습니다. 다시 골라 주세요.');
    }
    history.pop();
    queue = h.queue; done = h.done;
    await show();
  } catch (e) { console.error(e); toast('되돌리지 못했습니다.'); } finally { busy = false; }
}

const name = (w) => { const f = faces(w, settings.script); return `<span lang="ja">${esc(f.big)}${f.small ? ` <span class="sub">${esc(f.small)}</span>` : ''}</span>`; };
function list() {
  // 말하기·빈칸 카드는 목록에 단어를 쓰면 답이 보이므로 종류만 보여 준다
  openSheet(`<h1 style="font-size:1.1rem">남은 카드 ${queue.length}장</h1><p class="sub">누르면 그 카드로 갑니다.</p><ul class="rows">${queue.map((c, i) =>
    `<li><button data-jump="${i}">${c.type === 'A' ? (kanjiFront(words.get(c.wid)) ? `<span lang="ja">${esc(words.get(c.wid).w)}</span>` : name(words.get(c.wid))) : `<span>${c.type === 'B' ? '그림 보고 말하기' : '예문 빈칸'}</span>`}<span class="sub">${isNew(c) ? '새 단어' : '복습'} · N${words.get(c.wid).level}</span></button></li>`).join('')}</ul>`);
  document.querySelector('#sheet .rows').onclick = (e) => {
    const b = e.target.closest('[data-jump]');
    if (!b || busy) return;
    if (+b.dataset.jump) history.push({ queue: [...queue], done });
    queue.unshift(...queue.splice(+b.dataset.jump, 1));
    closeSheet();
    saveMemo();
    show();
  };
}

function onClick(e) {
  const k = e.target.closest('[data-knew]');
  if (k) return toggleKnew(k.dataset.knew);
  if (e.target.closest('[data-rate]')) return answer(verdict(cur()));
  const s = e.target.closest('[data-side-to]');
  if (s) return turnTo(s.dataset.sideTo);
  const d = e.target.closest('[data-do]');
  if (d) return { flip, undo, skip, list, more: () => { location.hash = '#/'; } }[d.dataset.do]();
  if (e.target.closest('.card[data-side]') && !e.target.closest('button,a,textarea,label,summary,[data-stop]')) flip();
}
function onKey(e) {
  if (e.target.matches('textarea,input') || document.getElementById('sheet').open || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const k = flipped && queue.length && items(cur())[Number(e.key) - 1];
  if (k) toggleKnew(k);
  else if (e.key === 'Enter' && flipped && queue.length && !e.target.closest('button,a,summary')) answer(verdict(cur()));
  else if (e.key === 'ArrowLeft') undo();
  else if (e.key === 'ArrowRight') skip();
  else if (e.key === ' ' && !e.target.closest('button,a,summary')) { e.preventDefault(); flip(); }
}

async function finish() {
  const my = renderSeq, log = await reviewsOn(today);
  if (my !== renderSeq) return;
  const n = (g) => log.filter((r) => r.g === g || (g === 'good' && r.g === 'easy')).length;
  const tomorrow = dueCards([...cards.values()].filter((c) => words.has(c.wid)), addDays(today, 1)).length;
  const ids = [...new Set(log.map((r) => r.wid))].filter((id) => words.has(id));
  const known = n('known');
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.close}</a><span style="flex:1"></span>
      <button class="icon" data-do="undo" aria-label="이전 카드로 (마지막 채점 취소)" ${history.length ? '' : 'disabled'}>${ICON.undo}</button></div>
    <div class="done"><section class="card"><h1>${log.length ? '오늘 카드를 모두 마쳤습니다' : '오늘 할 카드가 없습니다'}</h1>
      ${log.length ? `<div class="tally num">${Object.keys(LABEL).map((g) => `<div><b>${n(g)}</b><span class="sub">${LABEL[g]}</span></div>`).join('')}</div>` : ''}
      <p>${tomorrow ? `내일 복습할 카드는 <b class="num">${tomorrow}장</b>입니다.` : '내일은 복습할 카드가 없습니다.'}${known ? ` 건너뛴 단어 ${known}개는 두 달 뒤부터 확인합니다.` : ''}</p>
      ${(() => { const no = Math.max(0, ...ids.map((id) => epOf.get(id) || 0)); return no && stories[no - 1] ? `<p style="margin-top:1.25rem"><a class="daylink" href="#/story/${no}" style="margin:0"><span>📖 오늘의 이야기: ${no}화 <span lang="ja">${esc(stories[no - 1].title)}</span></span>${ICON.next}</a></p>` : ''; })()}
      <p style="margin-top:1.25rem"><a class="primary" href="#/" style="text-align:center;text-decoration:none;line-height:2rem">홈으로</a></p></section>
      ${ids.length ? `<div class="sec"><h2>오늘 본 단어</h2><div class="chips">${ids.map((id) => `<button class="chip" lang="ja" style="background:var(--card)" data-act="open" data-id="${id}">${esc(faces(words.get(id), settings.script).big)}</button>`).join('')}</div></div>` : ''}</div>`;
}
