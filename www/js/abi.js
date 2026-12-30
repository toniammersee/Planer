/* Abi-Rechner, ohne Oberfläche. Rechnet nach der Vereinbarung der Kultusministerien:
   Block I = Punkte : Halbjahre × 40 (Leistungskurse zählen beides doppelt), Block II = Prüfungen × 4 (bei vieren × 5). */
import { isDay } from './dates.js';
const pts = v => (v !== '' && v != null && Number.isInteger(+v) && +v >= 0 && +v <= 15 ? +v : null), str = v => String(v == null ? '' : v).trim().slice(0, 60);
/* {q: erster Tag der Qualifikationsphase, n: 4|5 Prüfungen, subs: [{n, lk, h: [{p, x}] × 4}], ex: [{n, p}]}; x = wird nicht eingebracht */
export function cleanAbi(c) {
  c = c && typeof c === 'object' ? c : {}; const seen = new Set(), n = +c.n === 4 ? 4 : 5, ex = Array.isArray(c.ex) ? c.ex : [];
  return { q: isDay(c.q) ? c.q : '', n, ex: Array.from({ length: n }, (_, i) => ({ n: str(ex[i] && ex[i].n), p: pts(ex[i] && ex[i].p) })),
    subs: (Array.isArray(c.subs) ? c.subs : []).filter(s => s && str(s.n) && !seen.has(str(s.n)) && seen.add(str(s.n))).slice(0, 30).map(s => ({ n: str(s.n), lk: !!s.lk, h: [0, 1, 2, 3].map(i => { const x = Array.isArray(s.h) && s.h[i] || {}; return { p: pts(x.p), x: !!x.x }; }) })) };
}
/* auto(Fach, Halbjahr 0–3) = Punkte aus den eingetragenen Noten oder null. est = geschätzt aus den anderen Halbjahren */
export function abiRows(c, auto, names = []) {
  const known = new Set(c.subs.map(s => s.n)), all = c.subs.concat(names.filter(n => !known.has(n)).map(n => ({ n, lk: false, h: [0, 1, 2, 3].map(() => ({ p: null, x: false })) })));
  return all.sort((a, b) => b.lk - a.lk || a.n.localeCompare(b.n, 'de')).map(s => {
    const v = s.h.map((h, i) => (h.p != null ? h.p : auto(s.n, i))), k = v.filter(x => x != null), m = k.length ? Math.round(k.reduce((a, b) => a + b, 0) / k.length) : null;
    return { n: s.n, lk: s.lk, mean: m, h: v.map((x, i) => ({ v: x != null ? x : m, est: x == null, x: s.h[i].x })) };
  });
}
/* Zehntel werden abgeschnitten, nicht gerundet. In ganzen Punkten gerechnet, damit 300 genau 4,0 ergibt. */
export const abiGrade = e => (e < 300 ? null : Math.max(10, Math.floor((1020 - e) / 18)) / 10);
export function abiSum(c, rows) {
  let P = 0, S = 0, k = 0, est = false;
  rows.forEach(r => r.h.forEach(h => { if (h.x || h.v == null) return; const w = r.lk ? 2 : 1; P += h.v * w; S += w; k++; if (h.est) est = true; })); if (!S) return null;
  const e1 = Math.round(P / S * 40), ex = c.ex.map(x => { const r = rows.find(y => y.n === x.n), g = r && r.mean != null ? r.mean : Math.round(P / S); return { n: x.n, v: x.p != null ? x.p : g, est: x.p == null }; });
  const e2 = ex.reduce((a, x) => a + x.v, 0) * (c.n === 4 ? 5 : 4), e = e1 + e2; if (ex.some(x => x.est)) est = true;
  return { e1, e2, e, k, ex, est, ok: e1 >= 200 && e2 >= 100, grade: e1 >= 200 && e2 >= 100 ? abiGrade(e) : null };
}
/* So viele Punkte fehlen bis zur nächsten besseren Zehntelnote */
export const abiNext = e => (e >= 823 || e < 300 ? 0 : 1020 - 18 * Math.floor((1020 - e) / 18) + 1 - e);
