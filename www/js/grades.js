/* Noten rechnen, ohne Oberfläche. Note: {id, sub, v, kind:'s'|'m', w, title, day} */
import { isDay, addDays } from './dates.js';
export const SYS = { p15: { min: 0, max: 15, up: true, step: 1 }, n6: { min: 1, max: 6, up: false, step: .1 } };
export function scale(c) {
  c = c && typeof c === 'object' ? c : {}; if (c.sys !== 'own') return SYS[c.sys] || SYS.p15;
  const min = +c.min, max = +c.max; if (!(max > min)) return SYS.p15;
  return { min, max, up: c.up !== false, step: max - min >= 15 ? 1 : .1 };
}
export const share = v => (v == null || v === '' || !Number.isFinite(+v) ? 50 : Math.max(0, Math.min(100, +v)));
export function cleanGrade(id, x) {
  if (!x || typeof x !== 'object' || !isDay(x.day) || !Number.isFinite(x.v) || !String(x.sub || '').trim()) return null;
  return { id, sub: String(x.sub).trim().slice(0, 60), v: x.v, kind: x.kind === 'm' ? 'm' : 's', w: +x.w > 0 ? Math.min(10, +x.w) : 1, title: String(x.title || '').slice(0, 80), day: x.day };
}
const group = (l, k) => l.filter(g => g.kind === k).reduce((a, g) => [a[0] + g.v * g.w, a[1] + g.w], [0, 0]);
/* ws = Anteil schriftlich in Prozent. Fehlt eine Art noch (oder zählt sie 0 %), zählt nur die andere. */
export function average(l, ws = 50) {
  const [a, n] = group(l, 's'), [b, m] = group(l, 'm'); if (!n && !m) return null;
  const p = !m ? 1 : !n ? 0 : ws / 100; return (n ? a / n * p : 0) + (m ? b / m * (1 - p) : 0);
}
/* Welche nächste Note bringt den Schnitt auf target? {st:'ok', v} | 'safe' (jede reicht) | 'no' (nicht zu schaffen) */
export function needed(l, ws, { kind, w, target }, sc) {
  const [s, n] = group(l, kind), [o, m] = group(l, kind === 's' ? 'm' : 's'), p = m ? (kind === 's' ? ws : 100 - ws) / 100 : 1, rest = m ? o / m * (1 - p) : 0;
  const good = v => (sc.up ? v >= target - 1e-9 : v <= target + 1e-9);
  if (!p) return { st: good(rest) ? 'safe' : 'no' };
  const x = ((target - rest) / p * (n + w) - s) / w, r = (sc.up ? Math.ceil(x / sc.step - 1e-6) : Math.floor(x / sc.step + 1e-6)) * sc.step, v = Math.round(r * 100) / 100;
  if (sc.up) return v <= sc.min ? { st: 'safe' } : v > sc.max ? { st: 'no' } : { st: 'ok', v };
  return v >= sc.max ? { st: 'safe' } : v < sc.min ? { st: 'no' } : { st: 'ok', v };
}
/* Halbjahre: August bis Januar, Februar bis Juli */
export function half(day) { const y = +day.slice(0, 4), m = +day.slice(5, 7), n = m >= 8 || m === 1 ? 1 : 2, a = m >= 8 ? y : y - 1; return { id: a + '-' + n, label: n + '. Halbjahr ' + a + '/' + String(a + 1).slice(2), from: n === 1 ? a + '-08-01' : a + 1 + '-02-01', to: n === 1 ? a + 1 + '-01-31' : a + 1 + '-07-31' }; }
export const shiftHalf = (day, n) => (n > 0 ? addDays(half(day).to, 1) : addDays(half(day).from, -1));
export const num = v => (Math.round(v * 100) / 100).toLocaleString('de-DE');
