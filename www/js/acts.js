/* Aktionen zu Vorlagen, Suche, Wetter, Geld, Geburtstagen und gemeinsamem Kalender.
   k = Werkzeuge aus app.js: open, close, fail, toast, paint, render, go, sync, native, commit */
import { store, X, ui, today, wr, area, bdays, debts, pay, templates, paired } from './ctx.js';
import { uid, cleanEvent, cleanSubs } from './events.js';
import { AREA_IDS } from './areas.js';
import { addDays, isDay, isTime, p2, parseDay, ymd } from './dates.js';
import { cleanDebt, wageIn, setWage } from './money.js';
import { cleanBday, readCode, newCode, isCode, showCode, pack, unpack, unpackShop } from './people.js';
import { places, forecast } from './weather.js';

const dec = s => (String(s).trim() ? +String(s).replace(',', '.') : NaN), com = v => String(v).replace('.', ',');
export const monthStep = (day, n) => { const d = parseDay(day.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); return ymd(d); };

let wxBusy = false;
export async function weather(render, force) {
  const p = store.cfg('wx', null); if (!p || wxBusy) return; const w = X.wx, same = w && w.lat === p.lat && w.lon === p.lon;
  if (!force && same && Math.abs(Date.now() - w.at) < 36e5) return;
  wxBusy = true; let d = same ? w.d : null; try { d = await forecast(p); } catch (e) { /* alter Stand bleibt, nächster Versuch in einer Stunde */ } finally { wxBusy = false; }
  X.wx = { lat: p.lat, lon: p.lon, at: Date.now(), d }; wr('planer.wx', X.wx); if (!ui.sheet) render();
}
/* Eigene Freigaben hochladen, die der anderen Person holen. Fehler hier stören den übrigen Abgleich nicht. */
export async function syncPair(c, same) {
  const cfg = store.cfg('pair', null); if (!cfg || (!cfg.p && !X.pair)) return;
  const keep = x => { X.pair = x; if (x) wr('planer.pair', x); else localStorage.removeItem('planer.pair'); }, old = X.pair && X.pair.p === cfg.p ? X.pair : { p: cfg.p, n: '', ev: [] };
  try {
    const list = !!store.cfg('ekShare', false), want = { p: cfg.p || '', n: cfg.n || '', e: cfg.p ? pack(store.events, today(), list ? store.d.core : null) : '[]' }, mine = await c.readShare(c.auth.uid); if (!same()) return;
    if (!mine || ['p', 'n', 'e'].some(k => mine[k] !== want[k])) await c.writeShare(want); if (!same()) return;
    if (!cfg.p) return keep(null);
    let o = null; try { o = await c.readShare(cfg.p); } catch (e) { if (e.status !== 403) throw e; } if (!same()) return;
    /* Kein Zugriff heißt: noch nicht verbunden oder wieder getrennt. Dann verschwinden die Termine auch hier. */
    const sl = o ? unpackShop(o.e, Date.now()) : []; if (list && store.take(sl)) X.again = true;
    keep(o ? { p: cfg.p, n: o.n.slice(0, 24), sl: sl.filter(x => !x.del).length, ev: unpack(o.e), st: 'ok', at: Date.now() } : { p: cfg.p, n: '', ev: [], st: 'wait', at: Date.now() });
  } catch (e) { if (!same() || e.offline) return; keep(e.status === 403 ? { ...old, ev: [], st: 'rules' } : { ...old, st: 'err', err: e.message }); }
}
/* Eigener Code: der aus Upcurve, sonst ein selbst angelegter */
export const myCode = () => { const a = X.up.pub && X.up.pub.code, b = store.cfg('pcode', ''); return isCode(a) ? a : isCode(b) ? b : ''; };
let making = false;
async function makeCode(k) {
  if (making) return; making = true; const id = X.cloud.auth.uid, show = m => { if (ui.sheet && ui.sheet.t === 'pair') { ui.sheet.err = m; k.paint(); } };
  try {
    /* Wer in Upcurve schon einen Code hat, behält ihn */
    const p = await X.cloud.req('/pub/' + id), u = p && p.fields && p.fields.code && p.fields.code.stringValue; if (isCode(u) && X.cloud.auth && X.cloud.auth.uid === id) { X.up.pub = { lv: 1, st: 0, ts: 0, ...X.up.pub, code: u }; return show(''); }
    const c = newCode(); await X.cloud.addCode(c); if (X.cloud.auth && X.cloud.auth.uid === id) { store.setCfg('pcode', c); show(''); } } catch (e) { show('Dein Code ließ sich nicht anlegen: ' + e.message); } finally { making = false; }
}
const rec = (p, id, val) => ({ core: [{ id: id || p + uid(), val }] });

export const lifeActs = k => {
  const D = () => ui.sheet.d, gone = () => { store.put({ core: [{ id: D().id, del: true }] }); k.back(); k.toast('Gelöscht', true); };
  const subsSave = () => { const d = D(), t = d.id && store.tasks.find(x => x.id === d.id); if (t) store.put({ tasks: [{ ...t, subs: d.subs }] }); ui.sheet.err = ''; k.paint(); };
  return {
    find: () => { k.open('find', { q: '' }); const f = document.querySelector('#find'); if (f) f.focus(); },
    goto: el => { ui.day = el.dataset.day; k.close(); k.go('cal'); },
    /* Unteraufgaben: bei bestehenden Aufgaben sofort gespeichert */
    'sub-tick': el => { const d = D(), i = +el.dataset.i; d.subs = d.subs.map((s, n) => (n === i ? { ...s, d: !s.d } : s)); subsSave(); },
    'sub-del': el => { const d = D(); d.subs = d.subs.filter((_, n) => n !== +el.dataset.i); subsSave(); },
    'sub-add': () => { const d = D(), t = d.sub.trim(); if (!t) return; if (d.subs.length >= 40) return k.fail('Mehr als 40 Punkte gehen nicht.'); d.subs = d.subs.concat({ t: t.slice(0, 200), d: false }); d.sub = ''; subsSave(); const f = document.querySelector('[data-d=sub]'); if (f) f.focus(); },
    /* Vorlagen */
    tpls: () => k.open('tpls'),
    'tpl-save': el => { const d = D(), task = el.dataset.v === 'task'; if (!d.title.trim()) return k.fail('Gib erst einen Titel ein.'); const v = { type: task ? 'task' : 'event', title: d.title.trim(), area: d.area, note: d.note.trim() }; if (task) { v.prio = +d.prio; v.subs = d.subs.map(s => ({ t: s.t, d: false })); } else Object.assign(v, { start: d.allDay ? '' : d.start, end: d.allDay ? '' : d.end, place: d.place.trim(), kind: d.kind, brk: +d.brk || 0 }); const old = templates().find(x => x.title === v.title && (x.type === 'task') === task); store.put(rec('vl:', old && old.id, v)); k.toast(old ? 'Vorlage aktualisiert' : 'Als Vorlage gespeichert', true); },
    'tpl-del': el => { store.put({ core: [{ id: el.dataset.id, del: true }] }); k.paint(); k.toast('Vorlage gelöscht', true); },
    tpl: el => {
      const v = templates().find(x => x.id === el.dataset.id), day = D().day || today(); if (!v) return;
      if (v.type === 'task') return k.open('task', { id: '', title: v.title, area: v.area, due: D().day || '', prio: v.prio ? '1' : '0', note: v.note || '', subs: cleanSubs(v.subs), sub: '' });
      const e = cleanEvent({ ...v, id: 'x', day }, AREA_IDS); if (e) k.openEv({ ...e, id: '' }, day);
    },
    /* Wetter */
    wx: () => k.open('wx', { q: '', l: null }),
    'wx-pick': el => { const { n, lat, lon } = D().l[+el.dataset.id]; store.setCfg('wx', { n, lat, lon }); k.close(); k.toast('Wetter für ' + n); weather(k.render, true); },
    'wx-off': () => { store.setCfg('wx', null); X.wx = null; localStorage.removeItem('planer.wx'); k.close(); k.toast('Wetter ausgeschaltet'); },
    /* Geburtstage */
    bdays: () => k.open('bdays'),
    bday: el => { const b = bdays().find(x => x.id === el.dataset.id), from = ui.sheet ? ui.sheet.t : ''; k.open('bday', b ? { id: b.id, name: b.name, dd: String(+b.d.slice(3)), mm: String(+b.d.slice(0, 2)), y: b.y || '', note: b.note } : { id: '', name: '', dd: '', mm: String(+today().slice(5, 7)), y: '', note: '' }, { from }); },
    'bday-save': () => { const d = D(), y = String(d.y).trim(), v = cleanBday('x', { name: d.name, d: p2(d.mm) + '-' + p2(d.dd || 0), y: +y || 0, note: d.note.trim() }); if (!d.name.trim()) return k.fail('Gib einen Namen ein.'); if (!v) return k.fail('Diesen Tag gibt es nicht.'); if (y && (!v.y || v.y > +today().slice(0, 4))) return k.fail('Prüfe das Geburtsjahr oder lass es leer.'); delete v.id; store.put(rec('bd:', d.id, v)); k.back(); k.toast('Gespeichert', true); },
    'bday-del': gone,
    /* Geld */
    'mon-nav': el => { ui.mon = monthStep(ui.mon, +el.dataset.n); k.render(); },
    debt: el => { const x = debts().find(y => y.id === el.dataset.id); k.open('debt', x ? { ...x, amt: com(x.amt) } : { id: '', who: '', amt: '', dir: 'in', note: '', day: today(), paid: false }); },
    'debt-save': () => { const d = D(), v = cleanDebt('x', { ...d, amt: dec(d.amt) }); if (!d.who.trim()) return k.fail('Trag ein, um wen es geht.'); if (!v || v.amt > 1e6) return k.fail('Gib einen Betrag ein, zum Beispiel 12,50.'); delete v.id; store.put(rec('sc:', d.id, v)); k.close(); k.toast('Gespeichert', true); },
    'debt-del': gone,
    'debt-paid': el => { const x = debts().find(y => y.id === el.dataset.id); if (!x) return; const { id, ...v } = x; store.put(rec('sc:', id, { ...v, paid: !v.paid })); k.toast(v.paid ? 'Wieder offen' : 'Beglichen', true); },
    pay: () => { const m = ui.mon.slice(0, 7), w = wageIn(pay(), m); k.open('pay', { m, w: w ? com(w) : '' }); },
    'pay-save': () => { const d = D(), w = dec(d.w); if (!(w > 0 && w <= 1000)) return k.fail('Gib einen Stundenlohn ein, zum Beispiel 13,50.'); store.setCfg('pay', setWage(pay(), d.m, Math.round(w * 100) / 100)); k.close(); k.toast('Lohn gespeichert'); },
    shift: () => { const { s, e, b } = pay().sh; k.open('shift', { m: ui.mon, s, e, b: b || '', pick: [] }); },
    'sh-nav': el => { const d = D(); d.m = monthStep(d.m, +el.dataset.n); k.paint(); },
    'sh-day': el => { const d = D(), x = el.dataset.day; d.pick = d.pick.includes(x) ? d.pick.filter(y => y !== x) : d.pick.concat(x); k.paint(); },
    'sh-save': () => {
      const d = D(), p = pay(), n = d.pick.length; if (!isTime(d.s) || !isTime(d.e) || d.s === d.e) return k.fail('Trag Beginn und Ende ein.'); if (!n) return k.fail('Tippe die Tage an, an denen du arbeitest.');
      const sh = { n: p.sh.n, s: d.s, e: d.e, b: Math.max(0, Math.min(600, +d.b || 0)) };
      store.put({ core: [{ id: 'pay', val: { ...p, sh } }], events: d.pick.slice().sort().map(day => cleanEvent({ id: uid(), title: sh.n || area('arbeit').name, area: 'arbeit', day, start: sh.s, end: sh.e, brk: sh.b }, AREA_IDS)) }); ui.mon = d.m; k.close(); k.toast(n === 1 ? 'Schicht eingetragen' : n + ' Schichten eingetragen', true);
    },
    /* Gemeinsamer Kalender */
    pair: () => { const c = store.cfg('pair', null) || {}; k.open('pair', { n: c.n || '', p: '' }); if (X.cloud.auth && !myCode()) makeCode(k); },
    'pair-code': async () => { const text = 'Mein Code für den gemeinsamen Kalender im Planer: ' + showCode(myCode()); try { if (k.native()) await window.Capacitor.Plugins.Share.share({ text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); k.toast('Kopiert'); } } catch (e) { if (!/cancel|abort/i.test((e.name || '') + e.message)) k.toast('Senden hat nicht geklappt'); } },
    'pair-save': async () => { const s = ui.sheet, d = D(); let p = readCode(d.p), n = d.n.trim(); if (!n) return k.fail('Trag deinen Namen ein.'); if (!p) return k.fail('Der Code hat 8 Zeichen, zum Beispiel K7MQ 4XPA.'); if (s.busy) return; if (isCode(p)) { s.busy = true; s.err = ''; k.paint(); let u = '', m = 'Zu diesem Code gibt es kein Konto. Prüfe, ob du dich vertippt hast.'; try { u = await X.cloud.findCode(p); } catch (e) { m = e.message; } s.busy = false; if (ui.sheet !== s) return; if (!u) return k.fail(m); p = u; } if (p === X.cloud.auth.uid) return k.fail('Das ist dein eigener Code.'); store.setCfg('pair', { p, n: n.slice(0, 24) }); X.pair = { p, n: '', ev: [], st: 'wait' }; wr('planer.pair', X.pair); k.paint(); k.sync(); },
    'pair-off': () => { const c = paired(); store.setCfg('pair', { p: '', n: c ? c.n : '' }); if (X.pair) { X.pair = { ...X.pair, ev: [], n: '', st: 'wait' }; wr('planer.pair', X.pair); } k.close(); k.toast('Verbindung getrennt'); k.sync(); },
    ptn: el => k.open('ptn', { id: el.dataset.id, day: el.dataset.day })
  };
};
export async function wxSearch(k) {
  const s = ui.sheet, q = s.d.q.trim(); if (!q) return k.fail('Trag einen Ort ein.'); s.busy = true; s.err = ''; k.paint();
  try { s.d.l = await places(q); if (!s.d.l.length) s.err = 'Diesen Ort kennt der Wetterdienst nicht.'; } catch (e) { s.err = e.message; } s.busy = false; if (ui.sheet === s) k.paint();
}
