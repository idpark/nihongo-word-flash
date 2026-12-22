// 예전 기록(스스로 채점하던 A·B·E 카드)을 테스트 카드로 한 번 옮긴다. 옮기기 전 기록은 meta에 백업해 둔다
import { words, kanjiFront } from './data.js';
import { allCards, replaceCards, getMeta, setMeta, exportAll } from './db.js';
import { dayKey, fromOld, TESTS } from './srs.js';

export async function migrate() {
  const cards = await allCards();
  const old = cards.filter((c) => !TESTS.includes(c.type));
  if (!old.length) return 0;
  if (!(await getMeta('backupBeforeTests'))) await setMeta('backupBeforeTests', await exportAll());
  const live = old.filter((c) => words.has(c.wid));
  const next = fromOld(live, (wid) => kanjiFront(words.get(wid)), dayKey()).filter((c) => !cards.some((x) => x.id === c.id));
  await replaceCards(old.map((c) => c.id), next);
  return next.length;
}
