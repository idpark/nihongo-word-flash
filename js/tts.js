// 소리: 미리 만든 음성 파일이 있으면 그것을, 없으면 기기 음성(Web Speech)을 쓴다. 박자 신호음은 Web Audio
import { settings } from './state.js';
import { morae, pitch, hira, speechText } from './kana.js';
import { toast } from './ui.js';
import { voiceFor, lineVoice, urlOf, moraFile, playFile, stopFile, ended } from './audio.js';

let warned = false, ctx, job = 0, timers = [], tones = [], current;
const synth = window.speechSynthesis;
const jaVoice = () => {
  const v = synth.getVoices().filter((x) => /^ja/i.test(x.lang));
  return v.find((x) => x.localService && /kyoko|o-ren|google|enhanced|premium/i.test(x.name)) || v.find((x) => x.localService) || v[0];
};
synth?.getVoices();

// 나던 소리를 전부 멈춘다 (음성, 예약된 음성, 신호음)
export function stop() {
  job++;
  timers.forEach(clearTimeout);
  timers = [];
  tones.forEach((o) => { try { o.stop(); } catch { /* 이미 끝난 음 */ } });
  tones = [];
  stopFile();
  const was = !!synth && (synth.speaking || synth.pending);
  if (was) synth.cancel();
  return was;
}

export function speak(text, { quiet = false } = {}) {
  if (!synth) { if (!quiet && !warned) { warned = true; toast('이 브라우저는 음성을 지원하지 않습니다.'); } return; }
  const was = stop(), my = job;
  const u = new SpeechSynthesisUtterance(text);
  const v = jaVoice();
  if (v) u.voice = v;
  else if (synth.getVoices().length && !warned) { warned = true; toast('기기에 일본어 음성이 없습니다. 기기 설정에서 일본어 음성을 추가해 주세요.'); }
  u.lang = 'ja-JP';
  u.rate = settings.rate;
  current = u; // 참조를 놓으면 읽는 도중 끊기는 브라우저가 있다
  // 취소 직후 바로 읽히면 앞 소리의 끝과 겹친다. 완전히 멈춘 것을 확인하고 시작한다.
  // 나던 소리가 없으면 바로 읽는다 (iOS는 누른 순간에 시작해야 소리가 난다)
  let tries = 0;
  const go = () => {
    if (my !== job) return;
    if (synth.speaking && tries++ < 10) { timers.push(setTimeout(go, 60)); return; }
    synth.speak(current);
  };
  if (was) timers.push(setTimeout(go, 150)); else go();
}
// 今日(きょう/こんにち)처럼 읽기가 갈리는 표기가 있어 단어는 가나로 읽힌다
export const speakWord = (w, o) => play(urlOf(voiceFor(w.id), `${w.id}-w`), w.r, o);
export const speakExample = (w) => (w.ex.ref ? speakLine({ ...w.ex, id: w.ex.ref })
  : play(urlOf(voiceFor(w.id), `${w.id}-x`), speechText(w.ex.tokens)));
// 이야기 한 줄. 끝날 때까지 기다리는 Promise 를 돌려준다 (기기 음성은 기다리지 않는다)
export async function speakLine(l) {
  const url = urlOf(lineVoice(l.who), l.id);
  await play(url, speechText(l.tokens));
  if (url) await ended();
}
export const playing = () => job;
export const speakMora = (k, w) => play(urlOf(voiceFor(w.id), moraFile(hira(k))), k);

async function play(url, text, o) {
  if (!url) return speak(text, o);
  stop();
  const my = job;
  try { await playFile(url, () => my === job); }
  catch (e) {
    if (my !== job || e.name === 'AbortError') return; // 다른 소리로 넘어간 것
    if (e.name === 'NotAllowedError') return;          // 아직 화면을 누르지 않아 자동 재생이 막힌 것
    speak(text, { quiet: true });
  }
}

export function playBeats(w) {
  stop();
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  const ms = morae(hira(w.r), w.pos), hi = pitch(w.acc, ms.length), step = 0.34, t0 = ctx.currentTime + 0.05;
  ms.forEach((_, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * step;
    o.type = 'triangle';
    o.frequency.value = hi[i] ? 392 : 262;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + step * 0.85);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + step);
    tones.push(o);
  });
  timers.push(setTimeout(() => speakWord(w), (ms.length * step + 0.15) * 1000));
}
