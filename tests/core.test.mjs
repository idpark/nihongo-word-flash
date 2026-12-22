import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../js/srs.js';
import * as K from '../js/kana.js';
import { checkBackup } from '../js/db.js';

const words = [5, 4, 3].flatMap((l) => JSON.parse(readFileSync(new URL(`../data/n${l}.json`, import.meta.url))));
const T = '2026-12-22';

test('새벽 4시 전은 전날', () => {
  assert.equal(S.dayKey(new Date(2026, 11, 22, 3, 59).getTime()), '2026-12-21');
  assert.equal(S.dayKey(new Date(2026, 11, 22, 4, 0).getTime()), '2026-12-22');
  assert.equal(S.addDays('2026-12-31', 1), '2027-01-01');
});
test('첫 채점: 다시=오늘, 어려움·알맞음=내일, 쉬움=3일 뒤', () => {
  const c = S.newCard('w', 'A', T);
  const due = (g) => S.diffDays(S.grade(c, g, T).due, T);
  assert.deepEqual(['again', 'hard', 'good', 'easy'].map(due), [0, 1, 1, 3]);
  assert.equal(S.grade(S.grade(c, 'again', T), 'good', T).ivl, 1);
});
test('간격은 어려움 < 알맞음 < 쉬움, 상한 365', () => {
  for (const ivl of [1, 3, 10, 40]) {
    const c = { ...S.newCard('w', 'A', T), ivl, reps: 3 };
    const [h, g, e] = ['hard', 'good', 'easy'].map((x) => S.grade(c, x, T).ivl);
    assert.ok(ivl < h && h < g && g < e, `${ivl}: ${h} ${g} ${e}`);
  }
  assert.equal(S.grade({ ...S.newCard('w', 'A', T), ivl: 300 }, 'easy', T).ivl, 365);
});
test('틀리면 간격이 줄고, 같은 날 두 번 틀려도 한 번만 벌점', () => {
  const c = { ...S.newCard('w', 'A', T), ivl: 20, reps: 5 };
  const a = S.grade(c, 'again', T), b = S.grade(a, 'again', T);
  assert.equal(a.ivl, 6); assert.equal(b.ivl, 6); assert.equal(b.lapses, 1); assert.equal(a.due, T);
  assert.equal(S.grade(b, 'good', T).due, S.addDays(T, 6));
});
test('완성된 날까지 신규: 하루 15개, 레벨 비율 유지, 중복 없음', () => {
  const started = new Set(), lv = { 5: 0, 4: 0, 3: 0 }, days = words.filter((w) => w.ex).length / 15;
  assert.ok(Number.isInteger(days) && days >= 10, `완성 단어 ${days * 15}`);
  for (let d = 0; d < 9; d++) {
    const day = S.pickNew(words, started, 15);
    assert.equal(day.length, 15);
    day.forEach((w) => { assert.ok(!started.has(w.id) && w.ex); started.add(w.id); lv[w.level]++; });
  }
  assert.ok(Math.abs(lv[5] / 135 - 0.19) < 0.02 && Math.abs(lv[4] / 135 - 0.19) < 0.02, JSON.stringify(lv));
  for (let d = 9; d < days - 1; d++) S.pickNew(words, started, 15).forEach((w) => { assert.ok(!started.has(w.id) && w.ex); started.add(w.id); });
  assert.ok(S.pickNew(words, started, 99).length <= 15);
});
test('같은 단어 카드는 하루에 한 장', () => {
  const a = { ...S.newCard('w', 'A', '2026-12-21', T), reps: 1, ivl: 1 }, b = S.newCard('w', 'B', '2026-12-21', T);
  const q = S.dueCards([a, b], T);
  assert.equal(q.length, 1); assert.equal(q[0].type, 'B');
  assert.equal(S.dueCards([a, S.grade(b, 'good', T)], T).length, 0);
  assert.equal(S.dueCards([a, S.grade(b, 'again', T)], T)[0].type, 'B');
  assert.equal(S.dueCards([a, S.grade(b, 'good', T)], S.addDays(T, 1)).length, 1);
});
test('신규 한도: 오늘 시작한 만큼 빼고, 아는 단어는 빼지 않고, 밀리면 3개', () => {
  const cards = [S.newCard('a', 'A', T), S.newCard('b', 'A', T), { ...S.newCard('c', 'A', T), known: true }];
  assert.equal(S.newQuota({ limit: 15, cards, today: T }), 13);
  assert.equal(S.newQuota({ limit: 15, throttled: true, cards, today: T }), 1);
});
test('연속 학습일', () => {
  assert.equal(S.streak(['2026-12-19', '2026-12-20', '2026-12-21'], T), 3);
  assert.equal(S.streak(['2026-12-19', '2026-12-20'], T), 0);
});
test('로마자', () => {
  for (const [k, pos, r] of [['ひと', 'n', 'hito'], ['ありがとう', 'int', 'arigatō'], ['きって', 'n', 'kitte'], ['おもう', 'v', 'omou'], ['とうきょう', 'n', 'tōkyō'],
    ['せんせい', 'n', 'sensei'], ['おおきい', 'adj-i', 'ōkii'], ['いい', 'adj-i', 'ii'], ['ゲーム', 'n', 'gēmu'], ['マッチ', 'n', 'matchi'], ['しんじる', 'v', 'shinjiru'],
    ['きんえん', 'n', "kin'en"], ['じょうほう', 'n', 'jōhō'], ['こんにちは', 'int', 'konnichiwa'], ['パーティー', 'n', 'pātī'], ['くうき', 'n', 'kūki'], ['ちゃんと', 'adv', 'chanto']]) assert.equal(K.romaji(k, pos), r);
  for (const w of words) assert.match(K.romaji(w.r.replaceAll('～', ''), w.pos), /^[a-zāīūēō']+$/, w.id + w.r);
});
test('음성에 넘기는 예문에는 한자가 없고 조사 は는 わ', () => {
  const ex = (id) => K.speechText(words.find((w) => w.id === id).ex.tokens);
  assert.equal(ex('n3-1081'), 'かんこくから きた ミナと いう ものです。');
  assert.equal(ex('n4-0082'), 'あの みせに はいりましょう。はりと いとが ひつようです。');
  assert.equal(ex('n3-0955'), 'こんにちは、ケン さん。');
  for (const w of words) {
    if (w.ex) assert.doesNotMatch(K.speechText(w.ex.tokens), /[一-鿿々]/, w.id);
    assert.doesNotMatch(w.r, /[一-鿿々]/, w.id);
  }
});
test('예문에서 누를 수 있는 단어에는 모두 한국어 뜻이 있다', () => {
  const by = new Map(words.map((w) => [w.id, w]));
  const none = words.filter((w) => w.ex).flatMap((w) => w.ex.tokens).filter((t) => t.id && !by.get(t.id).m);
  assert.deepEqual(none.map((t) => t.jp), []);
});
test('날짜별 단어: 그날 처음 배운 것과 복습한 것을 나눈다', () => {
  const A = (id, day, x = {}) => ({ ...S.newCard(id, 'A', day), ...x });
  const cards = [A('a', T), A('b', T), A('k', T, { known: true }), A('old', '2026-12-20'), S.newCard('a', 'B', T)];
  const r = S.dayWords(cards, ['b', 'old', 'a', 'b', 'k'].map((wid) => ({ wid })), T);
  assert.deepEqual(r, { fresh: ['b', 'a'], reviewed: ['old'], skipped: ['k'] });
});
test('박과 특수 박', () => {
  assert.deepEqual(K.morae('かんじ').map((m) => m.k), ['か', 'ん', 'じ']);
  assert.equal(K.morae('きょう').length, 2);
  assert.deepEqual(K.morae('おもう', 'v').map((m) => !!m.sp), [false, false, false]);
  assert.deepEqual(K.morae('ビール').map((m) => m.sp || ''), ['', 'long', '']);
});
test('악센트 표기와 높낮이', () => {
  assert.equal(K.accentText('みる', 1), 'み＼る');
  assert.equal(K.accentText('おもう', 2), 'おも＼う');
  assert.equal(K.accentText('ひと', 0), 'ひと￣');
  assert.deepEqual(K.pitch(0, 2), [false, true, true]);
  assert.deepEqual(K.pitch(1, 2), [true, false, false]);
  assert.deepEqual(K.pitch(2, 2), [false, true, false]);
  assert.equal(K.accentType(2, 2)[0], '미고형');
});
test('백업 검사: 정상은 통과, 망가진 파일은 거부', () => {
  const ok = { app: 'nihongo-word-flash', version: 1, data: { cards: [S.newCard('n5-0001', 'A', T)], reviews: [{ day: T }], userCards: [], meta: [] } };
  const is = (id) => words.some((w) => w.id === id);
  assert.ok(checkBackup(ok, is));
  for (const bad of [null, {}, { ...ok, app: 'x' }, { ...ok, data: { ...ok.data, cards: [{ wid: 'zz' }] } }, { ...ok, data: { ...ok.data, reviews: null } }]) assert.throws(() => checkBackup(bad, is));
});

test('미나와 켄 이야기: 한 화에 그 화의 15단어가 모두 나오고, 카드 예문은 그 화 문장이며, 문형이 2개 이상이다', () => {
  const stories = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url)));
  const order = JSON.parse(readFileSync(new URL('../data/order.json', import.meta.url)));
  const by = new Map(words.map((w) => [w.id, w]));
  stories.forEach((ep, i) => {
    assert.deepEqual(ep.words, order.slice(i * 15, i * 15 + 15));
    const ids = new Set(ep.lines.flatMap((l) => l.tokens.map((t) => t.id)));
    for (const id of ep.words) {
      assert.ok(ids.has(id), `${ep.no}화에 ${id} 없음`);
      const ex = by.get(id).ex;
      assert.equal(ex.ref?.slice(0, 3), `s${String(ep.no).padStart(2, '0')}`, id);
      assert.ok(ep.lines.find((l) => l.id === ex.ref).tokens.some((t) => t.id === id), id);
    }
    for (const t of ep.lines.flatMap((l) => l.tokens)) if (t.id) assert.ok(by.get(t.id).m, `${ep.no}화 ${t.jp} 뜻 없음`);
    assert.ok(ep.grammar.length >= 2, `${ep.no}화 문형`);
    for (const g of ep.grammar) for (const at of g.at) {
      assert.ok(ep.lines.find((l) => l.id === at.line).tokens.map((t) => t.jp).join('').includes(at.text), `${ep.no}화 ${g.p}`);
    }
  });
});
test('학습 진척: 시작·익힘·정답률·예보·자주 틀리는 단어', async () => {
  const { learningStats } = await import('../js/stats.js');
  const T = '2026-12-23', ws = words.filter((w) => w.ex).slice(0, 3);
  const [a, b, c] = ws.map((w) => w.id);
  const cards = [
    { ...S.newCard(a, 'A', '2026-12-01'), ivl: 10, due: '2026-12-25', reps: 3 },
    { ...S.newCard(a, 'B', '2026-12-02'), ivl: 8, due: '2026-12-24', reps: 2 },
    { ...S.newCard(b, 'A', '2026-12-20'), ivl: 1, due: '2026-12-21', reps: 1 },
    { ...S.newCard(c, 'A', T), known: true, ivl: 120, due: '2027-04-22' },
  ];
  const reviews = [
    { day: '2026-12-22', cid: `${b}:A`, wid: b, g: 'again', knew: [] },
    { day: '2026-12-21', cid: `${b}:A`, wid: b, g: 'again', knew: [] },
    { day: T, cid: `${a}:A`, wid: a, g: 'good', knew: ['sound', 'kana'] },
    { day: T, cid: `${b}:A`, wid: b, g: 'hard', knew: ['sound'] },
    { day: '2026-12-01', cid: `${a}:A`, wid: a, g: 'good', knew: ['sound'] },
    { day: T, cid: `${c}:A`, wid: c, g: 'known' },
  ];
  const s = learningStats({ cards, reviews, words, today: T, perDay: 15, itemsOf: () => ['kana', 'sound'] });
  assert.equal(s.started, 2);           // 건너뛴 단어(known)는 빼고
  assert.equal(s.learned, 1);           // 모든 카드 간격 7일 이상
  assert.equal(s.week, 4);
  assert.equal(s.acc7, 0.5);
  assert.deepEqual(s.verdict, { good: 2, hard: 1, again: 2 }); // 30일 안
  assert.deepEqual(s.items.sound, { shown: 5, knew: 3 });
  assert.equal(s.forecast[0].n, 1);     // 밀린 b는 오늘
  assert.equal(s.forecast[1].n, 1);     // a는 가장 이른 카드(B) 날짜
  assert.equal(s.weak[0].wid, b); assert.equal(s.weak[0].n, 2);
  assert.equal(s.perDayCount[T], 2);
  assert.equal(s.finish, S.addDays(T, Math.ceil((s.total - 2) / 15)));
});
