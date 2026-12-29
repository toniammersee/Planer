import test from 'node:test';
import assert from 'node:assert/strict';
import { gymItems, importOld, pull, emptyUp } from '../www/js/upcurve.js';
import { hamLines, hamMood, hamLook, hamSvg } from '../www/js/hamster.js';
import { reminders, MAX } from '../www/js/remind.js';
import { Store } from '../www/js/store.js';
const D = '2026-03-02', at = (d, h, m = 0) => { const [y, mo, da] = d.split('-').map(Number); return +new Date(y, mo - 1, da, h, m); };
const up = (o = {}) => ({ ...emptyUp(), chunks: { core: { plan: { 1: 't1', 3: 't2' }, settings: {} }, templates: [{ id: 't1', name: 'Push' }, { id: 't2', name: 'Pull' }], ...o } });
const none = () => null, times = { 1: { s: '14:00', e: '15:30' } };

test('geplantes Training mit und ohne Uhrzeit', () => {
  const [a] = gymItems(up(), D, D, times, none); assert.deepEqual([a.title, a.s, a.e, a.allDay], ['Push', 840, 930, false]);
  assert.ok(gymItems(up(), '2026-03-04', D, times, none)[0].noTime); assert.equal(gymItems(up(), '2026-03-03', D, times, none).length, 0);
});
test('erledigtes Training ersetzt das geplante', () => {
  const l = gymItems(up({ 'workouts_2026-03': [{ day: D, start: at(D, 16, 5), end: at(D, 17, 20), name: 'Beine' }] }), D, D, times, none);
  assert.equal(l.length, 1); assert.deepEqual([l[0].title, l[0].s, l[0].e, l[0].done], ['Beine', 965, 1040, true]);
});
test('Pause, Verschieben und Ausblenden', () => {
  assert.equal(gymItems(up({ pauses: [{ from: '2026-03-01', to: '2026-03-03' }] }), D, D, times, none).length, 0);
  const ex = d => (d === D ? { to: '2026-03-03', s: '18:00', e: '19:00' } : null), mv = [{ from: D, to: '2026-03-03', s: '18:00', e: '19:00' }];
  assert.equal(gymItems(up(), D, D, times, ex, mv).length, 0);
  const [m] = gymItems(up(), '2026-03-03', D, times, ex, mv); assert.deepEqual([m.title, m.s, m.occ], ['Push', 1080, D]);
  assert.equal(gymItems(up(), D, D, times, () => ({ hide: true })).length, 0);
});
test('leere oder kaputte Upcurve-Daten stören nicht', () => {
  assert.deepEqual(gymItems(emptyUp(), D, D, times, none), []);
  assert.deepEqual(gymItems(up({ templates: null, 'workouts_2026-03': [{ day: D }] }), D, D, times, none), []);
});
test('Übernahme aus dem alten Planer', () => {
  const r = importOld({ chunks: { events: [{ id: 1, title: 'Training', cat: 'volley', day: D, time: '19:00', end: '21:00', rep: 'weekly', until: '', rem: 30 }, { id: 2, title: 'x', day: 'kaputt' }], tasks: [{ id: 3, title: 'Lesen', cat: 'privat', due: D, prio: 2 }] } });
  assert.equal(r.events.length, 1); assert.deepEqual(r.events[0].rep.wd, [1]); assert.equal(r.events[0].area, 'volley'); assert.equal(r.tasks[0].area, 'sonst'); assert.equal(r.tasks[0].prio, 1);
});
test('Upcurve: nur geänderte Teile laden', async () => {
  const asked = [], chunk = o => ({ fields: { r: { mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { mapValue: { fields: { v: { stringValue: JSON.stringify(v) } } } }])) } } } });
  const cloud = { auth: { uid: 'u' }, part: async id => { asked.push(id); return id === 'head' ? { fields: { chunks: { mapValue: { fields: { core: { stringValue: 'a' }, meals_x: { stringValue: 'b' }, 'workouts_2020-01': { stringValue: 'c' } } } } } } : chunk({ plan: { 1: 't' }, settings: { hamName: 'Bob', cos: { ham: 'cap' }, avatar: 'riesig' } }); }, req: async () => null };
  const u = await pull(cloud, emptyUp(), D); assert.deepEqual(asked, ['head', 'c_core']); assert.equal(u.chunks.core.settings.avatar, undefined);
  asked.length = 0; await pull(cloud, u, D); assert.deepEqual(asked, ['head']);
  const h = hamLook(u, D); assert.equal(h.name, 'Bob'); assert.equal(h.o.out, 'cap'); assert.match(hamSvg(h.st, 'happy', '', h.o), /^<svg.*<\/svg>$/s);
});
test('Hamster: Stimmung und Sprüche', () => {
  assert.equal(hamMood({ cheer: 1, overdue: 2, hour: 23 }), 'cheer'); assert.equal(hamMood({ overdue: 2, hour: 23 }), 'sad'); assert.equal(hamMood({ hour: 23 }), 'sleepy'); assert.equal(hamMood({ hour: 12 }), 'happy');
  const L = hamLines({ items: [{ title: 'Volleyball', s: 1140, e: 1260 }], now: 900, today: D, exams: [], hour: 15 }); assert.equal(L[0], 'Um 19:00 Uhr: Volleyball. Davor hast du 4 Stunden frei.');
});
test('Erinnerungen: Standardzeiten, Gym aus, Grenze', () => {
  const now = new Date(at(D, 7)), e = o => ({ id: 'a', title: 'T', area: 'volley', day: D, start: '18:00', end: '20:00', rep: null, remind: null, ...o });
  const r = reminders([e({}), e({ area: 'gym' }), e({ title: 'K', area: 'schule', start: '', kind: 'exam', day: '2026-03-04' })], [{ title: 'A', area: 'schule', due: D }], now);
  assert.deepEqual(r.map(x => [x.title, +x.at]), [['A', at(D, 8)], ['T', at(D, 17, 30)], ['K', at('2026-03-03', 17)]]);
  const many = Array.from({ length: 30 }, (_, i) => e({ id: i, rep: { f: 'daily' } })); assert.equal(reminders(many, [], now).length, MAX);
  assert.equal(reminders([e({ remind: -1 }), e({ start: '06:00', end: '06:30' })], [], now).length, 0);
});
test('Speicher: Rückgängig, Backup, defekte Daten, voller Speicher', () => {
  const m = {}, ls = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }, s = new Store(ls);
  const ev = { id: 'a', title: 'T', area: 'gym', day: D, start: '', rep: null };
  s.put({ events: [ev] }); s.put({ events: [{ id: 'a', del: true }] }); assert.equal(s.events.length, 0);
  s.undo(); assert.equal(s.events[0].title, 'T'); assert.equal(new Store(ls).events.length, 1);
  const b = s.export(), t = new Store({ getItem: () => null, setItem() {} }); assert.equal(t.import(b), 1); assert.throws(() => t.import('{}'));
  assert.ok(new Store({ getItem: () => '{kaputt', setItem() {} }).bad);
  assert.equal(new Store({ getItem: () => null, setItem() { throw 1; } }).put({ events: [ev] }), false);
});
