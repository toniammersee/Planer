import test from 'node:test';
import assert from 'node:assert/strict';
import { scale, SYS, average, needed, half, shiftHalf, cleanGrade, share, level, subjectOf, nextStep, gradeLines } from '../www/js/grades.js';
import { nextLesson, holidays, absence, seenOff } from '../www/js/untis.js';
const g = (v, kind = 's', w = 1) => ({ v, kind, w });
test('Schnitt mit Gewichtung', () => {
  assert.equal(average([]), null); assert.equal(average([g(10), g(13, 's', 2)]), 12); assert.equal(average([g(10), g(6, 'm')], 50), 8); assert.equal(average([g(10), g(6, 'm')], 75), 9); assert.equal(average([g(6, 'm')], 100), 6);
});
test('Was brauche ich noch: rechnet und stimmt mit dem Schnitt überein', () => {
  assert.deepEqual(needed([g(8)], 50, { kind: 's', w: 1, target: 10 }, SYS.p15), { st: 'ok', v: 12 });
  assert.equal(needed([g(2)], 50, { kind: 's', w: 1, target: 10 }, SYS.p15).st, 'no'); assert.equal(needed([g(15), g(15)], 50, { kind: 's', w: 1, target: 10 }, SYS.p15).st, 'safe');
  assert.deepEqual(needed([g(3)], 50, { kind: 's', w: 1, target: 2.5 }, SYS.n6), { st: 'ok', v: 2 }); assert.equal(needed([g(5)], 50, { kind: 's', w: 1, target: 2 }, SYS.n6).st, 'no');
  assert.equal(needed([g(9, 'm')], 0, { kind: 's', w: 1, target: 10 }, SYS.p15).st, 'no');
  for (const sc of [SYS.p15, SYS.n6]) for (const ws of [30, 50, 80]) for (const t of [3, 4.5]) { const l = [g(4), g(3, 'm')], r = needed(l, ws, { kind: 's', w: 2, target: t }, sc); if (r.st !== 'ok') continue; const A = v => average(l.concat(g(v, 's', 2)), ws); assert.ok(sc.up ? A(r.v) >= t - 1e-6 : A(r.v) <= t + 1e-6); const worse = r.v + (sc.up ? -sc.step : sc.step); assert.ok(sc.up ? A(worse) < t : A(worse) > t); }
});
test('Skalen und unbrauchbare Angaben', () => {
  assert.equal(scale(null), SYS.p15); assert.equal(scale({ sys: 'own', min: 5, max: 1 }), SYS.p15); assert.deepEqual(scale({ sys: 'own', min: 0, max: 100, up: true }), { min: 0, max: 100, up: true, step: 1 });
  assert.equal(share(''), 50); assert.equal(share(0), 0); assert.equal(share(300), 100); assert.equal(cleanGrade('a', { sub: 'M', v: 'x', day: '2026-03-02' }), null); assert.equal(cleanGrade('a', { sub: 'M', v: 5, day: '2026-03-02', w: -1 }).w, 1);
});
test('Säulen: höher ist immer besser', () => { assert.equal(level(15, SYS.p15), 1); assert.equal(level(1, SYS.n6), 1); assert.equal(level(6, SYS.n6), 0); });
test('Hamster hilft mit den Noten', () => {
  assert.equal(subjectOf('Mathe Klausur', ['Deutsch', 'Mathematik']), 'Mathematik'); assert.equal(subjectOf('Test', ['Deutsch']), '');
  assert.deepEqual(nextStep([g(8)], 50, SYS.p15), { v: 10, to: 9 }); assert.equal(nextStep([g(15)], 50, SYS.p15), null); assert.deepEqual(nextStep([g(3)], 50, SYS.n6), { v: 1, to: 2 });
  const S = [{ n: 'Deutsch', l: [{ ...g(12), day: '2026-03-01' }], a: 12, ws: 50 }, { n: 'Mathe', l: [{ ...g(8), day: '2026-03-02' }, { ...g(4), day: '2026-03-03' }], a: 6, ws: 50 }], L = gradeLines({ S, avg: 9, prev: 8, ex: [{ title: 'Mathe Klausur', n: 6 }], sc: SYS.p15 });
  assert.equal(L[0], 'Mathe Klausur in 6 Tagen. Mit 9 steigst du in Mathe auf 7.'); assert.ok(L.some(x => /Deutsch ist deine Stärke/.test(x))); assert.ok(L.some(x => /In Mathe ist am meisten zu holen/.test(x))); assert.ok(L.some(x => /besser als im letzten Halbjahr/.test(x)));
  assert.match(gradeLines({ S: [], avg: null, prev: null, ex: [], sc: SYS.p15 })[0], /erste Note/);
});
test('Halbjahre', () => { assert.equal(half('2026-12-30').label, '1. Halbjahr 2026/27'); assert.equal(half('2027-01-31').id, half('2026-08-01').id); assert.equal(half('2027-02-01').label, '2. Halbjahr 2026/27'); assert.equal(half(shiftHalf('2026-12-30', 1)).id, '2026-2'); assert.equal(half(shiftHalf('2026-12-30', -1)).id, '2025-2'); });
const st = { weeks: { a: { items: [{ id: '1', ids: ['1', '2'], day: '2026-03-04', title: 'M', off: true, short: 'M' }, { id: '3', day: '2026-03-06', title: 'M', short: 'M' }] } }, hol: [{ name: 'Feiertag', from: '2026-03-06', to: '2026-03-06' }, { name: 'Osterferien', from: '2026-03-10', to: '2026-03-20' }] };
test('nächste Stunde überspringt Entfall, bekannte Entfälle', () => { assert.equal(nextLesson(st, 'M', '2026-03-02'), '2026-03-06'); assert.equal(nextLesson(st, 'M', '2026-03-06'), '2026-03-13'); assert.deepEqual(seenOff(st.weeks, '2026-03-04'), ['1', '2']); assert.deepEqual(seenOff(st.weeks, '2026-03-05'), []); });
test('Ferien-Countdown zählt nur Schultage', () => {
  assert.deepEqual(holidays(st, [], '2026-03-04'), { name: 'Osterferien', days: 3, from: '2026-03-10' }); assert.deepEqual(holidays(st, [], '2026-03-19'), { now: true, name: 'Osterferien', days: 2 }); assert.equal(holidays(null, [], '2026-03-04'), null);
  assert.equal(holidays(null, [{ title: 'Ferien', day: '2026-03-09', dayEnd: '2026-03-15' }], '2026-03-06').days, 1);
});
test('Fehlzeiten lesen', () => { assert.deepEqual(absence({ startDateTime: '2026-03-02T08:00Z', endDateTime: '2026-03-02T09:30Z', excused: false, absenceReason: 'Arzt' }), { from: '2026-03-02', to: '2026-03-02', s: '08:00', e: '09:30', ok: false, why: 'Arzt' }); assert.equal(absence({}), null); });
