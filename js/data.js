// 단어 데이터와 화면 공용 조각
import { hira } from './kana.js';

export const words = new Map();
export const total = { 5: 0, 4: 0, 3: 0 };

export async function loadWords() {
  const lists = await Promise.all([5, 4, 3].map(async (l) => {
    const r = await fetch(`data/n${l}.json`);
    if (!r.ok) throw new Error(`N${l} 단어를 불러오지 못했습니다 (${r.status})`);
    return r.json();
  }));
  for (const w of lists.flat()) { words.set(w.id, w); if (!w.group) total[w.level]++; }
  // 미나와 켄 이야기. 없어도 단어장은 동작한다
  try {
    const r = await fetch('data/stories.json');
    if (r.ok) stories.push(...await r.json());
  } catch { /* 이야기 없이 */ }
  for (const ep of stories) {
    for (const l of ep.lines) lines.set(l.id, { ...l, ep: ep.no });
    for (const id of ep.words) epOf.set(id, ep.no);
  }
}

// 미나와 켄 이야기: 화 목록, 문장 id → 문장, 단어 id → 그 단어를 배우는 화
export const stories = [];
export const lines = new Map();
export const epOf = new Map();

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const POS = { n: '명사', v: '동사', 'adj-i': 'い형용사', 'adj-na': 'な형용사', adv: '부사', pron: '대명사', int: '감탄사', adn: '연체사', suf: '접미사' };

export function emojiSrc(e) {
  const c = [...e].map((x) => x.codePointAt(0).toString(16));
  return `emoji/${(c.includes('200d') ? c : c.filter((x) => x !== 'fe0f')).join('-')}.svg`;
}

// 한자로 쓰는 단어는 앞면에 한자만 보여 준다. 한자가 있어도 평소 히라가나로 쓰는 단어(uk)는 히라가나 단어처럼 다룬다
export const kanjiFront = (w) => /[一-鿿々]/.test(w.w) && !w.uk;

// 히라가나 중심이면 가나를 크게, 한자 중심이면 표기를 크게
export function faces(w, mode) {
  const kana = hira(w.r);
  if (w.uk) return { big: kana, small: '', bigKana: true }; // 평소 히라가나로 쓰는 단어
  if (mode === 'kanji') return { big: w.w, small: w.w === kana ? '' : kana, bigKana: w.w === w.r };
  return { big: kana, small: w.w === kana ? '' : w.w, bigKana: true };
}

let byKanji;
export function sameKanji(w) {
  if (!byKanji) {
    byKanji = new Map();
    for (const x of words.values()) if (x.ex) for (const k of new Set(x.w.match(/[一-鿿]/g))) (byKanji.get(k) ?? byKanji.set(k, []).get(k)).push(x.id);
  }
  return [...new Set((w.w.match(/[一-鿿]/g) || []).flatMap((k) => byKanji.get(k) || []))].filter((id) => id !== w.id);
}
export const sameScene = (w) => (w.tags?.length ? [...words.values()].filter((x) => x.id !== w.id && x.tags?.some((t) => w.tags.includes(t))).map((x) => x.id) : []);
