/* Umsätze aus der CSV-Datei der Bank oder aus einem Screenshot lesen, ohne Oberfläche.
   Zeile = {day, t, amt (immer positiv), kind: 'out' | 'in' | 'pay', key} */
import { addDays, addMonth, diffDays, isDay, p2 } from './dates.js';
const PAY = /lohn|gehalt|bez[üu]ge|entgelt|verdienst/i, cut = (s, n = 80) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

/* Banken speichern oft in der alten Windows-Kodierung statt UTF-8 */
export function decode(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); } }
export function cells(text, sep) {
  const out = []; let row = [], c = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const x = text[i];
    if (q) { if (x !== '"') c += x; else if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (x === '"' && !c.trim()) { q = true; c = ''; } else if (x === sep) { row.push(c); c = ''; } else if (x === '\n') { row.push(c); out.push(row); row = []; c = ''; } else if (x !== '\r') c += x;
  }
  if (c || row.length) { row.push(c); out.push(row); }
  return out.map(r => r.map(v => v.trim()));
}
/* "-1.234,56 €" oder "1,234.56" → Zahl; sonst NaN */
export function amount(s) {
  s = String(s).replace(/[−–]/g, '-').replace(/\s|€|EUR/gi, ''); if (!/^[+-]?[\d.,]+[+-]?$/.test(s) || !/\d/.test(s)) return NaN;
  const neg = /^-|-$/.test(s), n = s.replace(/[+-]/g, ''), d = Math.max(n.lastIndexOf(','), n.lastIndexOf('.')), frac = d >= 0 && n.length - d - 1 <= 2;
  const v = frac ? +(n.slice(0, d).replace(/[.,]/g, '') + '.' + n.slice(d + 1)) : +n.replace(/[.,]/g, ''); return neg ? -v : v;
}
export function toDay(s) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(s.trim()), i = /^\d{4}-\d\d-\d\d/.exec(s.trim()); const d = i ? i[0] : m ? (m[3].length === 2 ? '20' : '') + m[3] + '-' + p2(m[2]) + '-' + p2(m[1]) : '';
  return isDay(d) ? d : '';
}
/* Aus dem langen Buchungstext den Händler holen */
export function merchant(name, text) {
  const buy = /(?:Ihr Einkauf bei|Einkauf bei)\s+(.+?)(?=\s+(?:Ref\.|End-to-End|Mandat)|\s*[,/]{1,2}|$)/i.exec(text); if (buy) return cut(buy[1]);
  let s = cut(name, 300); const who = /(?:Auftraggeber|Empf[äa]nger|Zahlungspflichtiger|Beg[üu]nstigter):\s*(.+?)(?=\s*(?:Buchungstext:|Kto\/IBAN:|BLZ\/BIC:|Ref\.)|$)/i.exec(text);
  if (!s && who) s = who[1]; if (!s) s = text.replace(/^.*?Buchungstext:\s*/i, '');
  return cut(s.split('//')[0].replace(/\s*(?:Ref\.|Karte\s*\d|End-to-End|Kartenzahlung|\d{4}-\d\d-\d\d|\d\d\.\d\d\.\d{2,4}).*$/i, '').replace(/\s+\d[\d\s-]{3,}$/, '')) || 'Buchung';
}
const hash = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ s.charCodeAt(i); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/* Die Spalten werden an der Überschrift erkannt. null = keine Umsatzliste */
export function parseCsv(text) {
  const sep = [';', '\t', ','].map(x => [text.split(x).length, x]).sort((a, b) => b[0] - a[0])[0][1], find = (r, ...re) => re.map(x => r.findIndex(c => x.test(c))).find(i => i >= 0), rows = [], seen = {}; let h = null, open = 0;
  for (const r of cells(text.replace(/^\uFEFF/, ''), sep)) {
    const d = find(r, /^buchung(stag|sdatum)?$/i, /^(datum|date)$/i, /buchungstag|buchungsdatum|booking ?date/i, /datum|date|umsatztag/i), a = find(r, /^(umsatz|betrag|amount)( |$|\()/i, /betrag|amount|umsatz in/i);
    if (r.length > 2 && d != null && a != null && d !== a) { const n = find(r, /zahlungsempf|beg[üu]nstigt|empf[äa]nger|auftraggeber|^name|payee|partner/i), t = r.map((c, i) => (i !== n && /buchungstext|verwendungszweck|vorgang|beschreibung|description|referenz|reference/i.test(c) ? i : -1)).filter(i => i >= 0); h = { d, a, n, t: t.filter(i => /buchungstext|verwendung|beschreibung|description/i.test(r[i])).concat(t.filter(i => !/buchungstext|verwendung|beschreibung|description/i.test(r[i]))) }; continue; }
    if (!h || r.length <= Math.max(h.d, h.a)) continue; const day = toDay(r[h.d]), v = amount(r[h.a]);
    if (!day || !v) { if (v && /offen|vorgemerkt|pending/i.test(r[h.d])) open++; continue; }
    const all = h.t.map(i => r[i] || '').join(' '), name = h.n == null ? '' : r[h.n] || '', k = day + '|' + Math.round(v * 100) + '|' + name + '|' + all; seen[k] = (seen[k] || 0) + 1;
    rows.push({ day, t: merchant(name, h.t.length ? r[h.t[0]] || all : ''), amt: Math.abs(v), kind: v < 0 ? 'out' : PAY.test(name + ' ' + all) ? 'pay' : 'in', key: 'c' + hash(k + '|' + seen[k]) });
  }
  return h ? { rows, open } : null;
}

const MO = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
/* Datum in einer Zeile finden. Ohne Jahr: das letzte vergangene */
export function findDay(s, today) {
  const t = s.toLowerCase(); if (/\bvorgestern\b/.test(t)) return addDays(today, -2); if (/\bheute\b/.test(t)) return today; if (/\bgestern\b/.test(t)) return addDays(today, -1);
  const m = /(?:^|[^\d.,])(\d{1,2})\.\s?(?:(\d{1,2})\.|(jan|feb|m[äa]r|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-zä]*\.?)\s?(20\d\d|\d\d(?![\d:.,]))?/.exec(t); if (!m) return '';
  const mo = m[2] ? +m[2] : MO.indexOf(m[3].replace('mar', 'mär')) + 1, y = m[4] ? (m[4].length === 2 ? '20' : '') + m[4] : today.slice(0, 4), d = y + '-' + p2(mo) + '-' + p2(m[1]); if (!isDay(d)) return '';
  if (m[4] || d <= today) return d; const e = (+y - 1) + d.slice(4); return isDay(e) ? e : '';
}
const AMT = /(?:^|\s)([+\-−–]?\s?(?:\d{1,3}(?:[. ]\d{3})+|\d{1,6}),\d{2}\s?[+\-−–]?)\s?(€|EUR|E(?=$))?\s*$/i, NO = /kontostand|saldo|guthaben|verf[üu]gbar|dispo|summe|gesamt|limit|verm[öo]gen/i;
/* lines = [{t, x, y, w, h}] aus der Texterkennung. Betrag rechts, Händler links daneben, Datum darüber oder darunter. */
export function parseShot(lines, today) {
  const L = lines.filter(l => l && String(l.t || '').trim()).map(l => ({ t: String(l.t).trim(), x: +l.x || 0, y: +l.y || 0, h: Math.max(1, +l.h || 1) })).map(l => ({ ...l, c: l.y + l.h / 2 })).sort((a, b) => a.c - b.c);
  const A = L.map(l => { const m = AMT.exec(l.t); if (!m) return null; const rest = l.t.slice(0, m.index).trim(); return m[2] || !rest ? { l, v: amount(m[1]), sign: /[+\-−–]/.test(m[1]), rest } : null; }).filter(x => x && x.v), used = new Set(A.map(a => a.l));
  const near = (a, up, down) => L.filter(l => !used.has(l) && l.x < a.l.x + 1 && l.c - a.l.c >= -up * a.l.h && l.c - a.l.c <= down * a.l.h), days = L.map(l => ({ l, d: findDay(l.t, today) })).filter(x => x.d);
  const ok = A.filter(a => !NO.test(a.rest) && !near(a, 1.7, 1.2).some(l => NO.test(l.t))), below = a => days.find(x => x.l.c >= a.l.c - a.l.h * .3 && x.l.c - a.l.c <= 2.6 * a.l.h), own = ok.length > 0 && ok.filter(below).length >= ok.length * .7, minus = ok.some(a => a.v < 0);
  return ok.map(a => {
    const dl = days.map(x => x.l), cand = near(a, 1.7, .8).filter(l => !dl.includes(l) && /\p{L}{2}/u.test(l.t)), name = a.rest && !findDay(a.rest, today) ? a.rest : cand.length ? cand[0].t : '', up = days.filter(x => x.l.c <= a.l.c + a.l.h * .3).pop(), d = (own && below(a)) || up;
    /* Stehen Minuszeichen im Bild, sind Beträge ohne Vorzeichen Eingänge */
    const plus = a.v > 0 && (a.sign || minus); return { day: d ? d.d : today, t: cut(name) || 'Ausgabe', amt: Math.abs(a.v), kind: plus ? (PAY.test(name) ? 'pay' : 'in') : 'out', key: '', noDay: !d };
  });
}

/* Welche Zeilen sind neu? have = Kennungen, die es gibt oder gab. on = vorausgewählt, dup = steht wohl schon da */
export function review(rows, spends, incomes, paid, have) {
  const used = new Set(), id = r => (r.key ? (r.kind === 'out' ? 'ag:' : 'ei:') + r.key : ''), fresh = rows.filter(r => { const i = id(r); if (i && have.has(i)) { used.add(i); return false; } return r.amt > 0; });
  return { gone: rows.length - fresh.length, rows: fresh.map(r => {
    const m = r.kind === 'pay' ? (+r.day.slice(8) <= 20 ? addMonth(r.day.slice(0, 7), -1) : r.day.slice(0, 7)) : '', hit = r.kind === 'pay' ? null : (r.kind === 'out' ? spends : incomes).find(s => !used.has(s.id) && Math.round(s.amt * 100) === Math.round(r.amt * 100) && Math.abs(diffDays(s.day, r.day)) <= 4);
    if (hit) used.add(hit.id); const dup = !!hit || (r.kind === 'pay' && paid.has(m)); return { ...r, m, dup, on: !dup };
  }) };
}
/* "7,50 Döner, 3 Bus" → [{amt, t}] */
export function parseSpend(text) {
  return String(text || '').split(/\s*(?:;|\n|\s+und\s+|,\s+(?=.*\d))\s*/i).map(s => { const m = /(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?(?![\d])/i.exec(s); if (!m) return null; const amt = +m[1].replace(',', '.'), t = cut((s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\b(für|fuer|bei|beim|im|ausgegeben)\b/gi, ' ')); return amt > 0 ? { amt, t: t || 'Ausgabe' } : null; }).filter(Boolean);
}
