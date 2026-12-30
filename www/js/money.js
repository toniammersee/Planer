/* Verdienst und Schulden rechnen, ohne Oberfläche */
import { occurs } from './events.js';
import { addDays, toMin, isTime, isDay } from './dates.js';
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export const euro = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
/* {w: Stundenlohn, shifts: [{n, s, e, b}]} */
export function cleanPay(c) {
  c = c && typeof c === 'object' ? c : {};
  return { w: +c.w > 0 ? Math.min(1000, +c.w) : 0, shifts: (Array.isArray(c.shifts) ? c.shifts : []).filter(x => x && str(x.n, 40) && isTime(x.s) && isTime(x.e) && x.s !== x.e).slice(0, 4).map(x => ({ n: str(x.n, 40), s: x.s, e: x.e, b: Math.max(0, Math.min(600, +x.b || 0)) })) };
}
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
  return { id, who: str(x.who, 60), amt: Math.round(+x.amt * 100) / 100, dir: x.dir === 'out' ? 'out' : 'in', note: str(x.note, 200), day: isDay(x.day) ? x.day : '', paid: !!x.paid };
}
/* Offene Beträge: in = bekomme ich, out = schulde ich */
export const owed = (l, dir) => l.filter(d => !d.paid && d.dir === dir).reduce((a, d) => a + Math.round(d.amt * 100), 0) / 100;
