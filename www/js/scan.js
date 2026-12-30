/* Kassenzettel und Klausurplan: scannen, prüfen, ansehen */
import { store, ui, today, esc, ic, spends, debts, allSubs } from './ctx.js';
import { wrap, inp, sel, errLine } from './form.js';
import { uid, cleanEvent } from './events.js';
import { AREA_IDS } from './areas.js';
import { euro, cleanDebt } from './money.js';
import { CATS, cleanSpend, guessCat } from './spend.js';
import { cleanReceipt, isReceipt, parseReceipt } from './receipt.js';
import { parseExams } from './examplan.js';
import { parseShot } from './bank.js';
import { sharedShot } from './cash.js';
import { diffDays, isDay, isTime, longDay, relDay, toMin, toTime } from './dates.js';

const dec = s => (String(s).trim() ? +String(s).replace(',', '.') : NaN), com = v => v.toFixed(2).replace('.', ','), $ = s => document.querySelector(s), PN = () => window.Capacitor.Plugins.PlanerNative, cents = v => Math.round(v * 100);

/* ---------- Fotos: nur auf diesem Gerät, nicht im Konto ---------- */
const db = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open('planer', 1); o.onupgradeneeded = () => o.result.createObjectStore('pics'); o.onerror = () => no(o.error); o.onsuccess = () => { const d = o.result, t = d.transaction('pics', mode), r = f(t.objectStore('pics')); t.oncomplete = () => { d.close(); ok(r && r.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }; });
/* Fotos löschen, zu denen es keinen Kassenzettel mehr gibt */
export async function cleanPics() { if (store.bad) return; try { const have = new Set(spends().concat(debts()).map(x => x.kz && x.kz.p).filter(Boolean)), l = await db('readonly', s => s.getAllKeys()), old = l.filter(x => !have.has(x)); if (old.length) await db('readwrite', s => { old.forEach(x => s.delete(x)); }); } catch (e) { /* ohne Fotospeicher */ } }
/* Bild verkleinern und gerade drehen; Handyfotos liegen oft auf der Seite */
async function jpeg(file, max, q) { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), f = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * f)); c.height = Math.max(1, Math.round(b.height * f)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return c.toDataURL('image/jpeg', q); }
const files = () => new Promise(ok => { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true; f.onchange = () => ok([...f.files].slice(0, 3)); f.click(); });
const ERR = { LOAD: 'Google lädt die Texterkennung gerade noch herunter. Versuch es in ein paar Minuten mit Internet noch einmal.', IMG: 'Das Bild lässt sich nicht öffnen.', NONE: 'Der Scanner lässt sich gerade nicht öffnen. Versuch es gleich noch einmal oder nimm „Bild auswählen“.' };
/* Mehrere Seiten untereinander legen */
const join = P => P.flatMap((p, i) => (p.lines || []).map(l => ({ ...l, y: l.y + i * 1e5 })));
/* cam = Google-Scanner, sonst Bilder auswählen. Danach done({lines, pics}) */
async function grab(k, cam, done) {
  const s = ui.sheet; if (!s || s.busy) return; const fs = cam ? [] : await files(); if (ui.sheet !== s || (!cam && !fs.length)) return;
  s.busy = true; s.err = ''; k.paint(); let r = null, m = '';
  try {
    if (cam) { const P = (await PN().scanDoc()).pages; r = { lines: join(P), pics: P.filter(p => p.data).map(p => 'data:image/jpeg;base64,' + p.data) }; } else { const P = [], pics = []; for (const f of fs) { pics.push(await jpeg(f, 1600, .7)); if (s.native) P.push(await PN().ocr({ data: (await jpeg(f, 2600, .9)).split(',')[1] })); } r = { lines: join(P), pics }; }
  } catch (e) { m = e.code === 'CANCEL' ? '' : ERR[e.code] || (cam ? 'Das Scannen hat nicht geklappt.' : ERR.IMG); }
  s.busy = false; if (ui.sheet !== s) return; if (!r) { s.err = m; return k.paint(); } k.paint(); done(r);
}
const pickBtns = (s, act) => (s.busy ? '<p class="muted" role="status">Einen Moment …</p>' : '') + (s.native ? '<button class="btn primary" data-act="' + act + '" data-cam="1"' + (s.busy ? ' disabled' : '') + '>Mit der Kamera scannen</button>' : '') + '<button class="btn' + (s.native ? '' : ' primary') + '" data-act="' + act + '"' + (s.busy ? ' disabled' : '') + '>Bild auswählen</button>';

/* ---------- Kassenzettel ---------- */
const find = (p, id) => (p === 'sc' ? debts() : spends()).find(x => x.id === id), sumOf = l => l.reduce((a, x) => a + (cents(dec(x.a)) || 0), 0) / 100;
/* Gibt es die Ausgabe schon, zum Beispiel aus dem Bank-Import? Dann kommt der Zettel dort dazu. */
const twin = d => { const v = dec(d.sum); return d.to !== 'sc' && isDay(d.day) && v > 0 ? spends().find(x => !x.kz && cents(x.amt) === cents(v) && Math.abs(diffDays(x.day, d.day)) <= 4) : null; };
function kzOut() {
  const s = ui.sheet, d = s.d, v = dec(d.sum), n = s.items.filter(x => x.t.trim() && Number.isFinite(dec(x.a))), a = sumOf(n), t = !s.at && twin(d), L = [];
  if (n.length && v > 0 && cents(a) !== cents(v)) L.push('Die Artikel ergeben zusammen ' + euro(a) + '. Vielleicht wurde etwas falsch gelesen.');
  if (t) L.push('Die Ausgabe „' + t.t + '“ über ' + euro(t.amt) + ' steht schon drin. Der Kassenzettel kommt dort dazu.');
  return L.map(x => '<p class="muted small">' + esc(x) + '</p>').join('');
}
const TO = [['ag', 'Ausgabe'], ['sc', 'Schulden'], ['both', 'Beides']];
function kzOpen(k, r, x, pics) {
  k.open('kz', { shop: r ? r.s : '', day: r ? r.d : today(), sum: r && r.g ? com(r.g) : '', to: x.to || 'ag', cat: '', dir: 'in', who: '', part: '' }, { items: (r ? r.i : []).map(i => ({ t: i[0], a: com(i[1]), o: false })), pics: pics || [], pid: r ? r.p : '', at: x.at || null, hint: x.hint || '' });
}
export const paper = z => '<div class="bon"><b class="bon-s">' + esc(z.s || 'Kassenzettel') + '</b>' + (z.d ? '<small>' + longDay(z.d) + ' ' + z.d.slice(0, 4) + '</small>' : '') + z.i.map(i => '<div class="bon-r"><span>' + esc(i[0]) + '</span><span>' + euro(i[1]) + '</span></div>').join('') + (z.g ? '<div class="bon-r bon-g"><b>Summe</b><b>' + euro(z.g) + '</b></div>' : '') + '</div>';
export const kzBtn = (d, p) => (d.kz ? '<button class="btn" data-act="kzv" data-p="' + p + '" data-id="' + esc(d.id) + '">Kassenzettel ansehen</button>' : '<button class="btn" data-act="kz" data-to="' + p + '" data-id="' + esc(d.id) + '">Kassenzettel scannen</button>');

/* ---------- Klausurplan ---------- */
const kpBtn = s => { const n = s.rows.filter(r => r.on).length; return n ? n === 1 ? '1 Klausur eintragen' : n + ' Klausuren eintragen' : 'Nichts ausgewählt'; };
function kpOpen(k, lines, err = true) {
  const l = parseExams(lines, allSubs(), today()), mine = l.some(x => x.own), old = store.events.filter(e => e.kind === 'exam');
  if (!l.length) { if (err) k.fail('Auf dem Bild habe ich keine Klausuren gefunden. Achte darauf, dass Datum und Fach gut zu lesen sind.'); return false; }
  k.open('kp', {}, { mine, rows: l.map(x => { const dup = old.some(e => e.day === x.day && e.title.toLowerCase().includes(x.sub.toLowerCase().slice(0, 5))); return { ...x, dup, on: !dup && x.day >= today() && (x.own || !mine) }; }).sort((a, b) => b.own - a.own) }); return true;
}

export const SCAN = {
  kz0: s => wrap('Kassenzettel', '<p>' + (s.native ? 'Leg den Zettel glatt auf einen dunklen Tisch. Der Planer liest Laden, Artikel und Summe, du prüfst alles danach.' : 'Im Browser kannst du ein Foto aufheben und die Summe eintippen. Von allein gelesen wird der Zettel nur in der Android-App.') + '</p>' + pickBtns(s, 'kz-get') + errLine(s) + '<button class="btn" data-act="kz-hand">Von Hand eintragen</button>'),
  kz: s => {
    const d = s.d, debt = !s.at && d.to !== 'ag';
    return wrap(s.at ? 'Kassenzettel' : 'Stimmt das so?', (s.hint ? '<p class="muted small">' + esc(s.hint) + '</p>' : '') + (s.at ? '' : '<div class="seg" role="group" aria-label="Wohin damit">' + TO.map(x => '<button data-act="kz-to" data-v="' + x[0] + '" aria-pressed="' + (d.to === x[0]) + '">' + x[1] + '</button>').join('') + '</div>') +
      inp('Laden', 'shop', d, 'text', 'maxlength="60" autocomplete="off"') + '<div class="g2">' + inp('Summe in Euro', 'sum', d, 'text', 'inputmode="decimal" autocomplete="off"') + inp('Datum', 'day', d, 'date') + '</div><div id="kzout">' + kzOut() + '</div>' +
      (debt ? '<div class="g2">' + sel('Richtung', 'dir', d, [['in', 'Ich bekomme Geld'], ['out', 'Ich schulde Geld']], 1) + inp(d.dir === 'out' ? 'Wem?' : 'Von wem?', 'who', d, 'text', 'maxlength="60" autocomplete="off"') + '</div>' + inp('Davon Schulden (leer = alles)', 'part', d, 'text', 'inputmode="decimal" autocomplete="off"') + '<div class="chips wrapd"><button class="chip" data-act="kz-part" data-n="2">Hälfte</button><button class="chip" data-act="kz-part" data-n="3">Ein Drittel</button><button class="chip" data-act="kz-part" data-n="0">Alles</button></div>' + (s.items.length ? '<p class="muted small">Oder hake unten an, was dazugehört.</p>' : '') : '') +
      (!s.at && d.to !== 'sc' ? sel('Kategorie', 'cat', d, [['', 'Automatisch']].concat(CATS)) : '') +
      '<section><div class="sec-h"><h3>Artikel</h3><small>' + (s.items.length || '') + '</small></div>' + (s.items.length ? '<div class="card">' + s.items.map((x, i) => '<div class="kzr">' + (debt ? '<input type="checkbox" data-q="o" data-i="' + i + '"' + (x.o ? ' checked' : '') + ' aria-label="' + esc(x.t) + ' gehört zu den Schulden">' : '') + '<input class="bi grow" data-q="t" data-i="' + i + '" value="' + esc(x.t) + '" maxlength="40" aria-label="Artikel"><input class="bi kza" data-q="a" data-i="' + i + '" value="' + esc(x.a) + '" inputmode="decimal" aria-label="Preis"><button class="ib" data-act="kz-x" data-i="' + i + '" aria-label="' + esc(x.t || 'Artikel') + ' entfernen">' + ic('x') + '</button></div>').join('') + '</div>' : '') + '<button class="gap" data-act="kz-add">+ Artikel</button></section>' +
      (s.pics.length ? '<p class="muted small">Das Foto bleibt nur auf diesem Gerät.</p>' : '') + errLine(s) + '<button class="btn primary stick" data-act="kz-save">Speichern</button>');
  },
  kzv: s => {
    const r = find(s.d.p, s.d.id), z = r && r.kz; if (!z) return wrap('Kassenzettel', '<p>Diesen Kassenzettel gibt es nicht mehr.</p>');
    return wrap('Kassenzettel', paper(z) + (s.pics || []).map(p => '<img class="bon-p" alt="Foto vom Kassenzettel" src="' + p + '">').join('') + (z.p && s.pics && !s.pics.length ? '<p class="muted small">Das Foto liegt auf dem Gerät, mit dem du gescannt hast.</p>' : '') + '<div class="row"><button class="btn danger" data-act="kz-del">Entfernen</button><button class="btn grow" data-act="kz-edit">Bearbeiten</button></div>');
  },
  kp0: s => wrap('Klausurplan einlesen', s.native ? '<p>Mach ein Foto von deinem Klausurplan oder wähle einen Screenshot. Der Planer sucht Fächer, Tage und Uhrzeiten heraus. Du prüfst alles, bevor es im Kalender steht.</p>' + pickBtns(s, 'kp-get') + errLine(s) + '<p class="muted small">Das Bild bleibt auf deinem Handy und wird nicht gespeichert.</p>' : '<p>Das geht nur in der Android-App.</p>'),
  kp: s => wrap('Stimmen die Termine?', '<p class="muted small">' + (s.mine ? 'Deine Fächer stehen oben und sind schon ausgewählt. ' : '') + 'Vergleiche Tag und Uhrzeit mit dem Plan, beim Lesen passieren Fehler.</p><div class="card">' + s.rows.map((r, i) => '<div class="br' + (r.on ? '' : ' offb') + '"><input type="checkbox" data-q="on" data-i="' + i + '"' + (r.on ? ' checked' : '') + ' aria-label="' + esc(r.t) + ' eintragen"><div class="grow"><input class="bi" data-q="t" data-i="' + i + '" value="' + esc(r.t) + '" maxlength="80" aria-label="Titel">' + (r.dup ? '<small class="muted">steht wohl schon im Kalender</small>' : r.day < today() ? '<small class="muted">schon vorbei</small>' : '') + '<div class="row bk"><input class="in" type="date" data-q="day" data-i="' + i + '" value="' + r.day + '" aria-label="Datum"><input class="in" type="time" data-q="s" data-i="' + i + '" value="' + r.s + '" aria-label="Beginn"><input class="in" type="time" data-q="e" data-i="' + i + '" value="' + r.e + '" aria-label="Ende"></div></div></div>').join('') + '</div>' + errLine(s) + '<button class="btn primary stick" id="kpgo" data-act="kp-save">' + kpBtn(s) + '</button>')
};

/* true = hier erledigt */
export function scanInput(el, k) {
  const s = ui.sheet, q = el.dataset && el.dataset.q; if (!s) return false;
  if (s.t === 'kz' && q) { const x = s.items[+el.dataset.i]; if (!x) return true; x[q] = q === 'o' ? el.checked : el.value; if (q !== 't' && s.items.some(y => y.o)) { s.d.part = com(sumOf(s.items.filter(y => y.o))); } else if (q === 'o') s.d.part = ''; const p = $('[data-d=part]'); if (p) p.value = s.d.part; $('#kzout').innerHTML = kzOut(); return true; }
  if (s.t === 'kz' && ['sum', 'day'].includes(el.dataset.d)) { $('#kzout').innerHTML = kzOut(); return true; }
  if (s.t !== 'kp' || !q) return false;
  const r = s.rows[+el.dataset.i]; if (!r) return true; if (q === 'on') { r.on = el.checked; el.closest('.br').classList.toggle('offb', !r.on); $('#kpgo').textContent = kpBtn(s); } else r[q] = el.value; return true;
}
/* Ein mit dem Planer geteiltes Bild: Kassenzettel, Umsätze oder Klausurplan? */
export function sharedPic(k, e) {
  const l = e.lines || [], r = !e.err && isReceipt(l) && parseReceipt(l, today()); if (r) return kzOpen(k, r, { hint: 'Aus dem geteilten Bild gelesen.' });
  if (!e.err && !parseShot(l, today()).length && kpOpen(k, l, false)) return; sharedShot(k, e);
}

export const scanActs = k => ({
  kz: el => { const to = el.dataset.to || 'ag', id = el.dataset.id, x = { to, at: id ? { p: to, id } : null }; k.open('kz0', {}, { native: k.native(), x }); if (k.native() && ui.sheet) k.acts['kz-get']({ dataset: { cam: '1' } }); },
  'kz-get': el => { const x = ui.sheet.x; grab(k, !!el.dataset.cam, r => { const z = parseReceipt(r.lines, today()); kzOpen(k, z, { ...x, hint: z || !k.native() ? '' : 'Auf dem Bild konnte ich nichts Brauchbares lesen. Trag die Summe ein, das Foto wird trotzdem aufgehoben.' }, r.pics); }); },
  'kz-hand': () => kzOpen(k, null, ui.sheet.x),
  'kz-to': el => { ui.sheet.d.to = el.dataset.v; ui.sheet.err = ''; k.paint(); },
  'kz-part': el => { const s = ui.sheet, v = dec(s.d.sum), n = +el.dataset.n; s.items.forEach(x => { x.o = false; }); s.d.part = n && v > 0 ? com(Math.round(v / n * 100) / 100) : ''; k.paint(); },
  'kz-add': () => { ui.sheet.items.push({ t: '', a: '', o: false }); k.paint(); const l = document.querySelectorAll('[data-q=t]'); if (l.length) l[l.length - 1].focus(); },
  'kz-x': el => { ui.sheet.items.splice(+el.dataset.i, 1); k.paint(); },
  'kz-save': () => {
    const s = ui.sheet, d = s.d, sum = dec(d.sum), debt = !s.at && d.to !== 'ag', items = s.items.filter(x => x.t.trim()); if (!(sum > 0 && sum <= 1e6)) return k.fail('Gib die Summe ein, zum Beispiel 12,50.'); if (!isDay(d.day)) return k.fail('Wähle ein Datum.'); if (items.some(x => !Number.isFinite(dec(x.a)))) return k.fail('Bei einem Artikel fehlt der Preis.');
    const part = String(d.part).trim() ? dec(d.part) : sum; if (debt && !d.who.trim()) return k.fail('Trag ein, um wen es geht.'); if (debt && !(part > 0 && part <= sum)) return k.fail('Der Anteil muss zwischen 0 und der Summe liegen.');
    const pid = s.pics.length ? 'p' + uid() : s.pid, kz = cleanReceipt({ s: d.shop, d: d.day, i: items.map(x => [x.t, dec(x.a)]), g: sum, p: pid }), name = d.shop.trim() || 'Einkauf', core = [];
    if (s.at) { const o = find(s.at.p, s.at.id); if (!o) return k.fail('Diesen Eintrag gibt es nicht mehr.'); const { id, ...v } = o; core.push({ id, val: { ...v, kz } }); }
    else {
      if (d.to !== 'sc') { const o = twin(d); if (o) { const { id, ...v } = o; core.push({ id, val: { ...v, kz } }); } else { const v = cleanSpend('x', { t: name, amt: sum, cat: d.cat || guessCat(name, spends()), day: d.day, kz }); delete v.id; core.push({ id: 'ag:' + uid(), val: v }); } }
      if (debt) { const v = cleanDebt('x', { who: d.who, amt: part, dir: d.dir, note: name, day: d.day, kz }); delete v.id; core.push({ id: 'sc:' + uid(), val: v }); }
    }
    if (!store.put({ core })) return; if (s.pics.length) db('readwrite', o => o.put(s.pics, pid)).catch(() => k.toast('Gespeichert, aber das Foto passt nicht mehr auf das Gerät.'));
    if (!s.at) { ui.mon = d.day; ui.stat = 'money'; } k.close(); if (!s.at) k.go('stats'); k.toast('Kassenzettel gespeichert', true);
  },
  kzv: async el => { const { p, id } = el.dataset, r = find(p, id); if (!r || !r.kz) return; k.open('kzv', { p, id }); const s = ui.sheet; let l = []; if (r.kz.p) try { l = await db('readonly', o => o.get(r.kz.p)) || []; } catch (e) { /* kein Foto */ } if (s) { s.pics = l; if (ui.sheet === s) k.paint(); } },
  'kz-edit': () => { const { p, id } = ui.sheet.d, r = find(p, id); if (r) kzOpen(k, r.kz, { at: { p, id } }); },
  'kz-del': () => { const { p, id } = ui.sheet.d, r = find(p, id); if (r) { const v = { ...r }; delete v.id; delete v.kz; store.put({ core: [{ id, val: v }] }); } k.close(); k.toast('Kassenzettel entfernt', true); },
  kp: () => k.open('kp0', {}, { native: k.native() }),
  'kp-get': el => grab(k, !!el.dataset.cam, r => kpOpen(k, r.lines)),
  'kp-save': () => {
    const l = ui.sheet.rows.filter(r => r.on); if (!l.length) return k.fail('Wähle mindestens eine Klausur aus.'); if (l.some(r => !isDay(r.day))) return k.fail('Bei einer Klausur fehlt das Datum.'); if (l.some(r => !r.t.trim())) return k.fail('Bei einer Klausur fehlt der Titel.');
    const events = l.map(r => { const s = isTime(r.s) ? r.s : '', e = s && isTime(r.e) && r.e > s ? r.e : s ? toTime(Math.min(1439, toMin(s) + 90)) : ''; return cleanEvent({ id: uid(), title: r.t.trim(), area: 'schule', kind: 'exam', day: r.day, start: s, end: e }, AREA_IDS); });
    if (!store.put({ events })) return; k.close(); k.toast(l.length === 1 ? 'Klausur eingetragen, ' + relDay(l[0].day, today()) : l.length + ' Klausuren eingetragen', true);
  }
});
