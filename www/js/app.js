/* Start, Bedienung und Abgleich */
import { store, X, ui, today, area, grades, gscale, wsOf, noteId, noteText, goals, bdays, dayItems, ic, paintAreas, rd, wr, gymTimes, goalOf, exams, abos, morCfg, abfCfg, spends } from './ctx.js';
import { TABS, vToday, vCal, vTasks, vStats, vProfile, streakNow } from './views.js';
import { sheetHtml, quickResult, quickPrev, needText } from './sheets.js';
import { findHtml } from './life.js';
import { lifeActs, weather, syncPair, wxSearch } from './acts.js';
import { extraActs, ekAdd, simText } from './extra.js';
import { cashActs, cashInput, spendAnswer } from './cash.js';
import { cleanPics, scanActs, scanInput, sharedPic } from './scan.js';
import { mailActs, mails } from './mail.js';
import { noteAdd, placeActs, placeInput, placeMissing, placesBack, placesSoon } from './places.js';
import { deadline } from './spend.js';
import { hamLook } from './hamster.js';
import { parseMessage } from './message.js';
import { isBday, bdayText } from './people.js';
import { uid, editSeries, removeSeries, clashes, cleanEvent, cleanSubs } from './events.js';
import { AREA_IDS } from './areas.js';
import { addDays, diffDays, dow, isDay, isTime, toMin, toTime, ymd, parseDay } from './dates.js';
import { Cloud, merge, PARTS, G_CID } from './sync.js';
import { pull, emptyUp, importOld } from './upcurve.js';
import { pull as pullUntis, pullSubjects, parseQR, cleanLogin, untisItems, replaced, nextLesson, seenOff, subjects } from './untis.js';
import { shiftHalf, share, level, num } from './grades.js';
import { reminders, schedule, canRemind, morningText } from './remind.js';

const $ = s => document.querySelector(s), RM = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const V = { today: vToday, cal: vCal, tasks: vTasks, stats: vStats, profile: vProfile };
const native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

/* ---------- Zeichnen ---------- */
let lastTab = '';
function render() {
  const s = X.sync, a = X.cloud.auth, st = $('.wk-s'), keep = st ? st.scrollTop : -1, ek = $('#ekin,#noin'), ekv = ek ? [ek.value, document.activeElement === ek, ek.id] : null;
  const cls = !a ? '' : s.busy ? 'busy' : s.err ? 'err' : s.st;
  $('#top').innerHTML = '<div class="brand">PLA<b>NER</b></div><div class="top-r">' + (streakNow() ? '<span class="pill" title="Gym-Streak aus Upcurve">🔥 ' + streakNow() + '</span>' : '') + '<button class="sync ' + cls + '" data-act="account"><i></i>' + (!a ? 'Nur auf dem Gerät' : s.err || s.ask ? 'Prüfen' : s.st === 'off' ? 'Offline' : s.busy ? 'Abgleich' : 'Gesichert') + '</button><button class="ib" data-act="find" aria-label="Suche">' + ic('find') + '</button></div>';
  $('#main').innerHTML = V[ui.tab]();
  $('#nav').innerHTML = TABS.map(t => '<a href="#' + t[0] + '"' + (ui.tab === t[0] ? ' aria-current="page"' : '') + '>' + ic(t[0]) + t[1] + '</a>').join('');
  const g = $('.wk-s'); if (g) g.scrollTop = keep >= 0 ? keep : (7.5 - g.dataset.from) * g.dataset.px;
  /* Halb Getipptes in der Einkaufsliste oder in den Notizen übersteht das Neuzeichnen */
  const en = $('#ekin,#noin'); if (ekv && en && en.id === ekv[2]) { en.value = ekv[0]; if (ekv[1]) en.focus({ preventScroll: true }); }
  if (lastTab !== ui.tab) { lastTab = ui.tab; scrollTo(0, 0); }
}
let hist = false, skipPop = 0, shown = '';
function paintSheet() {
  const box = $('#sheet'), old = box.querySelector('.sheet'), y = old ? old.scrollTop : 0, id = ui.sheet ? ui.sheet.t : '';
  box.innerHTML = sheetHtml(); const n = box.querySelector('.sheet');
  if (n) { if (id === shown) n.scrollTop = y; else { n.classList.add('anim'); if (!shown) box.querySelector('.scrim').classList.add('anim'); } }
  shown = id; document.documentElement.style.overflow = id ? 'hidden' : ''; $('#toast').classList.toggle('up', !!id);
  ['.wrap', 'nav', '#fab'].forEach(s => { $(s).inert = !!id; });
}
let opener = null;
function open(t, d = {}, x = {}) {
  /* Ein gerade geschlossenes Sheet geht noch im Verlauf zurück: erst danach öffnen */
  if (skipPop) { addEventListener('popstate', () => open(t, d, x), { once: true }); return; }
  if (!ui.sheet) { opener = document.activeElement; $('#toast').hidden = true; }
  ui.sheet = { t, d, ...x }; if (!hist) { hist = true; history.pushState({ sh: 1 }, ''); }
  paintSheet(); const f = t === 'quick' ? $('#q') : $('#sheet .sheet-h button'); if (f) f.focus({ preventScroll: true });
}
function close() {
  if (!ui.sheet) return; ui.sheet = null; paintSheet(); render();
  if (hist) { hist = false; skipPop++; history.back(); }
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}
addEventListener('popstate', () => { if (skipPop) { skipPop--; return; } if (ui.sheet) { hist = false; ui.sheet = null; paintSheet(); render(); } else route(); });
function route() { const h = location.hash.slice(1); ui.tab = V[h] ? h : 'today'; render(); }
function go(tab) { ui.tab = tab; history.replaceState(null, '', '#' + tab); render(); }

function toast(msg, undo) {
  const t = $('#toast'); t.textContent = msg; if (undo) { const b = document.createElement('button'); b.dataset.act = 'undo'; b.textContent = 'Rückgängig'; t.append(b); }
  t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 3500);
}
function cheer(msg) { ui.cheer = Date.now() + 2600; ui.cheerMsg = msg; setTimeout(() => { if ((ui.tab === 'today' || ui.tab === 'stats') && !ui.sheet) render(); }, 2700); }
const fail = m => { ui.sheet.err = m; paintSheet(); };

/* ---------- Formulare ---------- */
function evDraft(e, occ) {
  const r = e.rep;
  return { id: e.id || '', occ: occ || e.day, title: e.title || '', area: e.area || 'sonst', allDay: !e.start, day: occ || e.day, dayEnd: e.dayEnd || '', start: e.start || '', end: e.end || '', place: e.place || '', note: e.note || '', kind: e.kind || '',
    repeat: !r ? 'none' : r.f === 'daily' ? 'daily' : r.n === 2 ? 'biweekly' : 'weekly', wd: r && r.wd && r.wd.length ? r.wd.slice() : [dow(occ || e.day)], until: r && r.until || '', wasRep: !!r, brk: e.brk || '', share: !!e.share, remind: e.remind == null ? 'std' : String(e.remind), pauses: (e.pauses || []).slice(), pFrom: '', pTo: '' };
}
function evSave() {
  const d = ui.sheet.d;
  if (!d.title.trim()) return fail('Gib einen Titel ein.');
  if (!isDay(d.day)) return fail('Wähle ein Datum.');
  if (!d.allDay && !isTime(d.start)) return fail('Wähle eine Uhrzeit oder „Ganztägig“.');
  if (!d.allDay && !isTime(d.end)) d.end = toTime(toMin(d.start) + 60);
  if (!d.allDay && d.start === d.end) return fail('Beginn und Ende sind gleich.');
  if (d.allDay && d.repeat === 'none' && d.dayEnd && d.dayEnd < d.day) return fail('Das Ende liegt vor dem Anfang.');
  if (d.repeat !== 'none' && d.until && d.until < d.day) return fail('Die Wiederholung endet vor dem Termin.');
  const wk = d.repeat === 'weekly' || d.repeat === 'biweekly'; if (wk && !d.wd.length) return fail('Wähle mindestens einen Wochentag.');
  const rep = d.repeat === 'none' ? null : { f: wk ? 'weekly' : 'daily', wd: wk ? d.wd.slice() : [], n: d.repeat === 'biweekly' ? 2 : 1, until: isDay(d.until) ? d.until : '' };
  const p = { title: d.title.trim(), area: d.area, day: d.day, dayEnd: d.allDay && !rep ? d.dayEnd : '', start: d.allDay ? '' : d.start, end: d.allDay ? '' : d.end, place: d.place.trim(), note: d.note.trim(), kind: d.kind, rep, remind: d.remind === 'std' ? null : +d.remind, pauses: d.pauses, brk: d.area === 'arbeit' ? +d.brk || 0 : 0, share: !!d.share };
  const ev = d.id && store.events.find(e => e.id === d.id);
  if (!ev) return commit([{ id: uid(), skip: [], ...p }], 'Eingetragen', p.day);
  if (ev.rep) return open('scope', {}, { ev, occ: d.occ, patch: p });
  /* Aus einem Einzeltermin wird eine Serie: ab dem gewählten Tag */
  commit([{ ...ev, ...p }], 'Gespeichert', p.day);
}
/* Speichern, dann auf Überschneidungen am betroffenen Tag hinweisen */
function commit(events, msg, day) {
  const no = ui.sheet && ui.sheet.no, ids = events.filter(e => !e.del).map(e => e.id), ok = store.put({ events: events.map(e => (e.del ? e : cleanEvent(e, AREA_IDS))).filter(Boolean), ...(no ? { core: [{ id: no, del: true }] } : {}) });
  close(); if (!ok) return;
  let extra = '';
  if (day) { const l = dayItems(day), c = clashes(l), me = l.find(i => i.ev && ids.includes(i.ev.id) && c.has(i)), o = me && l.find(i => i !== me && !i.allDay && i.s < me.e && me.s < i.e); if (o) extra = ', überschneidet sich mit „' + o.title.slice(0, 30) + '“'; }
  toast(msg + extra, true);
}
function quickSave() {
  const p = quickResult(); if (p.type === 'note') { if (!p.text.trim()) return fail('Tippe ein, was du dir merken willst.'); noteAdd(p.text); close(); toast('Notiz gemerkt', true); return; } if (!p.title) return fail('Tippe ein, was ansteht.');
  if (p.type === 'task') { store.put({ tasks: [{ id: uid(), title: p.title.slice(0, 200), area: p.area, due: p.day, prio: p.prio, note: '', done: false, doneAt: 0, ...(p.ort ? { ort: p.ort.id } : {}) }] }); close(); toast('Aufgabe angelegt', true); if (p.ort) ortCheck(); }
  else { ui.day = p.day; commit([{ id: uid(), title: p.title, area: p.area, day: p.day, dayEnd: p.dayEnd, start: p.start, end: p.end, kind: p.kind, rep: p.rep, place: '', note: '', skip: [], pauses: [], remind: null }], 'Eingetragen', p.day); }
}
const dec = s => (String(s).trim() ? +String(s).replace(',', '.') : NaN);
const openSub = n => open('sub', { n, target: goalOf(n) == null ? '' : String(goalOf(n)).replace('.', ','), kind: 's', w: '1', ws: wsOf(n) });
const step = (day, n) => { if (ui.cal === 'week') return addDays(day, 7 * n); const d = parseDay(day.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); return ymd(d); };

/* ---------- Aktionen ---------- */
const ACT = {
  close, undo: () => { ui.cheer = 0; if (store.undo()) toast('Rückgängig gemacht'); },
  'go-today': () => { ui.day = today(); render(); },
  quick: el => open('quick', { text: '', day: el.dataset.day || (ui.tab === 'cal' && ui.day !== today() ? ui.day : ''), s: el.dataset.s != null ? +el.dataset.s : null, over: ui.tab === 'tasks' && ui.tl === 'notes' ? { type: 'note' } : {} }, { mic: micOk() }),
  slot: (el, e) => { const r = el.getBoundingClientRect(), w = $('.wk-s').dataset, m = e.detail ? Math.floor(((e.clientY - r.top) / w.px + +w.from) * 2) * 30 : 720; ui.day = el.dataset.day; render(); open('quick', { text: '', day: el.dataset.day, s: Math.min(1410, Math.max(0, m)), over: {} }, { mic: micOk() }); },
  mic,
  tomorrow: el => { const id = el.dataset.id; close(); toTomorrow(id); },
  'q-save': quickSave,
  'q-more': () => { const p = quickResult(); if (p.type === 'note') open('note', { id: '', t: p.text.trim() }); else if (p.type === 'task') open('task', { id: '', title: p.title, area: p.area, due: p.day, prio: String(p.prio), note: '', subs: [], sub: '', ort: p.ort ? p.ort.id : '' }); else open('ev', evDraft(p, p.day)); },
  ev: el => { const e = store.events.find(x => x.id === el.dataset.id); if (e) open('ev', evDraft(e, el.dataset.day)); },
  'ev-save': evSave,
  'ev-del': () => { const d = ui.sheet.d, ev = store.events.find(e => e.id === d.id); if (!ev) return close(); if (ev.rep) open('scope', {}, { ev, occ: d.occ, del: true }); else commit(removeSeries(ev, d.occ, 'all'), 'Gelöscht'); },
  scope: el => { const s = ui.sheet, v = el.dataset.v; if (s.del) commit(removeSeries(s.ev, s.occ, v), 'Gelöscht'); else commit(editSeries(s.ev, s.occ, s.patch, v), 'Gespeichert', s.patch.day); },
  wd: el => { const d = ui.sheet.d, w = +el.dataset.w; d.wd = d.wd.includes(w) ? d.wd.filter(x => x !== w) : d.wd.concat(w); paintSheet(); },
  pick: el => { const s = ui.sheet; if (s.t === 'quick') { s.d.over.area = el.dataset.id; $('#qprev').innerHTML = quickPrev(); } else { s.d.area = el.dataset.id; paintSheet(); } },
  seg: el => { const { k, v } = el.dataset; if (k === 'type') { ui.sheet.d.over.type = v; $('#qprev').innerHTML = quickPrev(); } else { store.setCfg('look', v); paintAreas(); paintSheet(); } },
  /* Pausen gelten für die ganze Serie und werden sofort gespeichert */
  'pause-add': () => { const d = ui.sheet.d; if (!isDay(d.pFrom) || !isDay(d.pTo) || d.pTo < d.pFrom) return fail('Wähle für die Pause ein gültiges Von und Bis.'); d.pauses = d.pauses.concat({ from: d.pFrom, to: d.pTo }); d.pFrom = d.pTo = ''; pauseSave(d, 'Pause eingetragen'); },
  'pause-del': el => { const d = ui.sheet.d; d.pauses = d.pauses.filter((_, i) => i !== +el.dataset.i); pauseSave(d, 'Pause entfernt'); },
  tick: el => { const t = store.tasks.find(x => x.id === el.dataset.id); if (!t) return; const done = !t.done; if (!done) ui.cheer = 0; else cheer('Erledigt! „' + t.title.slice(0, 40) + '“ ist weg. 🎉'); store.put({ tasks: [{ ...t, done, doneAt: done ? Date.now() : 0 }] }); toast(done ? 'Erledigt' : 'Wieder offen', true); },
  task: el => { const t = store.tasks.find(x => x.id === el.dataset.id); if (t) open('task', { id: t.id, title: t.title, area: t.area, due: t.due, prio: String(t.prio), note: t.note, subs: cleanSubs(t.subs), sub: '', ort: t.ort || '' }); },
  'task-save': () => { const d = ui.sheet.d, no = ui.sheet.no; if (!d.title.trim()) return fail('Gib einen Titel ein.'); const o = store.tasks.find(x => x.id === d.id) || { id: uid(), done: false, doneAt: 0 }; store.put({ tasks: [{ ...o, title: d.title.trim(), area: d.area, due: isDay(d.due) ? d.due : '', prio: +d.prio, note: d.note.trim(), subs: d.sub.trim() ? cleanSubs(d.subs.concat({ t: d.sub, d: false })) : d.subs, ort: d.ort || '' }], ...(no ? { core: [{ id: no, del: true }] } : {}) }); close(); toast('Gespeichert', true); if (d.ort) ortCheck(); },
  'task-del': () => { store.put({ tasks: [{ id: ui.sheet.d.id, del: true }] }); close(); toast('Gelöscht', true); },
  gym: el => { const from = el.dataset.day, x = store.cfg('gx:' + from, null), t = (x && x.s ? x : gymTimes()[dow(from)]) || {}; open('gym', { from, done: !!el.dataset.done, to: x && x.to || from, s: t.s || '', e: t.e || '', all: !t.s, has: !!x }); },
  'gym-save': () => {
    const d = ui.sheet.d; if (!isDay(d.to) || !isTime(d.s) || !isTime(d.e) || d.e <= d.s) return fail('Wähle Datum, Beginn und ein späteres Ende.');
    const core = []; if (d.all) core.push({ id: 'gymTimes', val: { ...gymTimes(), [dow(d.from)]: { s: d.s, e: d.e } } });
    core.push({ id: 'gx:' + d.from, val: d.all && d.to === d.from ? null : { to: d.to, s: d.s, e: d.e } }); store.put({ core }); close(); toast('Gespeichert', true);
  },
  'gym-hide': () => { store.put({ core: [{ id: 'gx:' + ui.sheet.d.from, val: { hide: true } }] }); close(); toast('Training ausgeblendet', true); },
  'gym-reset': () => { store.put({ core: [{ id: 'gx:' + ui.sheet.d.from, val: null }] }); close(); toast('Zurückgesetzt', true); },
  gymtimes: () => { const t = gymTimes(), d = {}; for (let w = 0; w < 7; w++) { d['s' + w] = t[w] ? t[w].s : ''; d['e' + w] = t[w] ? t[w].e : ''; } open('gymtimes', d); },
  'gymtimes-save': () => { const d = ui.sheet.d, o = {}; for (let w = 0; w < 7; w++) { const s = d['s' + w], e = d['e' + w]; if (!s && !e) continue; if (!isTime(s) || !isTime(e) || e <= s) return fail('Jeder Tag braucht einen Beginn und ein späteres Ende.'); o[w] = { s, e }; } store.setCfg('gymTimes', o); close(); toast('Gespeichert'); },
  lesson: el => { const { id, day } = el.dataset, l = untisItems(X.un, day).find(x => x.id === id); if (l) open('lesson', { id, day, note: noteText(noteId(day, l.s, l.title)), hw: '', due: nextLesson(X.un, l.title, day) }); },
  'lesson-save': () => {
    const d = ui.sheet.d, l = untisItems(X.un, d.day).find(x => x.id === d.id); if (!l) return close(); const hw = d.hw.trim(), n = noteId(d.day, l.s, l.title), ch = {};
    if (hw && !isDay(d.due)) return fail('Wähle, bis wann die Hausaufgabe fertig sein soll.');
    if (d.note.trim() !== noteText(n)) ch.core = [{ id: n, val: d.note.trim() }];
    if (hw) ch.tasks = [{ id: uid(), title: (l.title + ': ' + hw).slice(0, 200), area: 'schule', due: d.due, prio: 0, note: '', done: false, doneAt: 0 }];
    if (ch.core || ch.tasks) store.put(ch); close(); if (ch.core || ch.tasks) toast(hw ? 'Hausaufgabe angelegt' : 'Notiz gespeichert', true);
  },
  goals: () => { const g = goals(today()); open('goals', { g0: '', g1: '', g2: '', ...Object.fromEntries(g.map((x, i) => ['g' + i, x.t])) }); },
  'goals-save': () => { const d = ui.sheet.d, old = goals(today()), l = [d.g0, d.g1, d.g2].map(t => t.trim()).filter(Boolean).map(t => ({ t, d: old.some(o => o.t === t && o.d) })); store.put({ core: [{ id: 'dz:' + today(), val: l }] }); close(); toast(l.length ? 'Ziele gesetzt' : 'Ziele entfernt', true); },
  goal: el => { const l = goals(today()), g = l[+el.dataset.i]; if (!g) return; g.d = !g.d; if (!g.d) ui.cheer = 0; else cheer(l.every(x => x.d) ? 'Alle Tagesziele geschafft! Ich bin so stolz! 🎉' : '„' + g.t.slice(0, 40) + '“ geschafft! Weiter so!'); store.put({ core: [{ id: 'dz:' + today(), val: l }] }); },
  stat: el => { ui.stat = el.dataset.v; render(); }, 'hj-nav': el => { ui.hj = shiftHalf(ui.hj, +el.dataset.n); render(); }, absent: () => open('absent'),
  sub: el => openSub(el.dataset.n),
  grade: el => { const g = grades().find(x => x.id === el.dataset.id); open('grade', g ? { ...g, v: String(g.v).replace('.', ','), w: String(g.w) } : { id: '', sub: el.dataset.n || '', v: '', kind: el.dataset.k || 's', w: '1', title: '', day: today() }); },
  gkind: el => { ui.sheet.d.kind = el.dataset.v; paintSheet(); },
  'grade-save': () => {
    const d = ui.sheet.d, c = gscale(), v = dec(d.v); if (!d.sub.trim()) return fail('Trag das Fach ein.'); if (!isDay(d.day)) return fail('Wähle ein Datum.');
    if (!(v >= c.min && v <= c.max)) return fail('Der Wert muss zwischen ' + c.min + ' und ' + c.max + ' liegen.');
    if (!d.id && level(v, c) >= .6) cheer(v === (c.up ? c.max : c.min) ? 'Besser geht’s nicht! Das müssen wir feiern! 🎉' : num(v) + ' in ' + d.sub.trim() + '! Richtig stark! 🎉');
    store.put({ core: [{ id: d.id || 'gr:' + uid(), val: { sub: d.sub.trim(), v, kind: d.kind, w: +d.w, title: d.title.trim(), day: d.day } }] }); ui.hj = d.day; close(); toast('Note gespeichert', true);
  },
  'grade-del': () => { store.put({ core: [{ id: ui.sheet.d.id, del: true }] }); close(); toast('Gelöscht', true); },
  'ws-save': () => { const d = ui.sheet.d; store.setCfg('gw:' + d.n, share(d.ws)); openSub(d.n); },
  gset: () => { const g = store.cfg('grades', null) || {}; open('gset', { sys: g.sys || 'p15', min: g.min == null ? '' : String(g.min), max: g.max == null ? '' : String(g.max), up: g.up !== false, ws: share(g.ws) }); },
  'gset-save': () => { const d = ui.sheet.d, o = { sys: d.sys, ws: share(d.ws), up: d.up }; if (d.sys === 'own') { o.min = dec(d.min); o.max = dec(d.max); if (!(o.max > o.min)) return fail('Der größte Wert muss über dem kleinsten liegen.'); } store.setCfg('grades', o); close(); toast('Gespeichert'); },
  untis: () => open('untis', { host: '', school: '', user: '', key: '' }, { native: native() }), 'untis-new': () => { ui.sheet.d.anew = 1; paintSheet(); },
  'untis-save': () => { const d = ui.sheet.d, l = parseQR(d.host) || cleanLogin(d); if (!l) return fail('Prüfe die vier Angaben. Der Schlüssel besteht nur aus Buchstaben und den Ziffern 2 bis 7.'); untisJoin(async () => l); },
  'untis-scan': () => untisJoin(async () => { let r; try { r = await PN().scanQr(); } catch (e) { throw new Error(e.code === 'CANCEL' ? 'cancel' : 'Der Scanner lässt sich gerade nicht öffnen. Versuch es in einer Minute noch einmal oder trag die Angaben von Hand ein.'); } const l = parseQR(r.text); if (!l) throw new Error('Das ist kein QR-Code aus Untis.'); return l; }),
  'untis-now': async () => { const s = ui.sheet; s.busy = true; paintSheet(); await untis(true); s.busy = false; if (ui.sheet !== s) return; if (X.un && X.un.err) return paintSheet(); close(); toast('Stundenplan aktualisiert'); },
  'untis-off': () => { X.un = null; localStorage.removeItem('planer.untis'); watch(null); close(); toast('Untis getrennt'); planSoon(); },
  areas: () => open('areas'), area: el => { const a = area(el.dataset.id); open('area', { id: a.id, name: a.name, color: a.color, goal: a.goal || '' }); },
  color: el => { ui.sheet.d.color = el.dataset.v; paintSheet(); },
  'area-save': () => { const d = ui.sheet.d; store.setCfg('area:' + d.id, { name: d.name.trim(), color: d.color, goal: +String(d.goal).replace(',', '.') || 0 }); paintAreas(); open('areas'); },
  look: () => open('look'), reminders: () => open('reminders'), 'rem-ask': async () => { const r = await plan(true); toast(r === 'ok' ? 'Erinnerungen sind an' : 'Benachrichtigungen sind in Android ausgeschaltet'); },
  filter: el => { const i = el.dataset.id; ui.off.has(i) ? ui.off.delete(i) : ui.off.add(i); const c = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = c; },
  cal: el => { ui.cal = el.dataset.v; render(); }, day: el => { ui.day = el.dataset.day; render(); },
  'cal-nav': el => { ui.day = step(ui.day, +el.dataset.n); render(); }, 'bil-nav': el => { ui.bil = addDays(ui.bil, 7 * el.dataset.n); render(); },
  'show-done': () => { ui.done = !ui.done; render(); },
  ham: () => { ui.ham++; ui.cheer = 0; render(); const h = $('.ham'); if (h && !RM()) { h.classList.remove('cheer'); h.classList.add('hop'); } },
  account: () => open('account', { email: '', pw: '' }), 'sync-now': () => { sync(); toast('Wird abgeglichen'); close(); },
  'sync-pick': el => { X.sync.ask = ''; const v = el.dataset.v; close(); sync(v); },
  logout: () => { X.cloud.signOut(); X.up = emptyUp(); wr('planer.up', X.up); X.sync = { st: '', err: '', ask: '' }; X.pair = null; localStorage.removeItem('planer.pair'); close(); toast('Abgemeldet'); },
  google, old: () => open('old'), 'old-save': () => { const o = importOld(X.up), have = new Set(store.d.events.concat(store.d.tasks).map(x => x.id)), f = l => l.filter(x => !have.has(x.id)); store.put({ events: f(o.events), tasks: f(o.tasks), core: [{ id: 'oldDone', val: true }] }); close(); toast('Übernommen', true); },
  'old-no': () => { store.setCfg('oldDone', true); close(); },
  export: backup, import: () => $('#file').click()
};
const K = { open, close, fail, toast, render, go, native, paint: paintSheet, plan: () => plan(true), sync: () => sync(), openEv: (e, day, x) => open('ev', evDraft(e, day), x), back: () => (ui.sheet.from === 'bdays' ? open('bdays') : close()) };
Object.assign(ACT, lifeActs(K), extraActs(K), cashActs(K), scanActs(K), placeActs(K), mailActs(K)); K.acts = ACT;
/* Ohne Standort „Immer“ käme keine Erinnerung am Ort */
async function ortCheck() { if (await placeMissing() && !ui.sheet) ACT.orte(); }
function toTomorrow(id) { const t = store.tasks.find(x => x.id === id); if (!t || t.done) return; store.put({ tasks: [{ ...t, due: addDays(today(), 1) }] }); toast('Auf morgen verschoben', true); }
function pauseSave(d, msg) { const ev = store.events.find(e => e.id === d.id); if (ev) store.put({ events: [{ ...ev, pauses: d.pauses }] }); ui.sheet.err = ''; paintSheet(); toast(msg); }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) { const f = ACT[el.dataset.act]; if (el.dataset.act === 'undo') $('#toast').hidden = true; if (f) f(el, e); return; }
  const a = e.target.closest('nav a'); if (a) { e.preventDefault(); const t = a.hash.slice(1); if (t === 'cal' && ui.tab !== 'cal') ui.day = today(); go(t); }
});
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.d; if (el.dataset && el.dataset.q) { scanInput(el, K); return; } if (el.dataset && el.dataset.b) { cashInput(el, K); return; } if (!k || !ui.sheet) return;
  ui.sheet.d[k] = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'q' && ui.sheet.t === 'find') { $('#found').innerHTML = findHtml(); return; }
  if (cashInput(el, K) || scanInput(el, K) || placeInput(el, K)) return;
  if (ui.sheet.t === 'sim') { $('#simout').innerHTML = simText(); return; }
  if (k === 'text') { $('#qprev').innerHTML = quickPrev(); return; }
  if (ui.sheet.t === 'sub') { $('#need').innerHTML = needText(); return; }
  if (k === 'start' && isTime(el.value) && $('[data-d=end]') && !ui.sheet.d.end) { ui.sheet.d.end = $('[data-d=end]').value = toTime(toMin(el.value) + 60); }
  if (k === 'day' && ui.sheet.t === 'ev' && isDay(el.value) && !ui.sheet.d.id && ui.sheet.d.wd.length === 1) ui.sheet.d.wd = [dow(el.value)];
  if (el.dataset.re) paintSheet();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.watch && X.un) { X.un.quiet = !el.checked; wr('planer.untis', X.un); if (el.checked) { plan(true).then(r => { if (r === 'denied') toast('Benachrichtigungen sind in Android ausgeschaltet'); }); untis(true); } else watch(null); }
  if (el.dataset.mor) { const c = morCfg(), m = el.dataset.mor; if (m === 'on') { store.setCfg('mor', { ...c, on: el.checked }); if (el.checked) plan(true); paintSheet(); } else if (isTime(el.value)) store.setCfg('mor', { ...c, [m]: el.value }); }
  if (el.dataset.abf) { const c = abfCfg(); if (el.dataset.abf === 'on') { store.setCfg('abf', { ...c, on: el.checked }); if (el.checked) plan(true); paintSheet(); } else if (isTime(el.value)) store.setCfg('abf', { ...c, t: el.value }); }
  if (el.dataset.dbl) store.setCfg('gd:' + el.dataset.dbl, el.checked);
  if (el.dataset.abiq) { store.setCfg('abi', { ...(store.cfg('abi', null) || {}), q: el.value }); paintSheet(); }
  if (el.dataset.cfg) store.setCfg(el.dataset.cfg, el.checked);
  if (el.dataset.rem) { const off = new Set(store.cfg('remOff', ['gym'])); el.checked ? off.delete(el.dataset.rem) : off.add(el.dataset.rem); store.setCfg('remOff', [...off]); }
  if (el.id === 'file' && el.files[0]) el.files[0].text().then(t => { const n = store.import(t); paintAreas(); toast(n + (n === 1 ? ' Eintrag' : ' Einträge') + ' importiert', true); }).catch(x => toast(x.message)).finally(() => { el.value = ''; });
});
document.addEventListener('submit', async e => {
  e.preventDefault(); if (e.target.id === 'ekform') { const f = $('#ekin'), v = f.value; f.value = ''; ekAdd(v); $('#ekin').focus(); return; }
  if (e.target.id === 'noform') { const f = $('#noin'), v = f.value; f.value = ''; if (noteAdd(v)) $('#noin').focus(); return; }
  const s = ui.sheet; if (s && s.t === 'wx' && !s.busy) return wxSearch(K); if (!s || s.t !== 'account' || s.busy) return;
  await login(() => X.cloud.signIn(s.d.email.trim(), s.d.pw));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.id === 'q') { e.preventDefault(); quickSave(); } if (e.key === 'Enter' && e.target.dataset && e.target.dataset.d === 'sub' && ui.sheet && ui.sheet.t === 'task') { e.preventDefault(); ACT['sub-add'](); } });
/* Aufgabe nach links wischen: auf morgen */
let sw = null;
document.addEventListener('touchstart', e => { const r = e.target.closest('[data-tk]'); sw = r && e.touches.length === 1 ? { r, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false } : null; }, { passive: true });
document.addEventListener('touchmove', e => { if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y; if (!sw.on) { if (Math.abs(dy) > 10) { sw = null; return; } if (dx > -12) return; sw.on = true; sw.r.classList.add('swp'); } sw.dx = Math.min(0, dx); sw.r.style.transform = 'translateX(' + Math.max(-150, sw.dx) + 'px)'; }, { passive: true });
const swEnd = ok => { const s = sw; sw = null; if (!s || !s.on) return; s.r.style.transform = ''; s.r.classList.remove('swp'); if (ok && s.dx < -90) toTomorrow(s.r.dataset.tk); };
document.addEventListener('touchend', () => swEnd(true), { passive: true }); document.addEventListener('touchcancel', () => swEnd(false), { passive: true });
let tx = null;
document.addEventListener('touchstart', e => { tx = e.target.closest('#swipe') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => { if (!tx) return; const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { ui.day = step(ui.day, dx < 0 ? 1 : -1); render(); } }, { passive: true });

/* ---------- Sprache und geteilte Nachrichten ---------- */
const WebMic = () => window.SpeechRecognition || window.webkitSpeechRecognition, micOk = () => native() || !!WebMic();
const listen = () => new Promise((ok, no) => { const R = new (WebMic())(); let t = ''; R.lang = 'de-DE'; R.onresult = e => { t = e.results[0][0].transcript; }; R.onerror = e => no(Object.assign(new Error(e.error), { code: e.error === 'aborted' || e.error === 'no-speech' ? 'CANCEL' : 'ERR' })); R.onend = () => ok({ text: t }); R.start(); });
async function mic() {
  const s = ui.sheet; if (s.busy) return; s.busy = true; s.err = ''; paintSheet(); let r = {};
  try { r = native() ? await PN().speech() : await listen(); } catch (e) { if (e.code !== 'CANCEL') s.err = e.code === 'NONE' ? 'Auf dem Handy fehlt eine Spracherkennung, zum Beispiel die Google-App.' : 'Die Spracherkennung hat nicht geklappt. Prüfe Internet und Mikrofon-Erlaubnis.'; }
  s.busy = false; if (ui.sheet !== s) return; if (r.text) s.d.text = r.text; paintSheet();
}
function shared(text) {
  if (!String(text || '').trim()) return; const p = parseMessage(text);
  open('ev', evDraft({ ...p, id: '', place: '' }, p.day || today()), { hint: p.found ? 'Aus deiner Nachricht übernommen. Prüfe Datum und Uhrzeit, dann speichern.' : 'In der Nachricht steht kein Datum. Trag es hier ein.' });
}

/* ---------- Konto ---------- */
async function login(fn) {
  const s = ui.sheet; s.busy = true; s.err = ''; paintSheet();
  try { await fn(); s.busy = false; if (ui.sheet === s) close(); toast('Angemeldet'); sync(); } catch (x) { s.busy = false; if (ui.sheet === s) { s.err = x.message === 'cancel' ? '' : x.message; paintSheet(); } }
}
let gis = null;
const gisLoad = () => gis || (gis = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { gis = null; no(new Error('Google lädt nicht. Prüfe die Internetverbindung.')); }; document.head.append(s); }));
function google() {
  login(async () => {
    if (native()) {
      let r; try { r = await window.Capacitor.Plugins.PlanerNative.googleSignIn({ clientId: G_CID }); } catch (e) { throw new Error(e.code === 'CANCEL' ? 'cancel' : e.code === 'NONE' ? 'Auf dem Handy ist kein Google-Konto eingerichtet.' : 'Google ist für diese App noch nicht freigeschaltet. Nutze E-Mail und Passwort oder folge der Anleitung im README.'); }
      return X.cloud.signInGoogle('id_token=' + encodeURIComponent(r.idToken));
    }
    await gisLoad();
    const tk = await new Promise((ok, no) => window.google.accounts.oauth2.initTokenClient({ client_id: G_CID, scope: 'openid email profile', callback: t => (t && t.access_token ? ok(t.access_token) : no(new Error('Google-Anmeldung fehlgeschlagen.'))), error_callback: e => no(new Error(e && e.type === 'popup_closed' ? 'cancel' : 'Das Google-Fenster ließ sich nicht öffnen.')) }).requestAccessToken({ prompt: 'select_account' }));
    await X.cloud.signInGoogle('access_token=' + encodeURIComponent(tk));
  });
}
let again = false;
async function sync(choice) {
  const S = X.sync, c = X.cloud; if (!c.auth) return;
  if (S.busy) { again = true; return; }
  const id = c.auth.uid, last = rd('planer.uid', '');
  if (last !== id && !choice && PARTS.some(p => store.d[p].length)) { S.ask = '1'; render(); if (!ui.sheet) open('account', { email: '', pw: '' }); return; }
  S.busy = true; render(); const same = () => c.auth && c.auth.uid === id;
  try {
    const R = await Promise.all(PARTS.map(p => c.readOwn(p))); if (!same()) return;
    const push = {}, next = {}; let pulled = 0;
    PARTS.forEach((p, i) => { const m = merge(choice === 'cloud' ? [] : store.d[p], R[i]); next[p] = m.list; push[p] = m.push; pulled += m.pulled; });
    if (pulled || choice === 'cloud') { if (!store.replace(next)) throw new Error('Der Speicher auf dem Gerät ist voll.'); paintAreas(); }
    wr('planer.uid', id); await c.write(push); if (!same()) return;
    const up = await pull(c, X.up, today()); if (!same()) return;
    await syncPair(c, same); if (!same()) return;
    X.up = up; wr('planer.up', X.up); S.err = ''; S.st = 'ok'; if (pulled) { plan(); placesSoon(); }
  } catch (e) { if (e.offline) { S.st = 'off'; S.err = ''; } else { S.err = e.message || 'Abgleich fehlgeschlagen.'; } } finally { S.busy = false; render(); if (again || X.again) { again = X.again = false; later(500); } }
}
let tm = 0; const later = ms => { clearTimeout(tm); tm = setTimeout(sync, ms); };

/* ---------- Untis ---------- */
const PN = () => window.Capacitor.Plugins.PlanerNative;
const http = (url, data) => window.Capacitor.Plugins.CapacitorHttp.request({ url, method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, data, connectTimeout: 15000, readTimeout: 20000 });
/* Hintergrunddienst für Entfall einrichten (w = Angaben aus dem letzten Abruf) oder abschalten */
async function watch(w) {
  const u = X.un, seen = u && w ? u.weeks : null;
  try { await PN().untisWatch({ config: !u || !w || u.quiet ? '' : JSON.stringify({ host: u.host, school: u.school, user: u.user, key: u.key, ...w, seen: seenOff(seen, today()) }) }); } catch (e) { /* ältere App-Hülle */ }
}
/* Erst prüfen, ob der Zugang klappt, dann speichern. Der Schlüssel liegt nur verschlüsselt auf dem Gerät. */
async function untisJoin(get) {
  const s = ui.sheet; if (s.busy) return; s.busy = true; s.err = ''; paintSheet();
  try {
    const l = await get(), r = await pullUntis(http, l, {}, today()), key = (await PN().seal({ text: l.key })).data;
    if (ui.sheet !== s) return;
    X.un = { host: l.host, school: l.school, user: l.user, key, name: r.name, weeks: r.weeks, hol: r.hol, abs: r.abs, at: Date.now(), tried: Date.now(), err: '', stop: false }; watch(r.watch); plan(true);
    if (!wr('planer.untis', X.un)) toast('Der Speicher auf dem Gerät ist voll.'); else toast('Mit Untis verbunden');
    s.busy = false; close(); planSoon(); untis(true);
  } catch (e) { s.busy = false; if (ui.sheet === s) { s.err = e.message === 'cancel' ? '' : e.message; paintSheet(); } }
}
let unBusy = null;
/* Höchstens alle 10 Minuten; nach abgelehntem Zugang gar nicht mehr, damit Untis das Konto nicht sperrt */
function untis(force) {
  const u = X.un; if (!u || !native()) return; if (unBusy) return unBusy;
  if (!force && (u.stop || Math.abs(Date.now() - u.tried) < 6e5)) return;
  u.tried = Date.now();
  return (unBusy = (async () => {
    try {
      let key; try { key = (await PN().unseal({ data: u.key })).text; } catch (e) { throw Object.assign(new Error('Der gespeicherte Zugang ist nicht mehr lesbar. Verbinde Untis neu.'), { stop: true }); }
      const r = await pullUntis(http, { ...u, key }, u.weeks, today()); if (X.un !== u) return;
      Object.assign(u, { name: r.name, weeks: r.weeks, hol: r.hol, abs: r.abs || u.abs, at: Date.now(), err: '', stop: false }); watch(r.watch); planSoon();
      /* Höchstens einmal in der Woche auch die früheren Wochen nach Fächern durchsehen */
      const sy = today().slice(5) < '08-01' ? +today().slice(0, 4) - 1 : +today().slice(0, 4); if (u.sy !== sy) { u.subs = []; u.subsAt = 0; u.sy = sy; }
      u.subs = [...new Set((u.subs || []).concat(subjects({ weeks: r.weeks })))].slice(0, 100);
      if (!(Date.now() - u.subsAt < 6048e5)) { const l = await pullSubjects(http, { ...u, key }, today()).catch(() => null); if (X.un !== u) return; if (l) { u.subs = [...new Set(u.subs.concat(l))].slice(0, 100); u.subsAt = Date.now(); } }
    } catch (e) { if (X.un !== u) return; u.stop = !!e.stop; if (!e.offline || force) u.err = e.message; }
    wr('planer.untis', u); if (!ui.sheet) render();
  })().finally(() => { unBusy = null; }));
}

/* ---------- Backup und Erinnerungen ---------- */
async function backup() {
  const name = 'planer-backup-' + today() + '.json', text = store.export();
  try {
    if (native()) { const P = window.Capacitor.Plugins, f = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }); await P.Share.share({ title: name, files: [f.uri] }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { if (!/cancel/i.test(e.message || '')) toast('Export fehlgeschlagen'); }
}
let pt = 0;
function morning(day) {
  const c = morCfg(); if (!c.on) return null; const t = today(), n = [0, 6].includes(dow(day)) ? c.we : c.wd;
  return { min: toMin(n), title: 'Guten Morgen von ' + hamLook(X.up, t).name + '! 🐹', body: morningText(dayItems(day), store.tasks.filter(x => !x.done && x.due && (x.due === day || (day === t && x.due < t))).length, exams().filter(x => x.day >= day).map(x => ({ title: x.title, n: diffDays(day, x.day) }))) };
}
function evening(day) {
  const c = abfCfg(); if (!c.on || (day === today() && spends().some(x => x.day === day))) return null;
  return { min: toMin(c.t), title: hamLook(X.up, today()).name + ' fragt: Heute was ausgegeben?', body: 'Antworte einfach, zum Beispiel „7,50 Döner“.' };
}
const plan = ask => schedule(reminders(store.events, store.tasks, new Date(), store.cfg('remOff', ['gym']), { hide: (e, d) => replaced(X.un, e, d), school: d => untisItems(X.un, d), bday: d => bdays().filter(b => isBday(b, d)).map(b => bdayText(b, d)), morning, evening, abos: abos().map(a => ({ n: a.n, ...deadline(a, today()) })).filter(a => a.by) }), ask).catch(() => 'err');
const planSoon = () => { if (canRemind()) { clearTimeout(pt); pt = setTimeout(plan, 1200); } };

/* ---------- App-Sperre ---------- */
let away = 0, asking = false;
function lock() { if (!native() || !rd('planer.lock', false) || document.body.classList.contains('locked')) return; document.body.classList.add('locked'); const d = document.createElement('div'); d.id = 'lock'; d.innerHTML = '<div class="brand">PLA<b>NER</b></div>' + ic('lock') + '<p id="lockm" role="alert"></p><button class="btn primary">Entsperren</button>'; d.querySelector('button').onclick = unlock; document.body.append(d); }
function lockOff() { document.body.classList.remove('locked'); const d = $('#lock'); if (d) d.remove(); }
async function unlock() {
  if (asking || !document.body.classList.contains('locked')) return; asking = true;
  try { await PN().unlock(); lockOff(); } catch (e) {
    /* Ohne Displaysperre käme man nie wieder hinein */
    if (e.code === 'NONE') { localStorage.removeItem('planer.lock'); lockOff(); toast('App-Sperre aus: Dein Handy hat keine Displaysperre mehr.'); } else if ($('#lockm')) $('#lockm').textContent = e.code === 'CANCEL' ? '' : 'Das hat nicht geklappt. Versuch es noch einmal.';
  } finally { asking = false; }
}
document.addEventListener('visibilitychange', () => { const B = document.body.classList; if (document.hidden) { away = Date.now(); if (native() && rd('planer.lock', false)) B.add('veil'); return; } B.remove('veil'); if (away && !asking && Date.now() - away > 6e4) { lock(); unlock(); } });

/* ---------- Start ---------- */
X.cloud = new Cloud(rd('planer.auth', null), a => { if (a) wr('planer.auth', a); else localStorage.removeItem('planer.auth'); });
store.onChange = ok => { render(); if (!ok) toast('Speichern fehlgeschlagen: Der Speicher ist voll.'); later(2500); planSoon(); placesSoon(); };
lock(); paintAreas(); go('today');
if (store.bad) toast('Die gespeicherten Daten waren beschädigt. Eine Kopie wurde aufgehoben.');
addEventListener('storage', e => { if (e.key === 'planer.v1') { store.load(); paintAreas(); render(); } });
addEventListener('online', () => { later(300); untis(); });
addEventListener('offline', () => { if (X.cloud.auth) { X.sync.st = 'off'; render(); } });
let day0 = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (X.cloud.auth) sync(); return; } if (day0 !== today()) { day0 = ui.day = ui.bil = today(); } render(); later(300); planSoon(); placesSoon(); placesBack(K); untis(); mails(render); weather(render); });
setInterval(() => { if (document.hidden) return; if (!ui.sheet && (ui.tab === 'today' || ui.tab === 'cal') && !document.querySelector('main :focus')) render(); sync(); untis(); mails(render); weather(render); }, 60000);
sync(); planSoon(); placesSoon(true); untis(); mails(render); weather(render); cleanPics();
if (document.body.classList.contains('locked')) { PN().hidePreview({ on: true }).catch(() => {}); unlock(); }
if (canRemind() && (store.events.length || bdays().length)) plan(true);
if (native()) { try { window.Capacitor.Plugins.LocalNotifications.addListener('localNotificationActionPerformed', e => { const x = e.notification && e.notification.extra; if (!x || x.go !== 'spend') return; if (e.inputValue) spendAnswer(K, e.inputValue, x.day); else ACT.spend({ dataset: { day: x.day } }); }); } catch (e) { /* ohne Benachrichtigungen */ }
  try { PN().addListener('share', e => shared(e.text)); PN().addListener('shot', e => sharedPic(K, e)); } catch (e) { /* ältere App-Hülle */ } }
else if (location.search) { const q = new URLSearchParams(location.search); history.replaceState(null, '', location.pathname + '#today'); shared([q.get('title'), q.get('text')].filter(Boolean).join('\n')); }
if ('serviceWorker' in navigator && !native() && isSecureContext) navigator.serviceWorker.register('sw.js');
