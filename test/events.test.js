import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../www/js/events.js';
import { addDays, dow } from '../www/js/dates.js';
const ev = o => ({ id: 'a', title: 'T', area: 'gym', day: '2026-03-02', start: '18:00', end: '20:00', rep: null, skip: [], pauses: [], ...o });
const wk = (wd, o = {}) => ev({ rep: { f: 'weekly', wd, n: 1, until: '' }, ...o });

test('wöchentlich an gewählten Tagen, mit Enddatum, Ausnahme und Pause', () => {
  const e = wk([1, 3], { skip: ['2026-03-09'], pauses: [{ from: '2026-03-16', to: '2026-03-20' }] });
  assert.ok(E.occurs(e, '2026-03-02')); assert.ok(E.occurs(e, '2026-03-04'));
  assert.ok(!E.occurs(e, '2026-03-03')); assert.ok(!E.occurs(e, '2026-03-09')); assert.ok(!E.occurs(e, '2026-03-18'));
  assert.ok(E.occurs(e, '2026-03-23')); assert.ok(!E.occurs(e, '2026-02-23'));
  e.rep.until = '2026-03-23'; assert.ok(!E.occurs(e, '2026-03-25'));
});
test('alle zwei Wochen, auch über Zeitumstellung und Jahreswechsel', () => {
  const e = wk([1], { rep: { f: 'weekly', wd: [1], n: 2 } });
  for (let i = 0; i < 60; i++) assert.equal(E.occurs(e, addDays('2026-03-02', i * 7)), i % 2 === 0);
});
test('über Mitternacht: an beiden Tagen, zusammen genau die echte Dauer', () => {
  const e = ev({ start: '22:00', end: '02:00' });
  const a = E.itemsOn([e], '2026-03-02'), b = E.itemsOn([e], '2026-03-03');
  assert.deepEqual([a[0].s, a[0].e], [1320, 1440]); assert.deepEqual([b[0].s, b[0].e, b[0].occ], [0, 120, '2026-03-02']);
  assert.equal(E.areaMinutes(a).gym + E.areaMinutes(b).gym, 240);
});
test('ganztägig über mehrere Tage', () => {
  const e = ev({ start: '', end: '', dayEnd: '2026-03-05' });
  assert.equal(E.itemsOn([e], '2026-03-05').length, 1); assert.equal(E.itemsOn([e], '2026-03-06').length, 0);
});
test('Lücken ab 60 Minuten zwischen 7 und 22 Uhr', () => {
  const it = E.itemsOn([ev({ start: '08:00', end: '13:00' }), ev({ start: '13:30', end: '15:00' }), ev({ start: '19:00', end: '21:30' })], '2026-03-02');
  assert.deepEqual(E.gaps(it), [{ s: 420, e: 480 }, { s: 900, e: 1140 }]);
  assert.deepEqual(E.gaps([]), [{ s: 420, e: 1320 }]);
  assert.deepEqual(E.gaps(E.itemsOn([ev({ start: '05:00', end: '23:00' })], '2026-03-02')), []);
});
test('Überschneidung nur bei echter Überlappung, Spalten passend', () => {
  const it = E.itemsOn([ev({ id: 1, start: '08:00', end: '10:00' }), ev({ id: 2, start: '10:00', end: '12:00' }), ev({ id: 3, start: '11:00', end: '13:00' })], '2026-03-02');
  assert.deepEqual([...E.clashes(it)].map(i => i.ev.id), [2, 3]);
  const l = E.lanes(it); assert.deepEqual(it.map(i => l.get(i)), [[0, 1], [0, 2], [1, 2]]);
});
test('Bereichszeit zählt Überschneidung im selben Bereich einmal', () => {
  assert.equal(E.areaMinutes(E.itemsOn([ev({}), ev({ start: '19:00', end: '21:00' })], '2026-03-02')).gym, 180);
});
test('nur diesen Termin ändern', () => {
  const [s, n] = E.editSeries(wk([1]), '2026-03-09', { day: '2026-03-10', start: '17:00' }, 'one');
  assert.deepEqual(s.skip, ['2026-03-09']); assert.equal(n.day, '2026-03-10'); assert.equal(n.rep, null); assert.notEqual(n.id, s.id);
});
test('alle verschieben nimmt Wochentage und Ausnahmen mit', () => {
  const [s] = E.editSeries(wk([1, 3], { skip: ['2026-03-11'] }), '2026-03-09', { day: '2026-03-10' }, 'all');
  assert.deepEqual(s.rep.wd, [2, 4]); assert.deepEqual(s.skip, ['2026-03-12']); assert.equal(s.day, '2026-03-03');
});
test('ab hier trennt die Serie ohne Lücke und ohne Doppel', () => {
  const l = E.editSeries(wk([1]), '2026-03-16', { day: '2026-03-16', start: '17:00' }, 'from');
  for (let i = 0; i < 6; i++) assert.equal(E.itemsOn(l, addDays('2026-03-02', 7 * i)).length, 1);
  assert.equal(E.itemsOn(l, '2026-03-16')[0].s, 1020); assert.equal(E.itemsOn(l, '2026-03-09')[0].s, 1080);
});
test('löschen: einer, ab hier, alle', () => {
  const e = wk([1]);
  assert.ok(!E.occurs(E.removeSeries(e, '2026-03-09', 'one')[0], '2026-03-09'));
  const f = E.removeSeries(e, '2026-03-09', 'from')[0]; assert.ok(E.occurs(f, '2026-03-02')); assert.ok(!E.occurs(f, '2026-03-16'));
  assert.ok(E.removeSeries(e, '2026-03-09', 'all')[0].del);
});
test('kaputte Daten werden aussortiert', () => {
  assert.equal(E.cleanEvent({ id: 1, title: 'x', day: '2026-13-40' }, ['gym']), null);
  const c = E.cleanEvent({ id: 1, title: 'x', day: '2026-03-02', area: '"><img', start: '99:00' }, ['gym']);
  assert.equal(c.area, 'sonst'); assert.equal(c.start, '');
});
test('Wochentag stimmt', () => assert.equal(dow('2026-03-02'), 1));
