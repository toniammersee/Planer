/* Klausurplan aus der Texterkennung lesen, ohne Oberfläche. Liefert [{day, sub, t: Titel, s: Beginn, e: Ende, own}] */
import { rowsOf } from './receipt.js';
import { addDays, isDay, p2, toMin, toTime } from './dates.js';
/* Name, ausgeschrieben, Kürzel */
const SUBS = [['Mathe', 'mathe(?:matik)?', 'MA?'], ['Deutsch', 'deutsch', 'D|DE|DEU'], ['Englisch', 'englisch', 'E|EN|ENG'], ['Biologie', 'bio(?:logie)?', 'BI|BIO'], ['Chemie', 'chemie', 'CH|CHE'], ['Physik', 'physik', 'PH|PHY'], ['Geschichte', 'geschichte', 'GE|GES|GSCH'], ['Erdkunde', 'erdkunde|geogra(?:ph|f)ie', 'EK|GEO|GG'], ['Informatik', 'informatik', 'IF|INF'], ['Sozialwissenschaften', 'sozialwissenschaften?|sowi', 'SW|SOWI'], ['Politik', 'politik|gemeinschaftskunde|sozialkunde', 'PO|POL|PW|GK|SK'], ['Wirtschaft', 'wirtschaft(?:slehre)?|bwl|vwl|rechnungswesen', 'WL|WI|BWL|VWL|BWR'], ['Pädagogik', 'p[äa]dagogik|erziehungswissenschaft', 'PA|PÄ|EW|PÄD'], ['Philosophie', 'philosophie', 'PL|PHI|PHIL'], ['Religion', 'religion(?:slehre)?', 'KR|ER|REL|RK|EV|KATH'], ['Ethik', 'ethik', 'ETH|ET'], ['Kunst', 'kunst', 'KU|BK'], ['Musik', 'musik', 'MU|MUS'], ['Sport', 'sport', 'SP|SPO'], ['Französisch', 'franz(?:[öo]sisch)?', 'F|FR|FRA'], ['Spanisch', 'spanisch', 'S|SN|SPA'], ['Latein', 'latein', 'L|LA|LAT'], ['Italienisch', 'italienisch', 'I|IT|ITA'], ['Psychologie', 'psychologie', 'PS|PSY'], ['Technik', 'technik', 'TC|TE']]
  .map(s => ({ n: s[0], long: new RegExp('(?<![\\p{L}])(?:' + s[1] + ')(?![\\p{L}])', 'iu'), short: new RegExp('^(?:' + s[2] + ')(?=$|[\\s\\-/_.]*(?:LK|GK|G|L|Z|AB|EA|GA)?[\\s\\-_.]*\\d*$|\\s)', 'u') }));
const MO = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'], DATE = /(?:^|[^\d.,:])(\d{1,2})\.\s?(?:(\d{1,2})\.|(jan|feb|m[äa]r|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-zä]*\.?)\s?(20\d\d|\d\d(?![\d:.,]|\s?uhr))?/gi;
/* Ohne Jahr: der nächste passende Tag, bis zu zwei Monate zurück */
export function examDays(text, today) {
  return [...text.matchAll(DATE)].map(m => {
    const mo = m[2] ? +m[2] : MO.indexOf(m[3].toLowerCase().replace('mar', 'mär')) + 1, at = y => y + '-' + p2(mo) + '-' + p2(m[1]), y = +today.slice(0, 4); let d = at(m[4] ? (m[4].length === 2 ? '20' : '') + m[4] : y); if (!m[4] && d < addDays(today, -60)) d = at(y + 1);
    return isDay(d) ? { d, i: m.index, n: m[0].length } : null;
  }).filter(Boolean);
}
const TIME = /(\d{1,2})[:.](\d{2})(?:\s*(?:uhr)?\s*(?:-|–|—|bis)\s*(\d{1,2})[:.](\d{2}))?\s*(uhr)?/gi;
function times(text) {
  for (const m of text.replace(DATE, ' ').matchAll(TIME)) { if (!m[3] && !m[5] && !/:/.test(m[0])) continue; const t = (h, i) => (+h >= 6 && +h < 22 && +i < 60 ? p2(h) + ':' + i : ''), s = t(m[1], m[2]), e = m[3] ? t(m[3], m[4]) : ''; if (s) return { s, e: e > s ? e : toTime(toMin(s) + 90) }; }
  return { s: '', e: '' };
}
/* Fach in einem Textstück; eigene Fächer gehen vor. Kürzel zählen nur, wenn das Stück damit anfängt. */
function subjects(text, own) {
  const out = [], add = (n, o) => { if (!out.some(x => x.n === n)) out.push({ n, own: o }); }, t = text.trim(), mine = s => own.find(o => s.long.test(o) || o.toLowerCase() === s.n.toLowerCase());
  own.forEach(o => { if (o.length > 2 && t.toLowerCase().includes(o.toLowerCase())) add(o, true); });
  SUBS.forEach(s => { if (s.long.test(t)) { const o = mine(s); add(o || s.n, !!o); } });
  if (!out.length) t.split(/\s*[,;/]\s*|\s+und\s+/).forEach(w => { const s = SUBS.find(x => x.short.test(w.trim())); if (s) { const o = mine(s); add(o || s.n, !!o); } });
  return out;
}
export function parseExams(lines, own, today) {
  const R = rowsOf(lines), C = R.flatMap((r, n) => r.l.map(l => ({ ...l, r: n, D: examDays(l.t, today) }))), DL = C.filter(c => c.D.length), out = [], seen = new Set(); if (!DL.length) return [];
  const heads = R.map((r, n) => DL.filter(c => c.r === n)).filter(x => x.length > 1).map(x => x[0].r);
  C.forEach(c => {
    const bare = c.t.replace(DATE, ' ').replace(TIME, ' ').replace(/(?<!\p{L})(?:mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|uhr|klausur(?:en)?|kw)(?!\p{L})[.,:]?/giu, ' ').replace(/^[\s\-–,:.|]+/, '').trim(), S = subjects(bare, own); if (!S.length) return;
    /* Datum: im selben Stück, links in derselben Zeile, darüber in derselben Spalte (Kalender), sonst das letzte darüber */
    const cx = c.x + c.w / 2, left = DL.filter(d => d.r === c.r && d.x < c.x).pop(), above = DL.filter(d => d.r < c.r), hd = heads.filter(h => h < c.r).pop(), col = hd == null ? null : above.filter(d => d.r === hd).sort((a, b) => Math.abs(a.x + a.w / 2 - cx) - Math.abs(b.x + b.w / 2 - cx))[0], src = c.D.length ? c : left || col || above[above.length - 1] || DL.find(d => d.r === c.r); if (!src) return;
    const day = src.D[0].d, T = [times(c.t), hd == null ? times(R[c.r].l.map(l => l.t).join(' ')) : { s: '', e: '' }].find(x => x.s) || { s: '', e: '' };
    S.forEach(s => { const k = day + '|' + s.n; if (seen.has(k)) return; seen.add(k); out.push({ day, sub: s.n, t: s.n + ' Klausur', s: T.s, e: T.e, own: s.own }); });
  });
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(0, 100);
}
