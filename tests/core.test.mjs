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
test('단계 사다리: 맞히면 한 단계씩, 틀리면 1단계, 느리면 그대로', () => {
  let c = S.newTests({ id: 'w' }, T, true).find((x) => x.type === 'mean');
  assert.equal(c.step, 0); assert.equal(c.due, T);
  c = S.answer(c, true, T); assert.equal(c.step, 1); assert.equal(c.due, T);       // 공부 끝날 때 다시
  c = S.answer(c, true, T); assert.equal(c.step, 2); assert.equal(c.due, S.addDays(T, 1));
  const gaps = [];
  for (let i = 0; i < 6; i++) { c = S.answer(c, true, c.due); gaps.push(S.diffDays(c.due, c.last)); }
  assert.deepEqual(gaps, [3, 7, 14, 30, 60, 60]);
  const slow = S.answer({ ...c, step: 3 }, true, T, { ms: 15000 }); assert.equal(slow.step, 3); assert.equal(slow.due, S.addDays(T, 3));
  const fast0 = S.answer({ ...c, step: 0 }, true, T, { ms: 15000 }); assert.equal(fast0.step, 1); // 오늘 배운 단어는 느려도 오른다
  const miss = S.answer({ ...c, step: 5 }, false, T); assert.equal(miss.step, 1); assert.equal(miss.due, T); assert.equal(miss.lapses, c.lapses + 1);
});
test('새 단어 카드: 한자 단어는 뜻·읽기·듣기, 가나 단어는 읽기 없음, 듣기는 내일부터', () => {
  assert.deepEqual(S.newTests({ id: 'w' }, T, true).map((c) => [c.type, c.step, c.due]), [['mean', 0, T], ['read', 0, T], ['listen', 2, S.addDays(T, 1)]]);
  assert.deepEqual(S.newTests({ id: 'w' }, T, false).map((c) => c.type), ['mean', 'listen']);
});
test('예전 카드 옮기기: 복습 간격으로 단계, 밀린 것은 오늘, 듣기는 내일', () => {
  const A = { id: 'a:A', wid: 'a', type: 'A', start: '2026-12-10', due: '2026-12-20', last: '2026-12-13', ivl: 7, reps: 3, lapses: 0, relearn: false };
  const B = { ...A, id: 'a:B', type: 'B', ivl: 1 };
  const K = { ...A, id: 'k:A', wid: 'k', ivl: 0, relearn: true, due: T };
  const out = S.fromOld([A, B, K], (wid) => wid === 'a', T);
  assert.deepEqual(out.map((c) => [c.id, c.step, c.due]), [['a:mean', 4, T], ['a:read', 4, T], ['a:listen', 2, S.addDays(T, 1)], ['k:mean', 1, T], ['k:listen', 2, S.addDays(T, 1)]]);
  assert.deepEqual([1, 2, 3, 7, 14, 30, 60, 200].map(S.stepOfIvl), [2, 2, 3, 4, 5, 6, 7, 7]);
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
test('신규 한도: 오늘 시작한 단어 수만큼 뺀다', () => {
  const cards = [...S.newTests({ id: 'a' }, T, true), ...S.newTests({ id: 'b' }, T, false), ...S.newTests({ id: 'old' }, '2026-12-20', true)];
  assert.equal(S.newQuota({ limit: 15, cards, today: T }), 13);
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
  const cards = [...S.newTests({ id: 'a' }, T, true), ...S.newTests({ id: 'b' }, T, false), ...S.newTests({ id: 'old' }, '2026-12-20', true)];
  const r = S.dayWords(cards, ['b', 'old', 'a', 'b'].map((wid) => ({ wid })), T);
  assert.deepEqual(r, { fresh: ['b', 'a'], reviewed: ['old'] });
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
  const ok = { app: 'nihongo-word-flash', version: 1, data: { cards: [...S.newTests({ id: 'n5-0001' }, T, true), { id: 'n5-0002:A', wid: 'n5-0002', type: 'A', start: T, due: T, last: null, ivl: 0, ease: 2.5, reps: 0, lapses: 0 }], reviews: [{ day: T }], userCards: [], meta: [] } };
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
  const T = '2026-12-23', ws = words.filter((w) => w.ex).slice(0, 2);
  const [a, b] = ws.map((w) => w.id);
  const at = (wid, type, step, due) => ({ ...S.newTests({ id: wid }, '2026-12-01', true).find((c) => c.type === type), step, due });
  const cards = [at(a, 'mean', 4, '2026-12-25'), at(a, 'read', 5, '2026-12-24'), at(a, 'listen', 1, T), at(b, 'mean', 4, '2026-12-21'), at(b, 'read', 2, '2026-12-24'), at(b, 'listen', 2, '2027-01-30')];
  const reviews = [
    { day: '2026-12-22', cid: `${b}:read`, wid: b, q: 'read', ok: false },
    { day: '2026-12-21', cid: `${b}:A`, wid: b, g: 'again' },          // 예전 스스로 채점 기록
    { day: T, cid: `${a}:mean`, wid: a, q: 'mean', kind: 'blank', ok: true },
    { day: T, cid: `${b}:mean`, wid: b, q: 'mean', ok: true },
    { day: T, cid: `${a}:see`, wid: a, q: 'see' },                     // 보기는 채점이 아님
    { day: '2026-12-01', cid: `${a}:A`, wid: a, g: 'good' },
  ];
  const s = learningStats({ cards, reviews, words, today: T, perDay: 15 });
  assert.equal(s.started, 2);
  assert.equal(s.learned, 1);           // a만 뜻·읽기 4단계 이상 (듣기는 세지 않음)
  assert.equal(s.week, 4);
  assert.equal(s.acc7, 0.5);
  assert.deepEqual(s.tally, { ok: 3, miss: 2 });
  assert.deepEqual(s.tests, { read: { shown: 1, ok: 0 }, blank: { shown: 1, ok: 1 }, mean: { shown: 1, ok: 1 } });
  assert.equal(s.forecast[0].n, 2);     // a 듣기(오늘), b 뜻(밀림)
  assert.equal(s.forecast[1].n, 2);
  assert.equal(s.weak[0].wid, b); assert.equal(s.weak[0].n, 2);
  assert.equal(s.perDayCount[T], 2);
  assert.equal(s.finish, S.addDays(T, Math.ceil((s.total - 2) / 15)));
});

test('문제 만들기: 보기 4개, 정답 하나, 같은 보기 없음, 헷갈리는 정답 빼기', async () => {
  const Q = await import('../js/quiz.js');
  const lines = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url))).flatMap((e) => e.lines);
  const kinds = {};
  const live = words.filter((w) => w.ex);
  const by = new Map(words.map((w) => [w.id, w]));
  for (const w of live) for (const type of ['mean', 'read', 'listen']) for (const step of [0, 3]) {
    if (type === 'read' && !(/[一-鿿々]/.test(w.w) && !w.uk)) continue;
    const q = Q.makeQuestion({ id: `${w.id}:${type}`, wid: w.id, type, step, reps: step }, words, T, lines);
    kinds[q.kind] = (kinds[q.kind] || 0) + 1;
    if (step < 2) assert.ok(['mean', 'read', 'listen'].includes(q.kind), `${w.id}: 새 단어 당일은 한글 뜻·읽기·듣기`);
    const label = `${w.id} ${type}/${q.kind}`;
    assert.equal(q.choices.length, 4, label);
    assert.equal(q.choices.filter((c) => c.ok).length, 1, label);
    assert.equal(new Set(q.choices.map((c) => c.text)).size, 4, label);
    if (q.kind === 'read') {
      const others = words.filter((y) => y.w === w.w).map((y) => K.hira(y.r));
      assert.ok(q.choices.filter((c) => !c.ok).every((c) => !others.includes(c.text)), `${label}: 같은 한자의 다른 읽기`);
    }
    if (q.kind === 'blank') {
      // 보기는 모두 정답과 같은 품사·같은 꼴 (ます형이면 ます형)
      const ans = w.ex.tokens.find((t) => t.id === w.id), want = Q.shape(ans, w);
      const tok = new Map(); // 같은 글자는 처음 나온 토큰 (보기 후보와 같은 규칙)
      for (const t of lines.flatMap((l) => l.tokens)) if (t.id && !tok.has(t.jp) && !by.get(t.id).group) tok.set(t.jp, t);
      for (const c of q.choices.filter((x) => !x.ok)) assert.equal(Q.shape(tok.get(c.text), by.get(tok.get(c.text).id)), want, `${label}: ${c.text}`);
      assert.equal(q.choices.find((x) => x.ok).text, ans.jp);
      assert.ok(!q.choices.some((c) => !c.ok && by.get(tok.get(c.text).id).w === w.w), `${label}: 같은 표기`);
      const kan = w.w.match(/[一-鿿々]/g) || [];
      assert.ok(!q.choices.some((c) => !c.ok && kan.some((k) => by.get(tok.get(c.text).id).w.includes(k))), `${label}: 한자를 나눠 가진 오답`);
    }
    if (q.kind === 'write') {
      // 같은 소리에 같은 표기를 쓰는 다른 단어는 오답이 될 수 없다
      assert.ok(q.choices.filter((c) => !c.ok).every((c) => !words.some((y) => y.w === c.text && y.r === w.r)), `${label}: 정답이 둘`);
    }
  }
  for (const k of ['mean', 'blank', 'read', 'write', 'listen']) assert.ok(kinds[k] > 50, `${k} ${kinds[k]}`);
  // 日本(にっぽん) 읽기 문제에 にほん은 오답으로 나오지 않는다. 後(ご) 뜻 문제에 같은 표기 後의 뜻은 없다
  for (let reps = 0; reps < 20; reps++) {
    const q = Q.makeQuestion({ id: 'n3-1686:read', wid: 'n3-1686', type: 'read', step: 1, reps }, words, T);
    assert.ok(!q.choices.some((c) => c.text === 'にほん'));
    const m = Q.makeQuestion({ id: 'n3-0872:mean', wid: 'n3-0872', type: 'mean', step: 1, reps }, words, T);
    assert.ok(!m.choices.some((c) => !c.ok && [by.get('n3-1724').m].includes(c.text)));
  }
  assert.ok(Q.confusables('がっこう').includes('がこう'));
  assert.ok(Q.confusables('かさ').includes('がさ'));
  assert.ok(Q.confusables('きょう').includes('きよう'));
});

test('문법 목록: 레벨 순서, 번호·형태가 겹치지 않음', () => {
  const G = JSON.parse(readFileSync(new URL('../data/grammar.json', import.meta.url)));
  assert.ok(G.length >= 300, `${G.length}개`);
  assert.deepEqual([...new Set(G.map((g) => g.level))], [5, 4, 3]);
  for (const k of ['id', 'p']) assert.equal(new Set(G.map((g) => g[k])).size, G.length, k);
  for (const g of G) {
    assert.match(g.id, new RegExp(`^g${g.level}-\\d{3}$`));
    assert.ok(g.m && g.note, g.id);
  }
  assert.deepEqual(G.map((g) => g.order), G.map((_, i) => i + 1));
});

test('시간 어림, 다음 목표, 이번 주', async () => {
  const D = await import('../js/today.js');
  assert.equal(D.secPerQuestion([]), D.DEFAULT_SEC);
  assert.equal(D.secPerQuestion(Array.from({ length: 11 }, (_, i) => ({ ok: true, ms: (i + 1) * 1000 }))), 6);
  assert.equal(D.secPerQuestion(Array.from({ length: 11 }, () => ({ ok: true, ms: 90000 }))), 20);
  assert.deepEqual(D.nextGoal(0, 3362), { goal: 50, left: 50 });
  assert.deepEqual(D.nextGoal(75, 3362), { goal: 100, left: 25 });
  assert.equal(D.nextGoal(3100, 3362).goal, 3362);
  assert.equal(D.nextGoal(3362, 3362).left, 0);
  // 2026-12-24는 목요일: 월요일 12-21부터
  const w = D.weekDots(['2026-12-21', '2026-12-23'], '2026-12-24');
  assert.deepEqual(w.map((d) => d.day[9] + (d.done ? '●' : d.today ? '◎' : '·')), ['1●', '2·', '3●', '4◎', '5·', '6·', '7·']);
});

test('지난 화 독해 문제: 다 배운 날부터 3일·14일 뒤, 틀리면 7일 뒤, 하루 1개', async () => {
  const R = await import('../js/reading.js');
  const ep = (no, words) => ({ no, words, quiz: [{ id: `r${no}-1`, when: 'day' }, { id: `r${no}-2`, when: 'later' }, { id: `r${no}-3`, when: 'later' }] });
  const stories = [ep(1, ['a', 'b']), ep(2, ['c', 'd'])];
  const cards = [{ wid: 'a', start: '2026-12-01' }, { wid: 'b', start: '2026-12-02' }, { wid: 'c', start: '2026-12-03' }];
  assert.deepEqual([...R.learnedOn(stories, cards)], [[1, '2026-12-02']]);          // 2화는 d를 아직 안 배움
  assert.equal(R.dueReading(stories, cards, {}, '2026-12-04').length, 0);              // 3일이 안 됨
  assert.equal(R.dueReading(stories, cards, {}, '2026-12-05')[0].q.id, 'r1-2');        // 그날 문제는 내지 않음
  assert.equal(R.dueReading(stories, cards, { 'r1-2': { day: '2026-12-05', ok: true } }, '2026-12-05').length, 0); // 하루 1개
  assert.equal(R.dueReading(stories, cards, { 'r1-2': { day: '2026-12-05', ok: true } }, '2026-12-16')[0].q.id, 'r1-3'); // 14일 뒤
  assert.equal(R.dueReading(stories, cards, { 'r1-2': { day: '2026-12-05', ok: false } }, '2026-12-11').length, 0);
  assert.equal(R.dueReading(stories, cards, { 'r1-2': { day: '2026-12-05', ok: false } }, '2026-12-12')[0].q.id, 'r1-2'); // 틀리면 7일 뒤
  const real = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url)));
  for (const s of real) for (const q of s.quiz || []) {
    assert.equal(q.a.length, 4); assert.equal(new Set(q.a).size, 4);
    assert.ok(q.at.length && q.at.every((id) => s.lines.some((l) => l.id === id)), q.id);
  }
  const Q = await import('../js/quiz.js');
  const c = Q.readingChoices(real[0].quiz[0], 'x');
  assert.equal(c.filter((x) => x.ok).length, 1); assert.equal(c.find((x) => x.ok).text, real[0].quiz[0].a[0]);
});

test('3분 한 세트: 길이, 복습이 쌓이면 새 단어를 줄임, 오래 기다린 것부터', async () => {
  const { makeSet, isEmpty } = await import('../js/session.js');
  const old = (n) => Array.from({ length: n }, (_, i) => ({ id: `o${i >> 1}:${i % 2 ? 'read' : 'mean'}`, wid: `o${i >> 1}`, start: '2026-12-01', due: i < 4 ? '2026-12-10' : T, step: 3 }));
  const fresh = Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, k: true }));
  const set = (o) => makeSet({ today: T, n: 1, cards: [], log: [], fresh, reading: [], sec: 6, isKanji: (w) => w.k, ...o });
  // 새 단어 3개(한자): (180 - 36 - 72) / 6 = 12
  const a = set({ cards: old(30) });
  assert.deepEqual([a.fresh.length, a.review.length], [3, 12]);
  assert.ok(['o0', 'o1'].every((w) => a.review.some((id) => id.startsWith(w))));          // 오래 기다린 단어부터
  assert.equal(new Set(a.review.map((id) => id.split(':')[0])).size, 12);                   // 같은 단어는 한 번만
  assert.deepEqual([set({ cards: old(31) }).fresh.length, set({ cards: old(90) }).fresh.length, set({ reading: ['r1', 'r2'] }).fresh.length], [2, 1, 2]);
  assert.equal(set({ cards: old(90), sec: 2 }).review.length, 20);                           // 쌓였으면 20문제까지
  assert.equal(set({ cards: old(30), sec: 2 }).review.length, 15);                           // 아니면 빨라도 15문제까지
  assert.equal(set({ cards: old(90), sec: 20 }).review.length >= 5, true);
  assert.equal(set({ reading: ['r1', 'r2'] }).reading.length, 1);
  assert.equal(isEmpty(set({ fresh: [] })), true);
  // 배우다 만 단어와 오늘 틀린 복습은 복습이 아니라 마무리 확인으로
  const c = set({ cards: [{ id: 'x:mean', wid: 'x', start: T, due: T, step: 1 }, { id: 'y:mean', wid: 'y', start: '2026-12-01', due: T, step: 1 }], log: [{ cid: 'y:mean', wid: 'y', ok: false, step: 1 }], fresh: [] });
  assert.deepEqual([c.review, c.carry], [[], ['x:mean', 'y:mean']]);
});

test('이야기 열기: 15단어를 다 배운 화만 열리고, 읽지 않은 첫 화를 권한다', async () => {
  const R = await import('../js/reading.js');
  const stories = [{ no: 1, words: ['a', 'b'] }, { no: 2, words: ['c', 'd'] }, { no: 3, words: ['e', 'f'] }];
  const cards = [['a', '2026-12-01'], ['b', '2026-12-02'], ['c', T], ['d', T], ['e', T]].map(([wid, start]) => ({ wid, start }));
  const s = R.storyState(stories, cards, { 1: '2026-12-02' });
  assert.deepEqual([s.unread.no, s.next.ep.no, s.next.left], [2, 3, 1]);
  assert.equal(R.storyState(stories, cards, { 1: T, 2: T }).unread, null);
  assert.deepEqual(R.seedDone(stories, cards, T, null), { 1: '2026-12-02' });              // 오늘 연 화는 아직 안 읽음
  assert.deepEqual(R.seedDone(stories, cards, T, { no: 2 }), { 1: '2026-12-02', 2: T });
});

test('이어서 하기: 어디서 나갔다 와도 순서와 숫자가 같고, 단계마다 전체 수가 늘지 않는다', async () => {
  const { makeSet, isEmpty, progress } = await import('../js/session.js');
  const isKanji = (w) => w.k, W = new Map(Array.from({ length: 40 }, (_, i) => [`w${i}`, { id: `w${i}`, k: i % 2 === 0 }]));
  const run = (reload) => { // 하루에 세 세트. 복습 20개, 새 단어는 w20부터
    let cards = new Map(Array.from({ length: 20 }, (_, i) => [`w${i}:mean`, { id: `w${i}:mean`, wid: `w${i}`, type: 'mean', start: '2026-12-01', due: T, last: null, step: 3, reps: 3, lapses: 0 }]));
    let log = [], n = 0;
    const seq = [], totals = {}, copy = (x) => JSON.parse(JSON.stringify(x));
    for (let k = 1; k <= 3; k++) {
      let s = makeSet({ today: T, n: k, cards: [...cards.values()], log, sec: 6, isKanji, reading: k === 1 ? ['r1'] : [], fresh: [...W.values()].slice(20).filter((w) => !cards.has(`${w.id}:mean`)) });
      assert.equal(isEmpty(s), false);
      assert.deepEqual(s.carry, []); // 앞 세트를 다 마쳤으면 남는 것이 없다
      for (;;) {
        if (reload) { cards = new Map(copy([...cards])); log = copy(log); s = copy(s); }
        const now = progress(s, { cards, log, words: W, isKanji }).now;
        if (!now) break;
        const x = now.items[0], key = `${k}-${now.key}`;
        (totals[key] ??= new Set()).add(now.total);
        assert.equal(totals[key].size, 1, `${key} 전체 수가 바뀜`);
        seq.push(`${key}:${x.wid ?? x.id ?? x.qid}`);
        assert.ok(++n < 300, '끝나지 않음');
        if (x.t === 'read') log.push({ day: T, cid: x.qid, wid: '', q: 'reading', kind: 'reading', ok: false });
        else if (x.t === 'see') { S.newTests(W.get(x.wid), T, isKanji(W.get(x.wid))).forEach((c) => cards.set(c.id, c)); log.push({ day: T, cid: `${x.wid}:see`, wid: x.wid, q: 'see' }); }
        else { const c = cards.get(x.id), next = S.answer(c, n % 4 !== 0, T, { ms: 3000 }); cards.set(c.id, next); log.push({ day: T, cid: c.id, wid: c.wid, ok: n % 4 !== 0, step: next.step }); }
      }
    }
    return { seq, cards };
  };
  const a = run(false);
  assert.deepEqual(run(true).seq, a.seq);
  assert.deepEqual([...new Set(a.seq.map((x) => x.split(':')[0]))].slice(0, 6), ['1-review', '1-new', '1-final', '2-review', '2-new', '2-final']);
  assert.deepEqual([...a.cards.values()].filter((c) => c.start === T && c.due <= T), []);
  const review = a.seq.filter((x) => x.includes('review'));
  assert.equal(new Set(review.map((x) => x.split(':')[1])).size, review.length); // 틀린 복습은 복습에서 다시 나오지 않는다
});

test('코치의 한마디: 기록에 근거가 있을 때만, 좋은 것부터', async () => {
  const C = await import('../js/coach.js');
  const r = (cid, day, ok, o = {}) => ({ cid, wid: cid.split(':')[0], day, ok, prev: 3, step: ok ? 4 : 1, ...o });
  const A = (n) => S.addDays(T, -n), cards = new Map();
  const today = [r('a:mean', T, true), r('b:mean', T, true), r('c:mean', T, false), r('d:mean', T, true)];
  const history = [r('a:mean', A(9), false), r('a:mean', A(9), true), r('a:mean', A(3), false), r('a:mean', A(3), true), r('b:mean', A(14), true), r('c:mean', A(2), false), r('d:mean', A(1), false), ...today];
  const ps = C.praises({ tries: today, history, cards: new Map([['b:mean', { step: 4 }], ['b:read', { step: 2 }]]), today: T });
  assert.deepEqual(ps.map((x) => x.key), ['back:a', 'back:d', 'long:b']); // 단어마다 하나씩
  assert.match(ps[0].text, /2번/); assert.match(ps[1].text, /^어제/); assert.match(ps[2].text, /^14일 만에/);
  const mixed = C.praises({ tries: [r('b:mean', T, true, { step: 3 })], history: [r('b:mean', A(14), true), r('b:read', A(2), true)], cards, today: T });
  assert.deepEqual(mixed, []); // 그사이 다른 문제로 봤으면 '오랜만'이 아니다
  assert.ok(!ps.some((x) => x.wid === 'c')); // 오늘 틀린 단어는 칭찬하지 않는다
  // 뜻·읽기가 모두 올라야 익힌 단어
  const one = [r('b:mean', T, true)], look = (read) => C.praises({ tries: one, history: one, cards: new Map([['b:mean', { step: 4 }], ['b:read', { step: read }]]), today: T }).map((x) => x.key);
  assert.deepEqual([look(4), look(3)], [['learned:b'], []]);
  // 근거가 없으면 말이 없다
  assert.deepEqual(C.praises({ tries: [r('z:mean', T, true, { prev: 2, step: 3 })], history: [], cards, today: T }), []);
  // 첫 답만 센다. 다시 맞힌 것은 '한 번에'가 아니다
  const tries = C.firstTries([r('x:mean', T, false), r('x:mean', T, true)], ['x:mean', 'y:mean']);
  assert.deepEqual([tries.length, tries[0].ok], [1, false]);
  assert.match(C.result([1, 1, 0].map((ok) => ({ ok: !!ok })), { stage: 'review' }), /3문제 중 2문제/);
  assert.doesNotMatch(C.result([1, 0, 0].map((ok) => ({ ok: !!ok })), { stage: 'review' }), /1문제/);
  const m = (words, added, days, firstToday = true) => C.milestones({ words, added, marks: [50, 100], days, firstToday }).map((x) => x.key);
  assert.deepEqual([m(51, 3, 7), m(53, 3, 8), m(50, 0, 7, false)], [['words:50', 'days:7'], [], []]);
  // 오랜만: 3일 이상. 처음이거나 오늘 했으면 아님
  assert.deepEqual([C.backAfter([], T), C.backAfter([A(2)], T), C.backAfter([A(9), A(3)], T), C.backAfter([A(9), T], T)], [0, 0, 3, 0]);
  const { makeWarm } = await import('../js/session.js');
  const w = makeWarm({ today: T, cards: Array.from({ length: 12 }, (_, i) => ({ id: `k${i >> 1}:${i % 2 ? 'read' : 'mean'}`, wid: `k${i >> 1}`, due: A(1), step: 1 + (i >> 1), lapses: 0 })) });
  assert.deepEqual([w.review.length, w.fresh, w.review.some((id) => id.startsWith('k0'))], [5, [], false]); // 0·1단계는 몸 풀기에 내지 않는다
});
