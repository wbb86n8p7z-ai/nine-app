import * as L from './logic.mjs';
const $ = s => document.querySelector(s), esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let S, db, tab = 'home', sub = { work: 'projects', life: 'media' }, proj = '', dtab = '待辦', draft = '', pinDraft = false;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function load() {
  const o = indexedDB.open('nine', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); db = await req(o);
  const st = db.transaction('kv').objectStore('kv'), keys = await req(st.getAllKeys()), vals = await req(db.transaction('kv').objectStore('kv').getAll());
  S = { ...L.empty(), ...Object.fromEntries(keys.map((k, i) => [k, vals[i]])) };
  if (!keys.length) await save({ sample: true, memo: [{ id: 'sample', text: '範例：長按我可轉入今日計畫', pin: true, at: Date.now() }] });
}
// 全部寫入走同一個交易；成功才更新畫面資料
function save(patch) {
  return new Promise(ok => {
    const fail = e => { toast('儲存失敗，輸入內容已保留：' + (e?.message || '請再試一次')); ok(false); };
    try {
      const t = db.transaction('kv', 'readwrite'), all = { ...patch, savedAt: Date.now() };
      for (const [k, v] of Object.entries(all)) t.objectStore('kv').put(v, k);
      t.oncomplete = () => { Object.assign(S, all); ok(true); }; t.onabort = () => fail(t.error);
    } catch (e) { fail(e); }
  });
}
let timer;
function toast(msg, undo) { clearTimeout(timer); ($('#dlg').open ? $('#dlg') : document.body).append($('#toast')); $('#toast').innerHTML = `<div>${esc(msg)}${undo ? '<button id="undo">復原</button>' : ''}</div>`; if (undo) $('#undo').onclick = async () => { await undo(); $('#toast').innerHTML = ''; render(); }; timer = setTimeout(() => $('#toast').innerHTML = '', 6000); }
const put = async (k, item) => { const a = S[k].some(x => x.id === item.id) ? S[k].map(x => x.id === item.id ? item : x) : [...S[k], item]; const ok = await save({ [k]: a }); if (ok) render(); return ok; };
const del = async (k, id) => { const i = S[k].findIndex(x => x.id === id), old = S[k][i]; if (await save({ [k]: S[k].filter(x => x.id !== id) })) { render(); toast('已刪除', () => { const a = [...S[k]]; a.splice(i, 0, old); return save({ [k]: a }); }); } };

// 表單欄位：[鍵, 名稱, 類型或選項]
const F = {
  memo: [['text','內容'],['pin','釘選','checkbox']],
  plan: [['title','標題'],['slot','時段',['上午','下午','晚間','彈性']],['date','日期','date'],['source','來源（可選）']],
  media: [['title','題目'],['platform','平台'],['stage','狀態',L.STAGES],['note','腳本／文案','textarea'],['publish','預計發布日','date']],
  projects: [['title','專案／原型名稱']],
  devlog: [['title','內容'],['kind','分頁',['待辦','卡關紀錄','測試/版本註記']],['tag','卡關標籤',['','需查資料','待驗證']],['done','完成／已解除','checkbox']],
  taxi: [['start','開始','datetime-local'],['end','結束','datetime-local'],['trips','趟次','number'],['income','營收','number'],['fuel','油電','number'],['toll','過路費','number']],
  sport: [['title','課表名稱'],['date','日期','date'],['type','類型',['重訓','有氧']],['sets','組數','number'],['reps','次數','number'],['minutes','分鐘','number'],['km','公里','number'],['feel','體感',['輕鬆','適中','吃力']],['done','完成打卡','checkbox']],
  diet: [['title','餐點'],['meal','餐別',['早','午','晚','點心']],['protein','蛋白質（克）','number'],['date','日期','date']],
  game: [['title','每日必做']],
  checkin: [['title','App 名稱'],['url','連結（網址或 App 連結）'],['note','備註（點數、到期日）']]
};
function form(title, fields, value, onsave) {
  const d = $('#dlg');
  d.innerHTML = `<form><h2>${title}</h2>${fields.map(([k, n, t = 'text']) => { const v = esc(value[k]); return `<label>${n} ` + (Array.isArray(t) ? `<select name="${k}" class="grow">${t.map(o => `<option value="${o}" ${o === value[k] ? 'selected' : ''}>${o || '無'}</option>`).join('')}</select>` : t === 'textarea' ? `<textarea name="${k}" rows="5">${v}</textarea>` : t === 'checkbox' ? `<input type="checkbox" name="${k}" ${value[k] ? 'checked' : ''}>` : `<input class="grow" name="${k}" type="${t}" value="${v}" ${t === 'number' ? 'step="any" min="0"' : ''} ${k === 'title' || k === 'text' ? 'required' : ''}>`) + '</label>'; }).join('')}<button class="pri">儲存</button> <button type="button" id="cancel">取消</button></form>`;
  d.querySelector('#cancel').onclick = () => d.close();
  d.querySelector('form').onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target), o = { ...value }; for (const [k, , t] of fields) o[k] = t === 'checkbox' ? fd.has(k) : fd.get(k); if (await onsave(o)) d.close(); };
  d.showModal();
}
const edit = (k, item = {}) => form(item.id ? '編輯' : '新增', F[k], item, o => { if (k === 'checkin') { o.url = L.link(o.url); if (!o.url) return toast('請貼上有效的連結'); } return put(k, { ...o, id: o.id || L.uid(), at: Date.now() }); });
const defaults = { plan: () => ({ slot: '彈性', date: L.day() }), media: () => ({ stage: '靈感' }), devlog: () => ({ kind: dtab, project: proj, tag: '' }), sport: () => ({ date: L.day(), type: '重訓', sets: 3, feel: '適中' }), diet: () => ({ date: L.day(), meal: '早' }) };
const add = (k, label = '新增') => `<button class="pri grow" data-a="add" data-k="${k}">${label}</button>`;
const row = (k, x, main, info = '', extra = '', check) => `<div class="row" data-k="${k}" data-id="${x.id}" ${k === 'checkin' && check ? 'data-signed style="background:rgba(46,160,67,.25);border-radius:8px;padding:8px"' : ''}>${check !== undefined ? `<input type="checkbox" aria-label="完成" data-a="check" ${check ? 'checked' : ''}>` : ''}<div class="t" data-a="edit">${esc(main)}<small>${esc(info)}</small></div>${extra}<button data-a="del" aria-label="刪除">刪</button></div>`;
const seg = (a, cur, list) => `<div class="seg">${list.map(([v, n]) => `<button data-a="${a}" data-v="${v}" class="${v === cur ? 'on' : ''}">${n}</button>`).join('')}</div>`;
const today = () => S.plan.filter(p => p.date === L.day());
const water = () => S.water[L.day()] || 0;
const protein = () => S.diet.filter(x => x.date === L.day()).reduce((n, x) => n + (+x.protein || 0), 0);
const gameDone = x => x.doneDay === L.gameDay(S.gameInfo.reset);
const signed = x => x.doneDay === L.day();
const drinks = () => S.prefs.unit === 'L' ? `${water() / 1000} L` : `${water()} ml`;
const summary = () => {
  const shifts = S.taxi.filter(x => (x.start || '').startsWith(L.day()));
  return [['checkin','每日簽到',`已簽 ${S.checkin.filter(signed).length}/${S.checkin.length}`],['media','自媒體',`草稿 ${S.media.filter(x => x.stage === '草稿').length}／共 ${S.media.length}`],['projects','開發工作',`卡關 ${S.devlog.filter(x => x.kind === '卡關紀錄' && !x.done).length}`],['taxi','計程車',`今日淨額 ${shifts.reduce((n, x) => n + L.net(x), 0)}・保養${L.service(S.taxiBase).state}`],['sport','運動',`連續 ${L.streak(S.sport)} 天`],['diet','飲食',`蛋白質 ${protein()}g・水 ${drinks()}`],['game','遊戲',`賽季 ${S.gameInfo.progress}%・每日 ${S.game.filter(gameDone).length}/${S.game.length}`]];
};
const V = {
  home() {
    const p = L.progress(S.plan), memos = [...S.memo].sort((a, b) => (b.pin - a.pin) || (b.at - a.at));
    return `<h1>${new Date().toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' })}</h1><progress max="100" value="${p.pct}"></progress><small>今日完成 ${p.done}/${p.total}</small>${S.sample ? '<button data-a="clearSample">清除範例</button>' : ''}
    <h2><button data-a="go" data-v="plan">今日計畫</button></h2>${today().slice(0, 5).map(x => row('plan', x, x.title, x.slot, '', x.done)).join('') || '<small>今天還沒有項目</small>'}
    <h2>快速備忘錄</h2><div class="row"><input id="memo" class="t" placeholder="記下靈感，按完成即儲存" value="${esc(draft)}"><label><input type="checkbox" id="pin" ${pinDraft ? 'checked' : ''}>釘選</label></div>
    ${memos.map(x => row('memo', x, (x.pin ? '📌 ' : '') + x.text, new Date(x.at).toLocaleString('zh-TW'), '<button data-a="menu">⋯</button>')).join('')}
    <h2>各模組</h2><div class="grid">${summary().map(([v, n, t]) => `<button data-a="go" data-v="${v}">${n}<small>${t}</small></button>`).join('')}</div>`;
  },
  plan() { return `<h1>今日計畫</h1>${add('plan')}<button data-a="pick">加入今日（從備忘錄）</button> <button data-a="postpone">未完成順延明日</button>` + ['上午','下午','晚間','彈性'].map(s => `<h2>${s}</h2>` + today().filter(x => x.slot === s).map(x => row('plan', x, x.title, x.source, '<span class="drag" aria-label="拖曳排序">☰</span>', x.done)).join('')).join(''); },
  media() { return add('media') + L.STAGES.map(s => `<h2>${s}（${S.media.filter(x => x.stage === s).length}）</h2>` + S.media.filter(x => x.stage === s).map(x => row('media', x, x.title, `${x.platform || ''} ${x.publish || ''}`, '<button data-a="stage" data-v="-1" aria-label="退回">‹</button><button data-a="stage" data-v="1" aria-label="推進">›</button>')).join('')).join(''); },
  projects() {
    if (!S.projects.some(p => p.id === proj)) proj = S.projects[0]?.id || '';
    if (!proj) return add('projects', '新增專案');
    return seg('proj', proj, S.projects.map(p => [p.id, esc(p.title)])) + add('projects', '新增專案') + seg('dtab', dtab, F.devlog[1][2].map(x => [x, x])) + add('devlog') + S.devlog.filter(x => x.project === proj && x.kind === dtab).map(x => row('devlog', x, x.title, `${x.tag || ''}${x.done ? ' 已完成' : ''}`, '', x.done)).join('') + `<h2>專案管理</h2>` + row('projects', S.projects.find(p => p.id === proj), S.projects.find(p => p.id === proj).title);
  },
  taxi() { const b = S.taxiBase, v = L.service(b); return `<p class="${v.state === '正常' ? '' : 'warn'}">保養：${v.state}（剩 ${v.left} 公里）</p><button data-a="base">里程與保養基準</button>${add('taxi','新增班別')}` + [...S.taxi].reverse().map(x => row('taxi', x, `淨額 ${L.net(x)}`, `${(x.start || '').replace('T',' ')} 至 ${(x.end || '').replace('T',' ')}・${x.trips || 0} 趟・營收 ${x.income || 0}`)).join(''); },
  sport() { const from = L.addDays(L.day(), -6), week = new Set(S.sport.filter(x => x.done && x.date >= from).map(x => x.date)).size; return `<p>連續 ${L.streak(S.sport)} 天・近 7 天 ${week} 天</p>${add('sport')}<button data-a="again">套用上次</button> <button data-a="rest">休息 90 秒</button> <span id="rest"></span>` + [...S.sport].reverse().map(x => row('sport', x, x.title, `${x.date}・${x.type}・${x.type === '重訓' ? `${x.sets || 0}組×${x.reps || 0}` : `${x.minutes || 0}分 ${x.km || 0}km`}・${x.feel}`, '', x.done) + (x.type === '重訓' ? `<div class="seg">${Array.from({ length: Math.min(+x.sets || 0, 20) }, (_, i) => `<button data-a="set" data-v="${i}" data-id="${x.id}" class="${x.checked?.includes(i) ? 'on' : ''}">第${i + 1}組</button>`).join('')}</div>` : '')).join(''); },
  diet() { return `<p>蛋白質 ${protein()}／${S.prefs.proteinGoal}g<progress max="${S.prefs.proteinGoal}" value="${protein()}"></progress>飲水 ${drinks()}（目標 ${S.prefs.waterGoal} ml）<progress max="${S.prefs.waterGoal}" value="${water()}"></progress></p><div class="seg"><button data-a="water" data-v="-250">−250 ml</button><button data-a="water" data-v="250">＋250 ml</button></div>${add('diet','記錄餐點')}<h2>常用組合</h2><div class="seg">${S.templates.map((t, i) => `<button data-a="use" data-v="${i}">${esc(t.title)}</button>`).join('') || '<small>在餐點按「存組合」建立</small>'}</div>` + ['早','午','晚','點心'].map(m => `<h2>${m}</h2>` + S.diet.filter(x => x.date === L.day() && x.meal === m).map(x => row('diet', x, x.title, `${x.protein || 0}g`, '<button data-a="tpl">存組合</button>')).join('')).join(''); },
  game() { const g = S.gameInfo; return `<h2>${esc(g.season || '尚未設定賽季')}</h2><progress max="100" value="${g.progress}"></progress><p style="white-space:pre-wrap">${esc(g.notes)}</p><button data-a="gameInfo">賽季、陣容與資源</button><h2>每日必做（${g.reset}:00 重置）</h2>${add('game')}` + S.game.map(x => row('game', x, x.title, '', '', gameDone(x))).join(''); },
  checkin() { return `<p>已簽 ${S.checkin.filter(signed).length}/${S.checkin.length}</p>${add('checkin','新增 App')}` + [...S.checkin].sort((a, b) => signed(a) - signed(b)).map(x => row('checkin', x, (signed(x) ? '✓ 已簽・' : '') + x.title, x.note, `<a href="${esc(L.link(x.url))}" target="_blank" rel="noopener" style="color:var(--acc);padding:10px">開啟</a>`, signed(x))).join(''); },
  data() { return `<p>最後寫入：${new Date(S.savedAt).toLocaleString('zh-TW')}<br>資料大小：約 ${(new Blob([L.backup(S)]).size / 1024).toFixed(1)} KB</p><button data-a="export" class="pri">匯出備份檔</button> <label>匯入備份檔 <input type="file" id="file" accept=".json,application/json"></label><p><button data-a="health">健康檢查</button> <button data-a="prefs">偏好設定</button> <button data-a="reset">重置全部資料</button></p><small>${Object.entries(L.counts(S)).map(([k, n]) => `${k} ${n}`).join('、')}</small>`; }
};
const NAV = [['home','首頁'],['plan','今日'],['work','工作台'],['life','生活'],['more','更多']];
const MORE = [['home','1 首頁'],['plan','2 今日計畫'],['media','3 自媒體'],['projects','4 開發'],['taxi','5 計程車'],['sport','6 運動'],['diet','7 飲食'],['game','8 遊戲'],['checkin','每日簽到']];
function render() {
  $('#nav').innerHTML = NAV.map(([v, n]) => `<button data-a="tab" data-v="${v}" class="${v === tab ? 'on' : ''}">${n}</button>`).join('');
  let h;
  if (tab === 'work') h = seg('sub', sub.work, [['projects','開發工作'],['taxi','計程車']]) + V[sub.work]();
  else if (tab === 'life') { const s = Object.fromEntries(summary().map(x => [x[0], x[2]])); h = seg('sub', sub.life, [['checkin','簽到'],['media','自媒體'],['sport','運動'],['diet','飲食'],['game','遊戲']]) + `<small>${s[sub.life]}</small>` + V[sub.life](); }
  else if (tab === 'more') h = `<h1>更多</h1><div class="grid">${MORE.map(([v, n]) => `<button data-a="go" data-v="${v}">${n}</button>`).join('')}</div><h2>9 數據與設置</h2>` + V.data();
  else h = V[tab]();
  $('#app').innerHTML = h;
}
function go(v) { if (v === 'home' || v === 'plan') tab = v; else { tab = ['projects','taxi'].includes(v) ? 'work' : 'life'; sub[tab] = v; } render(); scrollTo(0, 0); }
const toPlan = m => put('plan', { id: L.uid(), title: m.text, slot: '彈性', date: L.day(), source: '備忘錄' });
function memoMenu(m) { const d = $('#dlg'); d.innerHTML = `<p>${esc(m.text)}</p><button id="tp" class="pri">轉入今日計畫</button> <button id="cp">複製</button> <button id="x">取消</button>`; d.showModal(); $('#tp').onclick = async () => { await toPlan(m); d.close(); }; $('#cp').onclick = () => { navigator.clipboard?.writeText(m.text).then(() => toast('已複製'), () => toast('無法複製')); d.close(); }; $('#x').onclick = () => d.close(); }
async function exportFile() {
  const f = new File([L.backup(S)], `nine-backup-v${L.VERSION}-${L.day()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] }) && /iPhone|iPad/.test(navigator.userAgent)) return navigator.share({ files: [f] }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
}
const A = {
  tab: v => { tab = v; render(); }, go, sub: v => { sub[tab] = v; render(); }, proj: v => { proj = v; render(); }, dtab: v => { dtab = v; render(); },
  add: (v, x, k) => edit(k, defaults[k]?.() || {}), edit: (v, x, k) => edit(k, x), del: (v, x, k) => del(k, x.id), menu: (v, x) => memoMenu(x),
  check: (v, x, k) => put(k, k === 'checkin' ? { ...x, doneDay: signed(x) ? '' : L.day() } : k === 'game' ? { ...x, doneDay: gameDone(x) ? '' : L.gameDay(S.gameInfo.reset) } : { ...x, done: !x.done }),
  stage: (v, x) => put('media', { ...x, stage: L.shift(x.stage, +v) }),
  postpone: async () => { if (await save({ plan: L.postpone(S.plan) })) render(); },
  pick: () => form('加入今日', [['id','備忘錄', S.memo.map(m => m.text.replaceAll('"', '”'))]], {}, o => { const m = S.memo.find(x => x.text.replaceAll('"', '”') === o.id); return m ? toPlan(m) : true; }),
  again: () => { const l = S.sport.at(-1); if (!l) return toast('還沒有上次紀錄'); const { id, checked, ...rest } = l; edit('sport', { ...rest, date: L.day(), done: false }); },
  set: (v, x, k, id) => { const y = S.sport.find(s => s.id === id), c = y.checked || []; put('sport', { ...y, checked: c.includes(+v) ? c.filter(i => i !== +v) : [...c, +v] }); },
  rest: () => { const end = Date.now() + 90000; clearInterval(A.iv); A.iv = setInterval(() => { const n = Math.max(0, Math.ceil((end - Date.now()) / 1000)), el = $('#rest'); if (el) el.textContent = n ? `${n} 秒` : '休息結束'; if (!n) clearInterval(A.iv); }, 250); },
  water: async v => { if (await save({ water: { ...S.water, [L.day()]: Math.max(0, water() + +v) } })) render(); },
  tpl: async (v, x) => { if (await save({ templates: [...S.templates, { title: x.title, meal: x.meal, protein: x.protein }] })) render(); },
  use: v => put('diet', { ...S.templates[v], id: L.uid(), date: L.day() }),
  base: () => form('里程與保養', [['km','目前里程','number'],['last','上次保養里程','number'],['every','保養間隔','number']], S.taxiBase, async o => (await save({ taxiBase: o })) && (render(), true)),
  gameInfo: () => form('賽季', [['season','賽季目標'],['progress','進度 %','number'],['notes','陣容／資源筆記','textarea'],['reset','每日重置（0–23 時）','number']], S.gameInfo, async o => (await save({ gameInfo: o })) && (render(), true)),
  prefs: () => form('偏好', [['waterGoal','飲水目標 ml','number'],['proteinGoal','蛋白質目標 g','number'],['unit','飲水顯示單位',['ml','L']],['protect','重置保護','checkbox']], S.prefs, async o => (await save({ prefs: o })) && (render(), true)),
  export: exportFile,
  health: () => { const bad = L.health(S); toast(bad.length ? '異常：' + bad.join('、') : '健康檢查通過'); },
  reset: async () => { if (S.prefs.protect) return toast('請先在偏好設定關閉重置保護'); if (confirm('清除全部資料？無法復原') && await save({ ...L.empty(), sample: false })) render(); },
  clearSample: async () => { if (await save({ sample: false, memo: S.memo.filter(m => m.id !== 'sample') })) render(); }
};
let held = false, press, drag, sx;
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || held) { held = false; return; } const r = el.closest('[data-k]'), k = el.dataset.k || r?.dataset.k, item = r?.dataset.id && S[k].find(x => x.id === r.dataset.id); A[el.dataset.a](el.dataset.v, item, k, el.dataset.id); });
document.addEventListener('pointerdown', e => { held = false; sx = e.clientX; const r = e.target.closest('[data-k]'); if (!r) return; if (e.target.closest('.drag')) drag = r.dataset.id; else if (r.dataset.k === 'memo') press = setTimeout(() => { held = true; memoMenu(S.memo.find(x => x.id === r.dataset.id)); }, 550); });
document.addEventListener('pointerup', async e => {
  clearTimeout(press);
  if (drag) { const to = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-k="plan"]')?.dataset.id, from = drag; drag = null; if (to && to !== from) { const target = S.plan.find(x => x.id === to); const a = L.move(S.plan.map(x => x.id === from ? { ...x, slot: target.slot } : x), from, to); if (await save({ plan: a })) render(); } return; }
  const r = e.target.closest('[data-k="media"]'), dx = e.clientX - sx; if (r && Math.abs(dx) > 60) { held = true; A.stage(Math.sign(dx), S.media.find(x => x.id === r.dataset.id)); }
});
document.addEventListener('pointercancel', () => { clearTimeout(press); drag = null; });
async function saveMemo() { const text = draft.trim(); if (!text) return; const item = { id: L.uid(), text, pin: pinDraft, at: Date.now() }; draft = ''; if (await save({ memo: [...S.memo, item] })) { pinDraft = false; render(); } else { draft = text; render(); } }
document.addEventListener('input', e => { if (e.target.id === 'memo') draft = e.target.value; if (e.target.id === 'pin') pinDraft = e.target.checked; });
document.addEventListener('keydown', e => { if (e.target.id === 'memo' && e.key === 'Enter' && !e.isComposing) saveMemo(); });
document.addEventListener('focusout', e => { if (e.target.id === 'memo' && e.relatedTarget?.id !== 'pin' && !e.relatedTarget) setTimeout(() => { if (!['memo','pin'].includes(document.activeElement?.id)) saveMemo(); }, 200); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'file') return;
  try {
    const p = L.parse(await e.target.files[0].text()), d = $('#dlg');
    d.innerHTML = `<h2>備份預覽</h2><p>時間：${esc(new Date(p.at).toLocaleString('zh-TW'))}<br>版本：${p.version}（相容）</p><p>${Object.entries(p.counts).map(([k, n]) => `${k}：${n} 筆`).join('<br>')}</p><button id="ok" class="pri">覆蓋本機資料</button> <button id="x">取消</button>`;
    d.showModal(); $('#x').onclick = () => d.close();
    $('#ok').onclick = async () => { if (await save({ ...p.data, sample: false })) location.reload(); };
  } catch (err) { toast(err.message); }
});
await load(); render();
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
