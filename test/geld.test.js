import test from 'node:test'; import assert from 'node:assert/strict';
import { amount, decode, findDay, merchant, parseCsv, parseShot, parseSpend, review, toDay } from '../www/js/bank.js';
import { wageBook } from '../www/js/money.js';
import { cleanIncome, cleanSpend, compare, incomeIn, topShops, weekBudget } from '../www/js/spend.js';
import { addMonth } from '../www/js/dates.js';
import { reminders } from '../www/js/remind.js';
import { pullSubjects, subjects } from '../www/js/untis.js';
const T = '2026-03-14', CSV = `;
"Umsätze Girokonto";"Zeitraum: 30 Tage";
"Neuer Kontostand";"123,45 EUR";

"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";
"offen";"--";"Kartenverfügung";"Buchungstext: KIOSK";"-2,00";
"12.03.2026";"12.03.2026";"Lastschrift / Belastung";" Auftraggeber: REWE SAGT DANKE 4711 Buchungstext: REWE SAGT DANKE 4711//Musterstadt/DE 2026-03-11T17:02 Ref. ABC/1";"-1.012,34";
"11.03.2026";"11.03.2026";"Lastschrift / Belastung";" Auftraggeber: PayPal Europe Buchungstext: 100/. Spotify, Ihr Einkauf bei Spotify Ref. X";"-9,99";
"10.03.2026";"10.03.2026";"Kartenverfügung";"Buchungstext: BÄCKER, ""Am Markt"" Ref. 1";"-2,50";
"10.03.2026";"10.03.2026";"Kartenverfügung";"Buchungstext: BÄCKER, ""Am Markt"" Ref. 1";"-2,50";
"05.03.2026";"05.03.2026";"Übertrag / Überweisung";" Auftraggeber: Beispiel GmbH Buchungstext: Lohn 02/2026 Ref. Y";"600,00";
"02.03.2026";"02.03.2026";"Übertrag / Überweisung";" Auftraggeber: Oma Buchungstext: Taschengeld Ref. Z";"20,00";

"Alter Kontostand";"1,00 EUR";
`;
test('CSV der Bank: Kopfzeile, Händler, Lohn, offene und doppelte Zeilen', () => {
  const r = parseCsv(CSV); assert.equal(r.open, 1); assert.deepEqual(r.rows.map(x => [x.day.slice(5), x.t, x.amt, x.kind]), [['03-12', 'REWE SAGT DANKE', 1012.34, 'out'], ['03-11', 'Spotify', 9.99, 'out'], ['03-10', 'BÄCKER, "Am Markt"', 2.5, 'out'], ['03-10', 'BÄCKER, "Am Markt"', 2.5, 'out'], ['03-05', 'Beispiel GmbH', 600, 'pay'], ['03-02', 'Oma', 20, 'in']]);
  assert.equal(new Set(r.rows.map(x => x.key)).size, 6); assert.deepEqual(parseCsv(CSV).rows, r.rows);
  assert.equal(parseCsv('Hallo;Welt\n1;2'), null); assert.equal(parseCsv(''), null); assert.deepEqual(parseCsv('Datum,Empfänger,Betrag\n2026-03-01,Kiosk,"-3,20"').rows.map(x => [x.t, x.amt]), [['Kiosk', 3.2]]);
  const lat = Uint8Array.from('Umsätze', c => c.charCodeAt(0)); assert.equal(decode(lat), 'Umsätze'); assert.equal(decode(new TextEncoder().encode('Umsätze')), 'Umsätze');
});
test('Beträge und Daten lesen', () => {
  for (const [s, v] of [['-1.234,56', -1234.56], ['1,234.56', 1234.56], ['−3,20 €', -3.2], ['12,00-', -12], ['1.234', 1234], ['5', 5]]) assert.equal(amount(s), v, s); assert.ok(Number.isNaN(amount('abc'))); assert.ok(Number.isNaN(amount('')));
  assert.equal(toDay('1.3.26'), '2026-03-01'); assert.equal(toDay('31.02.2026'), ''); for (const [s, d] of [['Gestern', '2026-03-13'], ['Mi, 11. März', '2026-03-11'], ['24.12.', '2025-12-24'], ['3. Feb. 2026', '2026-02-03'], ['12,34 €', ''], ['Kiosk', '']]) assert.equal(findDay(s, T), d, s);
  assert.equal(merchant('', 'Kartenzahlung'), 'Buchung');
});
test('Screenshot: Datum als Überschrift oder unter dem Händler', () => {
  const l = (t, x, y, w = 200) => ({ t, x, y, w, h: 30 });
  assert.deepEqual(parseShot([l('Kontostand', 20, 40), l('523,10 €', 500, 40), l('Heute', 20, 120), l('REWE', 20, 180), l('-12,34 €', 500, 182), l('Kartenzahlung', 20, 215), l('12. März 2026', 20, 300), l('Oma', 20, 360), l('20,00 €', 500, 360), l('Kiosk -3,00 €', 20, 430)], T).map(x => [x.day, x.t, x.amt, x.kind]), [['2026-03-14', 'REWE', 12.34, 'out'], ['2026-03-12', 'Oma', 20, 'in'], ['2026-03-12', 'Kiosk', 3, 'out']]);
  assert.deepEqual(parseShot([l('Netto', 20, 100), l('5,00 €', 500, 100), l('11.03.2026', 20, 140), l('Shell', 20, 240), l('30,00 €', 500, 240), l('10.03.2026', 20, 280)], T).map(x => [x.day, x.t, x.kind]), [['2026-03-11', 'Netto', 'out'], ['2026-03-10', 'Shell', 'out']]);
  assert.deepEqual(parseShot([l('Hallo', 1, 1), null, {}], T), []);
});
test('Prüfliste: schon Eingelesenes fehlt, Eingetragenes ist abgewählt', () => {
  const R = parseCsv(CSV).rows, sp = [cleanSpend('ag:1', { t: 'Brot', amt: 2.5, day: '2026-03-09' })], a = review(R, sp, [], new Set(), new Set()); assert.deepEqual(a.rows.map(r => r.on), [true, true, false, true, true, true]); assert.equal(a.rows[4].m, '2026-02');
  const b = review(R, [], [], new Set(['2026-02']), new Set(['ag:' + R[0].key])); assert.equal(b.gone, 1); assert.deepEqual(b.rows.map(r => r.on), [true, true, true, false, true]);
});
test('Übertrag: was fehlt, geht in den nächsten Monat', () => {
  const E = { '2026-01': 500, '2026-02': 680, '2026-03': 450, '2026-04': 100 }, e = m => E[m] || 0, P = { '2026-02': { amt: 600 } };
  assert.equal(wageBook({}, e, '2026-03').carry, 0); assert.deepEqual([wageBook(P, e, '2026-02').rest, wageBook(P, e, '2026-02').carry], [80, 0]); const m = wageBook(P, e, '2026-03'); assert.deepEqual([m.carry, m.due, m.paid], [80, 530, null]);
  assert.equal(wageBook({ ...P, '2026-03': { amt: 530 } }, e, '2026-04').carry, 0); assert.equal(wageBook({ ...P, '2026-03': { amt: 500 } }, e, '2026-04').carry, 30); assert.equal(wageBook(P, e, '2026-04').carry, 80); assert.equal(wageBook({ '2026-02': { amt: 600, end: true } }, e, '2026-03').carry, 0);
  const o = wageBook({ '2026-02': { amt: 700 } }, e, '2026-02'); assert.deepEqual([o.over, o.rest], [20, 0]); assert.equal(wageBook({ '2026-02': { amt: 700 } }, e, '2026-03').carry, 0); assert.equal(addMonth('2026-12', 1), '2027-01'); assert.equal(addMonth('2026-01', -1), '2025-12');
});
test('Einnahmen, Vormonat, Läden, Wochenbudget', () => {
  const inc = [cleanIncome('a', { t: 'Taschengeld', amt: 20, day: '2026-01-31', rep: true }), cleanIncome('b', { amt: 5, day: '2026-03-02' })]; assert.deepEqual(incomeIn(inc, '2026-03-01', '2026-03-31', T).map(x => x.day), ['2026-03-02']); assert.deepEqual(incomeIn(inc, '2026-02-01', '2026-02-28', T).map(x => x.day), ['2026-02-28']); assert.equal(cleanIncome('x', { amt: 0, day: T }), null);
  const s = (t, amt, day, cat = 'essen') => cleanSpend(t + day, { t, amt, day, cat }), L = [s('REWE Markt', 10, '2026-03-09'), s('REWE SAGT DANKE', 5, '2026-03-10'), s('Kino', 12, '2026-03-10', 'frei'), s('Rewe', 30, '2026-02-10'), s('Alt', 99, '2026-02-20'), s('Musik', 9, '2026-03-11', 'abo')];
  const c = compare(L, [], '2026-03-01', '2026-03-31', T); assert.deepEqual([c.diff, c.cat, c.part], [6, ['Freizeit', 12], true]); assert.equal(compare(L, [], '2026-02-01', '2026-02-28', T), null);
  assert.deepEqual(topShops(L.slice(0, 3)).map(x => [x.t, x.n, x.sum]), [['REWE Markt', 2, 15], ['Kino', 1, 12]]);
  assert.deepEqual(weekBudget(L, 40, '2026-03-09', T), { max: 40, sum: 27, left: 13, days: 2, perDay: 6.5 }); assert.equal(weekBudget(L, 20, '2026-03-09', T).left, -7);
});
test('Antwort auf die Abendfrage', () => {
  assert.deepEqual(parseSpend('7,50 Döner'), [{ amt: 7.5, t: 'Döner' }]); assert.deepEqual(parseSpend('Döner für 7 Euro und 3€ Bus'), [{ amt: 7, t: 'Döner' }, { amt: 3, t: 'Bus' }]); assert.deepEqual(parseSpend('7,50 Döner, 3 Bus').map(x => x.amt), [7.5, 3]); assert.deepEqual(parseSpend('5'), [{ amt: 5, t: 'Ausgabe' }]); assert.deepEqual(parseSpend('hallo'), []);
  const r = reminders([], [], new Date(2026, 2, 14, 12), ['gym'], { evening: d => (d === T ? null : { min: 1200, title: 'A', body: 'b' }) }); assert.equal(r.length, 14); assert.equal(r[0].extra.day, '2026-03-15'); assert.equal(r[0].actionTypeId, 'SPEND');
});
test('Fächer aus früheren Untis-Wochen', async () => {
  const asked = [], http = async (url, data) => { const m = JSON.stringify(data), md = { timeStamp: 1, subjects: [{ id: 1, name: 'BIO', longName: 'Biologie' }, { id: 2, name: 'KU', longName: 'Kunst' }], rooms: [], teachers: [] }; if (/getUserData2017/.test(m)) return { status: 200, data: { result: { userData: { elemId: 5, elemType: 'STUDENT' }, masterData: md } } }; const w = /"startDate":"([^"]+)"/.exec(m)[1]; asked.push(w); return { status: 200, data: { result: { timetable: { periods: [{ id: 1, startDateTime: w + 'T08:00Z', endDateTime: w + 'T08:45Z', elements: [{ type: 'SUBJECT', id: asked.length % 2 + 1 }], is: ['REGULAR'] }] } } } }; };
  const l = await pullSubjects(http, { host: 'x.example.com', school: 's', user: 'u', key: 'ABCDEFGHABCDEFGH' }, '2026-01-02', +new Date(2026, 0, 2)); assert.deepEqual(l.sort(), ['Biologie', 'Kunst']); assert.equal(asked.length, 11); assert.ok(asked.every(w => w < '2025-12-22'));
  assert.deepEqual(subjects({ weeks: {}, subs: l }), ['Biologie', 'Kunst']); assert.deepEqual(subjects(null), []);
});
