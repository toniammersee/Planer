/* Klickt die App in einem echten Browser durch. Uhrzeit und Konto sind nachgestellt, Daten erfunden. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const www = path.join(__dirname, '..', 'www'), shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(www, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : q.url.split(/[?#]/)[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain' }); r.end(d); }); });
const NOW = new Date(2026, 2, 4, 12, 10); // Mittwoch
const ms = (d, h, m = 0) => +new Date(2026, 2, d, h, m);
const S = v => ({ stringValue: v }), chunk = o => ({ fields: { r: { mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { mapValue: { fields: { v: S(JSON.stringify(v)) } } }])) } }, rev: S('x') } });

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(4000); const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.clock.install({ time: NOW });
  /* Nachgestelltes Konto */
  const own = {}, writes = []; let online = true;
  const DB = { head: { fields: { chunks: { mapValue: { fields: { core: S('1'), templates: S('1'), events: S('1'), 'workouts_2026-03': S('1'), meals_x: S('1') } } } } },
    c_core: chunk({ plan: { 1: 'a', 3: 'b', 5: 'a' }, settings: { hamName: 'Flitzi', hamFur: 'grau', cos: { ham: 'cap' } } }), c_templates: chunk({ ia: { id: 'a', name: 'Push' }, ib: { id: 'b', name: 'Pull' } }),
    c_events: chunk({ i1: { id: '1', title: 'Altes Training', cat: 'volley', day: '2026-03-03', time: '19:00', end: '21:00', rep: 'weekly' } }), 'c_workouts_2026-03': chunk({ i9: { id: '9', day: '2026-03-02', start: ms(2, 14), end: ms(2, 15, 30), name: 'Push' } }) };
  await ctx.route(/googleapis\.com/, async r => {
    if (!online) return r.abort(); const u = decodeURIComponent(r.request().url()), J = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (u.includes('signInWithPassword')) return r.request().postDataJSON().password === 'richtig' ? J({ localId: 'uid1', email: 'test@example.com', idToken: 't', refreshToken: 'r', expiresIn: '3600' }) : J({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400);
    if (u.endsWith(':commit')) { r.request().postDataJSON().writes.forEach(w => { const n = w.update.name.split('/').pop(); writes.push(w.update.name); own[n] = own[n] || { fields: { r: { mapValue: { fields: {} } } } }; Object.assign(own[n].fields.r.mapValue.fields, w.update.fields.r.mapValue.fields); }); return J({}); }
    assert.equal(r.request().method(), 'GET'); const id = u.split('/').pop();
    if (u.includes('/pub/')) return J({ fields: { lv: { integerValue: '12' }, st: { integerValue: '5' }, ts: { integerValue: String(+NOW) } } });
    const d = own[id] || DB[id]; return d ? J(d) : J({ error: { message: 'NOT_FOUND' } }, 404);
  });
  const shot = n => p.screenshot({ path: path.join(shots, n + '.png') }), T = s => p.locator(s).innerText(), act = a => p.locator((a === 'close' ? '.sheet ' : '') + '[data-act="' + a + '"]').first().click(), tab = t => p.click('nav a[href="#' + t + '"]');
  const quick = async t => { await p.click('#fab'); await p.fill('#q', t); }, add = async t => { await quick(t); await act('q-save'); };
  let n = 0; const ok = m => { n++; console.log('✓ ' + m); };

  await p.goto(url); await p.waitForSelector('.hamc'); await shot('01-leer');
  assert.equal(await p.locator('nav a').nth(2).innerText(), 'Heute'); assert.match(await T('main'), /Mittwoch, 4\. März/); ok('Start auf Heute, Heute in der Mitte');

  await quick('Volleyball Mi 19–21 jede Woche'); assert.match(await T('#qprev'), /Volleyball/); assert.match(await T('#qprev'), /jede Woche Mi/); await shot('02-schnell'); await act('q-save');
  await add('Schule Mo-Fr 8-13'); await add('Mathe Klausur 10.3.'); await add('Aufgabe Vokabeln bis heute'); await add('Zimmer aufräumen wichtig'); await add('Essen mit Oma So 12-14'); await add('Arbeit Do 14-18'); await add('Kino mit Freunden Sa 20-23');
  await tab('today'); assert.match(await T('main'), /frei ab 13:00 bis 19:00|frei bis 19:00/); assert.match(await T('main'), /in 6 Tagen/); assert.match(await T('.hamb'), /Volleyball/); ok('Schnelleingabe, Lücken, Countdown, Hamster');
  await p.waitForTimeout(200); await p.locator('#toast').evaluate(e => { e.hidden = true; }); await shot('03-heute');

  await p.click('.tk-c'); assert.match(await T('main'), /1 von 1/); assert.match(await T('.hamb'), /Erledigt/); await p.click('#toast button'); assert.match(await T('main'), /0 von 1/); ok('Aufgabe abhaken und rückgängig');

  await add('<img src=x onerror=alert(1)> "Test" Do 9-10'); await tab('cal'); await p.click('[data-day="2026-03-05"].' + 'x, .wk-h [data-day="2026-03-05"]'); assert.match(await T('main'), /<img src=x/); assert.equal(await p.locator('main img').count(), 0); ok('Sonderzeichen im Titel sind harmlos');
  assert.ok(await p.locator('.bl.clash').count() >= 2); ok('Überschneidung markiert');
  const box = async s => { const r = await p.locator(s).first().boundingBox(); return r.x + r.width / 2; };
  for (const i of [0, 3, 6]) assert.ok(Math.abs(await box('.wk-h button:nth-of-type(' + (i + 1) + ')') - await box('.wk-d >> nth=' + i)) < 3, 'Spalte ' + i); ok('Wochenspalten stehen unter dem richtigen Tag'); await shot('04-woche');

  // Serie: nur diesen ändern
  await p.locator('.ag', { hasText: 'Schule' }).first().click(); await p.fill('[data-d=end]', '11:00'); await act('ev-save'); await shot('05-serie'); await p.click('[data-act=scope][data-v=one]');
  assert.match(await T('main'), /08:00\s*11:00/); await p.click('.wk-h [data-day="2026-03-06"]'); assert.match(await T('main'), /08:00\s*13:00/); ok('Nur einen Termin der Serie ändern');
  await p.locator('.ag', { hasText: 'Schule' }).first().click(); await p.fill('[data-d=pFrom]', '2026-03-09'); await p.fill('[data-d=pTo]', '2026-03-13'); await act('pause-add'); await shot('06-termin'); await act('close');
  await p.waitForTimeout(50); await p.click('[data-act=cal-nav][data-n="1"]'); assert.doesNotMatch(await T('main .agenda'), /Schule/); await p.click('[data-act=cal-nav][data-n="1"]'); assert.match(await T('main .agenda'), /Schule/); ok('Pause setzt die Serie aus');
  await p.locator('.ag', { hasText: 'Schule' }).first().click(); await act('ev-del'); await p.click('[data-act=scope][data-v=from]'); assert.doesNotMatch(await T('main .agenda'), /Schule/); await p.click('#toast button'); assert.match(await T('main .agenda'), /Schule/); ok('Ab hier löschen und rückgängig');
  await act('go-today'); await p.click('[data-act=cal][data-v=month]'); await shot('07-monat'); await p.click('.chip[data-id=schule]'); assert.doesNotMatch(await T('main .agenda'), /Schule/); await p.click('.chip[data-id=schule]'); ok('Monat und Filter');

  // Zurück-Taste schließt nur das Sheet
  await p.click('#fab'); await p.goBack(); assert.equal(await p.locator('.sheet').count(), 0); assert.match(await T('main'), /Kalender/); ok('Zurück schließt das Fenster');
  await p.click('#fab'); await act('q-save'); assert.match(await T('.sheet'), /Tippe ein/); await p.fill('#q', 'Lauf Fr 7-8'); await act('q-more'); await p.fill('[data-d=end]', '07:00'); await act('ev-save'); assert.match(await T('.sheet'), /gleich/); await act('close'); await p.waitForTimeout(50); ok('Fehlermeldungen in Formularen');

  await tab('tasks'); assert.match(await T('main'), /Ohne Datum/); await shot('08-aufgaben');
  await tab('stats'); await shot('09-bilanz'); assert.match(await T('main'), /Std\. verplant/);
  await tab('profile'); await act('areas'); await p.click('[data-act=area][data-id=familie]'); await p.fill('[data-d=goal]', '5'); await act('area-save'); await act('close'); await p.waitForTimeout(50); await tab('stats'); assert.match(await T('main'), /Familie kommt zu kurz: 2 von 5/); ok('Wochenziel in der Bilanz');

  // Konto
  await tab('profile'); await act('account'); await p.fill('[data-d=email]', 'test@example.com'); await p.fill('[data-d=pw]', 'falsch'); await p.click('#login [type=submit]'); await p.waitForSelector('.err'); assert.match(await T('.err'), /stimmt nicht/);
  await p.fill('[data-d=pw]', 'richtig'); await p.click('#login [type=submit]'); await p.waitForSelector('[data-act=sync-pick]'); await shot('10-konto'); await p.click('[data-v=merge]'); await p.waitForSelector('.sync.ok');
  assert.ok(writes.length && writes.every(w => /\/users\/uid1\/gt\/c_planer_(core|events|tasks)$/.test(w))); ok('Anmelden und zusammenführen, nur eigene Dokumente geschrieben');
  assert.match(await T('main'), /Flitzi/); await shot('11-profil'); await act('old'); assert.match(await T('.sheet'), /Altes Training/); await act('old-save'); ok('Hamster aus Upcurve, alte Einträge übernommen');
  await p.waitForTimeout(50); await tab('today'); assert.match(await T('main'), /Pull/); await p.locator('.ag', { hasText: 'Pull' }).click(); await p.fill('[data-d=s]', '14:00'); await p.fill('[data-d=e]', '15:30'); await act('gym-save'); assert.match(await T('main'), /14:00\s*15:30/); await p.locator('#toast').evaluate(e => { e.hidden = true; }); await shot('12-heute-konto'); ok('Geplantes Training mit Uhrzeit');
  await tab('cal'); await p.click('[data-act=cal][data-v=week]'); await p.click('.wk-h [data-day="2026-03-02"]'); assert.match(await T('main .agenda'), /erledigt/); await shot('13-woche-konto'); ok('Erledigtes Training aus Upcurve');

  online = false; await add('Offline Termin heute 22-23'); await p.clock.runFor(4000); await p.waitForSelector('.sync.off'); await p.reload(); await p.waitForSelector('.hamc'); assert.match(await T('main'), /Offline Termin/); online = true; await p.clock.runFor(61000); await p.waitForSelector('.sync.ok'); assert.ok(JSON.stringify(own.c_planer_events).includes('Offline Termin')); ok('Offline eintragen, später nachgeholt');

  // Zweites Gerät
  const c2 = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' }); await c2.route(/googleapis\.com/, r => r.fallback()); const auth = await p.evaluate(() => localStorage.getItem('planer.auth')); const own2 = JSON.stringify(own);
  await c2.route(/googleapis\.com/, r => { const id = decodeURIComponent(r.request().url()).split('/').pop(), d = JSON.parse(own2)[id] || DB[id]; return r.fulfill({ status: d ? 200 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(d || {}) }); });
  const p2 = await c2.newPage(); await p2.clock.install({ time: NOW }); await p2.addInitScript(a => localStorage.setItem('planer.auth', a), auth); await p2.goto(url); await p2.waitForSelector('.sync.ok'); assert.match(await p2.locator('main').innerText(), /Offline Termin/); await c2.close(); ok('Zweites Gerät bekommt die Termine');

  await tab('profile'); await act('look'); await p.click('[data-k=look][data-v=light]'); await act('close'); await p.waitForTimeout(50); await tab('today'); await shot('14-hell');
  const dl = p.waitForEvent('download'); await tab('profile'); await act('export'); const f = await (await dl).path(); assert.ok(JSON.parse(fs.readFileSync(f)).events.length > 5); await p.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await p.waitForFunction(() => /keine Backup/.test(document.querySelector('#toast').textContent)); ok('Backup');

  for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 700 }); for (const t of ['cal', 'tasks', 'today', 'stats', 'profile']) { await tab(t); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t + ' läuft bei ' + w + ' über'); } } ok('Kein seitliches Überlaufen ab 320 px');
  // Tagesziele und Noten
  await p.setViewportSize({ width: 390, height: 844 }); await tab('profile'); await act('look'); await p.click('[data-k=look][data-v=dark]'); await act('close'); await p.waitForTimeout(50);
  await tab('today'); await p.locator('.gap[data-act=goals]').click(); await p.fill('[data-d=g0]', '20 Minuten <i>lesen</i>'); await p.fill('[data-d=g1]', 'Dehnen'); await act('goals-save'); assert.match(await T('main'), /0 von 2/); await p.locator('[data-act=goal]').nth(0).click(); assert.match(await T('.hamb'), /Weiter so/); await p.locator('[data-act=goal]').nth(1).click(); assert.match(await T('.hamb'), /Alle Tagesziele/); assert.match(await T('main'), /2 von 2/); await p.locator('#toast').evaluate(e => { e.hidden = true; }); await shot('19-ziele'); ok('Tagesziele setzen und schaffen');
  const grade = async (sub, v, kind, title) => { await act('grade'); await p.fill('[data-d=sub]', sub); await p.fill('[data-d=v]', v); await p.selectOption('[data-d=kind]', kind); await p.fill('[data-d=title]', title); await act('grade-save'); };
  await tab('stats'); await p.click('[data-act=stat][data-v=grades]'); await grade('Mathe', '16', 's', ''); assert.match(await T('.err'), /zwischen 0 und 15/); await p.fill('[data-d=v]', '8'); await act('grade-save'); await p.waitForTimeout(50); await grade('Mathe', '12', 'm', 'Mitarbeit'); await p.waitForTimeout(50); await grade('Deutsch', '11', 's', '1. Klausur'); assert.match(await T('main'), /10,5/); await p.locator('#toast').evaluate(e => { e.hidden = true; }); await shot('20-noten');
  await p.waitForTimeout(50); await p.click('[data-act=sub][data-n=Mathe]'); await p.locator('[data-d=target]').pressSequentially('11'); assert.match(await T('#need'), /mindestens 12/); await shot('21-fach'); await p.fill('[data-d=ws]', '75'); await act('ws-save'); assert.match(await T('.sheet .big'), /^9$/); await act('close'); await p.waitForTimeout(50);
  await act('gset'); await p.selectOption('[data-d=sys]', 'own'); await p.fill('[data-d=min]', '5'); await p.fill('[data-d=max]', '1'); await act('gset-save'); assert.match(await T('.err'), /größte Wert/); await p.selectOption('[data-d=sys]', 'n6'); await act('gset-save'); await p.waitForTimeout(50); await act('grade'); assert.match(await T('.sheet'), /Note \(1 bis 6\)/); await act('close'); await p.waitForTimeout(50); ok('Noten, Wunschschnitt, eigene Gewichtung und Skala');
  for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 700 }); for (const t of ['stats', 'today']) { await tab(t); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t + ' läuft über'); } }
  // Untis, Android-Teile nachgestellt
  const c4 = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'de-DE', timezoneId: 'Europe/Berlin', reducedMotion: 'reduce' }); c4.setDefaultTimeout(4000);
  const p4 = await c4.newPage(); p4.on('pageerror', e => errs.push(e.message)); await p4.clock.install({ time: new Date(2026, 2, 4, 7, 10) });
  await p4.addInitScript(() => {
    const P = (id, day, a, b, is, s, r, o = r, text = {}) => ({ id, startDateTime: day + 'T' + a + 'Z', endDateTime: day + 'T' + b + 'Z', is, text, elements: [{ type: 'SUBJECT', id: s, orgId: s }, { type: 'ROOM', id: r, orgId: o }] }), D = '2026-03-04';
    const per = [P(1, D, '08:00', '08:45', ['CANCELLED'], 1, 1), P(2, D, '08:45', '09:30', ['CANCELLED'], 1, 1), P(3, D, '09:50', '10:35', ['IRREGULAR'], 2, 2, 1, { substitution: '<b>Buch</b> mitbringen' }), P(4, D, '10:35', '11:20', ['REGULAR'], 3, 1), P(5, '2026-03-05', '08:00', '09:30', ['REGULAR'], 2, 1), P(6, '2026-03-06', '08:00', '09:30', ['EXAM'], 1, 1)];
    const N = window.__n = { mode: 'ok', plan: [], calls: 0 }, md = { timeStamp: 1, subjects: [{ id: 1, name: 'M', longName: 'Mathematik' }, { id: 2, name: 'D', longName: 'Deutsch' }, { id: 3, name: 'E', longName: 'Englisch' }], rooms: [{ id: 1, name: 'R101' }, { id: 2, name: 'R202' }], teachers: [], holidays: [{ id: 1, longName: 'Projektferien', startDate: '2026-03-23', endDate: '2026-03-29' }] };
    window.Capacitor = { isNativePlatform: () => true, Plugins: {
      LocalNotifications: { checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }), schedule: async o => { N.plan = o.notifications; } },
      PlanerNative: { scanQr: async () => { if (N.mode === 'cancel') throw { code: 'CANCEL' }; return { text: N.mode === 'fremd' ? 'https://example.com' : 'untis://setschool?url=demo.webuntis.com&school=demo&user=test&key=GEZDGNBVGY3TQOJQ&schoolNumber=1' }; }, seal: async o => ({ data: 'zu:' + btoa(o.text) }), untisWatch: async o => { N.watch = o.config; }, unseal: async o => ({ text: atob(o.data.slice(3)) }) },
      CapacitorHttp: { request: async r => { N.calls++; if (N.mode === 'offline') throw new Error('net'); if (N.mode === 'falsch') return { status: 200, data: { error: { code: -8504, message: 'bad credentials' } } }; const q = r.data.params[0]; if (r.data.method === 'getStudentAbsences2017') return { status: 200, data: { result: { absences: [{ startDateTime: '2026-02-10T08:00Z', endDateTime: '2026-02-10T09:30Z', excused: false }, { startDateTime: '2026-01-12T08:00Z', endDateTime: '2026-01-12T13:00Z', excused: true }] } } }; return { status: 200, data: r.data.method === 'getUserData2017' ? { result: { masterData: md, userData: { elemId: 1, elemType: 'STUDENT', displayName: 'Test Person' } } } : { result: { masterData: {}, timetable: { periods: per.filter(x => x.startDateTime.slice(0, 10) >= q.startDate && x.startDateTime.slice(0, 10) <= q.endDate) } } } }; } } } };
  });
  const T4 = s => p4.locator(s).innerText(), act4 = a => p4.locator((a === 'close' ? '.sheet ' : '') + '[data-act="' + a + '"]').first().click(), mode = m => p4.evaluate(x => { window.__n.mode = x; }, m), shot4 = n => p4.screenshot({ path: path.join(shots, n + '.png') });
  await p4.goto(url); await p4.waitForSelector('.hamc'); await p4.click('#fab'); await p4.fill('#q', 'Schule Mo-Fr 8-13'); await act4('q-save'); assert.match(await T4('main'), /13:00/); await p4.locator('#toast').evaluate(e => { e.hidden = true; });
  await p4.click('nav a[href="#profile"]'); await act4('untis'); await shot4('15-untis'); await mode('fremd'); await act4('untis-scan'); await p4.waitForSelector('.err'); assert.match(await T4('.err'), /kein QR-Code aus Untis/);
  await mode('falsch'); await act4('untis-scan'); await p4.waitForFunction(() => /lehnt den Zugang ab/.test(document.querySelector('.sheet').textContent)); await mode('ok'); await act4('untis-scan'); await p4.waitForFunction(() => !document.querySelector('.sheet')); assert.match(await T4('main'), /Verbunden/);
  assert.ok(!(await p4.evaluate(() => JSON.stringify(localStorage))).includes('GEZDGNBVGY3TQOJQ')); ok('Untis: fremder Code, falscher Zugang, verbinden, Schlüssel nicht im Klartext');
  await p4.click('nav a[href="#today"]'); await p4.locator('#toast').evaluate(e => { e.hidden = true; }); const m4 = await T4('main'); assert.match(m4, /Entfall/); assert.match(m4, /Schule erst um 09:50/); assert.match(m4, /Englisch/); assert.doesNotMatch(m4, /08:00\s*13:00/); assert.match(m4, /2 Einträge/); await shot4('16-untis-heute');
  await p4.locator('.ag', { hasText: 'Deutsch' }).click(); assert.match(await T4('.sheet'), /sonst R101/); assert.match(await T4('.sheet'), /<b>Buch<\/b> mitbringen/); await shot4('17-untis-stunde'); await p4.fill('[data-d=note]', 'Gedichtanalyse begonnen'); await p4.fill('[data-d=hw]', 'Buch S. 42'); assert.equal(await p4.inputValue('[data-d=due]'), '2026-03-05'); await act4('lesson-save'); assert.match(await T4('main'), /Notiz/); await p4.waitForTimeout(50); await p4.click('nav a[href="#tasks"]'); assert.match(await T4('main'), /Deutsch: Buch S. 42/); assert.match(await T4('main'), /morgen/);
  await p4.click('nav a[href="#cal"]'); await p4.click('.wk-h [data-day="2026-03-05"]'); await p4.locator('.ag', { hasText: 'Deutsch' }).click(); assert.match(await T4('.sheet'), /Frühere Notizen[\s\S]*Gedichtanalyse/); await act4('close'); await p4.waitForTimeout(50); await act4('go-today'); await p4.click('nav a[href="#today"]'); assert.match(await T4('main'), /Noch 13 Schultage bis Projektferien/); ok('Stundennotiz, Hausaufgabe zur nächsten Stunde, Ferien-Countdown');
  await p4.click('nav a[href="#profile"]'); assert.match(await T4('main'), /1 noch offen/); await act4('absent'); await shot4('22-fehlzeiten'); await act4('close'); await p4.waitForTimeout(50); const cf = JSON.parse(await p4.evaluate(() => window.__n.watch)); assert.deepEqual([cf.id, cf.type, cf.seen, cf.subs['1']], [1, 'STUDENT', ['1', '2'], 'Mathematik']); assert.ok(cf.key.startsWith('zu:'));
  await act4('untis'); await p4.locator('[data-watch]').uncheck(); assert.equal(await p4.evaluate(() => window.__n.watch), ''); await p4.locator('[data-watch]').check(); await p4.waitForFunction(() => window.__n.watch); await act4('close'); await p4.waitForTimeout(50); ok('Fehlzeiten, Entfall-Nachricht an und aus'); ok('Untis: Heute mit Entfall, Hamster und Raumwechsel');
  await p4.click('nav a[href="#cal"]'); assert.equal(await p4.locator('.bl.off').count(), 1); assert.equal(await p4.locator('.bl').count(), 5); await shot4('18-untis-woche'); await p4.click('[data-act=cal-nav][data-n="1"]'); assert.match(await T4('main .agenda'), /13:00/); ok('Untis: Woche aus dem Stundenplan, leere Woche behält die Serie');
  await p4.clock.runFor(2000); await p4.waitForFunction(() => window.__n.plan.length); const pl = await p4.evaluate(() => window.__n.plan.map(x => [x.title, new Date(x.schedule.at).toString().slice(4, 21)])); assert.deepEqual(pl[0], ['Schule: Deutsch', 'Mar 04 2026 09:20']); ok('Untis: Erinnerung vor der ersten echten Stunde');
  await mode('offline'); await p4.clock.runFor(660000); await p4.click('nav a[href="#today"]'); assert.match(await T4('main'), /Englisch/); await mode('falsch'); await p4.clock.runFor(660000); const n0 = await p4.evaluate(() => window.__n.calls); await p4.clock.runFor(1300000); assert.equal(await p4.evaluate(() => window.__n.calls), n0); await p4.click('nav a[href="#profile"]'); assert.match(await T4('main'), /lehnt den Zugang ab/); ok('Untis: ohne Netz alter Stand, nach Ablehnung keine weiteren Versuche');
  await act4('untis'); await act4('untis-off'); assert.equal(await p4.evaluate(() => window.__n.watch), ''); await p4.waitForTimeout(50); await p4.click('nav a[href="#today"]'); assert.match(await T4('main'), /13:00/); assert.doesNotMatch(await T4('main'), /Englisch/); await c4.close(); ok('Untis trennen bringt die eigene Serie zurück');
  // Web-App startet ohne Netz und lässt fremde Caches (Upcurve) in Ruhe
  const c3 = await b.newContext(), p3 = await c3.newPage(); await p3.goto(url); await p3.evaluate(async () => { await caches.open('gt-v1'); await caches.open('planer-alt'); await navigator.serviceWorker.ready; }); await p3.waitForFunction(() => !!navigator.serviceWorker.controller); await c3.setOffline(true); await p3.reload(); await p3.waitForSelector('.hamc');
  assert.ok((await p3.evaluate(() => caches.keys())).includes('gt-v1')); await c3.close(); ok('Web-App startet ohne Internet');
  const real = errs.filter(e => !/Failed to load resource/.test(e)); assert.deepEqual(real, []); ok('Keine Fehler in der Konsole');
  console.log(n + ' Abläufe geprüft'); await b.close(); srv.close();
})().catch(e => { console.error('✗', e.message.slice(0, 1500), e.stack.split('\n').filter(l => /e2e/.test(l))[0]); process.exit(1); });
