import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQR, cleanLogin, totp, call, pull, untisItems, replaced, schoolNews, join } from '../www/js/untis.js';
import { gaps, clashes, areaMinutes } from '../www/js/events.js';
import { reminders } from '../www/js/remind.js';
import { hamLines } from '../www/js/hamster.js';
const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', L = { host: 'demo.webuntis.com', school: 'demo schule', user: 'test', key: KEY }, MON = '2026-03-02', NOW = +new Date(2026, 2, 4, 12);
const P = (id, day, a, b, is, el = [['SUBJECT', 1], ['ROOM', 1], ['TEACHER', 1]], text = {}) => ({ id, startDateTime: day + 'T' + a + 'Z', endDateTime: day + 'T' + b + 'Z', is, text, elements: el.map(([type, i, orgId = i]) => ({ type, id: i, orgId })) });
const MD = { timeStamp: 7, subjects: [{ id: 1, name: 'M', longName: 'Mathematik' }, { id: 2, name: 'D', longName: 'Deutsch' }], rooms: [{ id: 1, name: 'R101' }, { id: 2, name: 'R202' }], teachers: [{ id: 1, name: 'ABC' }, { id: 2, name: 'XYZ' }], holidays: [{ id: 1, name: 'FT', longName: 'Projektferien', startDate: '2026-03-16', endDate: '2026-03-20' }] };
const server = (periods, o = {}) => { const log = []; const http = async (url, body) => { log.push({ url, body }); const p = body.params[0]; if (o.fail && o.fail(body.method, p)) return { status: 200, data: { error: { code: o.code || -7004, message: 'no' } } }; return { status: 200, data: body.method === 'getUserData2017' ? { result: { masterData: MD, userData: o.user || { elemId: 5, elemType: 'STUDENT', displayName: 'Test' } } } : { result: { masterData: {}, timetable: { periods: periods.filter(x => x.startDateTime.slice(0, 10) >= p.startDate && x.startDateTime.slice(0, 10) <= p.endDate) } } } }; }; return { http, log }; };
const get = async (periods, o) => pull(server(periods, o).http, L, {}, '2026-03-04', NOW);

test('QR-Code und Eingabe von Hand', () => {
  assert.deepEqual(parseQR('untis://setschool?url=demo.webuntis.com&school=demo%20schule&user=test&key=' + KEY + '&schoolNumber=1'), L);
  assert.equal(parseQR('https://example.com'), null); assert.equal(parseQR('untis://setschool?url=x&school=a'), null);
  assert.deepEqual(cleanLogin({ host: 'https://Demo.webuntis.com/WebUntis/?a', school: ' demo schule', user: 'test ', key: 'gezd gnbv gy3t qojq gezd gnbv gy3t qojq' }), L);
  assert.equal(cleanLogin({ ...L, key: 'falsch!!1' }), null);
});
test('Einmalcode nach den Prüfwerten aus RFC 6238', async () => { for (const [t, c] of [[59, 287082], [1111111109, 81804], [1234567890, 5924], [2000000000, 279037]]) assert.equal(await totp(KEY, t * 1000), c); });
test('Anfrage: Schule kodiert, Schlüssel wird nie mitgeschickt, nur Lesebefehle', async () => {
  const s = server([]); await pull(s.http, L, {}, '2026-03-04', NOW);
  assert.ok(s.log.every(x => x.url.startsWith('https://demo.webuntis.com/WebUntis/jsonrpc_intern.do?') && x.url.includes('school=demo%20schule') && !JSON.stringify(x).includes(KEY)));
  assert.deepEqual([...new Set(s.log.map(x => x.body.method))], ['getUserData2017', 'getTimetable2017', 'getStudentAbsences2017']); assert.equal(s.log.length, 7); assert.deepEqual(s.log.slice(1, 6).map(x => x.body.params[0].startDate).sort(), ['2026-02-23', '2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23']);
});
test('Fehler von Untis verständlich, falscher Zugang stoppt', async () => {
  await assert.rejects(get([], { fail: () => true, code: -8504 }), e => e.stop && /QR-Code/.test(e.message));
  await assert.rejects(get([], { fail: () => true, code: -8524 }), e => !e.stop && /Uhrzeit/.test(e.message));
  await assert.rejects(call(async () => { throw new Error('x'); }, L, 'a'), e => e.offline);
  await assert.rejects(call(async () => ({ status: 200, data: '<html>' }), L, 'a'), /unerwartet/); await assert.rejects(call(async () => ({ status: 503, data: '' }), L, 'a'), e => e.offline);
  await assert.rejects(get([], { user: { elemId: 0 } }), /kein eigener/);
});
test('gesperrte Woche behält den alten Stand, Elternkonto nimmt das Kind', async () => {
  const old = { '2026-03-23': { at: 1, items: [], hol: [] }, '2025-10-06': { at: 1, items: [], hol: [] } };
  const r = await pull(server([], { fail: (m, p) => p.startDate === '2026-03-23', user: { elemId: 0, children: [{ id: 9 }] } }).http, L, old, '2026-03-04', NOW);
  assert.equal(r.weeks['2026-03-23'].at, 1); assert.equal(r.weeks[MON].at, NOW); assert.equal(r.weeks['2025-10-06'], undefined);
});
const DAY = [P(1, MON, '08:00', '08:45', ['CANCELLED']), P(2, MON, '08:45', '09:30', ['CANCELLED']), P(3, MON, '09:50', '10:35', ['IRREGULAR'], [['SUBJECT', 2], ['ROOM', 2, 1], ['TEACHER', 2, 1]], { substitution: 'Aufgaben mitbringen' }), P(4, MON, '10:35', '11:20', ['REGULAR'])];
test('Entfall, Doppelstunde, Raumwechsel und Vertretung', async () => {
  const st = await get(DAY), l = untisItems(st, MON); assert.equal(l.length, 3);
  assert.deepEqual([l[0].title, l[0].s, l[0].e, l[0].off], ['Mathematik', 480, 570, true]);
  assert.deepEqual([l[1].title, l[1].room, l[1].chg], ['Deutsch', 'R202', true]); assert.deepEqual(l[1].notes, ['Raum geändert, sonst R101', 'Vertretung für ABC', 'Aufgaben mitbringen']); assert.equal(l[2].chg, false);
  assert.deepEqual(areaMinutes(l), { schule: 90 }); assert.deepEqual(gaps(l, 420, 720), [{ s: 420, e: 590 }]);
  assert.equal(clashes(l.concat({ s: 480, e: 540, allDay: false })).size, 0);
  assert.match(schoolNews(l, 'Heute'), /erst um 09:50/);
});
test('Hamster-Meldungen zum Schultag', () => {
  const i = (s, e, off) => ({ un: true, title: 'Deutsch', s, e, off }); assert.equal(schoolNews([i(480, 525)], 'Heute'), '');
  assert.match(schoolNews([i(480, 525, true)], 'Morgen'), /^Morgen fällt die ganze/); assert.match(schoolNews([i(480, 525), i(600, 645, true)], 'Heute'), /nur bis 08:45/);
  assert.match(schoolNews([i(480, 525), i(600, 645, true), i(700, 745)], 'Heute'), /fällt Deutsch aus/); assert.equal(schoolNews([i(480, 525, true), i(480, 525)], 'Heute'), '');
  const L2 = hamLines({ items: [{ ...i(480, 525, true), allDay: false }], now: 400, today: MON, exams: [], hour: 7, news: 'Heute fällt die ganze Schule aus! 🎉' }); assert.match(L2[0], /ganze Schule/); assert.ok(!L2.some(x => /^Um 08:00/.test(x)));
});
test('eigene Schul-Serie weicht dem Stundenplan, anderes bleibt', async () => {
  const st = await get(DAY), ev = o => ({ id: 'a', title: 'Schule', area: 'schule', day: '2026-02-02', start: '08:00', end: '13:00', rep: { f: 'weekly', wd: [1, 2], n: 1, until: '' }, skip: [], pauses: [], kind: '', remind: null, ...o });
  assert.ok(replaced(st, ev(), MON)); assert.ok(replaced(st, ev(), '2026-03-03')); assert.ok(!replaced(st, ev(), '2026-03-10'), 'leere Woche'); assert.ok(replaced(st, ev(), '2026-03-17'), 'Ferien'); assert.ok(!replaced(st, ev(), '2026-05-04'), 'noch nicht geladen');
  assert.ok(!replaced(st, ev({ title: 'Theater-AG', start: '15:00', end: '16:00' }), MON)); assert.ok(replaced(st, ev({ title: 'Mathe', end: '09:00' }), MON)); assert.ok(!replaced(st, ev({ rep: null }), MON)); assert.ok(!replaced(st, ev({ area: 'arbeit' }), MON)); assert.ok(!replaced(null, ev(), MON));
  assert.equal(untisItems(st, '2026-03-17')[0].title, 'Projektferien');
  const now = new Date(2026, 2, 1, 12), r = reminders([ev()], [], now, ['gym'], { hide: (e, d) => replaced(st, e, d), school: d => untisItems(st, d) }).filter(x => x.at < new Date(2026, 2, 3));
  assert.equal(r.length, 1); assert.deepEqual([r[0].at.getHours(), r[0].at.getMinutes()], [9, 20]); assert.match(r[0].body, /R202/);
  assert.equal(reminders([], [], now, ['schule'], { school: d => untisItems(st, d) }).length, 0);
});
test('Doppelstunde nur bei gleichen Angaben', () => { const x = { day: MON, title: 'D', room: 'A', teacher: '', off: false, chg: false, exam: false, notes: [] }; assert.equal(join([{ ...x, s: 480, e: 525 }, { ...x, s: 525, e: 570, room: 'B' }]).length, 2); assert.equal(join([{ ...x, s: 480, e: 525 }, { ...x, s: 530, e: 575 }]).length, 1); });
