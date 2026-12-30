/* Geburtstage und gemeinsamer Kalender, ohne Oberfläche */
import { cleanEvent } from './events.js';
import { isDay, addDays, ymd } from './dates.js';
/* {name, d:'MM-TT', y: Geburtsjahr oder 0, note} */
export function cleanBday(id, x) {
  if (!x || typeof x !== 'object' || !String(x.name || '').trim() || !isDay('2024-' + x.d)) return null;
  return { id, name: String(x.name).trim().slice(0, 60), d: x.d, y: +x.y >= 1900 && +x.y <= 2200 ? +x.y : 0, note: String(x.note || '').slice(0, 500) };
}
/* Am 29.2. Geborene feiern in anderen Jahren am 28.2. */
export const isBday = (b, day) => day.slice(5) === b.d || (b.d === '02-29' && day.slice(5) === '02-28' && !isDay(day.slice(0, 4) + '-02-29'));
export const ageOn = (b, day) => (b.y && +day.slice(0, 4) > b.y ? +day.slice(0, 4) - b.y : 0);
export function nextBday(b, today) { for (let i = 0, d = today; i < 367; i++, d = addDays(d, 1)) if (isBday(b, d)) return d; return today; }
export const bdayText = (b, day) => b.name + (ageOn(b, day) ? ' wird ' + ageOn(b, day) : ' hat Geburtstag');

/* ---------- Gemeinsamer Kalender ---------- */
/* Codes wie in Upcurve: 8 Zeichen ohne 0, O, 1 und I. Lange Codes aus 1.4 (Kontokennung) gehen weiter. */
const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), x => CH[x % 32]).join('');
export const isCode = c => /^[A-HJ-NP-Z2-9]{8}$/.test(c);
export const showCode = c => c.slice(0, 4) + ' ' + c.slice(4);
export function readCode(text) { const t = String(text || '').trim(), m = t.match(/(?<![A-Za-z0-9])[A-Za-z0-9]{28}(?![A-Za-z0-9])/); if (m) return m[0]; const s = t.match(/(?<![A-Za-z0-9])([A-HJ-NP-Z2-9]{4})[ -]?([A-HJ-NP-Z2-9]{4})(?![A-Za-z0-9])/), w = t.toUpperCase().replace(/[\s-]/g, ''); return s ? s[1] + s[2] : isCode(w) ? w : ''; }
/* Nur einzeln freigegebene Termine, ohne Notiz und Bereich */
export function pack(events, today, core = null) {
  const min = addDays(today, -31);
  return JSON.stringify(events.filter(e => e.share && !e.del && (e.rep ? !e.rep.until || e.rep.until >= min : (e.dayEnd || e.day) >= min)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? -1 : 1)).slice(0, 300)
    .map(e => ({ id: e.id, title: e.title, day: e.day, dayEnd: e.dayEnd, start: e.start, end: e.end, place: e.place, rep: e.rep, skip: e.skip, pauses: e.pauses })).concat(core ? packShop(core, min) : []));
}
/* Gemeinsame Einkaufsliste: steht hinter den Terminen, Planer vor 1.6 übergehen sie. Gelöschtes bleibt 31 Tage dabei, damit es auch drüben verschwindet. */
const packShop = (core, min) => core.filter(c => c.id.startsWith('ek:') && (c.del ? ymd(c.ts) >= min : c.val && c.val.t)).sort((a, b) => b.ts - a.ts || (a.id < b.id ? -1 : 1)).slice(0, 300).map(c => (c.del ? { k: 'ek', id: c.id, ts: c.ts, x: 1 } : { k: 'ek', id: c.id, ts: c.ts, t: c.val.t, d: !!c.val.d, at: c.val.at || 0 }));
export function unpackShop(s, now) {
  let l; try { l = JSON.parse(s); } catch (e) { return []; }
  return (Array.isArray(l) ? l : []).filter(x => x && x.k === 'ek' && /^ek:[\w-]{1,60}$/.test(x.id) && +x.ts > 0 && +x.ts < now + 864e5 && (x.x || (typeof x.t === 'string' && x.t.trim()))).slice(0, 300).map(x => ({ id: x.id, ts: +x.ts, ...(x.x ? { del: true } : { val: { t: x.t.trim().slice(0, 120), d: !!x.d, at: +x.at || 0 } }) }));
}
export function unpack(s) { let l; try { l = JSON.parse(s); } catch (e) { return []; } return (Array.isArray(l) ? l : []).filter(x => !x || x.k !== 'ek').slice(0, 300).map(x => cleanEvent(x, [])).filter(e => e && !e.del).map(e => ({ ...e, area: 'freundin' })); }
