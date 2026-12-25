export const VERSION = 1;
export const MODS = ['memo','plan','media','projects','devlog','taxi','sport','diet','game','checkin'];
export const SINGLE = ['taxiBase','gameInfo','water','templates','prefs'];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return day(d); };
export const empty = () => ({ ...Object.fromEntries(MODS.map(k => [k, []])), taxiBase: { km: 0, last: 0, every: 5000 }, gameInfo: { season: '', progress: 0, notes: '', reset: 4 }, water: {}, templates: [], prefs: { waterGoal: 2000, proteinGoal: 90, unit: 'ml', protect: true } });
export const net = s => (+s.income || 0) - (+s.fuel || 0) - (+s.toll || 0);
export const service = b => { const left = (+b.last) + (+b.every) - (+b.km); return { left, state: left <= 0 ? '超標' : left <= 500 ? '接近' : '正常' }; };
export function streak(logs, today = day()) {
  const s = new Set(logs.filter(l => l.done).map(l => l.date));
  let d = s.has(today) ? today : addDays(today, -1), n = 0;
  while (s.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export const gameDay = (hour, now = new Date()) => day(new Date(now.getTime() - hour * 3600000));
export const progress = (plan, today = day()) => { const t = plan.filter(p => p.date === today), done = t.filter(p => p.done).length; return { done, total: t.length, pct: t.length ? Math.round(done / t.length * 100) : 0 }; };
export const postpone = (plan, today = day()) => plan.map(p => p.date === today && !p.done ? { ...p, date: addDays(today, 1) } : p);
export function move(list, from, to) { const a = [...list], i = a.findIndex(x => x.id === from), j = a.findIndex(x => x.id === to); if (i < 0 || j < 0) return a; a.splice(j, 0, ...a.splice(i, 1)); return a; }
export const STAGES = ['靈感','草稿','後製','已發布'];
export const shift = (stage, n) => STAGES[Math.max(0, Math.min(3, STAGES.indexOf(stage) + n))];
export const counts = st => Object.fromEntries(MODS.map(k => [k, st[k].length]));
export const backup = (st, now = new Date()) => JSON.stringify({ app: 'nine', version: VERSION, at: now.toISOString(), counts: counts(st), data: st });
// 只允許網址或 App 連結，擋掉可執行程式的連結
export const link = v => { const s = String(v || '').trim(); if (/^(javascript|data|vbscript|file|blob):/i.test(s)) return ''; if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s; return /^[^\s\/]+\.[^\s]+$/.test(s) ? 'https://' + s : ''; };
export function health(st) {
  const bad = [];
  for (const k of MODS) if (!Array.isArray(st?.[k]) || st[k].some(x => !x || typeof x.id !== 'string')) bad.push(k);
  for (const k of SINGLE) { const v = st?.[k], e = empty()[k]; if (!v || typeof v !== 'object' || Array.isArray(v) !== Array.isArray(e)) bad.push(k); }
  return bad;
}
export function parse(text) {
  let f; try { f = JSON.parse(text); } catch { throw new Error('這不是可讀取的備份檔'); }
  if (f?.app !== 'nine') throw new Error('這不是本 App 的備份檔');
  if (f.version !== VERSION) throw new Error('備份版本不相容');
  if (f.data && !f.data.checkin) f.data.checkin = []; // 舊版備份沒有簽到
  if (health(f.data).length) throw new Error('備份資料不完整');
  return { at: f.at, version: f.version, counts: counts(f.data), data: f.data };
}
