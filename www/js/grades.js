/* Noten rechnen, ohne Oberfläche. Note: {id, sub, v, kind:'s' Klausur | 'm' sonstige, w, title, day} */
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
/* ws = Anteil der Klausuren in Prozent. Fehlt eine Art noch (oder zählt sie 0 %), zählt nur die andere. */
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
export const KIND = { s: 'Klausur', m: 'Sonstige Note' };
/* Höhe einer Säule von 0 bis 1, größer ist immer besser */
export const level = (v, sc) => Math.max(0, Math.min(1, (sc.up ? v - sc.min : sc.max - v) / (sc.max - sc.min)));
const better = (a, b, sc) => (sc.up ? a > b + .05 : a < b - .05);
/* Welches Fach meint der Titel? „Mathe Klausur“ passt zu „Mathematik“ */
export function subjectOf(title, names) {
  const W = title.toLowerCase().split(/[^\p{L}\d]+/u).filter(w => w.length > 3);
  return names.find(n => title.toLowerCase().includes(n.toLowerCase())) || names.find(n => W.some(w => n.toLowerCase().startsWith(w))) || '';
}
/* Nächster lohnender Schritt in einem Fach: {v: Note der nächsten Klausur, to: neuer Schnitt} oder null */
export function nextStep(l, ws, sc) {
  const a = average(l, ws); if (a == null) return null; const d = sc.up ? 1 : -1, whole = sc.up ? Math.floor(a + 1e-9) + 1 : Math.ceil(a - 1e-9) - 1;
  for (const t of [whole, Math.round((a + d * .5) * 10) / 10]) { if (t < sc.min || t > sc.max) continue; const r = needed(l, ws, { kind: 's', w: 1, target: t }, sc); if (r.st === 'ok') return { v: r.v, to: t }; }
  return null;
}
/* Erinnerung an das Ziel in einem Fach: {t, met} */
export function goalLine(s, sc) {
  if (sc.up ? s.a >= s.goal - 1e-9 : s.a <= s.goal + 1e-9) return { met: true, t: 'Ziel in ' + s.n + ' erreicht: ' + num(s.a) + ' bei Ziel ' + num(s.goal) + '! 🎯' };
  const r = needed(s.l, s.ws, { kind: 's', w: 1, target: s.goal }, sc);
  return { met: false, t: 'Dein Ziel in ' + s.n + ' ist ' + num(s.goal) + ', gerade stehst du bei ' + num(s.a) + '. ' + (r.st === 'ok' ? 'Mit ' + num(r.v) + ' in der nächsten Klausur schaffst du es!' : 'Das braucht mehr als eine Klausur. Schritt für Schritt!') };
}
/* Sprüche des Hamsters zu den Noten. S: [{n, l, a, ws}], ex: [{title, n: Tage}], prev: Schnitt im Halbjahr davor */
export function gradeLines({ S, avg, prev, ex, sc }) {
  const R = S.filter(s => s.a != null), L = []; if (!R.length) return ['Trag deine erste Note ein. Dann passe ich mit auf deinen Schnitt auf!'];
  const tip = s => { const x = nextStep(s.l, s.ws, sc); return x ? 'Mit ' + num(x.v) + ' in der nächsten Klausur kommst du dort auf ' + num(x.to) + '.' : ''; };
  for (const e of ex) { const s = R.find(x => x.n === subjectOf(e.title, R.map(y => y.n))); if (!s) continue; const x = nextStep(s.l, s.ws, sc); L.push(e.title + (e.n ? e.n === 1 ? ' ist morgen.' : ' in ' + e.n + ' Tagen.' : ' ist heute. Viel Glück! 🍀') + (x ? ' Mit ' + num(x.v) + ' steigst du in ' + s.n + ' auf ' + num(x.to) + '.' : ' Zeig, was du kannst!')); break; }
  const all = R.flatMap(s => s.l.map(g => ({ g, s }))).sort((a, b) => (a.g.day < b.g.day ? 1 : -1))[0], rest = all && all.s.l.filter(g => g !== all.g), was = rest && average(rest, all.s.ws);
  if (was != null) { if (better(all.g.v, was, sc)) L.push('Deine letzte Note in ' + all.s.n + ' hat dich nach oben gezogen. Stark! 💪'); else if (better(was, all.g.v, sc)) L.push('Die letzte Note in ' + all.s.n + ' lief nicht so gut. Das holst du wieder auf! ' + tip(all.s)); }
  const by = R.slice().sort((a, b) => (sc.up ? b.a - a.a : a.a - b.a)), top = by[0], low = by[by.length - 1];
  if (by.length > 1 && better(avg, low.a, sc)) L.push('In ' + low.n + ' ist am meisten zu holen. ' + (tip(low) || 'Bleib dran!'));
  const gs = R.filter(s => s.goal != null).map(s => goalLine(s, sc)).sort((x, y) => x.met - y.met); if (gs[0]) L.push(gs[0].t);
  L.push(top.n + ' ist deine Stärke, mit ' + num(top.a) + '. Weiter so!');
  if (prev != null) { if (better(avg, prev, sc)) L.push('Dein Gesamtschnitt ist besser als im letzten Halbjahr. Ich bin stolz auf dich! 🎉'); else if (better(prev, avg, sc)) L.push('Im letzten Halbjahr stand dein Schnitt bei ' + num(prev) + '. Da kommen wir wieder hin!'); }
  return L.map(x => x.trim());
}
