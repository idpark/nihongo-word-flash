// 처음 한 번 보는 학습 방법 안내 (#/intro). 설정의 '학습 방법 다시 보기'로 다시 연다
import { setMeta } from '../db.js';
import { ICON } from '../ui.js';
import { settings } from '../state.js';

const PAGES = [
  { pic: '👀', title: '보고, 바로 테스트', body: () => `새 단어는 그림·읽기·뜻·예문을 한 번 보고 [봤어요]를 누르면 끝입니다. 5개를 보면 곧바로 그 5개를 4지선다로 테스트하고, 앱이 채점합니다.` },
  { pic: '🪜', title: '맞힐수록 간격이 길어집니다', body: () => `맞히면 다음 테스트가 내일 → 3일 → 7일 → 14일 → 30일 → 60일 뒤로 밀립니다. 틀리면 처음으로 돌아가 곧 다시 나옵니다. 뜻과 읽기는 따로 셉니다.` },
  { pic: '📖', title: '마지막은 이야기', body: () => `하루는 ① 복습 ② 새 단어 ③ 이야기 순서입니다. 그날 배운 단어가 모두 나오는 미나와 켄 이야기를 읽으며 문장 속에서 다시 만납니다. 하루 약 ${settings.dailyMinutes || 20}분입니다.` },
];
let app, i = 0;

export async function enter(el) {
  app = el;
  i = 0;
  app.className = 'intro';
  app.onclick = onClick;
  draw();
}
export function leave() { if (app) app.onclick = null; }

function draw() {
  const p = PAGES[i], last = i === PAGES.length - 1;
  app.innerHTML = `
    <div class="bar">${i ? `<button class="icon" data-go="-1" aria-label="이전">${ICON.back}</button>` : '<span></span>'}<span class="sub num">${i + 1} / ${PAGES.length}</span>
      <button class="quiet" data-go="end">건너뛰기</button></div>
    <section class="card intro-card"><p class="pic" aria-hidden="true">${p.pic}</p><h1>${p.title}</h1><p>${p.body()}</p></section>
    <button class="primary" data-go="${last ? 'end' : '1'}">${last ? '시작하기' : '다음'}</button>`;
}

async function onClick(e) {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  if (b.dataset.go === 'end') { await setMeta('introSeen', true); location.hash = '#/'; return; }
  i = Math.max(0, Math.min(PAGES.length - 1, i + Number(b.dataset.go)));
  draw();
}
