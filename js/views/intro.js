// 처음 한 번 보는 학습 방법 안내 (#/intro). 설정의 '학습 방법 다시 보기'로 다시 연다
// ① 하루 순서 ② 간격이 늘어나는 사다리 ③ 이야기는 가볍게 ④ 225일 여정
import { setMeta } from '../db.js';
import { ICON } from '../ui.js';
import { settings } from '../state.js';
import { total } from '../data.js';

const flow = () => `<ol class="flow">
  <li class="c-rev"><b>① 복습 테스트</b><span>예전 단어 + 지난 화 독해 1개</span><em>약 4분</em></li>
  <li class="c-new"><b>② 새 단어 5개 보기</b><span>그림·소리·이야기 문장</span><em>약 8분</em></li>
  <li class="c-new loop"><b>바로 테스트</b><span>4지선다, 앱이 채점 · ↻ 3번 (15단어)</span></li>
  <li class="c-new"><b>③ 마무리 확인</b><span>오늘 배운 단어와 틀린 문제 한 번 더</span></li>
  <li class="c-sto"><b>④ 오늘의 이야기 한 화</b><span>전체 읽기·독해 → 한 줄씩 → 다시</span><em>약 3분</em></li>
</ol>`;

const ladder = () => `<ol class="ladder">${['오늘', '내일', '3일', '7일', '14일', '30일', '60일'].map((d) => `<li>${d}</li>`).join('<li class="ar" aria-hidden="true">→</li>')}</ol>`;

const journey = () => {
  const all = total[5] + total[4] + total[3], per = settings.newPerDay || 15;
  const marks = [300, 1000, 2000, all];
  return `<div class="journey big"><span class="track"><i style="width:0%"></i></span>
    ${marks.map((m) => `<span class="mark${m === all ? ' end' : ''}" style="left:${(m / all) * 100}%"><i></i><b class="num">${m.toLocaleString()}</b><small class="num">${Math.ceil(m / per)}일</small></span>`).join('')}</div>`;
};

const PAGES = [
  { title: '하루는 이렇게 흘러갑니다', body: () => `${flow()}<p class="sub">홈의 큰 버튼이 늘 다음 단계를 엽니다. 하루 약 ${settings.dailyMinutes || 20}분이고, 넘치는 복습은 다음 날로 넘어갑니다.</p>` },
  { title: '맞힐수록 간격이 길어집니다', body: () => `${ladder()}<p>맞히면 다음 테스트가 한 칸씩 뒤로 밀리고, 틀리면 처음으로 돌아가 곧 다시 나옵니다. 뜻과 읽기는 따로 셉니다.</p>` },
  { title: '이야기는 가볍게 읽습니다', body: () => `<ul class="tips"><li><b>굵은 글씨</b>는 오늘 배운 단어. 이것만 알아보면 됩니다.</li><li><u class="dot">점선</u>은 아직 안 배운 말. 외우지 않아도 되고, 뜻을 다 찾지 않아도 됩니다.</li><li>흐름만 잡고 끝까지 읽은 뒤 독해 문제를 풀어 보세요. 막히는 줄만 '한 줄씩'에서 확인합니다.</li></ul>` },
  { title: '하루 15단어, 225일 여정', body: () => `${journey()}<p>N5·N4·N3 단어 ${(total[5] + total[4] + total[3]).toLocaleString()}개를 세 레벨이 함께 끝나도록 섞어서 배웁니다. 홈에서 지금 내 위치를 볼 수 있습니다.</p>` },
];
export const INTRO_V = 2; // 안내 내용을 바꾸면 올린다 (예전 값 true = 1판)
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
