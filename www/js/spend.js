/* Ausgaben und Abos rechnen, ohne Oberfläche */
import { addDays, isDay, parseDay, ymd, diffDays } from './dates.js';
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n), cent = v => Math.round(+v * 100) / 100;
export const CATS = [['essen', 'Essen'], ['frei', 'Freizeit'], ['kleid', 'Kleidung'], ['fahrt', 'Unterwegs'], ['abo', 'Abos'], ['sonst', 'Sonstiges']];
export const catName = id => (CATS.find(c => c[0] === id) || CATS[5])[1];
export function cleanSpend(id, x) {
  if (!x || typeof x !== 'object' || !(+x.amt > 0) || !isDay(x.day)) return null;
  return { id, t: str(x.t, 80) || 'Ausgabe', amt: Math.min(1e6, cent(x.amt)), cat: CATS.some(c => c[0] === x.cat) ? x.cat : 'sonst', day: x.day, auto: !!x.auto };
}
const KW = [['abo', /spotify|netflix|disney|prime video|youtube|icloud|google one|apple\.com|dazn|audible/i], ['essen', /rewe|edeka|lidl|aldi|penny|netto|kaufland|norma|mcdonald|burger|kfc|subway|d[öo]ner|pizza|b[äa]cker|caf[eé]|restaurant|imbiss|kiosk|lieferando|starbucks|mensa|supermarkt/i], ['fahrt', /\bdb\b|bahn|vrr|vrs|\brmv\b|\bmvv\b|\bbvg\b|\bhvv\b|bus|taxi|uber|bolt|shell|aral|esso|\bjet\b|tank|flix|parken/i], ['kleid', /h&m|\bh ?& ?m\b|zara|c&a|zalando|about you|snipes|nike|adidas|foot locker|primark|new yorker|deichmann|jd sports/i], ['frei', /kino|cinema|steam|playstation|nintendo|xbox|eventim|ticket|bowling|schwimmbad|fitness|decathlon|bar\b|club/i]];
/* Kategorie raten: erst was du beim selben Händler zuletzt gewählt hast, dann Stichwörter */
export function guessCat(title, old) { const t = title.toLowerCase(), l = old.filter(x => x.t.toLowerCase() === t).sort((a, b) => (a.day < b.day ? 1 : -1))[0]; return l ? l.cat : (KW.find(k => k[1].test(title)) || ['sonst'])[0]; }

/* Monate weiterzählen, immer vom ersten Datum aus: 31.1. → 28.2. → 31.3. */
export function addMonths(day, n) { const d = parseDay(day), y = d.getFullYear(), m = d.getMonth() + n; return ymd(new Date(y, m, Math.min(d.getDate(), new Date(y, m + 1, 0).getDate()), 12)); }
export const PER = { m: ['monatlich', 1], q: ['alle 3 Monate', 3], h: ['halbjährlich', 6], y: ['jährlich', 12] };
/* {n: Name, amt, per, day: Abbuchung, end: Vertragsende oder '', nt: Kündigungsfrist in Tagen (30 = 1 Monat …), ren: verlängert sich um Monate, 0 = endet} */
export function cleanAbo(id, x) {
  if (!x || typeof x !== 'object' || !str(x.n, 60) || !(+x.amt > 0) || !isDay(x.day)) return null;
  return { id, n: str(x.n, 60), amt: Math.min(1e6, cent(x.amt)), per: PER[x.per] ? x.per : 'm', day: x.day, end: isDay(x.end) ? x.end : '', nt: [0, 14, 30, 60, 90].includes(+x.nt) ? +x.nt : 30, ren: [0, 1, 12].includes(+x.ren) ? +x.ren : 1 };
}
export const perMonth = a => a.amt / PER[a.per][1];
/* Abbuchungen zwischen from und to; nach einem Vertragsende ohne Verlängerung keine mehr */
export function charges(a, from, to) { const out = [], st = PER[a.per][1]; for (let i = 0, d = a.day; d <= to && i < 1200; i++, d = addMonths(a.day, i * st)) if (d >= from && (!a.end || a.ren || d <= a.end)) out.push(d); return out; }
export const nextCharge = (a, today) => charges(a, today, addMonths(today, PER[a.per][1] + 1)).concat(a.day > today ? [a.day] : [])[0] || '';
/* Letzter Tag zum Kündigen. Ist er vorbei, gilt der Vertrag für die nächste Laufzeit. */
export function deadline(a, today) {
  if (!a.end || !a.ren) return null;
  for (let i = 0; i < 600; i++) { const end = addMonths(a.end, i * a.ren), by = a.nt % 30 ? addDays(end, -a.nt) : addMonths(end, -a.nt / 30); if (by >= today) return { by, end, left: diffDays(today, by) }; }
  return null;
}
/* Alles, was in einem Monat Geld gekostet hat. Eine Abo-Abbuchung zählt nicht doppelt, wenn sie schon als Ausgabe dasteht. */
export function monthSpend(spends, abos, from, to, today) {
  const l = spends.filter(s => s.day >= from && s.day <= to), used = new Set();
  abos.forEach(a => charges(a, from, to < today ? to : today).forEach(d => {
    const hit = l.find(s => !used.has(s.id) && Math.abs(diffDays(s.day, d)) <= 5 && (s.amt === a.amt || s.t.toLowerCase().includes(a.n.toLowerCase())));
    if (hit) used.add(hit.id); else l.push({ id: '', abo: a.id, t: a.n, amt: a.amt, cat: 'abo', day: d });
  }));
  return l.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}
export const total = l => l.reduce((a, x) => a + Math.round(x.amt * 100), 0) / 100;
