// 60일 동안 매일 공부한다고 치고 전체 흐름이 규칙을 지키는지 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../js/srs.js';

const real = [5, 4, 3].flatMap((l) => JSON.parse(readFileSync(new URL(`../data/n${l}.json`, import.meta.url))));
const words = real.map((w) => ({ ...w, ex: w.ex || {} })); // 모든 단어가 준비되었다고 가정
const kanji = (w) => /[一-鿿々]/.test(w.w) && !w.uk;

test('60일 시뮬레이션', () => {
  const cards = new Map(), load = [];
  let today = '2026-12-22', rnd = 7;
  const right = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647 < 0.85; };
  for (let d = 0; d < 60; d++) {
    const due = S.dueTests([...cards.values()], today);
    const quota = S.newQuota({ limit: 15, throttled: due.length > S.TOTAL_GUARD, cards: [...cards.values()], today });
    const fresh = S.pickNew(words, new Set([...cards.values()].map((c) => c.wid)), quota);
    const q = [...due];
    for (const w of fresh) for (const c of S.newTests(w, today, kanji(w))) { cards.set(c.id, c); if (c.due === today) q.push(c); }
    let n = 0;
    while (q.length) {
      const c = cards.get(q.shift().id), x = S.answer(c, right(), today);
      cards.set(x.id, x);
      n++;
      if (x.due === today) q.push(x); else assert.ok(x.due > today);
      assert.ok(n < 2000, '끝나지 않음');
    }
    load.push(n);
    assert.equal(S.dueTests([...cards.values()], today).length, 0, '마친 뒤 테스트가 남음');
    today = S.addDays(today, 1);
  }
  console.log('하루 문제 수', load.join(' '));
  assert.ok(Math.max(...load) <= 300);
});
