/* Verdienst und Schulden rechnen, ohne Oberfläche */
import { occurs } from './events.js';
import { cleanReceipt } from './receipt.js';
import { addDays, addMonth, toMin, isTime, isDay } from './dates.js';
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export const euro = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
/* {w: Stundenlohn von früher, m: {'JJJJ-MM': Lohn ab diesem Monat}, sh: {n, s, e, b} übliche Arbeitszeit} */
export function cleanPay(c) {
  c = c && typeof c === 'object' ? c : {}; const wage = v => (+v > 0 ? Math.min(1000, +v) : 0), x = c.sh || (Array.isArray(c.shifts) ? c.shifts : []).find(y => y && isTime(y.s) && isTime(y.e)) || {}, m = {};
  Object.keys(c.m && typeof c.m === 'object' ? c.m : {}).forEach(k => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(k) && wage(c.m[k])) m[k] = wage(c.m[k]); });
  return { w: wage(c.w), m, sh: { n: str(x.n, 40), s: isTime(x.s) ? x.s : '', e: isTime(x.e) ? x.e : '', b: Math.max(0, Math.min(600, +x.b || 0)) } };
}
/* Lohn im Monat: der zuletzt gesetzte gilt weiter. Vor dem ersten Eintrag gilt der frühere, sonst der erste. */
export function wageIn(p, month) { const k = Object.keys(p.m).sort(), l = k.filter(x => x <= month).pop(); return l ? p.m[l] : p.w || p.m[k[0]] || 0; }
export function setWage(p, month, w) { const m = { ...p.m }; delete m[month]; if (w > 0 && w !== wageIn({ ...p, m }, month)) m[month] = w; else if (w > 0 && !Object.keys(m).some(k => k <= month) && !p.w) m[month] = w; return { ...p, m }; }
/* Bezahlte Minuten eines Termins; end <= start geht über Mitternacht */
export function paidMin(ev) { if (!ev.start) return 0; let m = toMin(ev.end || ev.start) - toMin(ev.start); if (m <= 0) m += 1440; return Math.max(0, m - (ev.brk || 0)); }
/* Alle Schichten (Bereich Arbeit) mit Beginn zwischen from und to. done = schon vorbei */
export function shifts(events, from, to, today, now) {
  const w = events.filter(e => !e.del && e.area === 'arbeit' && e.start), out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) w.forEach(ev => {
    if (!occurs(ev, d)) return; const over = toMin(ev.end) <= toMin(ev.start), last = over ? addDays(d, 1) : d;
    out.push({ ev, day: d, min: paidMin(ev), done: last < today || (last === today && toMin(ev.end) <= now) });
  });
  return out.sort((a, b) => (a.day + a.ev.start < b.day + b.ev.start ? -1 : 1));
}
export const sum = l => l.reduce((a, x) => a + x.min, 0);
export function cleanDebt(id, x) {
  if (!x || typeof x !== 'object' || !str(x.who, 60) || !(+x.amt > 0)) return null;
  const kz = cleanReceipt(x.kz);
  return { id, who: str(x.who, 60), amt: Math.round(+x.amt * 100) / 100, dir: x.dir === 'out' ? 'out' : 'in', note: str(x.note, 200), day: isDay(x.day) ? x.day : '', paid: !!x.paid, ...(kz ? { kz } : {}) };
}
/* Offene Beträge: in = bekomme ich, out = schulde ich */
export const owed = (l, dir) => l.filter(d => !d.paid && d.dir === dir).reduce((a, d) => a + Math.round(d.amt * 100), 0) / 100;
/* Auszahlungen: {'JJJJ-MM': {amt, end}}. Was nicht ausgezahlt wurde, wandert in den nächsten Monat; end = Rest verfällt.
   Ein Monat ohne Eintrag gilt als bezahlt, ein alter Übertrag bleibt dabei stehen. earned(monat) = erarbeitetes Geld */
export function wageBook(paid, earned, month) {
  const r = v => Math.round(v * 100) / 100, first = Object.keys(paid).sort()[0]; let carry = 0;
  for (let m = first; m && m < month; m = addMonth(m, 1)) if (paid[m]) carry = paid[m].end ? 0 : Math.max(0, r(earned(m) + carry - paid[m].amt));
  const e = r(earned(month)), p = paid[month] || null, due = r(e + carry), over = p ? r(p.amt - due) : 0;
  return { earned: e, carry, due, paid: p ? p.amt : null, end: !!(p && p.end), rest: p && !p.end ? Math.max(0, -over) : 0, miss: p ? Math.max(0, -over) : 0, over: Math.max(0, over) };
}
