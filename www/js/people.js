/* Geburtstage und gemeinsamer Kalender, ohne Oberfläche */
import { cleanEvent } from './events.js';
import { isDay, addDays } from './dates.js';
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
export function pack(events, today) {
  const min = addDays(today, -31);
  return JSON.stringify(events.filter(e => e.share && !e.del && (e.rep ? !e.rep.until || e.rep.until >= min : (e.dayEnd || e.day) >= min)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? -1 : 1)).slice(0, 300)
    .map(e => ({ id: e.id, title: e.title, day: e.day, dayEnd: e.dayEnd, start: e.start, end: e.end, place: e.place, rep: e.rep, skip: e.skip, pauses: e.pauses })));
}
export function unpack(s) { let l; try { l = JSON.parse(s); } catch (e) { return []; } return (Array.isArray(l) ? l : []).slice(0, 300).map(x => cleanEvent(x, [])).filter(e => e && !e.del).map(e => ({ ...e, area: 'freundin' })); }
