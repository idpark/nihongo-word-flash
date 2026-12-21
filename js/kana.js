// 가나 → 로마자(헵번식), 박 나누기, 악센트 표시
export const hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const ROWS = {
  '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど',
  n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ',
};
const R = { や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', ゔ: 'vu' };
for (const [c, row] of Object.entries(ROWS)) [...row].forEach((k, i) => { R[k] = c + 'aiueo'[i]; });
Object.assign(R, { し: 'shi', じ: 'ji', ち: 'chi', ぢ: 'ji', つ: 'tsu', づ: 'zu', ふ: 'fu' });
for (const k of 'きぎにひびぴみり') for (const [s, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o'], ['ぇ', 'e']]) R[k + s] = R[k][0] + 'y' + v;
for (const k of 'しじちぢ') for (const [s, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o'], ['ぇ', 'e']]) R[k + s] = R[k].slice(0, -1) + v;
Object.assign(R, {
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', ふゅ: 'fyu', てぃ: 'ti', でぃ: 'di', でゅ: 'dyu', てゅ: 'tyu', とぅ: 'tu', どぅ: 'du',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', つぁ: 'tsa', つぇ: 'tse', つぉ: 'tso', くぁ: 'kwa', くぉ: 'kwo', いぇ: 'ye',
});
const SOUND_WA = { こんにちは: 'こんにちわ', では: 'でわ', それでは: 'それでわ', または: 'またわ' };

const vowel = (m) => (R[m] || '').slice(-1);

// 'きょう' → [{k:'きょ'}, {k:'う', sp:'long'}]   sp: n(ん) | stop(っ) | long(장음)
export function morae(kana, pos) {
  const units = kana.match(/.[ゃゅょぁぃぅぇぉャュョァィゥェォ]*/g) || [];
  return units.map((k, i) => {
    const h = hira(k), prev = i ? vowel(hira(units[i - 1])) : '';
    let sp = null;
    if (h === 'ん') sp = 'n';
    else if (h === 'っ') sp = 'stop';
    else if (h === 'ー') sp = 'long';
    else if (prev && i) {
      const last = i === units.length - 1;
      const ending = last && ((h === 'う' && pos === 'v') || (h === 'い' && pos === 'adj-i')); // 思う, 大きい 의 끝은 장음이 아니다
      const long = (h === 'う' && (prev === 'o' || prev === 'u')) || (h === 'い' && (prev === 'e' || prev === 'i'))
        || (h === 'お' && prev === 'o') || (h === 'あ' && prev === 'a') || (h === 'え' && prev === 'e');
      if (long && !ending) sp = 'long';
    }
    return sp ? { k, sp } : { k };
  });
}

export function moraRomaji(k) {
  const h = hira(k);
  if (h === 'っ') return '(멈춤)';
  if (h === 'ー') return '(길게)';
  return R[h] || h;
}

const MACRON = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
export function romaji(kana, pos) {
  const ms = morae(SOUND_WA[kana] || kana, pos);
  let out = '';
  ms.forEach((m, i) => {
    const h = hira(m.k), next = ms[i + 1] && hira(ms[i + 1].k);
    if (h === 'っ') {
      const r = next ? R[next] || '' : '';
      out += r.startsWith('ch') ? 't' : r[0] || '';
    } else if (h === 'ん') out += next && /^[aiueoy]/.test(R[next] || '') ? "n'" : 'n';
    else if (h === 'ー' || (m.sp === 'long' && h !== 'い')) out = out.replace(/[aiueo]$/, (v) => MACRON[v]);
    else out += R[h] || h;
  });
  return out;
}

// 예문을 음성에 넘길 글. 브라우저의 일본어 음성(macOS Kyoko)이 한자를 건너뛰고 읽는 일이 있어
// 전부 가나로 바꾸고, 조사 は·へ는 소리 나는 대로 わ·え로 적는다. 어절 사이는 띄운다
export function speechText(tokens) {
  return tokens.map((t, i) => {
    const s = t.pos === 'particle' && t.jp === 'は' ? 'わ' : t.pos === 'particle' && t.jp === 'へ' ? 'え' : t.kana || t.jp;
    const joined = i === 0 || t.pos === 'particle' || t.pos === 'copula' || /^[、。]$/.test(t.jp) || /^[、。]$/.test(tokens[i - 1].jp);
    return joined ? s : ' ' + s;
  }).join('');
}

export const accentType = (acc, n) =>
  acc === 0 ? ['평판형', '平板'] : acc === 1 ? ['두고형', '頭高'] : acc === n ? ['미고형', '尾高'] : ['중고형', '中高'];

// 박마다 높으면 true. 마지막 값은 뒤에 붙는 조사(が)
export function pitch(acc, n) {
  const hi = (i) => (acc === 0 ? i > 0 : acc === 1 ? i === 0 : i > 0 && i < acc);
  return Array.from({ length: n + 1 }, (_, i) => hi(i));
}

// NHK 2016 방식: 내려가는 자리에 ＼, 내려가지 않으면 끝에 ￣
export function accentText(kana, acc) {
  const u = morae(kana).map((m) => m.k);
  if (acc === 0) return u.join('') + '￣';
  return u.slice(0, acc).join('') + '＼' + u.slice(acc).join('');
}
