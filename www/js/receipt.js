/* Kassenzettel aus der Texterkennung lesen, ohne Oberfläche.
   Beleg = {s: Laden, d: Tag, i: [[Artikel, Preis], …], g: Summe, p: Kennung des Fotos auf diesem Gerät oder ''} */
import { amount, toDay } from './bank.js';
import { isDay } from './dates.js';
const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n), cent = v => Math.round(v * 100) / 100;
export function cleanReceipt(x) {
  if (!x || typeof x !== 'object') return null;
  const i = (Array.isArray(x.i) ? x.i : []).filter(a => Array.isArray(a) && cut(a[0], 40) && Number.isFinite(+a[1])).slice(0, 80).map(a => [cut(a[0], 40), cent(+a[1])]), g = +x.g > 0 ? cent(+x.g) : 0;
  return i.length || g ? { s: cut(x.s, 60), d: isDay(x.d) ? x.d : '', i, g, p: /^[\w-]{1,40}$/.test(x.p) ? x.p : '' } : null;
}
/* Textstücke zu Zeilen ordnen, auch wenn der Zettel etwas schief liegt. l = {t, x, y, w, h, a: Winkel in Grad} */
export function rowsOf(lines) {
  const L = lines.filter(l => l && String(l.t || '').trim()).map(l => ({ t: String(l.t).trim(), x: +l.x || 0, y: +l.y || 0, w: +l.w || 0, h: Math.max(1, +l.h || 1), a: +l.a || 0 })); if (!L.length) return [];
  const mid = v => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)], a = mid(L.map(l => l.a)), k = Math.abs(a) < 20 ? Math.tan(a * Math.PI / 180) : 0, H = mid(L.map(l => Math.max(1, l.h - l.w * Math.abs(k)))), R = [];
  L.map(l => ({ ...l, c: l.y + l.h / 2 - (l.x + l.w / 2) * k })).sort((p, q) => p.c - q.c).forEach(l => { const r = R[R.length - 1]; if (r && l.c - r.c <= H * .55) { r.l.push(l); r.c = r.l.reduce((s, q) => s + q.c, 0) / r.l.length; } else R.push({ c: l.c, l: [l] }); });
  return R.map(r => ({ c: r.c, l: r.l.sort((p, q) => p.x - q.x) }));
}
const PRICE = /(?:^|\s)([-−–]?\s?\d{1,4}[.,]\s?\d{2}\s?[-−–]?)\s*(?:€|EUR)?\s*(?:[A-E*]|[AB]W|[12])?\s*\*?$/i;
const SUM = /^(?:zu\s?zahlen|summe|gesamt(?:summe|betrag|preis)?|total|endbetrag|rechnungsbetrag|zahlbetrag|end\s?summe)\b/i, SUB = /zwischen\s?summe|subtotal|summe\s+(?:mwst|netto|steuer|rabatt)|gesamt\s+(?:netto|mwst|rabatt)/i, PAID = /^(?:betrag|bar\b|gegeben|girocard|ec[- ]|karte|kartenzahlung|visa|master|debit|paypal)/i;
const SKIP = /mwst|\bust\b|steuer|\bnetto\s*(?:\d|betrag)|brutto|r[üu]ckgeld|gegeben|girocard|kreditkarte|kartenzahlung|visa|mastercard|terminal|beleg|bon-?nr|payback|punkte|\bbar\b|^[A-E]\s?[=:]?\s*\d+(?:[.,]\d+)?\s?%/i, QTY = /^\d+(?:[.,]\d+)?\s*(?:stk|st|x|kg|g|l)?\.?\s*(?:x|×|\*|à|a)\s*\d|^\d+[.,]\d+\s*kg|€\s?\/\s?kg|eur\/kg/i;
const NAMES = /\b(rewe|edeka|lidl|aldi(?: s[üu]d| nord)?|penny|netto(?: marken-?discount)?|kaufland|norma|dm|dm-drogerie markt|rossmann|m[üu]ller|mcdonald'?s|burger king|kfc|subway|starbucks|ikea|h ?& ?m|c ?& ?a|zara|decathlon|media ?markt|saturn|action|tedi|kik|woolworth|primark|snipes|deichmann|aral|shell|esso|jet|obi|bauhaus|hornbach|toom|tk ?maxx|globus|real|tegut|alnatura|denns)\b/i;
/* null = kein Kassenzettel zu erkennen */
export function parseReceipt(lines, today) {
  const R = rowsOf(lines).map(r => ({ l: r.l, t: r.l.map(x => x.t).join(' ') })), P = R.map(r => { const m = PRICE.exec(r.t), v = m ? amount(m[1]) : NaN; return Number.isFinite(v) ? { v, rest: r.t.slice(0, m.index).trim() } : null; });
  let end = R.findIndex((r, n) => SUM.test(r.t) && !SUB.test(r.t) && (P[n] || (P[n + 1] && !/\p{L}{3}/u.test(P[n + 1].rest)))), g = 0;
  if (end >= 0) g = (P[end] || P[end + 1]).v; else { end = R.findIndex((r, n) => P[n] && PAID.test(r.t)); if (end >= 0) g = P[end].v; }
  const i = [];
  R.slice(0, end < 0 ? R.length : end).forEach((r, n) => {
    const p = P[n]; if (!p || !p.v || SUB.test(r.t) || QTY.test(r.t)) return; let t = p.rest.replace(/\s+\d{1,4}[.,]\d{2}\s*(?:€|EUR)?\s*[x×*]\s*\d+$/i, '').replace(/^\d{4,}\s+/, '').trim();
    /* Steht der Preis allein, gehört er zum Text in der Zeile davor */
    if (!/\p{L}{2}/u.test(t) && n && !P[n - 1] && /\p{L}{2}/u.test(R[n - 1].t) && !SKIP.test(R[n - 1].t) && !NAMES.test(R[n - 1].t)) t = R[n - 1].t;
    if (/\p{L}{2}/u.test(t) && !SKIP.test(t)) i.push([t, p.v]);
  });
  if (!(g > 0)) g = cent(i.reduce((a, x) => a + x[1], 0)); if (!(g > 0)) return null;
  const top = R.slice(0, Math.max(4, Math.min(8, end < 0 ? 8 : end))), nm = top.map(r => NAMES.exec(r.t)).find(Boolean), first = top.find((r, n) => !P[n] && /\p{L}{3}/u.test(r.t) && !/stra(?:ß|ss)e|str\.|\btel|\d{5}|uid|ust|kassenbon|rechnung|quittung|^eur$/i.test(r.t));
  const day = R.map(r => { const m = /(?:^|[^\d.])(\d{1,2}\.\s?\d{1,2}\.\s?(?:20\d\d|\d\d))(?!\d)/.exec(r.t), s = /20\d\d-\d\d-\d\d/.exec(r.t); return m ? toDay(m[1].replace(/\s/g, '')) : s ? toDay(s[0]) : ''; }).find(d => d && d <= today && d > '2015') || '';
  return cleanReceipt({ s: nm ? nm[0] : first ? first.t : '', d: day || today, i, g, p: '' });
}
/* Sieht ein geteiltes Bild nach Kassenzettel aus und nicht nach Bank-App? */
export const isReceipt = lines => { const t = lines.map(l => l && l.t || '').join('\n'); return /mwst|\bust\b|steuer|kassenbon|bon-?nr|quittung|r[üu]ckgeld|\bkasse\b/i.test(t) && /summe|gesamt|total|zu\s?zahlen|betrag/i.test(t); };
