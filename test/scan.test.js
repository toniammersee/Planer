import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanReceipt, isReceipt, parseReceipt } from '../www/js/receipt.js';
import { examDays, parseExams } from '../www/js/examplan.js';
const T = '2026-03-14', l = (t, x, y, w = 200, h = 30, a = 0) => ({ t, x, y, w, h, a });
const BON = [l('REWE Beispielmarkt', 150, 10), l('Musterstraße 1', 150, 50), l('12345 Musterstadt', 150, 90), l('EUR', 520, 130, 60), l('VOLLMILCH 3,5%', 20, 170), l('1,98 B', 500, 172, 90), l('2 Stk x 0,99', 60, 210), l('BIO BANANEN', 20, 250), l('1,49 B', 500, 251, 90), l('0,748 kg x 1,99 EUR/kg', 60, 290), l('PFAND 0,25 EURO', 20, 330), l('0,25 A*', 500, 331, 90), l('RABATT KAFFEE', 20, 370), l('-0,50 A', 500, 371, 90), l('--------', 20, 400), l('SUMME', 20, 440), l('EUR', 300, 440, 60), l('3,22', 500, 441, 90), l('Geg. Mastercard', 20, 480), l('EUR 3,22', 480, 481, 110), l('Steuer % Netto Steuer Brutto', 20, 540), l('B= 7,0% 3,24 0,23 3,47', 20, 580), l('Datum: 12.03.2026', 20, 640), l('Bon-Nr.:4711', 20, 680)];
test('Kassenzettel: Laden, Artikel, Rabatt, Summe, Datum', () => {
  const r = parseReceipt(BON, T); assert.deepEqual(r, { s: 'REWE', d: '2026-03-12', i: [['VOLLMILCH 3,5%', 1.98], ['BIO BANANEN', 1.49], ['PFAND 0,25 EURO', .25], ['RABATT KAFFEE', -.5]], g: 3.22, p: '' });
  /* 4 Grad schief: jede Zeile rutscht nach rechts um rund 35 Punkte ab */
  const k = Math.tan(4 * Math.PI / 180); assert.deepEqual(parseReceipt(BON.map(x => ({ ...x, y: x.y + x.x * k, h: x.h + x.w * k, a: 4 })), T).i, r.i); assert.ok(isReceipt(BON));
});
test('Kassenzettel: andere Aufbauten', () => {
  const a = parseReceipt([l('Dönerhaus Beispiel', 100, 0), l('1x Döner', 10, 60), l('7,50 €', 300, 60, 80), l('Cola 0,33 2,50', 10, 100), l('Gesamt', 10, 160), l('10,00 €', 300, 200, 80), l('14.03.26 12:31', 10, 260)], T); assert.deepEqual([a.s, a.g, a.d, a.i], ['Dönerhaus Beispiel', 10, T, [['1x Döner', 7.5], ['Cola 0,33', 2.5]]]);
  const b = parseReceipt([l('Kiosk', 0, 0), l('Eis', 0, 40), l('1.20', 300, 40, 50)], T); assert.deepEqual([b.s, b.g, b.d], ['Kiosk', 1.2, T]); assert.equal(parseReceipt([l('Hallo Welt', 0, 0)], T), null); assert.equal(parseReceipt([], T), null);
  assert.ok(!isReceipt([l('Kontostand', 0, 0), l('523,10 €', 300, 0), l('REWE', 0, 40)]));
  assert.equal(cleanReceipt({ i: 'x' }), null); assert.deepEqual(cleanReceipt({ g: '3', i: [['a', 1], null, ['', 2], ['b', 'x']], p: '../x', d: 'q' }), { s: '', d: '', i: [['a', 1]], g: 3, p: '' });
});
test('Klausurplan als Liste', () => {
  const r = parseExams([l('Klausurplan 2. Halbjahr', 0, 0, 400), l('Mi, 25.03.', 0, 60), l('Mathe LK', 220, 61), l('8:00 - 11:15', 440, 60), l('Fr 27.03.2026 Deutsch GK', 0, 110, 400), l('02.04.', 0, 160), l('PH GK1', 220, 160), l('9.50 - 11.20 Uhr', 440, 160), l('13. Mai', 0, 210), l('Kunst', 220, 210)], ['Mathematik', 'Deutsch', 'Physik'], T);
  assert.deepEqual(r.map(x => [x.day, x.t, x.s, x.e, x.own]), [['2026-03-25', 'Mathematik Klausur', '08:00', '11:15', true], ['2026-03-27', 'Deutsch Klausur', '', '', true], ['2026-04-02', 'Physik Klausur', '09:50', '11:20', true], ['2026-05-13', 'Kunst Klausur', '', '', false]]);
});
test('Klausurplan als Tabelle der Stufe', () => {
  const day = (t, x, y) => l(t, x, y, 100), r = parseExams([day('Mo 16.03.', 0, 0), day('Di 17.03.', 150, 0), day('Mi 18.03.', 300, 0), day('D LK1', 0, 40), day('M-GK2', 150, 41), day('E GK1, F GK1', 300, 40), day('BI GK1', 150, 80), day('Mo 23.03.', 0, 160), day('Di 24.03.', 150, 160), day('GE', 150, 200)], ['Englisch', 'Biologie', 'Geschichte'], T);
  assert.deepEqual(r.map(x => [x.day.slice(5), x.sub, x.own]), [['03-16', 'Deutsch', false], ['03-17', 'Mathe', false], ['03-17', 'Biologie', true], ['03-18', 'Englisch', true], ['03-18', 'Französisch', false], ['03-24', 'Geschichte', true]]);
  assert.deepEqual(parseExams([l('Mathe', 0, 0)], [], T), []); assert.deepEqual(examDays('am 08.01. und 31.02.', T).map(x => x.d), ['2027-01-08']);
});
test('Belege, Orte und Notizen überstehen das Säubern', async () => {
  const { cleanSpend } = await import('../www/js/spend.js'), { cleanDebt } = await import('../www/js/money.js'), { cleanTask } = await import('../www/js/events.js');
  const kz = { s: 'Kiosk', d: T, i: [['Eis', 1.2]], g: 1.2, p: 'p1' };
  assert.deepEqual(cleanSpend('ag:1', { t: 'Eis', amt: 1.2, day: T, kz }).kz, kz); assert.deepEqual(cleanDebt('sc:1', { who: 'A', amt: 1.2, dir: 'in', kz }).kz, kz); assert.equal('kz' in cleanSpend('ag:1', { t: 'Eis', amt: 1.2, day: T, kz: 'x' }), false);
  const t = o => cleanTask({ id: 't', title: 'x', ort: o }, ['sonst']); assert.equal(t('ort:abc').ort, 'ort:abc'); assert.equal('ort' in t('<b>'), false);
});
