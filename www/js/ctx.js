/* Gemeinsamer Zustand der Oberfläche und daraus abgeleitete Daten */
import { Store } from './store.js';
import { emptyUp, gymItems } from './upcurve.js';
import { untisItems, replaced, subjects } from './untis.js';
import { cleanGrade, scale, share, average, half, shiftHalf, gradeLines, goalLine } from './grades.js';
import { itemsOn, sortItems, nextOcc, areaMinutes } from './events.js';
import { cleanPay, cleanDebt } from './money.js';
import { cleanAbi, abiRows, abiSum } from './abi.js';
import { cleanSpend, cleanAbo, cleanIncome, deadline } from './spend.js';
import { cleanBday, isBday, bdayText } from './people.js';
import { AREAS, COLORS } from './areas.js';
import { ymd, nowMin, addDays, isDay, isTime, diffDays } from './dates.js';

export const VERSION = '1.9.0';
export const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
export const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const store = new Store(localStorage);
export const X = { up: Object.assign(emptyUp(), rd('planer.up', {})), un: rd('planer.untis', null), pair: rd('planer.pair', null), wx: rd('planer.wx', null), mail: rd('planer.mail', null), cloud: null, sync: { st: '', err: '', ask: '' } };
export const ui = { tab: 'today', day: ymd(new Date()), cal: 'week', off: new Set(), bil: ymd(new Date()), stat: 'time', tl: 'tasks', hj: ymd(new Date()), mon: ymd(new Date()), sheet: null, ham: 0, cheer: 0, done: false };

export const today = () => ymd(new Date());
export const minNow = () => nowMin(new Date());
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

export function area(id) {
  const a = AREAS.find(x => x[0] === id) || AREAS[7], c = store.cfg('area:' + a[0], {}) || {};
  return { id: a[0], name: String(c.name || a[1]).slice(0, 24), color: COLORS[c.color] ? c.color : a[2], goal: Math.max(0, Math.min(168, +c.goal || 0)) };
}
export const areas = () => AREAS.map(a => area(a[0]));
export const gymTimes = () => store.cfg('gymTimes', {});
const moves = () => store.d.core.filter(c => !c.del && c.id.startsWith('gx:') && c.val && isDay(c.val.to)).map(c => ({ from: c.id.slice(3), ...c.val }));
export function dayItems(day) {
  return sortItems(itemsOn(store.events.filter(e => !replaced(X.un, e, day)), day).concat(untisItems(X.un, day), gymItems(X.up, day, today(), gymTimes(), d => store.cfg('gx:' + d, null), moves()), bdays().filter(b => isBday(b, day)).map(b => ({ bd: b, title: '🎂 ' + bdayText(b, day), area: 'familie', occ: day, allDay: true, s: 0, e: 0 })), partnerItems(day)));
}
/* Freigegebene Termine der anderen Person, nur zum Ansehen */
export const partnerItems = day => (X.pair && Array.isArray(X.pair.ev) ? itemsOn(X.pair.ev, day).map(i => ({ ...i, pt: X.pair.n || 'Geteilt' })) : []);
const recs = p => store.d.core.filter(c => !c.del && c.id.startsWith(p) && c.val);
export const grades = () => recs('gr:').map(c => cleanGrade(c.id, c.val)).filter(Boolean);
export const gscale = () => scale(store.cfg('grades', null));
export const wsOf = sub => share(store.cfg('gw:' + sub, (store.cfg('grades', null) || {}).ws));
/* Zielschnitt je Fach; passt er nicht zur Skala, gilt er nicht */
export const goalOf = sub => { const v = store.cfg('gz:' + sub, null), c = gscale(); return typeof v === 'number' && v >= c.min && v <= c.max ? v : null; };
export function goalTalk() { const sc = gscale(), S = gradeSum(today()).S.filter(s => s.goal != null && s.a != null).map(s => goalLine(s, sc)); return S.find(x => !x.met) || S[0] || null; }
/* Alle Fächer eines Halbjahrs mit Noten l und Schnitt a, dazu der Gesamtschnitt */
/* plus = ausgedachte Noten aus dem Simulator */
/* Fächer, die im Gesamtschnitt doppelt zählen: selbst gewählt, sonst die Leistungskurse aus dem Abi-Rechner */
export const dbl = (sub, lk = lks()) => { const v = store.cfg('gd:' + sub, null); return v == null ? lk.has(sub) : !!v; };
const lks = () => new Set(cleanAbi(store.cfg('abi', null)).subs.filter(s => s.lk).map(s => s.n));
export function gradeSum(day, extra = [], plus = []) {
  const H = half(day), l = grades().filter(g => g.day >= H.from && g.day <= H.to).concat(plus), lk = lks(), mean = v => { const x = v.filter(y => y[0] != null), n = x.reduce((a, y) => a + y[1], 0); return n ? x.reduce((a, y) => a + y[0] * y[1], 0) / n : null; };
  const S = [...new Set(l.map(g => g.sub).concat(extra))].sort((a, b) => a.localeCompare(b, 'de')).map(n => { const x = l.filter(g => g.sub === n), ws = wsOf(n); return { n, l: x, ws, a: average(x, ws), goal: goalOf(n), w: dbl(n, lk) ? 2 : 1 }; });
  const of = k => mean(S.map(s => [average(s.l.filter(g => g.kind === k)), s.w]));
  return { H, S, avg: mean(S.map(s => [s.a, s.w])), s: of('s'), m: of('m') };
}
export function gradeTalk(day) { const g = gradeSum(day), t = today(); return gradeLines({ ...g, prev: gradeSum(shiftHalf(day, -1)).avg, ex: half(t).id === g.H.id ? exams().filter(x => x.kind === 'exam').map(x => ({ title: x.title, n: diffDays(t, x.day) })) : [], sc: gscale() }); }
/* Stundennotizen: ln:Tag:Beginn:Fach */
export const noteId = (day, s, title) => ('ln:' + day + ':' + s + ':' + title).slice(0, 80);
export const noteText = id => { const v = store.cfg(id, ''); return typeof v === 'string' ? v : ''; };
export const notesOf = title => recs('ln:').map(c => ({ id: c.id, day: c.id.slice(3, 13), t: noteText(c.id) })).filter(n => n.t && isDay(n.day) && n.id === noteId(n.day, n.id.split(':')[2], title)).sort((a, b) => (a.day < b.day ? 1 : -1));
export const goals = day => { const v = store.cfg('dz:' + day, []); return (Array.isArray(v) ? v : []).filter(g => g && g.t).slice(0, 3).map(g => ({ t: String(g.t).slice(0, 80), d: !!g.d })); };
const of = (p, f) => recs(p).map(c => f(c.id, c.val)).filter(Boolean);
export function morCfg() { const c = store.cfg('mor', null) || {}; return { on: c.on !== false, wd: isTime(c.wd) ? c.wd : '06:45', we: isTime(c.we) ? c.we : '09:00' }; }
export const bdays = () => of('bd:', cleanBday);
export const shop = () => of('ek:', (id, v) => (typeof v.t === 'string' && v.t.trim() ? { id, t: v.t.slice(0, 120), d: !!v.d, at: +v.at || 0 } : null)).sort((a, b) => a.d - b.d || a.at - b.at || (a.id < b.id ? -1 : 1));
export const notes = () => of('no:', (id, v) => (typeof v.t === 'string' && v.t.trim() ? { id, t: v.t.slice(0, 4000), at: +v.at || 0 } : null)).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
/* Orte: {n, r: Umkreis in Metern, pts: [{t, lat, lon}], shop: auch an die Einkaufsliste erinnern} */
export const places = () => of('ort:', (id, v) => (typeof v.n === 'string' && v.n.trim() ? { id, n: v.n.trim().slice(0, 40), r: Math.max(100, Math.min(1000, +v.r || 150)), shop: !!v.shop, pts: (Array.isArray(v.pts) ? v.pts : []).filter(p => p && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180).slice(0, 10).map(p => ({ t: String(p.t || 'Adresse').slice(0, 120), lat: +p.lat, lon: +p.lon })) } : null)).sort((a, b) => a.n.localeCompare(b.n, 'de'));
export const spends = () => of('ag:', cleanSpend);
export const abos = () => of('abo:', cleanAbo).sort((a, b) => a.n.localeCompare(b.n, 'de'));
export const aboSoon = (n = 14) => abos().map(a => ({ a, d: deadline(a, today()) })).filter(x => x.d && x.d.left <= n).sort((x, y) => x.d.left - y.d.left);
export function abi() {
  const c = cleanAbi(store.cfg('abi', null)); if (!c.q) c.q = half(today()).id.slice(0, 4) + '-08-01';
  const days = [c.q]; while (days.length < 4) days.push(shiftHalf(days[days.length - 1], 1)); const p15 = gscale().max === 15 && gscale().up, sums = days.map(d => (p15 ? gradeSum(d).S : []));
  const rows = abiRows(c, (n, i) => { const s = sums[i].find(x => x.n === n); return s && s.a != null ? Math.floor(s.a + .5 + 1e-9) : null; }, [...new Set(allSubs().concat(sums.flat().filter(s => s.a != null).map(s => s.n)))]);
  return { c, rows, days, p15, sum: abiSum(c, rows) };
}
export const incomes = () => of('ei:', cleanIncome);
export const payouts = () => Object.fromEntries(recs('lo:').filter(c => /^lo:\d{4}-(0[1-9]|1[0-2])$/.test(c.id) && c.val.amt >= 0).map(c => [c.id.slice(3), { amt: +c.val.amt, end: !!c.val.end }]));
export const budget = () => { const w = +(store.cfg('bud', null) || {}).w; return w > 0 ? w : 0; };
export function abfCfg() { const c = store.cfg('abf', null) || {}; return { on: c.on !== false, t: isTime(c.t) ? c.t : '20:00' }; }
/* Eigene Fächerliste: aus Untis, aus den Noten und selbst dazugeschrieben, ohne die ausgeblendeten */
export function fachCfg() { const c = store.cfg('fach', null) || {}, l = x => (Array.isArray(x) ? x : []).filter(n => typeof n === 'string' && n.trim()).map(n => n.slice(0, 60)); return { add: l(c.add), hide: l(c.hide) }; }
export function allSubs() { const f = fachCfg(), g = grades().map(x => x.sub), hide = new Set(f.hide); return [...new Set(subjects(X.un).concat(f.add).filter(n => !hide.has(n)).concat(g))].sort((a, b) => a.localeCompare(b, 'de')); }
export const debts = () => of('sc:', cleanDebt);
export const pay = () => cleanPay(store.cfg('pay', null));
export const templates = () => of('vl:', (id, v) => (typeof v.title === 'string' && v.title.trim() ? { ...v, id } : null)).sort((a, b) => a.title.localeCompare(b.title, 'de'));
export const paired = () => { const c = store.cfg('pair', null); return c && c.p ? c : null; };
export const wxOn = day => { const p = store.cfg('wx', null), w = X.wx; return p && w && w.lat === p.lat && w.lon === p.lon && w.d && w.d[day] || null; };
export const shown = l => l.filter(i => !ui.off.has(i.area));
export function weekMinutes(start) {
  const sum = {};
  for (let i = 0; i < 7; i++) { const m = areaMinutes(dayItems(addDays(start, i))); for (const k in m) sum[k] = (sum[k] || 0) + m[k]; }
  return sum;
}
export const exams = () => { const t = today(), max = addDays(t, 30); return store.events.filter(e => e.kind).map(e => ({ ev: e, title: e.title, kind: e.kind, day: nextOcc(e, t, 31) })).filter(x => x.day && x.day <= max).sort((a, b) => (a.day < b.day ? -1 : 1)); };
export const sortTasks = l => l.sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : b.prio - a.prio || (a.title < b.title ? -1 : 1));

const P = {
  today: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  tasks: '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>', stats: '<path d="M5 20v-7M12 20V4M19 20v-10"/>', profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  schule: '<path d="M6 20V10a6 6 0 0 1 12 0v10zM9.5 4.5V3h5v1.5M6 14h12M10 14v2.5h4V14"/>', gym: '<path d="M3 12h1.5M19.500 12H21M7.500 12h9M4.500 9v6M7.500 6.500v11M16.500 6.500v11M19.500 9v6"/>',
  freunde: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19.500a6 6 0 0 1 12 0M15.500 5.600a3.200 3.200 0 0 1 0 5.800M17.500 14.300a6 6 0 0 1 3.500 5.200"/>', freundin: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',
  arbeit: '<rect x="3.500" y="7.500" width="17" height="12" rx="2.500"/><path d="M9 7.500V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.500M3.500 12.500h17"/>', volley: '<circle cx="12" cy="12" r="8.500"/><path d="M12 12c0-4 2-7 5-8M12 12c-3.500 2-7 2-8.300 0M12 12c3.500 2 5.500 5 4.500 7.500M8 4.500c-1.500 2.500-1 5.500 4 7.500"/>',
  familie: '<path d="M4 11l8-7 8 7v9H4zM12 17.500s-3-1.800-3-3.700a1.600 1.600 0 0 1 3-.8 1.600 1.600 0 0 1 3 .8c0 1.900-3 3.700-3 3.700z"/>', sonst: '<circle cx="6" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18" cy="12" r="1.300"/>',
  mail: '<rect x="3.500" y="5.500" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>', note: '<path d="M6 3.500h9l4 4v13H6zM15 3.500v4h4M9 12h7M9 15.500h7"/>', bill: '<path d="M6 3.500l2 1.500 2-1.500 2 1.500 2-1.500 2 1.500 2-1.500v17l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500-2 1.500zM9 9.500h6M9 13h6"/>', pin: '<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500M12 14v2.500"/>', chev: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>', cloud: '<path d="M7 18.500a4 4 0 0 1-.5-8A6 6 0 0 1 18 11.500a3.500 3.500 0 0 1-.5 7z"/>', save: '<path d="M12 4v10M8 10.500l4 4 4-4M5 19.500h14"/>', moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', find: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>', gift: '<rect x="4" y="10" width="16" height="10" rx="1.500"/><path d="M3 7h18v3H3zM12 7v13M12 7c-5 0-5-4-2.500-4S12 7 12 7s0-4 2.500-4 2.500 4-2.500 4"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', tag: '<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.500" cy="8.500" r="1"/>'
};
export const ic = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || P.sonst) + '</svg>';
export const cv = id => '--c:var(--a-' + area(id).id + ')';
export function paintAreas() {
  const light = store.cfg('look', 'dark') === 'light', r = document.documentElement;
  r.dataset.theme = light ? 'light' : 'dark';
  areas().forEach(a => r.style.setProperty('--a-' + a.id, COLORS[a.color][light ? 1 : 0]));
  document.querySelector('meta[name=theme-color]').content = light ? '#F1EFF7' : '#08070F';
}
