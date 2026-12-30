/* Schnellnotizen und Aufgaben am Ort */
import { store, ui, today, esc, ic, notes, places, shop } from './ctx.js';
import { wrap, inp, sel, errLine } from './form.js';
import { uid } from './events.js';
import { parseQuick } from './parse.js';
import { relDay, ymd } from './dates.js';
const $ = s => document.querySelector(s), PN = () => window.Capacitor.Plugins.PlanerNative, native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

/* ---------- Notizen ---------- */
export const noteAdd = text => { const t = String(text).trim().slice(0, 4000); return !!t && store.put({ core: [{ id: 'no:' + uid(), val: { t, at: Date.now() } }] }); };
export function notesView() {
  const l = notes();
  return '<form class="row" id="noform"><input class="in grow" id="noin" aria-label="Neue Notiz" maxlength="4000" placeholder="Kurz festhalten …" autocomplete="off" enterkeyhint="done"><button class="btn primary" type="submit">Merken</button></form><div class="card list">' +
    (l.map(n => { const [a, ...b] = n.t.split('\n'); return '<button class="lrow" data-act="note" data-id="' + esc(n.id) + '"><span class="grow"><b class="nt">' + esc(a) + '</b><small>' + (b.join(' ').trim() ? esc(b.join(' ').trim().slice(0, 80)) + ' · ' : '') + relDay(ymd(n.at), today()) + '</small></span>' + ic('chev') + '</button>'; }).join('') || '<p class="empty">Noch keine Notizen. Schreib einfach los, sortieren kannst du später.</p>') + '</div>' + (l.length ? '<p class="muted small">Tippe eine Notiz an, um daraus eine Aufgabe oder einen Termin zu machen.</p>' : '');
}

/* ---------- Orte ---------- */
/* Orte, an denen etwas zu tun ist, mit den Texten für die Nachricht */
export function placeJobs() {
  const s = shop().filter(x => !x.d).map(x => x.t);
  return places().map(p => ({ id: p.id, n: p.n, r: p.r, pts: p.pts.map(x => ({ lat: x.lat, lon: x.lon })), lines: store.tasks.filter(t => !t.done && t.ort === p.id).map(t => t.title).concat(p.shop && s.length ? ['Einkaufen: ' + s.slice(0, 8).join(', ') + (s.length > 8 ? ' und mehr' : '')] : []).slice(0, 10) })).filter(p => p.lines.length && p.pts.length);
}
let last = null, tm = 0;
export function placesSoon(force) { if (!native()) return; clearTimeout(tm); tm = setTimeout(async () => { const c = JSON.stringify({ places: placeJobs() }); if (c === last && !force) return; try { await PN().placesSet({ config: c, force: !!force }); last = c; } catch (e) { /* ältere App-Hülle */ } }, 1000); }
/* Zuletzt bekannte Erlaubnis; das Fenster kann erst nach der Antwort aufgehen */
let perm = null;
const state = async () => { try { perm = await PN().placesState(); } catch (e) { perm = { loc: false, bg: false }; } return perm; };
/* Ort im Text einer Schnelleingabe: „Milch kaufen beim Supermarkt“ */
export const placeIn = text => { const t = text.toLowerCase(); return places().find(p => new RegExp('(?<!\\p{L})(?:bei|beim|im|in|am|an|zum|zur)\\s+(?:der\\s+|dem\\s+)?' + p.n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\p{L})', 'u').test(t)) || null; };
export const placeSel = d => (native() || places().length ? sel('Am Ort erinnern', 'ort', d, [['', 'Kein Ort']].concat(places().map(p => [p.id, esc(p.n)]), native() ? [['+', 'Neuer Ort …']] : [])) : '');
const permBox = s => (!s.native ? '<p class="muted small">Erinnert wirst du nur in der Android-App.</p>' : !perm || perm.bg ? '' : '<div class="card col"><b class="ct">Standort „Immer“ erlauben</b><p class="muted small">Sonst merkt dein Handy nicht, dass du da bist, wenn der Planer zu ist. Android fragt in zwei Schritten: erst „Bei Nutzung der App“, dann in den Einstellungen „Immer zulassen“. Der Planer speichert nicht, wo du bist.</p><button class="btn primary" data-act="ort-ask">Erlauben</button>' + (s.asked ? '<button class="btn" data-act="ort-set">Einstellungen öffnen</button>' : '') + '</div>');

export const PLACES = {
  note: s => { const d = s.d; return wrap(d.id ? 'Notiz' : 'Neue Notiz', '<textarea class="in nta" data-d="t" maxlength="4000" aria-label="Notiz">' + esc(d.t) + '</textarea>' + errLine(s) + '<div class="row"><button class="btn grow" data-act="note-task">Zur Aufgabe machen</button><button class="btn grow" data-act="note-ev">Zum Termin machen</button></div><div class="row">' + (d.id ? '<button class="btn danger" data-act="note-del">Löschen</button>' : '') + '<button class="btn primary grow" data-act="note-save">Speichern</button></div>'); },
  orte: s => { const l = places(), n = id => store.tasks.filter(t => !t.done && t.ort === id).length; return wrap('Orte', '<p class="muted small">Leg Orte an, zum Beispiel „Supermarkt“. In einer Aufgabe wählst du dann den Ort, und dein Handy meldet sich, wenn du etwa eine Minute dort bist.</p>' + permBox(s) + (l.length ? '<div class="card list">' + l.map(p => '<button class="lrow" data-act="ort" data-id="' + esc(p.id) + '">' + ic('pin') + '<span class="grow"><b>' + esc(p.n) + '</b><small>' + [p.pts.length === 1 ? '1 Adresse' : p.pts.length + ' Adressen', n(p.id) ? n(p.id) + (n(p.id) === 1 ? ' Aufgabe' : ' Aufgaben') : '', p.shop ? 'Einkaufsliste' : ''].filter(Boolean).join(' · ') + '</small></span>' + ic('chev') + '</button>').join('') + '</div>' : '') + (s.native ? '<button class="btn primary" data-act="ort">Ort anlegen</button>' : '')); },
  ort: s => {
    const d = s.d, b = s.busy ? ' disabled' : '';
    return wrap(d.id ? 'Ort' : 'Neuer Ort', inp('Name', 'n', d, 'text', 'maxlength="40" autocomplete="off" placeholder="Supermarkt"') + '<div class="field"><span>Adressen</span>' + (s.pts.length ? '<div class="card list">' + s.pts.map((p, i) => '<div class="lrow">' + ic('pin') + '<span class="grow">' + esc(p.t) + '</span><button class="ib" data-act="ort-x" data-i="' + i + '" aria-label="' + esc(p.t) + ' entfernen">' + ic('x') + '</button></div>').join('') + '</div>' : '') +
      (s.native ? '<button class="btn" data-act="ort-here"' + b + '>' + (s.busy ? 'Einen Moment …' : 'Ich bin gerade dort') + '</button><div class="row"><input class="in grow" data-d="q" aria-label="Adresse suchen" maxlength="120" value="' + esc(d.q) + '" placeholder="Straße, Hausnummer, Ort" autocomplete="off"><button class="btn" data-act="ort-find"' + b + '>Suchen</button></div>' + (s.found ? '<div class="card list">' + s.found.map((p, i) => '<button class="lrow" data-act="ort-take" data-i="' + i + '">' + ic('pin') + '<span class="grow">' + esc(p.t) + '</span></button>').join('') + '</div>' : '') : '<p class="muted small">Adressen legst du in der Android-App an.</p>') + '</div>' +
      sel('Wie nah?', 'r', d, [['150', 'Direkt dort (150 m)'], ['300', 'In der Nähe (300 m)'], ['600', 'In der Gegend (600 m)']]) + '<label class="sw"><span>Hier auch an die Einkaufsliste erinnern</span><input type="checkbox" data-d="shop"' + (d.shop ? ' checked' : '') + '></label>' + permBox(s) + errLine(s) + '<div class="row">' + (d.id ? '<button class="btn danger" data-act="ort-del">Löschen</button>' : '') + '<button class="btn primary grow" data-act="ort-save">Speichern</button></div>' + (s.native ? '<p class="muted small">Die Adresssuche läuft über Google. Mehrere Adressen gehen auch, zum Beispiel alle Supermärkte, in die du gehst.</p>' : ''));
  }
};
/* „Neuer Ort …“ in einer Aufgabe: der Entwurf bleibt erhalten */
export function placeInput(el, k) { const s = ui.sheet; if (!s || s.t !== 'task' || el.dataset.d !== 'ort' || el.value !== '+') return false; s.d.ort = ''; k.acts.ort({ dataset: {} }, null, { d: { ...s.d }, no: s.no }); return true; }

export const placeActs = k => {
  const D = () => ui.sheet.d, look = async () => { if (!native()) return; await state(); if (ui.sheet && ['orte', 'ort'].includes(ui.sheet.t)) k.paint(); };
  const add = p => { const s = ui.sheet; if (s.pts.length >= 10) return k.fail('Mehr als 10 Adressen gehen nicht.'); s.pts.push(p); s.found = null; s.d.q = ''; s.err = ''; k.paint(); };
  const wait = async f => { const s = ui.sheet; if (s.busy) return; s.busy = true; s.err = ''; k.paint(); let r = null; try { r = await f(); } catch (e) { s.err = { PERM: 'Dafür braucht der Planer deinen genauen Standort. Erlaube ihn in den Einstellungen.', OFF: 'Dein Handy kennt den Standort gerade nicht. Schalte den Standort ein.' }[e.code] || 'Das hat nicht geklappt. Prüfe die Internetverbindung.'; if (e.code === 'PERM') s.asked = true; } s.busy = false; if (ui.sheet !== s) return; k.paint(); return r; };
  const back = (b, id) => (b ? k.open('task', { ...b.d, ort: id }, { no: b.no }) : k.acts.orte());
  return {
    note: el => { const n = notes().find(x => x.id === el.dataset.id); k.open('note', n ? { id: n.id, t: n.t } : { id: '', t: '' }); },
    'note-save': () => { const d = D(), t = d.t.trim(); if (!t) return k.fail('Die Notiz ist noch leer.'); const o = notes().find(x => x.id === d.id); store.put({ core: [{ id: d.id || 'no:' + uid(), val: { t: t.slice(0, 4000), at: o ? o.at : Date.now() } }] }); k.close(); k.toast('Notiz gespeichert', true); },
    'note-del': () => { store.put({ core: [{ id: D().id, del: true }] }); k.close(); k.toast('Notiz gelöscht', true); },
    /* Die Notiz verschwindet erst, wenn die Aufgabe oder der Termin gespeichert ist */
    'note-task': () => { const d = D(), [a, ...b] = d.t.trim().split('\n'); if (!a) return k.fail('Die Notiz ist noch leer.'); const p = parseQuick('Aufgabe ' + a); k.open('task', { id: '', title: (p.title || a).slice(0, 200), area: p.area, due: p.day, prio: String(p.prio), note: b.join('\n').trim(), subs: [], sub: '', ort: (placeIn(a) || {}).id || '' }, { no: d.id }); },
    'note-ev': () => { const d = D(), [a, ...b] = d.t.trim().split('\n'); if (!a) return k.fail('Die Notiz ist noch leer.'); const p = parseQuick(a), day = p.day || today(); k.openEv({ ...p, id: '', title: p.title || a.slice(0, 200), day, note: b.join('\n').trim() }, day, { no: d.id }); },
    orte: () => { k.open('orte', {}, { native: native() }); look(); },
    ort: (el, e, b) => { const p = places().find(x => x.id === el.dataset.id); k.open('ort', p ? { id: p.id, n: p.n, r: String(p.r), shop: p.shop, q: '' } : { id: '', n: '', r: '150', shop: false, q: '' }, { native: native(), pts: p ? p.pts.slice() : [], back: b || null }); look(); },
    'ort-x': el => { ui.sheet.pts.splice(+el.dataset.i, 1); k.paint(); },
    'ort-here': async () => { const r = await wait(async () => { await PN().placesAsk({ always: false }); return PN().here(); }); if (r) { add({ t: 'Mein Standort vom ' + new Date().toLocaleDateString('de-DE') + (r.acc > 100 ? ' (ungenau)' : ''), lat: r.lat, lon: r.lon }); look(); } },
    'ort-find': async () => { const q = D().q.trim(); if (!q) return k.fail('Gib eine Adresse ein.'); const r = await wait(() => PN().geocode({ q })); if (!r) return; if (!r.l.length) return k.fail('Diese Adresse habe ich nicht gefunden.'); ui.sheet.found = r.l; k.paint(); },
    'ort-take': el => { const p = ui.sheet.found[+el.dataset.i]; if (p) add({ t: String(p.t).slice(0, 120), lat: p.lat, lon: p.lon }); },
    'ort-ask': async () => { const s = ui.sheet; try { perm = await PN().placesAsk({ always: true }); } catch (e) { await state(); } s.asked = true; if (perm.bg) placesSoon(true); if (ui.sheet === s) k.paint(); },
    'ort-set': () => { PN().appSettings().catch(() => {}); },
    'ort-save': () => { const s = ui.sheet, d = s.d, n = d.n.trim(); if (!n) return k.fail('Gib dem Ort einen Namen.'); if (!s.pts.length) return k.fail('Füge eine Adresse dazu oder tippe auf „Ich bin gerade dort“.'); if (places().some(p => p.id !== d.id && p.n.toLowerCase() === n.toLowerCase())) return k.fail('Einen Ort mit diesem Namen gibt es schon.'); const id = d.id || 'ort:' + uid(); if (store.put({ core: [{ id, val: { n, r: +d.r, shop: !!d.shop, pts: s.pts } }] })) { back(s.back, id); k.toast('Ort gespeichert'); } },
    'ort-del': () => { store.put({ core: [{ id: D().id, del: true }] }); k.close(); k.toast('Ort gelöscht', true); }
  };
};
/* Nach dem Öffnen aus den Einstellungen: Erlaubnis neu lesen */
export async function placesBack(k) { const s = ui.sheet; if (s && s.native && (s.t === 'orte' || s.t === 'ort')) { const old = perm && perm.bg, p = await state(); if (p.bg !== old) { if (ui.sheet === s) k.paint(); if (p.bg) placesSoon(true); } } }
export const placeMissing = async () => native() && !(await state()).bg;
