// 테스트 문제 만들기: 4지선다 보기를 고른다. DOM·DB를 모르는 순수 함수 (테스트에서 그대로 부른다)
import { hira } from './kana.js';
import { hash } from './srs.js';
import { kanjiFront } from './data.js';

// 0·1단계(새 단어 당일)는 한글 뜻·읽기, 2단계부터는 JLPT 문자·어휘와 같은 일본어 문제(문맥 빈칸·한자 읽기·표기)
export const KIND = { mean: '뜻', blank: '문맥 빈칸', read: '한자 읽기', write: '표기', listen: '듣기', reading: '독해' };

// 같은 카드·같은 날에는 같은 보기 순서가 나오게, 카드 id로 씨앗을 정한 난수
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 단계별 후보 묶음에서 앞 묶음부터 n개를 고른다. key 가 겹치는 것(같은 보기)은 하나만
function pick(tiers, n, r, key, used) {
  const out = [];
  for (const tier of tiers) {
    for (const x of shuffle([...tier], r)) {
      if (out.length >= n) return out;
      const k = key(x);
      if (used.has(k)) continue;
      used.add(k);
      out.push(x);
    }
  }
  return out;
}

// 뜻을 조각으로: '마음, 기분' → ['마음', '기분']. 조각이 하나라도 같으면 정답과 헷갈리는 뜻
const parts = (m) => (m || '').split(/[,;·]/).map((s) => s.replace(/\(.*?\)|~/g, '').trim()).filter(Boolean);
const clash = (a, b) => { const p = new Set(parts(a)); return parts(b).some((x) => p.has(x)); };
// 뜻에 붙은 읽기 메모 '일본 (にっぽん)'는 보기에서 뺀다 (정답만 눈에 띄지 않게)
const plain = (m) => (m || '').replace(/\s*\([ぁ-ゖァ-ヺー]+\)/g, '');
export const face = (w) => (kanjiFront(w) ? w.w : hira(w.r));

// 장음·촉음·탁음·작은 글자만 다른, 헷갈리는 읽기
const DAK = 'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼ';
const HP = 'はぱひぴふぷへぺほぽ';
const SWAP = new Map();
for (const s of [DAK, HP]) for (let i = 0; i < s.length; i += 2) { SWAP.set(s[i], s[i + 1]); if (!SWAP.has(s[i + 1])) SWAP.set(s[i + 1], s[i]); }
const ROW = { a: 'あかがさざただなはばぱまやらわ', i: 'いきぎしじちぢにひびぴみり', u: 'うくぐすずつづぬふぶぷむゆる', e: 'えけげせぜてでねへべぺめれ', o: 'おこごそぞとどのほぼぽもよろを' };
const vowel = (ch) => Object.keys(ROW).find((v) => ROW[v].includes(ch));
const SMALL = { ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', や: 'ゃ', ゆ: 'ゅ', よ: 'ょ' };
const STOPPABLE = 'かきくけこさしすせそたちつてとぱぴぷぺぽ';
export function confusables(s) {
  const out = new Set(), c = [...s];
  const put = (arr) => out.add(arr.join(''));
  c.forEach((ch, i) => {
    if (SWAP.has(ch)) put([...c.slice(0, i), SWAP.get(ch), ...c.slice(i + 1)]);
    if (i > 0 && SMALL[ch] && ROW.i.includes(c[i - 1])) put([...c.slice(0, i), SMALL[ch], ...c.slice(i + 1)]);
    if (ch === 'っ') put([...c.slice(0, i), ...c.slice(i + 1)]);
    if (i > 0 && STOPPABLE.includes(ch) && !'っんー'.includes(c[i - 1])) put([...c.slice(0, i), 'っ', ...c.slice(i)]);
    const v = i > 0 && vowel(c[i - 1]);
    if ((ch === 'う' && (v === 'o' || v === 'u')) || (ch === 'い' && v === 'e') || ch === 'ー') put([...c.slice(0, i), ...c.slice(i + 1)]);
  });
  // 장음 늘이기: 오단 뒤에 う, 에단 뒤에 い
  c.forEach((ch, i) => {
    const next = c[i + 1], v = vowel(ch);
    if (next === 'ん' || next === 'っ') return;
    if (v === 'o' && next !== 'う' && next !== 'お') put([...c.slice(0, i + 1), 'う', ...c.slice(i + 1)]);
    if (v === 'e' && next !== 'い' && next !== 'え') put([...c.slice(0, i + 1), 'い', ...c.slice(i + 1)]);
  });
  out.delete(s);
  return [...out].filter((x) => !/^[っーゃゅょん]/.test(x));
}

// 이야기 문장 속 단어의 꼴: 활용 표시(ます형 등), 사전형, 그 밖에는 끝 글자(て·た·く 등)로 나눈다.
// 문맥 빈칸의 보기는 정답과 같은 품사·같은 꼴만 써서 꼴만 보고 고를 수 없게 한다
const END = { で: 'て', だ: 'た' };
export function shape(t, w) {
  if (t.form) return `${w.pos}:${t.form}`;
  if (t.jp === w.w) return `${w.pos}:사전형`;
  const k = [...(t.kana || t.jp)].pop();
  return `${w.pos}:${END[k] || k}`;
}
let pool, poolOf, idx, idxOf;
// 단어 배열에서 한 번만 만드는 찾아보기 표: id → 단어, '표기|읽기' 모음
function index(all) {
  if (idxOf !== all) { idx = { byId: new Map(all.map((x) => [x.id, x])), pair: new Set(all.map((x) => `${x.w}|${x.r}`)) }; idxOf = all; }
  return idx;
}
function tokenPool(lines, byId) {
  if (poolOf === lines) return pool;
  const seen = new Set();
  pool = [];
  for (const l of lines) for (const t of l.tokens) {
    const w = t.id && byId.get(t.id);
    if (!w || w.group || seen.has(t.jp)) continue;
    seen.add(t.jp);
    pool.push({ t, w, shape: shape(t, w) });
  }
  poolOf = lines;
  return pool;
}

// card: 테스트 카드, all: 모든 단어 배열, lines: 이야기 문장 배열(문맥 빈칸 보기용)
// 돌려주는 것: { kind, w, ask, prompt, choices: [{ text, sub, ok }] }
export function makeQuestion(card, all, today, lines = []) {
  const { byId, pair } = index(all);
  const w = byId.get(card.wid) ?? null;
  if (!w) return null;
  const r = rng(hash(`${card.id}|${today}|${card.reps}`));
  const live = all.filter((x) => !x.group && x.id !== w.id);
  // 오답 후보: 같은 품사·같은 레벨 → 같은 품사 → 아무 단어 순으로 찾는다
  const tiers = (test) => [live.filter((y) => y.pos === w.pos && y.level === w.level && test(y)), live.filter((y) => y.pos === w.pos && test(y)), live.filter(test)];
  let kind = card.type, choices, ask, prompt;

  const ansTok = w.ex?.tokens?.find((t) => t.id === w.id);
  if (card.step >= 2 && kind === 'mean' && ansTok) {
    // 문맥 빈칸: 그 단어가 나온 이야기 문장의 빈칸에 들어갈 말. 보기는 다른 단어의 같은 꼴
    const sh = shape(ansTok, w);
    // 한자를 나눠 가진 단어(見る·見せる)는 뜻이 가까워 문장에 둘 다 맞을 수 있으므로 오답으로 쓰지 않는다
    const kan = new Set(w.w.match(/[一-鿿々]/g));
    const ok = (o) => o.w.id !== w.id && o.w.w !== w.w && o.shape === sh && o.w.m && !clash(w.m, o.w.m) && ![...o.w.w].some((c) => kan.has(c));
    const cands = tokenPool(lines, byId).filter(ok);
    const used = new Set([ansTok.jp]);
    const ds = pick([cands.filter((o) => o.w.level === w.level), cands], 3, r, (o) => o.t.jp, used);
    if (ds.length === 3) {
      const sub = (t) => (t.kana && t.kana !== t.jp ? hira(t.kana) : '');
      choices = [{ text: ansTok.jp, sub: sub(ansTok), ok: true }, ...ds.map((o) => ({ text: o.t.jp, sub: sub(o.t), ok: false }))];
      return { kind: 'blank', w, ask: '（　）에 들어갈 말은?', prompt: { sentence: 'blank' }, choices: shuffle(choices, r) };
    }
  }
  if (card.step >= 2 && kind === 'read' && ansTok && r() < 0.5) {
    // 표기: 문장 속 밑줄 친 히라가나를 한자로. 오답은 같은 소리의 다른 한자 → 한자를 나눠 가진 단어 → 글자 수가 같은 단어
    const KAN = /[一-鿿々]/;
    const chars = new Set(w.w.match(/[一-鿿々]/g));
    const n = [...w.w].length;
    const good = (y) => KAN.test(y.w) && y.w !== w.w && !pair.has(`${y.w}|${w.r}`);
    const used = new Set([w.w]);
    // 送り仮名(강い의 い)가 같은 것을 먼저 써서 끝 글자만 보고 고를 수 없게 한다
    const tail = (y) => y.w.replace(/^.*[一-鿿々]/, '');
    const same = (y) => good(y) && [...y.w].length === n && tail(y) === tail(w);
    const share = (y) => [...y.w].some((c) => chars.has(c));
    const ds = pick([live.filter((y) => good(y) && y.r === w.r), live.filter((y) => same(y) && share(y)), live.filter((y) => same(y) && y.pos === w.pos),
      live.filter(same), live.filter((y) => good(y) && [...y.w].length === n && share(y)), live.filter((y) => good(y) && [...y.w].length === n)], 3, r, (y) => y.w, used);
    if (ds.length === 3) {
      choices = [{ text: w.w, ok: true }, ...ds.map((y) => ({ text: y.w, sub: hira(y.r), ok: false }))];
      return { kind: 'write', w, ask: '밑줄 친 말을 한자로 쓰면?', prompt: { sentence: 'kana' }, choices: shuffle(choices, r) };
    }
  }
  if (kind === 'mean') {
    // 같은 표기(後 あと·ご·のち)나 같은 소리(가나로 보이는 단어)는 정답이 둘이 되므로 뺀다
    const shown = face(w);
    const used = new Set(parts(w.m));
    const ds = pick(tiers((y) => y.m && face(y) !== shown && !clash(w.m, y.m)), 3, r, (y) => parts(y.m)[0], used);
    choices = [{ text: plain(w.m), ok: true }, ...ds.map((y) => ({ text: plain(y.m), ok: false }))];
    ask = '뜻은?'; prompt = { text: shown };
  } else if (kind === 'read') {
    const ans = hira(w.r);
    // 같은 한자 표기의 다른 읽기(日本 にほん·にっぽん)는 오답으로 쓰지 않는다
    const banned = new Set(all.filter((y) => y.w === w.w).map((y) => hira(y.r)));
    const used = new Set(banned);
    const conf = shuffle(confusables(ans), r).filter((x) => !used.has(x)).slice(0, 2);
    conf.forEach((x) => used.add(x));
    const len = [...ans].length;
    const real = pick(tiers((y) => Math.abs([...hira(y.r)].length - len) <= 1 && /^[ぁ-ゖー]+$/.test(hira(y.r))), 3 - conf.length, r, (y) => hira(y.r), used).map((y) => hira(y.r));
    choices = [{ text: ans, ok: true }, ...[...conf, ...real].map((x) => ({ text: x, ok: false }))];
    ask = '읽는 법은?'; prompt = { text: w.w };
  } else {
    const ans = hira(w.r), len = [...ans].length;
    const used = new Set([ans]);
    const close = (y) => Math.abs([...hira(y.r)].length - len) <= 1;
    const ds = pick([live.filter((y) => hira(y.r)[0] === ans[0] && close(y)), live.filter(close), live], 3, r, (y) => hira(y.r), used);
    const sub = (x) => (kanjiFront(x) ? x.w : '');
    choices = [{ text: ans, sub: sub(w), ok: true }, ...ds.map((y) => ({ text: hira(y.r), sub: sub(y), ok: false }))];
    ask = '들리는 단어는?'; prompt = { audio: true };
  }
  return { kind, w, ask, prompt, choices: shuffle(choices, r) };
}

// 독해 문제(이야기 한 화를 읽고 답하기): 보기 4개를 섞는다. 정답은 원본의 첫 보기
export function readingChoices(qz, seed = '') {
  return shuffle(qz.a.map((text, i) => ({ text, ok: i === 0 })), rng(hash(qz.id + seed)));
}
