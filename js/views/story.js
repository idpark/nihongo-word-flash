// 미나와 켄 이야기: 화 목록(#/story) → 한 화 읽기(#/story/번호)
// 학습 순서 15단어마다 한 화. 그 화에서 배우는 단어는 굵게 보이고, 카드 예문도 이 이야기 속 문장이다
import { words, esc, faces, stories, lines } from '../data.js';
import { settings, setSetting } from '../state.js';
import { allCards, getMeta, setMeta } from '../db.js';
import { dayKey } from '../srs.js';
import { ICON, WHO, tokensHTML, toast } from '../ui.js';
import { speakLine, stop, playing } from '../tts.js';
import { prefetch, lineVoice, urlOf } from '../audio.js';

let app, ep, seq = 0, reading = false, readToday = false;

export async function enter(el, alive) {
  app = el;
  const no = Number(location.hash.split('/')[2]);
  const [cards, read] = await Promise.all([allCards(), getMeta('storyRead')]);
  const started = new Set(cards.map((c) => c.wid));
  readToday = read?.day === dayKey() && read.no === no;
  if (!alive()) return;
  app.className = 'story';
  app.onclick = onClick;
  ep = stories.find((s) => s.no === no);
  if (!ep) return showList(started);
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
    <p class="sub intro">한국에서 온 미나와 AI 회사에 다니는 켄의 이야기입니다. 한 화에 그날 배우는 단어 15개가 나옵니다.</p>
    <ul class="eps">${stories.map((s) => {
    const n = learned(s, started);
    return `<li><a href="#/story/${s.no}" class="${s === cur ? 'now' : ''}">
      <span class="no num">${s.no}화</span>
      <span class="t"><b lang="ja">${esc(s.title)}</b><span class="sub">${esc(s.kr)}</span></span>
      <span class="sub num">${s === cur ? '지금 배우는 중' : n === s.words.length ? '다 배움' : n ? `${n}/15` : ''}</span>${ICON.next}</a></li>`;
  }).join('')}</ul>`;
}

function showEp(started) {
  const mine = new Set(ep.words), prev = ep.no > 1, next = ep.no < stories.length;
  const n = learned(ep, started), grams = (ep.grammar || []).map((g, i) => ({ ...g, i }));
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/story" aria-label="이야기 목록으로" style="color:inherit">${ICON.back}</a>
      <h1><span class="num">${ep.no}화</span> <span lang="ja">${esc(ep.title)}</span></h1></div>
    <p class="sub intro">${esc(ep.kr)} · 굵은 글씨가 이 화의 단어입니다${n < ep.words.length ? ` (배운 단어 ${n}/15)` : ''}. 글자를 누르면 뜻이 나오고, 📌는 아래 '오늘의 문형'으로 갑니다.</p>
    <div class="tools" style="justify-content:flex-start;margin:0 0 1rem">
      <button class="quiet" data-do="all">▶ 처음부터 듣기</button>
      <button class="quiet" data-do="kr" aria-pressed="${settings.storyKr}">번역 보기</button>
    </div>
    <ol class="panels">${ep.lines.map((l) => `
      <li class="panel ex who-${l.who === 'narr' ? 'narr' : l.who === 'news' ? 'news' : l.who === 'ミナ' ? 'mina' : 'ken'}" data-line="${l.id}">
        <span class="pic" aria-hidden="true">${esc(l.emoji)}</span>
        <div class="body">
          ${l.who === 'narr' ? '' : `<span class="who">${l.who === 'news' ? '📰 ' : ''}${WHO[l.who]}</span>`}
          ${tokensHTML(l.tokens, { src: `data-s="${l.id}"`, isMe: (t) => mine.has(t.id) })}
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
    <div class="sec"><h2>이 화의 단어</h2><div class="chips">${ep.words.map((id) => words.get(id)).map((w) => `<button class="chip" lang="ja" data-act="open" data-id="${w.id}">${esc(faces(w, settings.script).big)}</button>`).join('')}</div></div>
    <p class="read-done">${readToday ? '<span class="sub">✓ 오늘 이 화를 읽었습니다</span>' : '<button class="primary" data-do="read">다 읽었어요</button>'}</p>
    <div class="nav eps-nav">
      ${prev ? `<a class="step" href="#/story/${ep.no - 1}">${ICON.back}${ep.no - 1}화</a>` : '<span></span>'}
      ${next ? `<a class="step" href="#/story/${ep.no + 1}">${ep.no + 1}화${ICON.next}</a>` : '<span></span>'}
    </div>`;
}

// 이 화의 음성을 미리 받아 둔다 (문장 음성 + 이 화 단어의 발음)
function warm() {
  prefetch(ep.words.map((id) => words.get(id)));
  ep.lines.forEach((l) => { const u = urlOf(lineVoice(l.who), l.id); if (u) fetch(u).catch(() => {}); });
}

function mark(id) {
  app.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', p.dataset.line === id));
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
  const gt = e.target.closest('[data-gram]');
  if (gt) return go(app.querySelector(`#g-${gt.dataset.gram}`));
  const gx = e.target.closest('[data-goto]');
  if (gx) { mark(gx.dataset.goto); return go(app.querySelector(`[data-line="${gx.dataset.goto}"]`)); }
  const s = e.target.closest('[data-say]');
  if (s) return say(s.dataset.say);
  const d = e.target.closest('[data-do]');
  if (d?.dataset.do === 'all') return readAll();
  if (d?.dataset.do === 'read') {
    // 홈 '오늘의 길'의 ③단계를 마친다
    await setMeta('storyRead', { day: dayKey(), no: ep.no });
    toast('오늘 학습을 마쳤습니다.');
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
