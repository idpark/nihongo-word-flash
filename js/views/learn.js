// 3분 한 세트: 복습(+ 지난 화 독해 1개) → 새 단어 [보기 → 바로 테스트] → 마무리 확인 → 결과
// 다음 문제는 늘 session.js progress()가 정한다. 나갔다 와도 같은 자리에서 이어진다
// 테스트는 4지선다로 앱이 채점한다. 설정에서 '스스로 채점'을 켜면 정답을 본 뒤 알았음/몰랐음을 누른다
import { words, esc, faces, stories, lines, kanjiFront } from '../data.js';
import { settings } from '../state.js';
import { allCards, reviewsSince, studyDays, saveReview, undoReview, getUser, getMeta, setMeta } from '../db.js';
import { dayKey, addDays, diffDays, answer, newTests } from '../srs.js';
import { ICON, wordHTML, emojiHTML, exampleHTML, tokensHTML, detailHTML, noteHTML, sayEx, sheeted, WHO, toast, clearToast, readingHTML } from '../ui.js';
import { hira } from '../kana.js';
import { speakWord, stop } from '../tts.js';
import { prefetch } from '../audio.js';
import { plan } from '../plan.js';
import { makeQuestion, KIND, face, readingChoices } from '../quiz.js';
import { progress } from '../session.js';
import { praises, milestones, result, comfort, firstTries, HISTORY_DAYS } from '../coach.js';
import { MILESTONES } from '../today.js';

const NAME = { review: '복습', new: '새 단어', final: '마무리 확인' };
let app, today, cards, log, session, all, story, prevLine, st, cur, last, item, q, step, picked, revealed, memo, t0, busy, active = false, seq = 0, rlog = {}, rq = null, worked = false, pastLog = [], said = new Set();

export async function enter(el, alive) {
  app = el;
  today = dayKey();
  const [list, past] = await Promise.all([allCards(), reviewsSince(addDays(dayKey(), -HISTORY_DAYS))]);
  // '조금 더 하기'로 들어오면 다음 세트를 만든다. 새로고침해도 또 만들지 않게 주소를 되돌린다
  const again = location.hash === '#/learn/more';
  if (again) history.replaceState(null, '', '#/learn');
  const p = await plan(list, today, { start: true, more: again });
  rlog = (await getMeta('reading')) || {};
  if (!alive()) return;
  cards = new Map(list.map((c) => [c.id, c]));
  session = p.session;
  pastLog = past;
  said = new Set();
  log = p.log;
  all = [...words.values()];
  story = [...lines.values()];
  prevLine = new Map(stories.flatMap((ep) => ep.lines.map((l, i) => [l.id, ep.lines[i - 1]])));
  last = null;
  busy = worked = false;
  clearToast();
  active = true;
  document.addEventListener('keydown', onKey);
  app.className = 'flash learn';
  app.onclick = onClick;
  await show();
  const rest = [p.st.review, ...p.st.chunks, p.st.final].flatMap((x) => x.items).filter((x) => x.t !== 'read');
  prefetch([...new Set(rest.map((x) => x.wid ?? x.id.split(':')[0]))].map((id) => words.get(id)).filter(Boolean));
}
export function leave() {
  if (active && worked && cur) toast('여기까지 저장했어요. 다음엔 여기서 이어져요.');
  active = false;
  seq++;
  stop();
  document.removeEventListener('keydown', onKey);
  if (app) app.onclick = null;
}

async function show() {
  const my = ++seq;
  stop();
  item = null; picked = null; revealed = false; q = null; rq = null;
  st = progress(session, { cards, log, words, isKanji: kanjiFront });
  cur = st.now;
  if (!cur) return finish();
  const id = cur.key + (cur.no || '');
  if (last && last.id !== id) return renderRest(last.stage); // 단계가 바뀌면 한 번 쉬며 알린다
  last = { id, stage: cur };
  item = cur.items[0];
  if (item.t === 'read') {
    const ep = stories.find((s) => s.quiz?.some((x) => x.id === item.qid)), qz = ep?.quiz.find((x) => x.id === item.qid);
    if (!qz) { session = { ...session, reading: session.reading.filter((x) => x !== item.qid) }; return show(); }
    rq = { ep, qz, choices: readingChoices(qz, today), pick: null };
    renderRead();
    t0 = performance.now();
    return;
  }
  if (item.t === 'see') {
    memo = (await getUser(item.wid)).memo || '';
    if (my !== seq) return;
    render();
    if (settings.autoplay) speakWord(words.get(item.wid), { quiet: true });
    return;
  }
  const c = cards.get(item.id);
  q = c && words.has(c.wid) ? makeQuestion(c, all, today, story) : null;
  step = c?.step;
  if (!q) { session = { ...session, review: session.review.filter((x) => x !== item.id), fresh: session.fresh.filter((x) => x !== item.id.split(':')[0]) }; return show(); }
  render();
  t0 = performance.now();
  if (q.prompt.audio) speakWord(q.w, { quiet: true });
}

// 위쪽 띠: 세 단계 가운데 지금 어디인지와 이 단계의 진행. 전체 수는 도중에 늘지 않는다
function bar() {
  const n = cur.done + (picked && !(cur.key === 'final' && picked.next.due === today) || rq?.pick ? 1 : 0);
  const has = { review: st.review.total, new: st.chunks.length, final: st.final.total }, keys = Object.keys(NAME).filter((k) => has[k]);
  const at = keys.indexOf(cur.key), part = cur.key === 'new' && st.chunks.length > 1 ? ` ${cur.no}/${st.chunks.length} 묶음` : '';
  return `<div class="bar stage-${cur.key}"><a class="icon" href="#/" aria-label="여기까지 하고 홈으로" style="color:inherit">${ICON.close}</a>
    <div class="stages"><ol>${keys.map((k, i) => `<li class="${i < at ? 'ok' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}>${i < at ? '✓ ' : ''}${NAME[k]}${i === at ? part : ''}</li>`).join('')}</ol>
      <div class="progress num"><span class="track"><i style="width:${(n / Math.max(1, cur.total)) * 100}%"></i></span>${n} / ${cur.total}</div></div></div>`;
}

// 코치의 한마디. 한 세트 안에서 같은 말을 두 번 하지 않는다
function say(list) {
  const x = list.find((y) => !said.has(y.key));
  if (!x) return '';
  said.add(x.key);
  const w = x.wid && words.get(x.wid);
  return `<p class="coach">${w ? `<b lang="ja">${esc(face(w))}</b>${kanjiFront(w) ? ` <span class="sub" lang="ja">${esc(hira(w.r))}</span>` : ''}<br>` : ''}${esc(x.text)}</p>`;
}
const newIds = () => session.fresh.flatMap((id) => [`${id}:mean`, `${id}:read`]);

// 단계 사이: 끝낸 것과 다음 것을 알리고, 계속할지 여기서 멈출지 고른다
function renderRest(prev) {
  const did = prev.key === 'new' ? (st.chunks.length > 1 ? `새 단어 ${prev.no}번째 묶음을 마쳤어요` : '새 단어를 마쳤어요') : `${NAME[prev.key]}을 마쳤어요`;
  const tries = firstTries(log, prev.key === 'review' ? session.review : newIds());
  const text = cur.key === 'new' ? `새 단어 ${cur.words}개를 보고 바로 테스트해요.`
    : cur.key === 'final' ? `${[st.words && '방금 배운 단어', st.final.total > st.chunks.reduce((n, c) => n + c.total - c.words, 0) && '틀린 문제'].filter(Boolean).join('와 ')}를 한 번 더 확인해요. ${cur.items.length}문제예요.` : `복습 ${cur.items.length}문제예요.`;
  app.innerHTML = `${bar()}
    <div class="done rest"><section class="card"><h1>${did}</h1>
      ${tries.length ? `<p>${result(tries, { stage: prev.key })}</p>` : ''}${prev.key === 'review' ? say(praises({ tries, history: pastLog, cards, today })) : ''}
      <p><span class="badge stage-${cur.key}">다음 · ${NAME[cur.key]}</span></p><p>${text}</p></section></div>
    <div class="actions"><button class="primary wide" data-do="go">계속하기</button><a class="quiet wide stop" href="#/">여기까지 하고 홈으로</a></div>`;
}
function go() { last = null; show(); }

function render() {
  if (item.t === 'see') {
    const w = words.get(item.wid), nextSee = cur.items[1]?.t === 'see';
    app.innerHTML = `${bar()}
      <div class="deck"><section class="card see" data-word="${w.id}"><span class="kind">새 단어 · N${w.level}</span>
        <div class="face">${w.emoji ? emojiHTML(w) : ''}<div data-wordface style="display:contents">${wordHTML(w)}</div></div>
        <div data-stop>${detailHTML(w, memo, { open: true })}</div></section></div>
      <div class="actions"><button class="primary wide" data-do="seen">봤어요${nextSee ? '' : ' · 바로 테스트'}</button></div>`;
    return;
  }
  const w = q.w, self = settings.selfGrade;
  const tag = step === 0 ? '바로 테스트' : step === 1 ? '한 번 더' : KIND[q.kind];
  const prompt = q.prompt.audio
    ? `<button class="say-big" data-do="replay" aria-label="다시 듣기">🔊</button>`
    : q.prompt.sentence ? sentenceHTML(w, q.prompt.sentence)
    : q.prompt.kr ? `<p class="kr-prompt">${esc(q.prompt.text)}</p>`
      : `<div class="word" lang="ja" style="--fit:${Math.min(20, 74 / Math.max(2, [...q.prompt.text].length)).toFixed(1)}vw">${esc(q.prompt.text)}</div>`;
  const lang = q.kind === 'mean' ? 'ko' : 'ja';
  const sub = (x) => x.sub && picked ? `<small lang="ja">${esc(x.sub)}</small>` : '';
  const choices = `<div class="choices" role="group" aria-label="${esc(q.ask)}">${q.choices.map((x, i) => {
    if (picked && !x.ok && i !== picked.i) return ''; // 답한 뒤에는 고른 것과 정답만 남긴다
    const cls = picked ? (x.ok ? 'right' : 'wrong') : '';
    return `<button data-pick="${i}" class="${cls}" ${picked ? 'disabled' : ''}><span class="n" aria-hidden="true">${x.ok && picked ? '✓' : i === picked?.i ? '✕' : i + 1}</span><span lang="${lang}">${esc(x.text)}</span>${sub(x)}</button>`; }).join('')}</div>`;
  let actions;
  const dispute = picked && !picked.ok && !self && (q.kind === 'blank' || q.kind === 'write') ? '<button class="quiet wide dispute" data-do="dispute">이것도 답이 될 것 같아요</button>' : '';
  if (picked) actions = `${self ? '' : choices}${dispute}<button class="primary rate" data-do="next">${verdict()} · 다음</button>`;
  else if (self) actions = revealed
    ? '<div class="self"><button class="step big" data-self="0">몰랐음</button><button class="primary" data-self="1">알았음</button></div>'
    : '<button class="primary wide" data-do="reveal">정답 보기</button>';
  else actions = choices;
  app.innerHTML = `${bar()}
    <div class="deck"><section class="card quiz" data-word="${w.id}"><span class="kind">${tag} · N${w.level}</span>
      <div class="face">${prompt}<p class="ask">${esc(q.ask)}</p>${revealed ? answerHTML(w, picked && !picked.ok) : ''}</div></section></div>
    <div class="actions">${actions}</div>`;
}

// 지난 화 독해: 그 화 이야기 전체(번역 없음) → JLPT 독해 형식 질문. 아직 안 배운 말에만 후리가나
function renderRead() {
  const { ep, qz, choices, pick } = rq, started = new Set([...cards.values()].map((c) => c.wid));
  const furi = (t) => !t.id || !started.has(t.id);
  app.innerHTML = `${bar()}
    <div class="deck"><section class="card reading"><span class="kind">독해 · ${ep.no}화 <span lang="ja">${esc(ep.title)}</span></span>
      <p class="sub" style="margin:.2rem 0 .5rem">이야기를 읽고 질문에 답하세요.</p>
      <div class="ex whole">${ep.lines.map((l) => `
        <div class="row who-${l.who === 'narr' ? 'narr' : l.who === 'news' ? 'news' : l.who === 'ミナ' ? 'mina' : 'ken'}${pick && !pick.ok && qz.at.includes(l.id) ? ' hint' : ''}" data-line="${l.id}">
          <span class="who">${l.who === 'narr' ? '' : l.who === 'news' ? '📰' : WHO[l.who]}</span>
          ${tokensHTML(l.tokens, { src: `data-s="${l.id}"`, furi, solo: true })}
        </div>`).join('')}
        <div class="gloss" data-gloss aria-live="polite"></div></div>
      ${readingHTML(qz, choices)}</section></div>
    <div class="actions">${pick ? `<button class="primary rate" data-do="next">${pick.ok ? '맞았어요' : '틀렸어요 · 7일 뒤 다시'} · 다음</button>` : ''}</div>`;
  if (pick) {
    const box = app.querySelector('.rq');
    box.querySelectorAll('[data-rq]').forEach((b, i) => { b.disabled = true; if (choices[i].ok) b.classList.add('right'); if (i === pick.i && !pick.ok) b.classList.add('wrong'); });
    box.querySelector('.note').hidden = false;
    if (!pick.ok) app.querySelector('.row.hint')?.scrollIntoView({ block: 'center' });
  }
}

async function answerRead(i) {
  if (busy || !rq || rq.pick) return;
  busy = true;
  const { qz, choices } = rq, ok = choices[i].ok, ms = Math.round(performance.now() - t0);
  try {
    const row = { day: today, ts: Date.now(), cid: qz.id, wid: '', q: 'reading', kind: 'reading', ok, pick: choices[i].text, ms };
    await saveReview([], row);
    log.push(row);
    worked = true;
    rlog = { ...rlog, [qz.id]: { day: today, ok } };
    await setMeta('reading', rlog);
    rq.pick = { i, ok };
    if (active) { renderRead(); app.querySelector('[data-do=next]')?.focus({ preventScroll: true }); }
  } catch (e) { console.error(e); toast('저장하지 못했습니다. 다시 눌러 주세요.'); } finally { busy = false; }
}

// 이야기 문장: 문맥 빈칸은 그 단어 자리를 비우고, 표기는 그 자리를 밑줄 친 히라가나로 보여 준다
// 바로 앞 이야기 문장을 맥락으로 함께 보여 주고, 문장 뜻은 빨간 시트로 가려 둔다 (보기가 둘 다 맞아 보일 때 힌트)
function sentenceHTML(w, mode) {
  const ref = lines.get(w.ex.ref), prev = ref && prevLine.get(ref.id);
  const ctx = prev ? `<p class="ctx sub" lang="ja">${WHO[prev.who] && prev.who !== 'narr' ? `<span class="who">${WHO[prev.who]}</span> ` : ''}${esc(prev.tokens.map((t) => t.jp).join(''))}</p>` : '';
  const who = ref && ref.who !== 'narr' && WHO[ref.who] ? `<span class="who sub">${WHO[ref.who]}</span>` : '';
  const hint = w.ex.kr ? sheeted(w.ex.kr, '문장 뜻 힌트') : '';
  if (mode === 'blank') return `<div class="ex q-ex">${ctx}${who}${tokensHTML(w.ex.tokens, { src: `data-w="${w.id}"`, isMe: (t) => t.id === w.id, blank: true })}<div class="gloss" data-gloss aria-live="polite"></div>${hint}</div>`;
  const body = w.ex.tokens.map((t) => (t.id === w.id ? `<u class="target">${esc(hira(t.kana || t.jp))}</u>`
    : t.ruby ? t.ruby.map((p) => (Array.isArray(p) ? `<ruby>${esc(p[0])}<rt>${esc(p[1])}</rt></ruby>` : esc(p))).join('') : esc(t.jp))).join('');
  return `<div class="ex q-ex">${ctx}${who}<div class="line" lang="ja">${body}</div>${hint}</div>`;
}

// 다음 테스트가 언제인지
function verdict() {
  const { ok, next } = picked;
  if (!ok) return '틀렸어요';
  const d = diffDays(next.due, today);
  const when = d === 0 ? '오늘 한 번 더' : d === 1 ? '내일 다시' : `${d}일 뒤 다시`;
  return `맞았어요 · ${when}`;
}

function answerHTML(w, wrong) {
  return `<div class="reveal">${wrong ? `<p class="sub comfort">${comfort(cur.key)}</p>` : ''}${w.emoji ? emojiHTML(w) : ''}
    <div class="ans-w" lang="ja">${esc(face(w))}${kanjiFront(w) ? ` <span class="sub">${esc(hira(w.r))}</span>` : ''}</div>
    <p class="mean">${esc(w.m)}</p>${noteHTML(w)}
    <div class="tools"><button class="quiet" data-act="say">🔊 발음</button></div>
    ${wrong && w.ex ? exampleHTML(w) + sayEx(w) : ''}</div>`;
}

async function record(ok, pick, ms) {
  if (busy || picked) return;
  busy = true;
  const c = cards.get(item.id), next = answer(c, ok, today, { ms });
  try {
    const row = { day: today, ts: Date.now(), cid: c.id, wid: c.wid, q: c.type, kind: q.kind, ok, pick, ms: ms && Math.round(ms), step: next.step, prev: c.step };
    const key = await saveReview([next], { ...row });
    cards.set(next.id, next);
    log.push(row);
    worked = true;
    picked = { i: q.choices.findIndex((x) => x.text === pick), ok, next, key, row, before: c, pick, ms };
    revealed = true;
    if (!active) return;
    render();
    app.querySelector('[data-do=next]')?.focus({ preventScroll: true });
    if (settings.autoplay && !q.prompt.audio) speakWord(q.w, { quiet: true });
  } catch (e) {
    console.error(e);
    toast('저장하지 못했습니다. 다시 눌러 주세요.');
  } finally { busy = false; }
}

async function seen() {
  if (busy) return;
  busy = true;
  const w = words.get(item.wid), fresh = newTests(w, today, kanjiFront(w)).filter((c) => !cards.has(c.id));
  try {
    const row = { day: today, ts: Date.now(), cid: `${w.id}:see`, wid: w.id, q: 'see' };
    await saveReview(fresh, { ...row });
    fresh.forEach((c) => cards.set(c.id, c));
    log.push(row);
    worked = true;
    next();
  } catch (e) { console.error(e); toast('저장하지 못했습니다. 다시 눌러 주세요.'); } finally { busy = false; }
}

// 문맥 빈칸·표기에서 고른 것도 맞는 답이라고 여기면: 틀림 기록을 지우고 맞음으로 다시 적는다. 문제를 고칠 수 있게 표시해 둔다
async function dispute() {
  if (busy || !picked || picked.ok) return;
  busy = true;
  const { key, row, before, pick, ms } = picked, next = answer(before, true, today, { ms });
  try {
    await undoReview(key, [before], []);
    const fixed = { ...row, ts: Date.now(), ok: true, step: next.step, disputed: true };
    const k2 = await saveReview([next], { ...fixed });
    cards.set(next.id, next);
    log = log.filter((x) => x !== row).concat(fixed);
    picked = { ...picked, ok: true, next, key: k2, row: fixed };
    toast('맞음으로 바꿨습니다. 이 문제는 고칠 목록에 남겨 둡니다.');
    if (active) render();
  } catch (e) { console.error(e); toast('바꾸지 못했습니다.'); } finally { busy = false; }
}

function next() {
  if (active) show();
}

function reveal() {
  if (revealed) return;
  revealed = true;
  render();
  if (settings.autoplay && !q.prompt.audio) speakWord(q.w, { quiet: true });
}

function onClick(e) {
  const r = e.target.closest('[data-rq]');
  if (r) return answerRead(+r.dataset.rq);
  const p = e.target.closest('[data-pick]');
  if (p) { const x = q.choices[+p.dataset.pick]; return record(x.ok, x.text, performance.now() - t0); }
  const s = e.target.closest('[data-self]');
  if (s) return record(s.dataset.self === '1', s.dataset.self === '1' ? '알았음' : '몰랐음');
  const d = e.target.closest('[data-do]');
  if (d) return { seen, next, reveal, dispute, go, more, replay: () => speakWord(q.w) }[d.dataset.do]?.();
}
function onKey(e) {
  if (e.target.matches('textarea,input') || document.getElementById('sheet').open || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const enter = e.key === 'Enter' || e.key === ' ';
  if (cur && !item) { if (enter && !e.target.closest('button,a,summary')) { e.preventDefault(); go(); } return; }
  if (item?.t === 'see') { if (enter && !e.target.closest('button,a,summary')) { e.preventDefault(); seen(); } return; }
  if (item?.t === 'read') {
    if (rq?.pick) { if (enter && !e.target.closest('button,a,summary')) { e.preventDefault(); next(); } } else if (rq?.choices[Number(e.key) - 1]) answerRead(Number(e.key) - 1);
    return;
  }
  if (!q) return;
  if (picked) { if (enter && !e.target.closest('button,a,summary')) { e.preventDefault(); next(); } return; }
  if (settings.selfGrade) {
    if (!revealed && enter) { e.preventDefault(); reveal(); } else if (revealed && (e.key === '1' || e.key === '2')) record(e.key === '2', e.key === '2' ? '알았음' : '몰랐음');
    return;
  }
  const x = q.choices[Number(e.key) - 1];
  if (x) record(x.ok, x.text, performance.now() - t0);
}

// 한 세트를 마친 화면. 멈추는 것이 기본이고, 더 하기는 고르는 것
async function finish() {
  const my = seq;
  const [p, days] = await Promise.all([plan([...cards.values()], today), studyDays()]);
  if (my !== seq) return;
  const mine = new Set([...session.review, ...newIds(), ...session.carry]);
  const started = new Set([...cards.values()].filter((c) => words.has(c.wid) && !words.get(c.wid).group).map((c) => c.wid)).size;
  const coach = say([...milestones({ words: started, added: session.fresh.length, marks: MILESTONES, days: days.length, firstToday: session.n === 1 }),
    ...praises({ tries: firstTries(log, session.review), history: pastLog, cards, today })]);
  const hit = new Set(log.filter((r) => r.ok === true && mine.has(r.cid)).map((r) => r.wid)).size;
  const ids = [...new Set([...session.fresh, ...[...mine].map((id) => id.split(':')[0])])].filter((id) => words.has(id));
  const any = ids.length || session.reading.length, { unread, next } = p.story;
  const link = (cls, href, label) => `<a class="${cls}" href="${href}">${label}</a>`;
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.close}</a></div>
    <div class="done"><section class="card"><h1>${!any ? '지금은 할 문제가 없어요' : session.warm ? '다시 시작했어요' : session.n > 1 ? '한 걸음 더 했어요' : '오늘 한 걸음 했어요'}</h1>
      ${any ? `<div class="tally num">${session.fresh.length ? `<div><b>${session.fresh.length}</b><span class="sub">새 단어</span></div>` : ''}<div><b>${hit}</b><span class="sub">떠올린 단어</span></div></div>` : ''}${any ? coach : ''}
      <p>${unread ? `<b class="num">${unread.no}화</b> 이야기가 열렸어요. 배운 단어를 이야기 속에서 만나 보세요.` : any ? '오늘은 이것으로 충분해요.' : '이야기를 다시 들어 봐도 좋아요.'}
        ${!unread && next ? `<br><span class="sub num">${next.ep.no}화 이야기까지 단어 ${next.left}개 남았어요.</span>` : ''}</p>
      <div class="ends">${unread ? link('primary', `#/story/${unread.no}`, `📖 ${unread.no}화 이야기 읽기`) : ''}${link(unread ? 'quiet' : 'primary', '#/', '오늘은 여기까지')}
        ${p.canMore && any ? '<button class="quiet" data-do="more">조금 더 하기</button>' : ''}</div></section>
      ${ids.length ? `<div class="sec"><h2>이번에 본 단어</h2><div class="chips">${ids.map((id) => `<button class="chip" lang="ja" style="background:var(--card)" data-act="open" data-id="${id}">${esc(faces(words.get(id), settings.script).big)}</button>`).join('')}</div></div>` : ''}</div>`;
}
// 다음 세트: 같은 화면에서 새로 시작한다
async function more() {
  if (busy) return;
  const el = app, my = seq + 1;
  leave();
  history.replaceState(null, '', '#/learn/more');
  await enter(el, () => seq === my);
  scrollTo(0, 0);
}
