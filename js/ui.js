// 공용 화면 조각: 단어, 악센트, 예문, 자세히, 아래에서 올라오는 창
import { settings } from './state.js';
import { words, esc, faces, emojiSrc, sameKanji, sameScene, POS, lines, epOf, kanjiFront } from './data.js';
export { kanjiFront };
import { hira, morae, moraRomaji, romaji, accentText, accentType, pitch } from './kana.js';

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  undo: svg('<path d="M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2" transform="translate(0 -2)"/>'),
  list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
};

let timer;
export function toast(msg, action, fn) {
  const el = document.getElementById('toast');
  el.innerHTML = `<div><span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}</div>`;
  if (action) el.querySelector('button').onclick = () => { el.innerHTML = ''; fn(); };
  clearTimeout(timer);
  if (!action) timer = setTimeout(() => { el.innerHTML = ''; }, 3500);
}

// 버튼 없는 알림만 지운다 ('새 버전' 안내는 남긴다)
export const clearToast = () => { const el = document.getElementById('toast'); if (!el.querySelector('button')) el.innerHTML = ''; };

const kanaButtons = (text, pos) => morae(text, pos).map((m) =>
  `<button data-act="mora" data-k="${esc(m.k)}" class="${m.sp ? 'sp' : ''}">${esc(m.k)}</button>`).join('');

export function wordHTML(w) {
  const f = faces(w, settings.script);
  const n = Math.max(2, [...f.big].length);
  const big = f.bigKana ? kanaButtons(f.big, w.pos) : esc(f.big);
  const small = f.small ? (f.bigKana ? esc(f.small) : kanaButtons(f.small, w.pos)) : '';
  return `<div class="word" lang="ja" style="--fit:${Math.min(20, 74 / n).toFixed(1)}vw">${big}</div>
    ${small ? `<div class="small" lang="ja">${small}</div>` : ''}
    ${settings.romaji ? `<div class="roma" lang="ja-Latn">${esc(romaji(w.r, w.pos))}</div>` : ''}
    <div class="sub" data-mora aria-live="polite" hidden></div>
    <div class="tools">
      <button class="quiet" data-act="say">🔊 발음</button>
      <button class="quiet" data-act="romaji" aria-pressed="${settings.romaji}">로마자 보기</button>
      <button class="quiet" data-act="accent" aria-pressed="${settings.accent}">악센트 보기</button>
    </div>
    ${settings.accent ? accentHTML(w) : ''}`;
}

const SP = { n: 'ん: 콧소리로 한 박', stop: 'っ: 한 박 멈춤', long: '장음: 한 박 길게' };
export function accentHTML(w) {
  const kana = hira(w.r), ms = morae(kana, w.pos), n = ms.length;
  const beats = `<div class="sub"><span lang="ja">${ms.map((m) => `<span${m.sp ? ' style="color:var(--blue)"' : ''}>${esc(m.k)}</span>`).join('·')}</span> ${n}박${[...new Set(ms.map((m) => m.sp).filter(Boolean))].map((s) => ` · ${SP[s]}`).join('')}</div>`;
  if (w.acc == null) return `<div class="accent">${beats}<div class="sub">이 단어는 악센트 자료가 없습니다.</div></div>`;
  const hi = pitch(w.acc, n), [ko, ja] = accentType(w.acc, n);
  const dx = Math.min(46, 250 / (n + 1)), x = (i) => 40 + i * dx, y = (h) => (h ? 24 : 48), W = 60 + (n + 1) * dx;
  const lines = [12, 24, 36, 48, 60].map((v) => `<path d="M8 ${v}H${W - 8}" stroke="var(--line)"/>`).join('');
  const notes = hi.map((h, i) => {
    const p = i === n, c = !p && ms[i].sp ? 'var(--blue)' : 'var(--ink)';
    return `<ellipse cx="${x(i)}" cy="${y(h)}" rx="7" ry="5.2" transform="rotate(-18 ${x(i)} ${y(h)})" fill="${p ? 'var(--card)' : c}" stroke="${c}" stroke-width="1.8"/>
      <path d="M${x(i) + 6.4} ${y(h) - 2}v-20" stroke="${c}" stroke-width="1.8"/>
      <text x="${x(i)}" y="82" text-anchor="middle" font-size="15" fill="${p ? 'var(--sub)' : c}">${p ? '(が)' : esc(ms[i].k)}</text>`;
  }).join('');
  return `<div class="accent">
    <div class="mark" lang="ja">${esc(accentText(kana, w.acc))}</div>
    <div class="sub">${ko} <span lang="ja">${ja}</span>${w.accSrc ? ' · 추정' : ''}</div>
    <svg viewBox="0 0 ${W} 90" role="img" aria-label="높낮이: ${hi.slice(0, n).map((h) => (h ? '높게' : '낮게')).join(', ')}, 조사는 ${hi[n] ? '높게' : '낮게'}">${lines}${notes}</svg>
    ${beats}<button class="quiet" data-act="beats">♩ 박자 듣기</button></div>`;
}

const PUNCT = /^[、。？！]$/;
const attach = (t) => PUNCT.test(t.jp) || t.pos === 'particle' || t.pos === 'copula';
// 토큰 줄. src 는 누른 토큰을 찾을 곳(data-w="단어" 또는 data-s="이야기 문장"), isMe 는 굵게 보일 토큰
// kind: 토큰에 더할 class (이야기의 'unk' 등), furi: 한자 중심일 때 이 토큰에 후리가나를 달지, solo: 히라가나 중심에서 원문 줄을 빼기
export function tokensHTML(T, { src, isMe = () => false, blank = false, kind = () => '', furi = () => true, solo = false }) {
  const kanaMode = settings.script === 'kana';
  const cell = (t, i, body) => {
    if (blank && isMe(t)) return '<span class="gap" role="img" aria-label="빈칸"></span>';
    if (PUNCT.test(t.jp)) return esc(t.jp);
    const k = kind(t);
    return `<button class="tk${isMe(t) ? ' me' : ''}${k ? ` ${k}` : ''}" data-act="token" ${src} data-i="${i}" aria-pressed="false">${body}</button>`;
  };
  const ruby = (t) => (t.ruby && furi(t) ? t.ruby.map((p) => (Array.isArray(p) ? `<ruby>${esc(p[0])}<rt>${esc(p[1])}</rt></ruby>` : esc(p))).join('') : esc(t.jp));
  const phrases = [];
  T.forEach((t, i) => {
    const html = cell(t, i, kanaMode ? esc(t.kana ? hira(t.kana) : t.jp) : ruby(t));
    if (attach(t) && phrases.length) phrases[phrases.length - 1] += html; else phrases.push(html);
  });
  const orig = T.map((t) => (blank && isMe(t) ? '＿＿' : esc(t.jp))).join('');
  return `<div class="line" lang="ja">${phrases.map((p) => `<span class="phrase">${p}</span>`).join('')}</div>
    ${kanaMode && !solo ? `<div class="orig" lang="ja">${orig}</div>` : ''}`;
}
export const WHO = { narr: '해설', ミナ: '미나', ケン: '켄', news: '뉴스' };
// 독해 문제 글: 한자{읽기} → 한자 중심이면 후리가나, 히라가나 중심이면 읽기만
export const rubyText = (s) => esc(s).replace(/([一-鿿々〆ヶ]+)\{([^{}]+)\}/g, (_, k, r) => (settings.script === 'kana' ? r : `<ruby>${k}<rt>${r}</rt></ruby>`));

// 독해 문제 한 개. 보기를 누르면 data-act 대신 부르는 쪽이 data-rq 로 채점한다
export function readingHTML(qz, choices, n = '') {
  return `<div class="rq" data-qid="${qz.id}">
    <p class="q" lang="ja">${n ? `<span class="num">${n}</span> ` : ''}${rubyText(qz.q)}</p>
    <div class="choices">${choices.map((c, i) => `<button class="choice" lang="ja" data-rq="${i}" data-ok="${c.ok}">${rubyText(c.text)}</button>`).join('')}</div>
    <p class="note sub" hidden>${esc(qz.note)}</p>
  </div>`;
}

// blank: 이 단어 자리를 비운 문제용 예문
export function exampleHTML(w, { blank = false, kr = 'hide' } = {}) {
  const ref = w.ex.ref && lines.get(w.ex.ref);
  return `<div class="ex">${ref ? `<div class="src sub">📖 미나와 켄 ${ref.ep}화 · ${WHO[ref.who]}</div>` : ''}
    ${tokensHTML(w.ex.tokens, { src: `data-w="${w.id}"`, isMe: (t) => t.id === w.id, blank })}
    <div class="gloss" data-gloss aria-live="polite"></div>
    ${sheeted(w.ex.kr, blank ? '예문 뜻 힌트' : '예문 뜻 보기', kr === 'show')}</div>`;
}

// 빨간 시트로 가린 한국어
export const sheeted = (text, label, open = false) =>
  `<button class="sheeted" data-act="lift" data-text="${esc(text)}" data-label="${esc(label)}" ${open ? '' : 'data-hide'}>${esc(open ? text : label)}</button>`;

export const sayEx = (w) => `<div class="tools"><button class="quiet" data-act="say-ex" data-id="${w.id}">🔊 예문 듣기</button></div>`;

function chips(title, ids) {
  const list = [...new Set(ids)].map((id) => words.get(id)).filter(Boolean).slice(0, 8);
  if (!list.length) return '';
  return `<div class="chips"><span class="sub">${title}</span>${list.map((x) => `<button class="chip" lang="ja" data-act="open" data-id="${x.id}">${esc(settings.script === 'kana' ? hira(x.r) : x.w)}</button>`).join('')}</div>`;
}
export function detailHTML(w, memo, { example = true, open = false } = {}) {
  const l = w.links || {};
  const links = chips('예문에서', l.inExample || []) + chips('이 단어가 나오는 예문', l.usedIn || []) + chips('같은 한자', sameKanji(w)) + chips('같은 장면', sameScene(w));
  return `${w.note ? `<div class="sec"><h2>알아 둘 점</h2>${noteHTML(w)}</div>` : ''}<div class="sec"><h2>한국어 뜻</h2>${w.m ? `<span class="pos">${POS[w.pos] || ''}</span>${open ? `<b class="mean">${esc(w.m)}</b>` : sheeted(w.m, '눌러서 뜻 보기')}` : `<span class="sub">한국어 뜻은 준비 중입니다. (영어: ${esc(w.en)})</span>`}</div>
    ${example && w.ex ? `<div class="sec"><h2>예문</h2>${exampleHTML(w)}${sayEx(w)}</div>` : ''}
    ${epOf.has(w.id) ? `<div class="sec"><a class="daylink" href="#/story/${epOf.get(w.id)}" style="margin:0"><span>📖 미나와 켄 ${epOf.get(w.id)}화에서 읽기</span>${ICON.next}</a></div>` : ''}
    ${links ? `<div class="sec"><h2>연결된 단어</h2>${links}</div>` : ''}
    ${memo === null ? '' : `<div class="sec"><h2><label for="memo-${w.id}">나만의 연상</label></h2><textarea id="memo-${w.id}" data-memo="${w.id}" maxlength="500" placeholder="예: 비 오는 날 빨간 우산을 샀다">${esc(memo)}</textarea></div>`}`;
}

// 다른 읽기, 헷갈리는 쓰임 (content/notes-*.txt)
export const noteHTML = (w) => (w.note ? `<p class="wnote">${esc(w.note)}</p>` : '');
export function kanjiHTML(w) {
  const n = Math.max(2, [...w.w].length);
  return `<div class="word" lang="ja" style="--fit:${Math.min(20, 74 / n).toFixed(1)}vw">${esc(w.w)}</div>
    <p class="ask">어떻게 읽을까요?</p>`;
}
export const readHTML = (w) => `${w.emoji ? emojiHTML(w) : ''}<div data-wordface style="display:contents">${wordHTML(w)}</div>${noteHTML(w)}${w.emoji || !w.ex ? '' : exampleHTML(w) + sayEx(w)}`;
export const emojiHTML = (w) => `<img class="emoji" src="${emojiSrc(w.emoji)}" alt="그림: ${esc(w.emoji)}" width="150" height="150">`;

export function openSheet(html) {
  const d = document.getElementById('sheet');
  d.innerHTML = `<div class="bar" style="justify-content:flex-end"><button class="icon" data-act="sheet-close" aria-label="닫기">${ICON.close}</button></div>${html}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export const closeSheet = () => document.getElementById('sheet').close();
export const openWord = (w) => { openSheet(`<div data-word="${w.id}"><div class="face">${w.emoji ? emojiHTML(w) : ''}${wordHTML(w)}</div>${detailHTML(w, null)}</div>`); };
export { moraRomaji };
