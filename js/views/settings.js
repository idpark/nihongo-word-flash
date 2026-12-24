import { words } from '../data.js';
import { settings, setSetting, loadSettings } from '../state.js';
import { exportAll, importAll, checkBackup, setMeta, getMeta } from '../db.js';
import { ICON, toast } from '../ui.js';
import { speakExample } from '../tts.js';
import { migrate } from '../migrate.js';
import { voices } from '../audio.js';

const SAMPLES = ['n5-0044', 'n4-0092', 'n3-2133', 'n3-0743'];
let turn = 0;
const check = (k, title, sub) => `<label><span>${title}<span class="sub">${sub}</span></span><input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}></label>`;

export async function enter(app, alive) {
  const last = await getMeta('lastBackup');
  if (!alive()) return;
  app.className = 'settings';
  app.innerHTML = `
    <div class="bar"><a class="icon" href="#/" aria-label="홈으로" style="color:inherit">${ICON.back}</a><h1>설정</h1></div>
    <h2>학습</h2><div class="set">
      <label><span>하루 새 단어<span class="sub">한 단어마다 뜻·읽기·듣기 테스트가 생깁니다</span></span><input type="range" min="5" max="30" step="1" value="${settings.newPerDay}" data-k="newPerDay"><output class="num">${settings.newPerDay}</output></label>
      <label><span>하루 목표 시간<span class="sub">넘치는 복습은 오래 밀린 것부터 내고 나머지는 다음 날로 미룹니다</span></span><select data-k="dailyMinutes" data-num>${[[10, '10분'], [15, '15분'], [20, '20분'], [30, '30분'], [0, '제한 없음']].map(([v, l]) => `<option value="${v}" ${settings.dailyMinutes === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label><span>문자 표시<span class="sub">크게 보여 줄 글자</span></span><select data-k="script"><option value="kana" ${settings.script === 'kana' ? 'selected' : ''}>히라가나 중심</option><option value="kanji" ${settings.script === 'kanji' ? 'selected' : ''}>한자 중심</option></select></label>
      <label><span>이야기 후리가나<span class="sub">한자 중심일 때 이야기 전체 읽기에서 한자 위에 다는 읽기</span></span><select data-k="storyRuby">${[['new', '모르는 말만'], ['all', '모두'], ['none', '없음']].map(([v, l]) => `<option value="${v}" ${settings.storyRuby === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${check('selfGrade', '스스로 채점', '4지선다 대신 정답을 보고 알았음·몰랐음을 누릅니다')}
      ${check('romaji', '로마자 보기', '히라가나에 익숙해지면 끄세요')}
      ${check('accent', '악센트 보기', '높낮이와 박자 악보')}
      <a class="t setlink" href="#/intro">학습 방법 다시 보기<span class="sub">보고 바로 테스트, 단계 사다리, 이야기</span></a>
    </div>
    <h2>소리</h2><div class="set">
      ${check('autoplay', '자동으로 읽어 주기', '카드가 나올 때 단어를 들려줍니다')}
      <label><span>목소리<span class="sub">섞어 듣기는 단어마다 목소리가 다릅니다</span></span><select data-k="voice">${[['mix', '섞어 듣기'], ...voices().map((v) => [v.id, v.label]), ['device', '기기 음성']].map(([id, l]) => `<option value="${id}" ${settings.voice === id ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label><span>읽는 속도</span><input type="range" min="0.5" max="1.2" step="0.1" value="${settings.rate}" data-k="rate"><output class="num">${settings.rate}</output></label>
      <div><span class="t">들어 보기<span class="sub">음성의 악센트는 틀릴 수 있어 화면 표시가 기준입니다</span></span><button class="quiet" data-do="test">🔊 예문</button></div>
    </div>
    <h2>백업</h2><div class="set">
      <div><span class="t">파일로 저장<span class="sub">${last ? `마지막 백업 ${new Date(last).toLocaleDateString('ko-KR')}` : '학습 기록은 이 기기에만 있습니다'}</span></span><button class="quiet" data-do="export">백업</button></div>
      <div><span class="t">백업 파일에서 복원<span class="sub">지금 기록을 파일의 기록으로 바꿉니다</span></span><button class="quiet" data-do="import">복원</button><input type="file" accept="application/json,.json" hidden></div>
    </div>
    <p class="sub" style="padding:0 .25rem 1rem">단어 목록 open-anki-jlpt-decks (MIT) · 빈도 TUBELEX-JA (BSD-3) · 악센트 Kanjium (CC BY-SA 4.0) · 그림 Twemoji (CC BY 4.0) · 음성 ElevenLabs</p>`;

  app.oninput = (e) => { if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value; };
  app.onchange = (e) => {
    const el = e.target;
    if (el.type === 'file') return restore(el);
    if (el.dataset.k) setSetting(el.dataset.k, el.type === 'checkbox' ? el.checked : el.type === 'range' || 'num' in el.dataset ? +el.value : el.value).catch(() => toast('설정을 저장하지 못했습니다.'));
  };
  app.onclick = (e) => ({ test: () => speakExample(words.get(SAMPLES[turn++ % SAMPLES.length])), export: backup, import: () => app.querySelector('input[type=file]').click() })[e.target.closest('[data-do]')?.dataset.do]?.();
}
export function leave() { const a = document.getElementById('app'); a.oninput = a.onchange = a.onclick = null; }

async function backup() {
  try {
    const data = await exportAll();
    const file = new File([JSON.stringify(data)], `word-flash-${data.exportedAt.slice(0, 10)}.json`, { type: 'application/json' });
    // 홈 화면에 설치한 iOS 앱은 다운로드가 안 되어 공유 창으로 저장한다
    if (matchMedia('(display-mode: standalone)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    await setMeta('lastBackup', data.exportedAt);
    toast('백업 파일을 만들었습니다.');
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('백업하지 못했습니다.'); } }
}
async function restore(input) {
  const f = input.files[0];
  input.value = '';
  if (!f) return;
  try {
    let json;
    try { json = JSON.parse(await f.text()); } catch { throw new Error('JSON 파일이 아닙니다.'); }
    const b = checkBackup(json, (id) => words.has(id));
    if (!confirm(`카드 ${b.data.cards.length}장이 든 백업입니다. 지금 기록을 지우고 이 기록으로 바꿀까요?`)) return;
    await importAll(b);
    await loadSettings();
    await migrate();
    toast('복원했습니다.');
    location.hash = '#/';
  } catch (e) { toast(`복원하지 못했습니다. ${e.message}`); }
}
