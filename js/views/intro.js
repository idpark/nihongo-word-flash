// 처음 한 번 보는 학습 방법 안내 (#/intro). 설정의 '학습 방법 다시 보기'로 다시 연다
// ① 한 번에 3분 ② 간격이 늘어나는 사다리 ③ 15단어가 모이면 이야기 ④ 내 속도로 가는 여정
import { setMeta } from '../db.js';
import { ICON } from '../ui.js';
import { total } from '../data.js';

const flow = () => `<ol class="flow">
  <li class="c-rev"><b>복습</b><span>배운 단어 10개 남짓</span></li>
  <li class="c-new"><b>새 단어 3개</b><span>보고 바로 테스트</span></li>
  <li class="c-fin"><b>마무리 확인</b><span>방금 배운 단어와 틀린 문제 한 번 더</span></li>
</ol>`;

const ladder = () => `<ol class="ladder">${['오늘', '내일', '3일', '7일', '14일', '30일', '60일'].map((d) => `<li>${d}</li>`).join('<li class="ar" aria-hidden="true">→</li>')}</ol>`;

const all = () => total[5] + total[4] + total[3];
const journey = () => `<div class="journey big"><span class="track"><i style="width:0%"></i></span>
    ${[300, 1000, 2000, all()].map((m) => `<span class="mark${m === all() ? ' end' : ''}" style="left:${(m / all()) * 100}%"><i></i><b class="num">${m.toLocaleString()}</b></span>`).join('')}</div>`;

const PAGES = [
  { title: '한 번에 3분만', body: () => `${flow()}<p>이 한 세트면 <b>그날은 성공</b>입니다. 더 하고 싶을 때만 '조금 더 하기'를 누르세요.</p><p class="sub">언제 멈춰도 답은 저장되고, 다음에 그 자리에서 이어집니다. 며칠 쉬었다 와도 괜찮습니다.</p>` },
  { title: '맞힐수록 간격이 길어집니다', body: () => `${ladder()}<p>맞히면 다음 테스트가 한 칸씩 뒤로 밀리고, 틀리면 처음으로 돌아가 곧 다시 나옵니다. 뜻과 읽기는 따로 셉니다.</p>` },
  { title: '15단어가 모이면 이야기', body: () => `<p>미나와 켄 이야기가 한 화씩 열립니다. 가볍게 읽으세요.</p><ul class="tips"><li><b>굵은 글씨</b>는 그 화에서 배운 단어. 이것만 알아보면 됩니다.</li><li><u class="dot">점선</u>은 아직 안 배운 말. 외우지 않아도 되고, 뜻을 다 찾지 않아도 됩니다.</li><li>흐름만 잡고 끝까지 읽은 뒤 독해 문제를 풀어 보세요. 막히는 줄만 '한 줄씩'에서 확인합니다.</li></ul>` },
  { title: '내 속도로 가는 여정', body: () => `${journey()}<p>N5·N4·N3 단어 ${all().toLocaleString()}개를 세 레벨이 함께 끝나도록 섞어서 배웁니다. 빨리 가는 것보다 다시 오는 것이 중요합니다.</p>` },
];
export const INTRO_V = 3; // 안내 내용을 바꾸면 올린다 (예전 값 true = 1판)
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
    <section class="card intro-card"><h1>${p.title}</h1>${p.body()}</section>
    <button class="primary" data-go="${last ? 'end' : '1'}">${last ? '시작하기' : '다음'}</button>`;
}

async function onClick(e) {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  if (b.dataset.go === 'end') { await setMeta('introSeen', INTRO_V); location.hash = '#/'; return; }
  i = Math.max(0, Math.min(PAGES.length - 1, i + Number(b.dataset.go)));
  draw();
}
