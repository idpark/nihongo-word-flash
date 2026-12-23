// 초기화, 화면 이동, 카드 안의 공통 동작
import { loadWords, words, esc, lines } from './data.js';
import { loadSettings, settings, setSetting } from './state.js';
import { getUser, putUser } from './db.js';
import { toast, openWord, closeSheet, moraRomaji, wordHTML } from './ui.js';
import { speakMora, speakWord, speakExample, playBeats } from './tts.js';
import { loadIndex } from './audio.js';
import { migrate } from './migrate.js';
import * as home from './views/home.js';
import * as learn from './views/learn.js';
import * as days from './views/days.js';
import * as story from './views/story.js';
import * as stats from './views/stats.js';
import * as settingsView from './views/settings.js';
import * as intro from './views/intro.js';

const app = document.getElementById('app'), sheet = document.getElementById('sheet');
const VIEWS = { '': home, learn, flash: learn, days, story, stats, settings: settingsView, intro };
let view, seq = 0;

async function route() {
  const my = ++seq;
  view?.leave?.();
  if (sheet.open) sheet.close();
  view = VIEWS[location.hash.slice(2).split('/')[0]] || home;
  try {
    await view.enter(app, () => my === seq);
    scrollTo(0, 0);
    app.focus({ preventScroll: true });
  } catch (e) { fail(e); }
}
function fail(e) {
  console.error(e);
  app.innerHTML = `<p style="margin-top:4rem">문제가 생겼습니다. ${esc(e.message)}</p><p style="margin-top:1rem"><button class="primary" onclick="location.reload()">다시 불러오기</button></p>`;
}

const wordOf = (el) => words.get(el.closest('[data-word]')?.dataset.word);
const refresh = (w) => document.querySelectorAll(`[data-word="${w.id}"] [data-wordface]`).forEach((el) => { el.innerHTML = wordHTML(w); });

const ACT = {
  say: (el) => speakWord(wordOf(el)),
  'say-ex': (el) => speakExample(words.get(el.dataset.id)),
  beats: (el) => playBeats(wordOf(el)),
  romaji: (el) => toggle('romaji', el),
  accent: (el) => toggle('accent', el),
  mora(el) {
    const box = el.closest('[data-word]').querySelector('[data-mora]');
    box.hidden = false;
    box.innerHTML = `<span lang="ja">${esc(el.dataset.k)}</span> = ${esc(moraRomaji(el.dataset.k))}`;
    if (!/^[っッー]$/.test(el.dataset.k)) speakMora(el.dataset.k, wordOf(el));
  },
  lift(el) {
    const hide = !el.hasAttribute('data-hide');
    el.toggleAttribute('data-hide', hide);
    el.textContent = hide ? el.dataset.label : el.dataset.text;
  },
  token(el) {
    const t = (el.dataset.s ? lines.get(el.dataset.s) : words.get(el.dataset.w).ex).tokens[el.dataset.i], ex = el.closest('.ex');
    ex.querySelectorAll('.tk').forEach((b) => b.setAttribute('aria-pressed', b === el));
    const read = t.kana ? `${t.jp} (${t.kana})` : t.jp;
    ex.querySelector('[data-gloss]').innerHTML = `<b lang="ja">${esc(read)}</b> ${esc(t.m)}${t.base ? ` <span class="sub">← <span lang="ja">${esc(t.base)}</span> + ${esc(t.form || '')}</span>` : ''}`;
  },
  open: (el) => openWord(words.get(el.dataset.id)),
  'sheet-close': closeSheet,
};
async function toggle(key, el) {
  const w = wordOf(el);
  await setSetting(key, !settings[key]);
  if (el.closest('#sheet')) openWord(w); else refresh(w);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el);
  else if (e.target === sheet) sheet.close();
});
document.addEventListener('change', async (e) => {
  const wid = e.target.dataset?.memo;
  if (!wid) return;
  try { await putUser({ ...(await getUser(wid)), memo: e.target.value.trim() }); toast('연상을 저장했습니다.'); }
  catch { toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.'); }
});

async function registerSW() {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!('serviceWorker' in navigator) || (local && !new URLSearchParams(location.search).has('sw'))) return;
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  let asked = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  const offer = (w) => toast('새 버전이 있습니다.', '업데이트', () => { asked = true; w.postMessage('skip'); });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
  });
}

try {
  await Promise.all([loadWords(), loadSettings(), loadIndex()]);
  await migrate();
  addEventListener('hashchange', route);
  await route();
  registerSW().catch(console.error);
} catch (e) { fail(e); }
