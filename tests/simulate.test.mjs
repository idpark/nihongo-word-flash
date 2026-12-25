// 90일 동안 3분 세트로 공부한다고 치고 전체 흐름이 규칙을 지키는지 본다 (쉬는 날도 넣는다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../js/srs.js';
import { makeSet, isEmpty, progress } from '../js/session.js';

const W = new Map([5, 4, 3].flatMap((l) => JSON.parse(readFileSync(new URL(`../data/n${l}.json`, import.meta.url)))).filter((w) => !w.group).map((w) => [w.id, w]));
const all = [...W.values()], isKanji = (w) => /[一-鿿々]/.test(w.w) && !w.uk;

for (const [name, sets, off] of [['하루 1세트', 1, () => false], ['하루 3세트', 3, () => false], ['하루 1세트, 자주 쉼', 1, (d) => d % 10 > 6]]) {
  test(`90일 시뮬레이션: ${name}`, () => {
    const cards = new Map(), longest = [];
    let today = '2026-12-22', rnd = 7, last = 0;
    const right = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647 < 0.85; };
    for (let d = 0; d < 90; d++, today = S.addDays(today, 1)) {
      if (off(d)) continue;
      const log = [];
      for (let k = 1; k <= sets; k++) {
        const quota = S.newQuota({ limit: 15, cards: [...cards.values()], today });
        const s = makeSet({ today, n: k, cards: [...cards.values()], log, sec: 6, isKanji, reading: [], fresh: all.filter((w) => !cards.has(`${w.id}:mean`)).slice(0, quota) });
        if (isEmpty(s)) break;
        let sec = 0;
        for (;;) {
          const now = progress(s, { cards, log, words: W, isKanji }).now;
          if (!now) break;
          const x = now.items[0];
          if (x.t === 'see') { S.newTests(W.get(x.wid), today, isKanji(W.get(x.wid))).forEach((c) => cards.set(c.id, c)); sec += 12; } else {
            const ok = right(), c = S.answer(cards.get(x.id), ok, today, { ms: 5000 });
            cards.set(c.id, c); log.push({ cid: c.id, wid: c.wid, ok, step: c.step }); sec += 6;
          }
          assert.ok(sec < 600, '세트가 끝나지 않음');
        }
        longest.push(sec);
      }
      assert.ok(![...cards.values()].some((c) => c.start === today && c.due <= today), '오늘 배운 것이 남음');
      if (d % 10 === 0) { const n = new Set([...cards.values()].map((c) => c.wid)).size; assert.ok(n > last, `${d}일째: 새 단어가 멈춤`); last = n; }
    }
    longest.sort((a, b) => a - b);
    console.log(name, `단어 ${last} · 한 세트 보통 ${longest[longest.length >> 1]}초, 길면 ${longest.at(-1)}초`);
    assert.ok(longest[longest.length >> 1] <= 200 && longest.at(-1) <= 360);
  });
}
