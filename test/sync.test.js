import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, guardWrites, buildWrite, readChunk, Cloud, PARTS } from '../www/js/sync.js';
const r = (id, ts, o = {}) => ({ id, ts, ...o });

test('späterer Stand gewinnt, Fehlendes wird gesendet', () => {
  const m = merge([r('a', 5, { t: 1 }), r('b', 1), r('c', 1)], [r('a', 3), r('b', 9, { t: 2 }), r('d', 1)]);
  const g = id => m.list.find(x => x.id === id);
  assert.equal(g('a').ts, 5); assert.equal(g('b').t, 2); assert.equal(m.list.length, 4);
  assert.deepEqual(m.push.map(x => x.id).sort(), ['a', 'c']); assert.equal(m.pulled, 2);
});
test('Gelöschtes kommt nicht zurück', () => {
  const m = merge([r('a', 5, { del: true })], [r('a', 3, { title: 'alt' })]);
  assert.ok(m.list[0].del); assert.equal(m.push.length, 1);
  assert.ok(merge([r('a', 3, { title: 'alt' })], [r('a', 5, { del: true })]).list[0].del);
});
test('gleicher Zeitstempel: beide Geräte einigen sich auf denselben Stand', () => {
  const x = r('a', 5, { t: 1 }), y = r('a', 5, { t: 2 });
  assert.deepEqual(merge([x], [y]).list, merge([y], [x]).list); assert.equal(merge([x], [{ ...x }]).push.length, 0);
});
test('Schreibschutz: nur die eigenen Dokumente', () => {
  const w = p => buildWrite('uid1', p, [r('a', 1)], 'rev');
  assert.equal(guardWrites('uid1', PARTS.map(w)).length, 3);
  const bad = n => { const x = w('core'); x.update.name = x.update.name.replace('c_planer_core', n); return [x]; };
  for (const n of ['head', 'c_core', 'c_workouts_2026-03', 'c_planer_x', 'c_planer_core/../head']) assert.throws(() => guardWrites('uid1', bad(n)));
  assert.throws(() => guardWrites('uid2', [w('core')])); assert.throws(() => guardWrites('uid1', [{ delete: 'x' }]));
  const noMask = w('core'); delete noMask.updateMask; assert.throws(() => guardWrites('uid1', [noMask]));
});
test('Format passt zu den Firestore-Regeln und lässt sich zurücklesen', () => {
  const x = r('gx:2026-03-02', 4, { val: 'ä`"' }), w = buildWrite('u', 'core', [x], 'r1');
  assert.deepEqual(Object.keys(w.update.fields).sort(), ['r', 'rev']); assert.deepEqual(Object.values(readChunk(w.update)), [x]);
});
test('kaputte Einträge werden übersprungen', () => {
  assert.deepEqual(readChunk({ fields: { r: { mapValue: { fields: { a: { mapValue: { fields: { v: { stringValue: '{kaputt' } } } }, b: {}, c: { mapValue: { fields: { v: { stringValue: '1' } } } } } } } } }), { c: 1 });
  assert.deepEqual(readChunk(null), {});
});
test('Cloud schreibt nie außerhalb und liest nur mit GET', async () => {
  const log = [], c = new Cloud({ uid: 'u1', idToken: 't', exp: Date.now() + 1e6 }, () => {}, async (u, o) => { log.push([o.method, u, o.body]); return { ok: true, status: 200, json: async () => ({}) }; });
  await c.part('c_core'); await c.readOwn('events'); await c.write({ events: [r('a', 1)] });
  assert.deepEqual(log.map(l => l[0]), ['GET', 'GET', 'POST']); assert.match(log[2][1], /:commit$/);
  assert.ok(JSON.parse(log[2][2]).writes.every(w => /\/users\/u1\/gt\/c_planer_events$/.test(w.update.name)));
});
