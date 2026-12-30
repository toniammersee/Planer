import test from 'node:test';
import assert from 'node:assert/strict';
import { paidMin, shifts, sum, cleanPay, wageIn, setWage, cleanDebt, owed } from '../www/js/money.js';
import { cleanBday, isBday, ageOn, nextBday, readCode, newCode, isCode, showCode, pack, unpack } from '../www/js/people.js';
import { places, forecast, wxText, sky } from '../www/js/weather.js';
import { parseMessage } from '../www/js/message.js';
import { parseQuick } from '../www/js/parse.js';
import { cleanEvent, cleanTask, clashes, gaps, areaMinutes } from '../www/js/events.js';
import { reminders } from '../www/js/remind.js';
import { shareWrite, codeWrite, Cloud } from '../www/js/sync.js';
const NOW = new Date(2026, 2, 4, 12), ev = x => cleanEvent({ id: 'a', title: 'T', area: 'arbeit', day: '2026-03-02', ...x }, ['arbeit', 'sonst']);

test('Verdienst: Pause ab, über Mitternacht, Serie, nur Arbeit', () => {
  assert.equal(paidMin(ev({ start: '22:00', end: '06:00', brk: 30 })), 450); assert.equal(paidMin(ev({ start: '10:00', end: '10:30', brk: 60 })), 0); assert.equal(paidMin(ev({})), 0);
  const l = shifts([ev({ start: '08:00', end: '12:00', rep: { f: 'weekly', wd: [1] } }), ev({ id: 'b', area: 'sonst', start: '08:00', end: '12:00' })], '2026-03-01', '2026-03-31', '2026-03-16', 720);
  assert.equal(l.length, 5); assert.equal(sum(l), 1200); assert.equal(l.filter(x => x.done).length, 3);
  assert.equal(shifts([ev({ start: '22:00', end: '06:00' })], '2026-03-01', '2026-03-31', '2026-03-02', 1439)[0].done, false);
  assert.deepEqual(cleanPay({ w: -3, shifts: [{ n: 'F', s: '06:00', e: '14:00', b: 30 }], m: { '2026-03': 12, '2026-13': 9, x: 1 } }), { w: 0, m: { '2026-03': 12 }, sh: { n: 'F', s: '06:00', e: '14:00', b: 30 } });
});
test('Lohn je Monat wird übernommen, bis er geändert wird', () => {
  let p = setWage(cleanPay(null), '2026-03', 13); assert.deepEqual(['2026-02', '2026-03', '2026-09'].map(m => wageIn(p, m)), [13, 13, 13]);
  p = setWage(p, '2026-05', 15); assert.deepEqual(['2026-04', '2026-05', '2027-01'].map(m => wageIn(p, m)), [13, 15, 15]); p = setWage(p, '2026-04', 14); assert.deepEqual(['2026-03', '2026-04', '2026-05'].map(m => wageIn(p, m)), [13, 14, 15]);
  p = setWage(p, '2026-05', 14); assert.ok(!('2026-05' in p.m)); assert.equal(wageIn(p, '2026-05'), 14); const old = cleanPay({ w: 12 }); assert.equal(wageIn(old, '2026-03'), 12); assert.deepEqual(['2026-03', '2026-04'].map(m => wageIn(setWage(old, '2026-04', 13), m)), [12, 13]);
});
test('Codes wie in Upcurve', () => {
  for (let i = 0; i < 50; i++) assert.ok(isCode(newCode())); assert.equal(showCode('K7MQ4XPA'), 'K7MQ 4XPA');
  for (const t of ['K7MQ4XPA', 'k7mq 4xpa', 'K7MQ-4XPA', 'Mein Code für den gemeinsamen Kalender im Planer: K7MQ 4XPA']) assert.equal(readCode(t), 'K7MQ4XPA', t); assert.equal(readCode('K7MQ4XP'), ''); assert.equal(readCode('O7MQ4XP1'), '');
  const w = codeWrite('u1', 'K7MQ4XPA'); assert.match(w.update.name, /\/codes\/K7MQ4XPA$/); assert.equal(w.currentDocument.exists, false); assert.deepEqual(Object.keys(w.update.fields), ['u']); assert.throws(() => codeWrite('u1', '../users'));
});
test('Schulden: offen je Richtung, Cent genau', () => {
  const l = [{ who: 'A', amt: .1, dir: 'in' }, { who: 'B', amt: .2, dir: 'in' }, { who: 'C', amt: 5, dir: 'out' }, { who: 'D', amt: 9, dir: 'in', paid: true }].map((x, i) => cleanDebt('sc:' + i, x));
  assert.equal(owed(l, 'in'), .3); assert.equal(owed(l, 'out'), 5); assert.equal(cleanDebt('x', { who: 'A', amt: 'viel' }), null); assert.equal(cleanDebt('x', { who: ' ', amt: 1 }), null);
});
test('Geburtstage: Alter, 29. Februar, Erinnerung', () => {
  const b = cleanBday('bd:1', { name: 'Alex', d: '02-29', y: 2008 }); assert.ok(isBday(b, '2027-02-28')); assert.ok(!isBday(b, '2028-02-28')); assert.ok(isBday(b, '2028-02-29')); assert.equal(ageOn(b, '2027-02-28'), 19); assert.equal(nextBday(b, '2026-03-04'), '2027-02-28');
  assert.equal(cleanBday('x', { name: 'A', d: '02-31' }), null); assert.equal(cleanBday('x', { name: 'A', d: '03-05' }).y, 0);
  const r = reminders([], [], NOW, [], { bday: d => (d === '2026-03-06' ? ['Alex wird 18'] : []) }); assert.deepEqual(r.map(x => [x.at.getDate(), x.at.getHours()]), [[5, 17], [6, 9]]);
});
test('Teilen: nur Freigegebenes, ohne Notiz, hin und zurück', () => {
  const E = [ev({ share: true, note: 'geheim', place: 'Kino', start: '20:00', end: '22:00' }), ev({ id: 'b', title: 'Privat' }), ev({ id: 'c', share: true, day: '2025-01-01' }), ev({ id: 'd', share: true, day: '2025-01-01', rep: { f: 'daily' } })], s = pack(E, '2026-03-04');
  assert.doesNotMatch(s, /geheim|Privat|arbeit/); const u = unpack(s); assert.deepEqual(u.map(x => x.id).sort(), ['a', 'd']); assert.equal(u.find(x => x.id === 'a').place, 'Kino');
  assert.deepEqual(unpack('kaputt'), []); assert.deepEqual(unpack('{"a":1}'), []); assert.deepEqual(unpack('[null,{"id":"x"}]'), []);
  const c = 'AbCdEfGhIjKlMnOpQrStUvWxYz12'; assert.equal(readCode('Mein Code für den Planer: ' + c + '\nLG'), c); assert.equal(readCode('hallo'), ''); assert.equal(readCode('../users/x'), '');
});
test('Teilen: schreibt nur das eigene Dokument', async () => {
  assert.throws(() => shareWrite('a/b', { p: '', n: '', e: '' })); const log = [], c = new Cloud({ uid: 'u1', idToken: 't', exp: Date.now() + 1e6 }, () => {}, async (u, o) => { log.push([u, o]); return { ok: true, status: 200, json: async () => ({}) }; });
  await c.writeShare({ p: 'u2', n: 'A', e: '[]' }); const w = JSON.parse(log[0][1].body).writes; assert.equal(w.length, 1); assert.match(w[0].update.name, /\/planer_share\/u1$/);
  const d = new Cloud({ uid: 'u1', idToken: 't', exp: Date.now() + 1e6 }, () => {}, async () => ({ ok: false, status: 403, json: async () => ({}) })); await assert.rejects(d.readShare('u2'), e => e.status === 403);
});
test('Geteilte Termine belegen keine eigene Zeit', () => {
  const a = { s: 600, e: 720, area: 'sonst' }, b = { s: 600, e: 720, area: 'freundin', pt: 'A' }; assert.equal(clashes([a, b]).size, 0); assert.deepEqual(gaps([b], 420, 1320), [{ s: 420, e: 1320 }]); assert.deepEqual(areaMinutes([a, b]), { sonst: 120 });
});
test('Unteraufgaben, Pause und Freigabe überstehen das Aufräumen', () => {
  assert.deepEqual(cleanTask({ id: 'a', title: 'T', subs: [{ t: ' x ', d: 1 }, { t: '' }, null] }, []).subs, [{ t: 'x', d: true }]); assert.ok(!('subs' in cleanTask({ id: 'a', title: 'T' }, [])));
  assert.equal(ev({ start: '08:00', end: '09:00', brk: 15 }).brk, 15); assert.ok(!('share' in ev({ share: 'ja' }))); assert.ok(!('brk' in ev({ brk: 15 })));
});
test('Wetter: nur Ort geht hinaus, Regenbeginn', async () => {
  const urls = [], f = r => async u => { urls.push(u); return { ok: true, json: async () => r }; };
  assert.deepEqual(await places('Köln', f({ results: [{ name: 'Köln', admin1: 'NRW', country: 'Deutschland', latitude: 50.93331, longitude: 6.95 }] })), [{ n: 'Köln', sub: 'NRW, Deutschland', lat: 50.93, lon: 6.95 }]); assert.deepEqual(await places('x', f({})), []);
  const time = Array.from({ length: 24 }, (_, i) => '2026-03-04T' + String(i).padStart(2, '0') + ':00'), w = await forecast({ lat: 50.93, lon: 6.95, n: 'Köln' }, f({ daily: { time: ['2026-03-04'], weather_code: [61], temperature_2m_max: [14.6], temperature_2m_min: [7.2] }, hourly: { time, precipitation_probability: time.map((_, i) => (i >= 16 ? 70 : 5)) } }));
  assert.equal(wxText(w['2026-03-04'], 12), '7 bis 15 Grad, Regen, ab 16 Uhr Regen wahrscheinlich'); assert.equal(wxText(w['2026-03-04'], 17), '7 bis 15 Grad, Regen, Regen wahrscheinlich'); assert.equal(sky(0)[2], 'sonnig');
  assert.doesNotMatch(urls[2], /Köln|K%C3/); await assert.rejects(forecast({ lat: 1, lon: 1 }, async () => ({ ok: false })), /antwortet nicht/);
});
const q = t => { const p = parseQuick(t, NOW); return [p.title, p.day, p.start, p.end].join('|'); };
test('Gesprochene Zeiten', () => {
  assert.equal(q('übermorgen um acht Zahnarzt'), 'Zahnarzt|2026-03-06|08:00|09:00'); assert.equal(q('Samstag Abend um acht essen gehen'), 'Essen gehen|2026-03-07|20:00|21:00'); assert.equal(q('viertel vor acht Bus'), 'Bus|2026-03-05|07:45|08:45');
  assert.equal(q('morgen halb sieben Kino'), 'Kino|2026-03-05|06:30|07:30'); assert.equal(q('morgen um acht Uhr Arzt'), 'Arzt|2026-03-05|08:00|09:00'); assert.equal(q('Freitag 18 Uhr 30 Training'), 'Training|2026-03-06|18:30|19:30'); assert.equal(q('heute Abend 8-10 Volleyball'), 'Volleyball|2026-03-04|20:00|22:00'); assert.equal(q('18 Uhr Uhr kaufen'), 'Uhr kaufen|2026-03-04|18:00|19:00');
  assert.equal(parseQuick('zwei Hefte kaufen', NOW).start, '');
});
test('Nachricht wird Terminvorschlag', () => {
  const a = parseMessage('Hey, wollen wir Samstag um 18 Uhr ins Kino?', NOW); assert.deepEqual([a.title, a.day, a.start, a.found], ['Ins Kino', '2026-03-07', '18:00', true]); assert.match(a.note, /^Hey/);
  const b = parseMessage('[02.03.26, 18:22] Max: Moin!\nTreffen wir uns morgen um 15 Uhr am See?', NOW); assert.deepEqual([b.title, b.day], ['Treffen am See', '2026-03-03']); assert.equal(parseMessage('wie gehts', NOW).found, false); assert.equal(parseMessage('???', NOW).title, 'Termin');
});
