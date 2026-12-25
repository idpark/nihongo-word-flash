// 미나와 켄 이야기: 화 목록(#/story) → 한 화 읽기(#/story/번호)
// 학습 순서 15단어마다 한 화. 그 화에서 배우는 단어는 굵게 보이고, 카드 예문도 이 이야기 속 문장이다
// 한 화는 세 단계로 읽는다: ① 전체 읽기(번역 없이 통째로) → ② 한 줄씩 공부 → ③ 다시 읽기(전체 + 음성)
import { words, esc, faces, stories, lines } from '../data.js';
import { settings, setSetting } from '../state.js';
import { allCards, getMeta, setMeta, saveReview } from '../db.js';
import { storyDone } from '../plan.js';
import { dayKey } from '../srs.js';
import { ICON, WHO, tokensHTML, toast, readingHTML } from '../ui.js';
import { readingChoices } from '../quiz.js';
import { speakLine, stop, playing } from '../tts.js';
import { prefetch, lineVoice, urlOf } from '../audio.js';

let app, ep, seq = 0, reading = false, readToday = false, step = 1, known = new Set(), steps = {}, doneAt = {};

export async function enter(el, alive) {
  app = el;
  const no = Number(location.hash.split('/')[2]);
  const [cards, done] = await Promise.all([allCards(), getMeta('storyStep')]);
  doneAt = await storyDone(cards.filter((c) => words.has(c.wid)), dayKey());
  const started = new Set(cards.map((c) => c.wid));
  readToday = doneAt[no] === dayKey();
  steps = done || {};
  if (!alive()) return;
  app.className = 'story';
  app.onclick = onClick;
  ep = stories.find((s) => s.no === no);
  if (!ep) return showList(started);
  // 이 화의 단어가 아닌데 이미 시작한 단어 = 아는 말. 처음 여는 화는 ① 전체 읽기부터, 한 번 넘어간 화는 ② 한 줄씩부터
  known = new Set([...started].filter((id) => !ep.words.includes(id)));
  step = steps[ep.no] ? 2 : 1;
  showEp(started);
  warm();
}
export function leave() {
  seq++;
  reading = false;
  stop();
  if (app) app.onclick = null;
}

const learned = (s, started) => s.words.filter((id) => started.has(id)).length;

function showList(started) {
  // 지금 배우고 있는 화: 단어를 시작했지만 다 끝나지 않은 첫 화, 없으면 다음 화
  const cur = stories.find((s) => learned(s, started) < s.words.length) || stories[stories.length - 1];
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.back}</a><h1>미나와 켄 이야기</h1></div>
    <p class="sub intro">한국에서 온 미나와 AI 회사에 다니는 켄의 이야기입니다. 한 화의 단어 15개를 다 배우면 그 화가 열립니다. 미리 보고 싶으면 언제든 눌러도 됩니다.</p>
    <ul class="eps">${stories.map((s) => {
    const n = learned(s, started);
    return `<li><a href="#/story/${s.no}" class="${s === cur ? 'now' : ''}">
      <span class="no num">${s.no}화</span>
      <span class="t"><b lang="ja">${esc(s.title)}</b><span class="sub">${esc(s.kr)}</span></span>
      <span class="sub num">${doneAt[s.no] ? '✓ 읽음' : n === s.words.length ? '열림' : s === cur ? `단어 ${s.words.length - n}개 남음` : n ? `${n}/15` : ''}</span>${ICON.next}</a></li>`;
  }).join('')}</ul>`;
}

// 아직 모르는 말: 단어장에서 아직 안 배운 단어, 단어장 밖의 말. 조사·です·문법 조각·기능어 묶음·이름은 뺀다
const NAMES = new Set(['ミナ', 'ケン', 'AI']);
function unknown(t) {
  if (!t.m || t.pos === 'particle' || t.pos === 'copula' || NAMES.has(t.jp) || '~〜('.includes(t.m[0])) return false;
  if (!t.id) return true;
  const w = words.get(t.id);
  return !w?.group && !ep.words.includes(t.id) && !known.has(t.id);
}
const whoClass = (l) => (l.who === 'narr' ? 'narr' : l.who === 'news' ? 'news' : l.who === 'ミナ' ? 'mina' : 'ken');

// 처음 보는 말: 이 화에 가장 자주 나오는 모르는 말 3개
function firstSeen() {
  const n = new Map();
  for (const l of ep.lines) for (const t of l.tokens) if (unknown(t)) {
    const k = t.base || t.jp, x = n.get(k) || { t, c: 0 };
    x.c++;
    n.set(k, x);
  }
  return [...n.values()].sort((a, b) => b.c - a.c).slice(0, 3).map((x) => x.t);
}

function stepsBar() {
  return `<div class="seg steps" role="group" aria-label="읽기 단계">${['① 전체 읽기', '② 한 줄씩', '③ 다시 읽기'].map((l, i) =>
    `<button data-do="step" data-n="${i + 1}" aria-pressed="${step === i + 1}">${l}</button>`).join('')}</div>`;
}

// ①·③ 전체 보기: 화자와 문장만 한 화면에. 한자 중심이면 모르는 말에만 후리가나(설정)
function wholeHTML(mine) {
  const furi = settings.storyRuby === 'all' ? () => true : settings.storyRuby === 'none' ? () => false : (t) => mine.has(t.id) || unknown(t);
  const pre = step === 1 ? firstSeen() : [];
  return `
    ${pre.length ? `<div class="pre"><span class="sub">처음 보는 말</span>${pre.map((t) => `<span class="chip" lang="ja">${esc(t.base || t.jp)}${t.kana && !t.base ? `<small>${esc(t.kana)}</small>` : ''} <span class="sub">${esc(t.m)}</span></span>`).join('')}</div>` : ''}
    <div class="ex whole">${ep.lines.map((l) => `
      <div class="row who-${whoClass(l)}" data-line="${l.id}">
        <span class="who">${l.who === 'narr' ? '' : l.who === 'news' ? '📰' : WHO[l.who]}</span>
        ${tokensHTML(l.tokens, { src: `data-s="${l.id}"`, isMe: (t) => mine.has(t.id), kind: (t) => (unknown(t) ? 'unk' : ''), furi, solo: true })}
      </div>`).join('')}
      <div class="gloss" data-gloss aria-live="polite"></div>
    </div>
    ${step === 1 ? quizHTML() : ''}`;
}

// ① 뒤 독해 문제(그날): 다 읽고 나서 푸는 JLPT 독해 형식. 이해 확인용이라 기록하지 않는다
function quizHTML() {
  const qs = (ep.quiz || []).filter((q) => q.when === 'day');
  if (!qs.length) return '';
  return `<div class="sec rqs"><h2>독해 문제</h2><p class="sub">다 읽었으면 풀어 보세요. 틀리면 답이 나온 문장을 표시해 줍니다.</p>
    ${qs.map((q, i) => readingHTML(q, readingChoices(q), qs.length > 1 ? `問${i + 1}` : '')).join('')}</div>`;
}

function answer(btn) {
  const box = btn.closest('.rq'), q = ep.quiz.find((x) => x.id === box.dataset.qid), ok = btn.dataset.ok === 'true';
  box.querySelectorAll('[data-rq]').forEach((b) => { b.disabled = true; if (b.dataset.ok === 'true') b.classList.add('right'); });
  if (!ok) btn.classList.add('wrong');
  box.querySelector('.note').hidden = false;
  box.querySelector('.note').insertAdjacentHTML('afterbegin', ok ? '⭕ 맞았습니다. ' : '❌ 정답은 초록색 보기입니다. ');
  app.querySelectorAll('.whole .row').forEach((r) => r.classList.toggle('hint', q.at.includes(r.dataset.line)));
  if (!ok) app.querySelector(`.whole [data-line="${q.at[0]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// ② 한 줄씩: 문장마다 그림·음성·번역·오늘의 문형
function linesHTML(mine, grams) {
  return `
    <ol class="panels">${ep.lines.map((l) => `
      <li class="panel ex who-${whoClass(l)}" data-line="${l.id}">
        <span class="pic" aria-hidden="true">${esc(l.emoji)}</span>
        <div class="body">
          ${l.who === 'narr' ? '' : `<span class="who">${l.who === 'news' ? '📰 ' : ''}${WHO[l.who]}</span>`}
          ${tokensHTML(l.tokens, { src: `data-s="${l.id}"`, isMe: (t) => mine.has(t.id), kind: (t) => (unknown(t) ? 'unk' : '') })}
          <div class="gloss" data-gloss aria-live="polite"></div>
          <p class="kr" ${settings.storyKr ? '' : 'hidden'}>${esc(l.kr)}</p>
          ${grams.filter((g) => g.at.some((a) => a.line === l.id)).map((g) => `<button class="gram-tag" data-gram="${g.i}">📌 <span lang="ja">${esc(g.p)}</span></button>`).join('')}
        </div>
        <button class="icon say" data-say="${l.id}" aria-label="이 문장 듣기">🔊</button>
      </li>`).join('')}</ol>
    ${grams.length ? `<div class="sec grams"><h2>오늘의 문형</h2>${grams.map((g) => `
      <div class="gram" id="g-${g.i}"><p><b lang="ja">${esc(g.p)}</b> ${esc(g.m)}</p><p class="sub">${esc(g.note)}</p>
        ${g.at.map((a) => { const t = lines.get(a.line).tokens.map((x) => x.jp).join(''), k = t.indexOf(a.text);
    return `<button class="gram-ex" data-goto="${a.line}" lang="ja">${esc(t.slice(0, k))}<mark>${esc(a.text)}</mark>${esc(t.slice(k + a.text.length))}</button>`; }).join('')}</div>`).join('')}</div>` : ''}
    <div class="sec"><h2>이 화의 단어</h2><div class="chips">${ep.words.map((id) => words.get(id)).map((w) => `<button class="chip" lang="ja" data-act="open" data-id="${w.id}">${esc(faces(w, settings.script).big)}</button>`).join('')}</div></div>`;
}

const INTRO = {
  1: '번역 없이 처음부터 끝까지 흐름만 잡으며 읽어 보세요(약 2분). 굵은 글씨는 이 화에서 배운 단어, 점선은 아직 안 배운 말이라 넘어가도 됩니다. 궁금할 때만 눌러 뜻을 보세요.',
  2: '막힌 줄만 골라 듣고 번역과 📌 오늘의 문형을 확인하세요. 다 이해한 줄은 건너뛰어도 됩니다.',
  3: '이제 처음부터 다시 읽어 보세요. 처음보다 잘 읽히나요? ▶ 를 누르면 끝까지 읽어 줍니다.',
};

function showEp(started) {
  const mine = new Set(ep.words), prev = ep.no > 1, next = ep.no < stories.length;
  const n = learned(ep, started), grams = (ep.grammar || []).map((g, i) => ({ ...g, i }));
  const end = step === 1 ? '<button class="primary" data-do="step" data-n="2">② 한 줄씩 공부하기</button>'
    : step === 2 ? '<button class="primary" data-do="step" data-n="3">③ 다시 읽기</button>'
      : readToday ? '<span class="sub">✓ 오늘 이 화를 읽었습니다</span>' : '<button class="primary" data-do="read">다 읽었어요</button>';
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/story" aria-label="이야기 목록으로" style="color:inherit">${ICON.back}</a>
      <h1><span class="num">${ep.no}화</span> <span lang="ja">${esc(ep.title)}</span></h1></div>
    ${stepsBar()}
    <p class="sub intro">${esc(ep.kr)}${n < ep.words.length ? ` · 배운 단어 ${n}/15` : ''}. ${INTRO[step]}</p>
    ${step === 1 ? '' : `<div class="tools" style="justify-content:flex-start;margin:0 0 1rem">
      <button class="quiet" data-do="all">▶ 처음부터 듣기</button>
      ${step === 2 ? `<button class="quiet" data-do="kr" aria-pressed="${settings.storyKr}">번역 보기</button>` : ''}
    </div>`}
    ${step === 2 ? linesHTML(mine, grams) : wholeHTML(mine)}
    <p class="read-done">${end}</p>
    <div class="nav eps-nav">
      ${prev ? `<a class="step" href="#/story/${ep.no - 1}">${ICON.back}${ep.no - 1}화</a>` : '<span></span>'}
      ${next ? `<a class="step" href="#/story/${ep.no + 1}">${ep.no + 1}화${ICON.next}</a>` : '<span></span>'}
    </div>`;
  app._started = started;
}

async function setStep(n) {
  reading = false;
  stop();
  step = n;
  if (n > 1 && !steps[ep.no]) { steps = { ...steps, [ep.no]: 1 }; setMeta('storyStep', steps).catch(() => {}); }
  showEp(app._started);
  window.scrollTo({ top: 0 });
}

// 이 화의 음성을 미리 받아 둔다 (문장 음성 + 이 화 단어의 발음)
function warm() {
  prefetch(ep.words.map((id) => words.get(id)));
  ep.lines.forEach((l) => { const u = urlOf(lineVoice(l.who), l.id); if (u) fetch(u).catch(() => {}); });
}

function mark(id) {
  app.querySelectorAll('[data-line]').forEach((p) => p.classList.toggle('on', p.dataset.line === id));
}

async function say(id) {
  reading = false;
  mark(id);
  await speakLine(lines.get(id));
}

// 처음부터 끝까지 이어 듣기. 다른 소리를 틀거나 화면을 떠나면 멈춘다
async function readAll() {
  if (reading) { reading = false; stop(); mark(null); return; }
  reading = true;
  const my = ++seq;
  for (const l of ep.lines) {
    if (!reading || my !== seq) return;
    mark(l.id);
    app.querySelector(`[data-line="${l.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const job = playing();
    await speakLine(lines.get(l.id));
    if (playing() !== job + 1) break; // 누군가 다른 소리를 틀었다
    await new Promise((ok) => setTimeout(ok, 350));
  }
  if (my === seq) { reading = false; mark(null); }
}

// 문형 ↔ 이야기 속 문장을 오간다
function go(el) {
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('flash-on');
  void el.offsetWidth;
  el.classList.add('flash-on');
}

async function onClick(e) {
  const rq = e.target.closest('[data-rq]');
  if (rq) return answer(rq);
  const gt = e.target.closest('[data-gram]');
  if (gt) return go(app.querySelector(`#g-${gt.dataset.gram}`));
  const gx = e.target.closest('[data-goto]');
  if (gx) { mark(gx.dataset.goto); return go(app.querySelector(`[data-line="${gx.dataset.goto}"]`)); }
  const s = e.target.closest('[data-say]');
  if (s) return say(s.dataset.say);
  const d = e.target.closest('[data-do]');
  if (d?.dataset.do === 'all') return readAll();
  if (d?.dataset.do === 'step') return setStep(Number(d.dataset.n));
  if (d?.dataset.do === 'read') {
    // 이야기 읽기도 한 걸음: 읽은 화를 적고 공부한 날로 센다
    const day = dayKey();
    try {
      await saveReview([], { day, ts: Date.now(), cid: `story:${ep.no}`, wid: '', q: 'story' });
      await setMeta('storyDone', { ...doneAt, [ep.no]: day });
    } catch (err) { console.error(err); toast('저장하지 못했습니다. 다시 눌러 주세요.'); return; }
    toast(`${ep.no}화를 다 읽었어요. 오늘 한 걸음 했어요.`);
    location.hash = '#/';
    return;
  }
  if (d?.dataset.do === 'kr') {
    await setSetting('storyKr', !settings.storyKr);
    d.setAttribute('aria-pressed', settings.storyKr);
    app.querySelectorAll('.panel .kr').forEach((p) => { p.hidden = !settings.storyKr; });
    if (settings.storyKr) toast('번역을 보여 줍니다.');
  }
}
