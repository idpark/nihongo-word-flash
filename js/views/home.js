import { words, total, stories, epOf, esc } from '../data.js';
import { settings } from '../state.js';
import { allCards, studyDays, getMeta } from '../db.js';
import { dayKey, streak } from '../srs.js';
import { ICON } from '../ui.js';
import { plan } from '../plan.js';

// 지금 배우는 화: 시작한 단어 가운데 가장 뒤 화 (아직 하나도 안 했으면 1화)
const storyNo = (cards) => Math.max(1, ...cards.map((c) => epOf.get(c.wid) || 0));

export async function enter(app, alive) {
  const today = dayKey();
  const [cards, days, lastBackup] = await Promise.all([allCards(), studyDays(), getMeta('lastBackup')]);
  const p = await plan(cards, today);
  if (!alive()) return;
  const n = p.fresh.length, r = p.due.length, sum = n + r;
  const dayNo = days.length + (days.includes(today) ? 0 : 1), run = streak(days, today);
  const mix = [5, 4, 3].map((l) => [l, p.fresh.filter((w) => w.level === l).length]).filter(([, c]) => c).map(([l, c]) => `N${l} ${c}`).join(' · ');
  const started = { 5: 0, 4: 0, 3: 0 };
  new Set(cards.map((c) => c.wid)).forEach((id) => { const w = words.get(id); if (w && !w.group) started[w.level]++; });
  const cta = p.touched ? '이어서 하기' : '오늘의 학습 시작';
  const out = p.noMore ? '준비된 단어를 모두 시작했습니다. 복습은 계속됩니다.' : '';
  const stale = days.length >= 7 && (!lastBackup || Date.now() - Date.parse(lastBackup) > 14 * 864e5);
  app.className = 'home';
  app.innerHTML = `
    <div class="bar"><h1 class="num">${dayNo}일차</h1>${run > 1 ? `<span class="sub num">연속 ${run}일</span>` : ''}
      <a class="icon" href="#/settings" aria-label="설정" style="color:inherit">${ICON.gear}</a></div>
    <section class="card">
      ${sum ? `<p class="big num">${sum}<small>개 남음</small></p>
        <p class="mix sub num">${[n && `새 단어 ${n} (${mix})`, r && `테스트 ${r}`].filter(Boolean).join(' · ')}</p>
        <a class="primary" href="#/learn" style="text-align:center;text-decoration:none;line-height:2rem">${cta}</a>
        ${p.throttled ? '<p class="sub" style="margin-top:.9rem">복습 테스트가 150개 넘게 밀려 오늘은 새 단어를 3개로 줄였습니다.</p>' : ''}`
      : `<p style="font-size:1.4rem;font-weight:700">오늘 학습을 모두 마쳤습니다</p><p class="sub" style="margin-top:.5rem">${out || '내일 테스트할 문제가 준비됩니다.'}</p>`}
    </section>
    ${stories.length ? (() => { const no = storyNo(cards); const s = stories[no - 1]; return `<a class="daylink" href="#/story${no ? `/${no}` : ''}"><span>📖 미나와 켄 이야기</span><span class="sub num">${no}화 <span lang="ja">${esc(s.title)}</span></span>${ICON.next}</a>`; })() : ''}
    <a class="daylink" href="#/stats"><span>📊 학습 진척</span><span class="sub num">익힌 단어 보기</span>${ICON.next}</a>
    <a class="daylink" href="#/days"><span>날짜별 보기</span><span class="sub num">${days.length ? `공부한 날 ${days.length}일` : '오늘 단어 보기'}</span>${ICON.next}</a>
    <ul class="levels" aria-label="레벨별로 시작한 단어">${[5, 4, 3].map((l) => `<li><b>N${l}</b><span class="track"><i style="width:${(started[l] / total[l]) * 100}%"></i></span><span class="sub num">${started[l]} / ${total[l].toLocaleString()}</span></li>`).join('')}</ul>
    <p class="foot sub">${settings.script === 'kana' ? '히라가나 중심' : '한자 중심'}으로 보는 중${stale ? ' · <a href="#/settings" style="color:inherit">백업한 지 오래되었습니다</a>' : ''}</p>`;
}
