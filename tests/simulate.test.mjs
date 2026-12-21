// 60일 동안 매일 공부한다고 치고 전체 흐름이 규칙을 지키는지 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../js/srs.js';

const real = [5, 4, 3].flatMap((l) => JSON.parse(readFileSync(new URL(`../data/n${l}.json`, import.meta.url))));
const words = real.map((w) => ({ ...w, ex: w.ex || {} })); // 모든 단어가 준비되었다고 가정
const byId = new Map(words.map((w) => [w.id, w]));

test('60일 시뮬레이션', () => {
  const cards = new Map(), load = [];
  let today = '2026-12-22', rnd = 7;
  const pick = () => { rnd = (rnd * 16807) % 2147483647; const x = rnd / 2147483647; return x < 0.1 ? 'again' : x < 0.2 ? 'hard' : x < 0.92 ? 'good' : 'easy'; };
  for (let d = 0; d < 60; d++) {
    const due = S.dueCards([...cards.values()], today);
    const quota = S.newQuota({ limit: 15, throttled: due.length > S.TOTAL_GUARD, cards: [...cards.values()], today });
    const fresh = S.pickNew(words, new Set([...cards.values()].map((c) => c.wid)), quota);
    const q = [...due, ...fresh.map((w) => S.newCard(w.id, 'A', today))];
    assert.equal(new Set(q.map((c) => c.wid)).size, q.length, '하루에 같은 단어 두 장');
    load.push(q.length);
    while (q.length) {
      const c = q.shift(), g = pick(), n = S.grade(c, g, today);
      cards.set(n.id, n);
      if (g === 'again') { q.push(n); continue; }
      assert.ok(n.due > today);
      const t = S.secondType(byId.get(c.wid));
      if (c.type === 'A' && !cards.has(`${c.wid}:${t}`)) cards.set(`${c.wid}:${t}`, S.newCard(c.wid, t, today, S.addDays(today, 1)));
    }
    assert.equal(S.dueCards([...cards.values()], today).length, 0, '마친 뒤 카드가 남음');
    today = S.addDays(today, 1);
  }
  console.log('하루 카드 수', load.join(' '));
  assert.ok(Math.max(...load) <= 200);
});
