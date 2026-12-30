import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanAbi, abiRows, abiSum, abiGrade, abiNext } from '../www/js/abi.js';
import { addMonths, charges, nextCharge, deadline, cleanAbo, cleanSpend, guessCat, monthSpend, total, perMonth } from '../www/js/spend.js';
import { pack, unpack, unpackShop } from '../www/js/people.js';
import { goalLine, SYS } from '../www/js/grades.js';
import { reminders, morningText } from '../www/js/remind.js';
import { Store } from '../www/js/store.js';
const T = '2026-03-04';

test('Abi-Note nach der Tabelle', () => { for (const [e, g] of [[300, 4], [299, null], [301, 3.9], [318, 3.9], [319, 3.8], [660, 2], [661, 1.9], [822, 1.1], [823, 1], [900, 1]]) assert.equal(abiGrade(e), g, e); assert.equal(abiNext(660), 1); assert.equal(abiNext(661), 18); assert.equal(abiNext(850), 0); for (let e = 300; e < 823; e++) assert.ok(abiGrade(e + abiNext(e)) < abiGrade(e) && abiGrade(e + abiNext(e) - 1) === abiGrade(e), e); });
test('Abi: Leistungskurs doppelt, Schätzung, herausgenommene Halbjahre', () => {
  const c = cleanAbi({ n: 5, subs: [{ n: 'Mathe', lk: true, h: [{ p: 12 }, { p: 12 }, { p: 12 }, { p: 12 }] }, { n: 'Sport', h: [{ p: 3, x: true }, {}, {}, {}] }, { n: 'Mathe' }, { n: '' }] }); assert.equal(c.subs.length, 2);
  const rows = abiRows(c, (n, i) => (n === 'Deutsch' && i === 0 ? 9 : null), ['Deutsch']); assert.deepEqual(rows.map(r => r.n), ['Mathe', 'Deutsch', 'Sport']); assert.deepEqual(rows[1].h.map(h => [h.v, h.est]), [[9, false], [9, true], [9, true], [9, true]]);
  const s = abiSum(c, rows); assert.equal(s.e1, Math.round((96 + 36 + 9) / 15 * 40)); assert.equal(s.k, 11); assert.ok(s.est); assert.equal(s.ex.length, 5);
  const v = cleanAbi({ n: 4, subs: [{ n: 'A', h: [{ p: 10 }, { p: 10 }, { p: 10 }, { p: 10 }] }], ex: [{ n: 'A', p: 10 }, { n: 'A', p: 10 }, { n: 'A', p: 10 }, { n: 'A', p: 10 }] }), w = abiSum(v, abiRows(v, () => null)); assert.deepEqual([w.e1, w.e2, w.est, w.grade], [400, 200, false, 2.3]);
  const bad = cleanAbi({ subs: [{ n: 'A', h: [{ p: 4 }] }] }); assert.equal(abiSum(bad, abiRows(bad, () => null)).grade, null); assert.equal(abiSum(cleanAbi(null), []), null); assert.equal(cleanAbi({ subs: [{ n: 'A', h: [{ p: 16 }, { p: '' }] }] }).subs[0].h[0].p, null);
});
test('Monate und Abbuchungen', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(addMonths('2026-01-31', 2), '2026-03-31'); assert.equal(addMonths('2026-03-31', -1), '2026-02-28');
  const a = cleanAbo('a', { n: 'Musik', amt: 9.99, per: 'm', day: '2026-01-31' }); assert.deepEqual(charges(a, '2026-02-01', '2026-03-31'), ['2026-02-28', '2026-03-31']); assert.equal(nextCharge(a, T), '2026-03-31'); assert.equal(nextCharge({ ...a, per: 'y', day: '2027-01-05' }, T), '2027-01-05'); assert.equal(perMonth({ ...a, per: 'y', amt: 120 }), 10);
  assert.deepEqual(charges({ ...a, end: '2026-02-10', ren: 0 }, '2026-02-01', '2026-12-31'), []); assert.equal(cleanAbo('a', { n: 'x', amt: 0, day: T }), null);
});
test('Kündigungsfrist springt zur nächsten Laufzeit', () => {
  const a = cleanAbo('a', { n: 'Studio', amt: 20, day: T, end: '2026-04-30', nt: 30, ren: 12 }); assert.deepEqual(deadline(a, T), { by: '2026-03-30', end: '2026-04-30', left: 26 }); assert.equal(deadline(a, '2026-03-30').left, 0); assert.equal(deadline(a, '2026-03-31').by, '2027-03-30');
  assert.equal(deadline({ ...a, nt: 14 }, T).by, '2026-04-16'); assert.equal(deadline({ ...a, ren: 0 }, T), null); assert.equal(deadline({ ...a, end: '' }, T), null);
});
test('Ausgaben: Kategorie, Abo nicht doppelt', () => {
  assert.equal(guessCat('REWE Markt', []), 'essen'); assert.equal(guessCat('Unbekannt', []), 'sonst'); assert.equal(guessCat('Unbekannt', [{ t: 'unbekannt', cat: 'frei', day: T }]), 'frei');
  const s = [cleanSpend('1', { t: 'Musik AB', amt: 9.99, day: '2026-03-02', auto: 1 }), cleanSpend('2', { t: 'Kiosk', amt: '3.5', day: '2026-03-03' }), cleanSpend('3', { t: 'Alt', amt: 5, day: '2026-02-27' })], ab = [cleanAbo('a', { n: 'Musik', amt: 9.99, day: '2026-03-01' }), cleanAbo('b', { n: 'Spiel', amt: 5, day: '2026-03-02' }), cleanAbo('c', { n: 'Später', amt: 7, day: '2026-03-20' })];
  const l = monthSpend(s, ab, '2026-03-01', '2026-03-31', T); assert.deepEqual(l.map(x => x.t), ['Kiosk', 'Musik AB', 'Spiel']); assert.equal(total(l), 18.49); assert.equal(cleanSpend('x', { amt: -1, day: T }), null);
});
test('Gemeinsame Einkaufsliste: der neuere Stand gewinnt, alte Planer stört sie nicht', () => {
  const ls = () => { const m = {}; return { getItem: k => m[k] || null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; }, now = Date.now(), day = new Date().toISOString().slice(0, 10), A = new Store(ls()), B = new Store(ls());
  A.d.core = [{ id: 'ek:a', ts: now - 9, val: { t: 'Milch', d: false, at: 1 } }, { id: 'ek:b', ts: now - 9, del: true }, { id: 'gr:x', ts: now, val: { v: 1 } }]; B.d.core = [{ id: 'ek:a', ts: now - 5, val: { t: 'Milch', d: true, at: 1 } }, { id: 'ek:b', ts: now - 20, val: { t: 'Eier', d: false, at: 2 } }];
  const pa = pack([], day, A.d.core), pb = pack([], day, B.d.core); assert.doesNotMatch(pa, /gr:x/); assert.deepEqual(unpack(pa), []); assert.equal(B.take(unpackShop(pa, now)), 1); assert.equal(A.take(unpackShop(pb, now)), 1);
  const get = s => s.d.core.filter(c => c.id.startsWith('ek:')).sort((x, y) => (x.id < y.id ? -1 : 1)); assert.deepEqual(get(A), get(B)); assert.equal(A.d.core[0].val.d, true); assert.equal(A.take(unpackShop(pack([], day, B.d.core), now)), 0); assert.equal(pack([], day), '[]');
  assert.deepEqual(unpackShop(JSON.stringify([{ k: 'ek', id: 'gr:x', ts: 5, t: 'x' }, { k: 'ek', id: 'ek:c', ts: now * 2, t: 'x' }, { k: 'ek', id: 'ek:d', ts: 5, t: ' ' }, null]), now), []); assert.deepEqual(unpackShop('kaputt', now), []);
});
test('Ziel im Fach', () => { const g = v => ({ v, kind: 's', w: 1, day: T }), s = { n: 'Mathe', l: [g(8)], a: 8, ws: 50, goal: 10 }; assert.match(goalLine(s, SYS.p15).t, /Ziel in Mathe ist 10, gerade stehst du bei 8. Mit 12/); assert.ok(goalLine({ ...s, goal: 8 }, SYS.p15).met); assert.match(goalLine({ ...s, l: [g(2)], a: 2, goal: 14 }, SYS.p15).t, /mehr als eine/); assert.ok(goalLine({ ...s, l: [g(2)], a: 2, goal: 2.5 }, SYS.n6).met); });
test('Morgengruß in zwei Sätzen', () => {
  const i = (title, s, e, x = {}) => ({ title, s, e, ...x });
  assert.equal(morningText([i('Mathe', 480, 570, { un: true, off: true }), i('Deutsch', 590, 680, { un: true }), i('Bio', 680, 780, { un: true }), i('Volleyball', 1140, 1260)], 2, [{ title: 'Mathe Klausur', n: 3 }]), 'Schule von 09:50 bis 13:00, dazu Volleyball um 19:00. 2 Aufgaben sind fällig, und in 3 Tagen ist Mathe Klausur.');
  assert.equal(morningText([], 0, []), 'Heute ist nichts geplant, genieß den Tag. Aufgaben sind keine fällig.'); assert.match(morningText([i('Mathe Klausur', 0, 1440, { allDay: true })], 0, [{ title: 'Mathe Klausur', n: 0 }]), /du packst das/);
});
test('Morgengruß und Kündigung werden geplant', () => {
  const r = reminders([], [], new Date(2026, 2, 4, 7, 0), ['gym'], { morning: d => ({ min: d === T ? 405 : 420, title: 'M', body: d }), abos: [{ n: 'Studio', by: '2026-04-20' }] });
  assert.equal(r.filter(x => x.title === 'M').length, 14); assert.equal(r[0].body, '2026-03-05'); assert.deepEqual(r.filter(x => /Studio/.test(x.title)).map(x => x.at.toString().slice(4, 21)), ['Apr 13 2026 17:00', 'Apr 19 2026 17:00']);
});
