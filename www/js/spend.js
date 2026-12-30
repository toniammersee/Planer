/* Ausgaben und Abos rechnen, ohne Oberfläche */
import { cleanReceipt } from './receipt.js';
import { addDays, isDay, parseDay, ymd, diffDays } from './dates.js';
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n), cent = v => Math.round(+v * 100) / 100;
export const CATS = [['essen', 'Essen'], ['frei', 'Freizeit'], ['kleid', 'Kleidung'], ['fahrt', 'Unterwegs'], ['abo', 'Abos'], ['sonst', 'Sonstiges']];
export const catName = id => (CATS.find(c => c[0] === id) || CATS[5])[1];
export function cleanSpend(id, x) {
  if (!x || typeof x !== 'object' || !(+x.amt > 0) || !isDay(x.day)) return null;
  const kz = cleanReceipt(x.kz);
  return { id, t: str(x.t, 80) || 'Ausgabe', amt: Math.min(1e6, cent(x.amt)), cat: CATS.some(c => c[0] === x.cat) ? x.cat : 'sonst', day: x.day, auto: !!x.auto, ...(kz ? { kz } : {}) };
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

/* Andere Einnahmen: Taschengeld, Geschenke, Verkäufe. rep = jeden Monat, bis end */
export function cleanIncome(id, x) {
  if (!x || typeof x !== 'object' || !(+x.amt > 0) || !isDay(x.day)) return null;
  return { id, t: str(x.t, 80) || 'Einnahme', amt: Math.min(1e6, cent(x.amt)), day: x.day, rep: !!x.rep, end: x.rep && isDay(x.end) ? x.end : '' };
}
export const incomeIn = (l, from, to, today) => l.flatMap(x => (x.rep ? charges({ day: x.day, per: 'm', end: x.end, ren: 0 }, from, to < today ? to : today).map(day => ({ ...x, day })) : x.day >= from && x.day <= to ? [x] : [])).sort((a, b) => (a.day < b.day ? 1 : -1));
/* Vergleich mit dem Vormonat, im laufenden Monat nur bis zum selben Tag. null = im Vormonat steht nichts */
export function compare(spends, abos, from, to, today) {
  const end = to < today ? to : today; if (end < from) return null; const pf = addMonths(from, -1), pl = addDays(from, -1), pe = end === to ? pl : addMonths(end, -1);
  const a = monthSpend(spends, abos, from, end, today), b = monthSpend(spends, abos, pf, pe, today); if (!b.length) return null; const diff = Math.round((total(a) - total(b)) * 100) / 100;
  const cats = CATS.map(c => [c[1], Math.round((total(a.filter(x => x.cat === c[0])) - total(b.filter(x => x.cat === c[0]))) * 100) / 100]).filter(x => x[1] * diff > 0).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
  return { diff, cat: cats[0] || null, part: end !== to, prev: pf };
}
/* Derselbe Laden trotz verschiedener Schreibweisen */
const shopOf = t => { for (const [c, re] of KW) if (c !== 'abo' && c !== 'frei') { const m = re.exec(t); if (m && m[0].length > 2) return m[0].toLowerCase(); } return t.toLowerCase().replace(/[^\p{L} ]+/gu, ' ').replace(/\b(gmbh|ag|kg|co|markt|filiale|sagt danke)\b/g, ' ').replace(/\s+/g, ' ').trim() || t.toLowerCase(); };
export function topShops(l, n = 3) {
  const g = {}; l.filter(x => !x.abo && x.cat !== 'abo' && x.t !== 'Ausgabe').forEach(x => { const k = shopOf(x.t); (g[k] = g[k] || []).push(x); });
  return Object.values(g).map(x => ({ t: x.map(y => y.t).sort((a, b) => a.length - b.length)[0], n: x.length, sum: total(x) })).sort((a, b) => b.sum - a.sum || (a.t < b.t ? -1 : 1)).slice(0, n);
}
/* Wochenbudget: Montag bis Sonntag, Abos zählen nicht mit */
export function weekBudget(spends, max, monday, today) {
  const S = total(spends.filter(x => x.day >= monday && x.day <= addDays(monday, 6) && x.cat !== 'abo')), left = Math.round((max - S) * 100) / 100, days = 7 - diffDays(monday, today);
  return { max, sum: S, left, days, perDay: left > 0 ? Math.floor(left / days * 100) / 100 : 0 };
}
