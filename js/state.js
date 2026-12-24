// 설정값. 바꾸면 바로 IndexedDB에 저장한다
import { getMeta, setMeta } from './db.js';

export const settings = { newPerDay: 15, script: 'kana', romaji: false, accent: false, autoplay: true, voice: 'mix', rate: 0.9, storyKr: false, storyRuby: 'new', selfGrade: false, dailyMinutes: 20 };
export async function loadSettings() {
  const s = await getMeta('settings');
  for (const k of Object.keys(settings)) if (typeof s?.[k] === typeof settings[k]) settings[k] = s[k];
  settings.newPerDay = Math.min(30, Math.max(5, settings.newPerDay));
}
export const setSetting = (k, v) => { settings[k] = v; return setMeta('settings', { ...settings }); };
