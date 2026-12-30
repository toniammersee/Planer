/* Stundenplan aus WebUntis lesen (Schnittstelle der Untis-Handy-App). Liest nur, ändert dort nichts.
   Gespeichert wird nur auf dem Gerät: {host, school, user, key (verschlüsselt), name, weeks:{Montag:{at, items, hol}}, at, err, stop}
   Stunde: {id, day, s, e, title, short, room, teacher, off, chg, exam, notes[]} */
import { addDays, diffDays, dow, weekStart, isDay, isTime, toMin, toTime } from './dates.js';

const str = (v, n = 60) => String(v == null ? '' : v).trim().slice(0, n);
const err = (msg, x) => Object.assign(new Error(msg), x);

/* Text aus dem QR-Code: untis://setschool?url=…&school=…&user=…&key=…&schoolNumber=… */
export function parseQR(text) {
  const m = /^\s*untis:\/\/setschool\/?\?(.+)$/i.exec(String(text || '')); if (!m) return null;
  const q = new URLSearchParams(m[1].trim());
  return cleanLogin({ host: q.get('url'), school: q.get('school'), user: q.get('user'), key: q.get('key') });
}
export function cleanLogin(x) {
  const host = str(x.host, 200).replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase(), key = str(x.key, 200).replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  const r = { host, school: str(x.school, 100), user: str(x.user, 100), key };
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && r.school && r.user && /^[A-Z2-7]{8,}$/.test(key) ? r : null;
}

/* Einmalcode nach RFC 6238 (SHA-1, 30 Sekunden, 6 Stellen) */
export async function totp(key, time) {
  const bytes = []; let bits = 0, n = 0;
  for (const c of key) { n = (n << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; bytes.push((n >> bits) & 255); n &= (1 << bits) - 1; } }
  const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(4, Math.floor(time / 30000));
  const k = await crypto.subtle.importKey('raw', new Uint8Array(bytes), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const h = new DataView(await crypto.subtle.sign('HMAC', k, msg)), o = h.getUint8(19) & 15;
  return (h.getUint32(o) & 0x7fffffff) % 1e6;
}

const ERR = { '-8500': 'Untis kennt diese Schule nicht.', '-8502': 'Untis kennt diesen Benutzer nicht.', '-8504': 'Untis lehnt den Zugang ab. Verbinde neu mit einem frischen QR-Code.', '-8524': 'Die Uhrzeit deines Handys weicht ab. Stelle sie in Android auf automatisch.' };
/* http(url, body) liefert {status, data}; wirft bei fehlendem Netz */
export async function call(http, login, method, params = {}, now = Date.now()) {
  const auth = { user: login.user, otp: await totp(login.key, now), clientTime: now };
  let r; try { r = await http('https://' + login.host + '/WebUntis/jsonrpc_intern.do?m=' + method + '&school=' + encodeURIComponent(login.school) + '&v=i2.2', { id: 'planer', jsonrpc: '2.0', method, params: [{ ...params, auth }] }); } catch (e) { throw err('Keine Verbindung zu Untis.', { offline: true }); }
  let d = r.data; if (typeof d === 'string') try { d = JSON.parse(d); } catch (e) { d = null; }
  if (d && d.error) { const c = String(d.error.code); throw err(ERR[c] || 'Untis meldet einen Fehler: ' + str(d.error.message, 80) + ' (' + c + ')', { code: c, stop: ['-8500', '-8502', '-8504'].includes(c) }); }
  if (r.status >= 500) throw err('Untis ist gerade nicht erreichbar.', { offline: true });
  if (!d || !d.result) throw err('Untis antwortet unerwartet (' + r.status + ').');
  return d.result;
}

const list = x => (Array.isArray(x) ? x : []);
const index = md => { const o = {}; [['SUBJECT', 'subjects'], ['ROOM', 'rooms'], ['TEACHER', 'teachers']].forEach(([t, k]) => { o[t] = new Map(list(md && md[k]).map(x => [x.id, x])); }); return o; };
export function lesson(p, ix) {
  const day = str(p.startDateTime, 10), a = str(p.startDateTime, 40).slice(11, 16), b = str(p.endDateTime, 40).slice(11, 16);
  if (!isDay(day) || !isTime(a) || !isTime(b) || b <= a) return null;
  const el = t => list(p.elements).filter(e => e && e.type === t), nm = (t, id) => { const x = ix[t].get(id); return x ? str(x.name) : ''; };
  const now = t => [...new Set(el(t).map(e => nm(t, e.id)).filter(Boolean))].join(', '), old = t => [...new Set(el(t).filter(e => e.orgId && e.orgId !== e.id).map(e => nm(t, e.orgId)).filter(Boolean))].join(', ');
  const is = list(p.is), tx = p.text || {}, sub = el('SUBJECT').map(e => ix.SUBJECT.get(e.id)).find(Boolean), off = is.includes('CANCELLED');
  const oR = old('ROOM'), oT = old('TEACHER'), oS = old('SUBJECT'), notes = [];
  if (oS) notes.push('Statt ' + oS); if (oR) notes.push('Raum geändert, sonst ' + oR); if (oT) notes.push('Vertretung für ' + oT);
  [tx.substitution, tx.info, tx.lesson].forEach(t => { t = str(t, 300); if (t && !notes.includes(t)) notes.push(t); });
  const title = sub ? str(sub.longName) || str(sub.name) : str(tx.lesson) || str(tx.info) || 'Unterricht';
  return { id: str(p.id, 30), ids: [str(p.id, 30)], day, s: toMin(a), e: toMin(b), title, short: sub ? str(sub.name, 12) : '', room: now('ROOM'), teacher: now('TEACHER'), off, chg: !off && (is.includes('IRREGULAR') || !!(oR || oT || oS)), exam: is.includes('EXAM') || !!p.exam, notes };
}
/* Doppelstunden zu einem Eintrag zusammenfassen */
export function join(l) {
  const out = [], same = x => JSON.stringify([x.day, x.title, x.room, x.teacher, x.off, x.chg, x.exam, x.notes]);
  l.slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.s - b.s)).forEach(x => { const p = out.find(y => x.s >= y.e && x.s - y.e <= 5 && same(y) === same(x)); if (p) { p.e = x.e; p.ids = (p.ids || []).concat(x.ids || []); } else out.push({ ...x }); });
  return out;
}
/* Woche davor bis drei Wochen voraus holen. Wochen, die Untis nicht herausgibt, behalten ihren alten Stand. */
export async function pull(http, login, weeks, today, now = Date.now()) {
  const u = await call(http, login, 'getUserData2017', {}, now), ud = u.userData || {}, kid = list(ud.children)[0];
  const id = ud.elemId || (kid && kid.id), type = ud.elemId ? ud.elemType : 'STUDENT'; if (!id || !type) throw err('Zu diesem Zugang gehört kein eigener Stundenplan.');
  const md = u.masterData || {}, hol = list(md.holidays).map(h => ({ name: str(h.longName) || str(h.name) || 'Ferien', from: str(h.startDate, 10), to: str(h.endDate, 10) })).filter(h => isDay(h.from) && isDay(h.to));
  const w0 = weekStart(today), out = {}; let first = null, good = 0;
  Object.keys(weeks || {}).forEach(w => { if (w >= addDays(w0, -56)) out[w] = weeks[w]; });
  await Promise.all([-1, 0, 1, 2, 3].map(async i => {
    const w = addDays(w0, 7 * i), end = addDays(w, 6);
    try {
      const r = await call(http, login, 'getTimetable2017', { id, type, startDate: w, endDate: end, masterDataTimestamp: +md.timeStamp || 0, timetableTimestamp: 0, timetableTimestamps: [] }, now);
      const ix = index(md), more = index(r.masterData); Object.keys(ix).forEach(t => more[t].forEach((v, k) => ix[t].set(k, v)));
      out[w] = { at: now, items: join(list(r.timetable && r.timetable.periods).map(p => lesson(p, ix)).filter(x => x && x.day >= w && x.day <= end)), hol: hol.filter(h => h.from <= end && h.to >= w) }; good++;
    } catch (e) { first = !first || e.stop || i === 0 ? e : first; }
  }));
  if (!good) throw first;
  /* Fehlzeiten seit Schuljahresbeginn; null = gibt die Schule nicht frei */
  let abs = null; const y = +today.slice(0, 4) - (today.slice(5) < '08-01' ? 1 : 0);
  try { const r = await call(http, login, 'getStudentAbsences2017', { startDate: y + '-08-01', endDate: today, includeExcused: true, includeUnExcused: true }, now); if (Array.isArray(r.absences)) abs = r.absences.map(absence).filter(Boolean).sort((a, b) => (a.from < b.from ? 1 : -1)).slice(0, 400); } catch (e) { /* freiwillige Angabe */ }
  const subs = {}; list(md.subjects).forEach(s => { subs[s.id] = str(s.longName) || str(s.name); });
  return { name: str(ud.displayName, 80), weeks: out, hol: hol.filter(h => h.to >= today).slice(0, 60), abs, watch: { id, type, ts: +md.timeStamp || 0, subs } };
}
export function absence(a) {
  const f = str(a && a.startDateTime, 40), t = str(a && a.endDateTime, 40); if (!isDay(f.slice(0, 10))) return null;
  const tm = x => (isTime(x.slice(11, 16)) ? x.slice(11, 16) : '');
  return { from: f.slice(0, 10), to: isDay(t.slice(0, 10)) ? t.slice(0, 10) : f.slice(0, 10), s: tm(f), e: tm(t), ok: !!a.excused, why: str(a.absenceReason) || str(a.text) };
}
/* Schon bekannte Entfälle ab heute, damit der Hintergrunddienst sie nicht noch einmal meldet */
export const seenOff = (weeks, today) => Object.values(weeks || {}).flatMap(w => w.items).filter(x => x.off && x.day >= today).flatMap(x => x.ids || [x.id]);
/* Tag der nächsten Stunde im selben Fach, die stattfindet; ohne Plan eine Woche später */
export function nextLesson(st, title, day) {
  const l = Object.values(st && st.weeks || {}).flatMap(w => w.items).filter(x => x.day > day && !x.off && x.title === title).map(x => x.day).sort();
  return l[0] || addDays(day, 7);
}
export const subjects = st => [...new Set((st && st.subs || []).concat(Object.values(st && st.weeks || {}).flatMap(w => w.items).filter(x => x.short).map(x => x.title)))].sort((a, b) => a.localeCompare(b, 'de'));
/* In den Ferien stehen in den geladenen Wochen kaum Stunden. Deshalb die letzten 12 Wochen des Schuljahrs einmal nach Fächern durchsehen. */
export async function pullSubjects(http, login, today, now = Date.now()) {
  const u = await call(http, login, 'getUserData2017', {}, now), ud = u.userData || {}, kid = list(ud.children)[0], id = ud.elemId || (kid && kid.id), type = ud.elemId ? ud.elemType : 'STUDENT', md = u.masterData || {}, out = new Set(); if (!id || !type) return null;
  const y0 = (+today.slice(0, 4) - (today.slice(5) < '08-01' ? 1 : 0)) + '-08-01'; let good = 0;
  for (let i = 2; i <= 11; i += 3) await Promise.all([i, i + 1, i + 2].map(async n => {
    const w = addDays(weekStart(today), -7 * n), end = addDays(w, 6); if (end < y0) return;
    try {
      const r = await call(http, login, 'getTimetable2017', { id, type, startDate: w, endDate: end, masterDataTimestamp: +md.timeStamp || 0, timetableTimestamp: 0, timetableTimestamps: [] }, now), ix = index(md), more = index(r.masterData); Object.keys(ix).forEach(t => more[t].forEach((v, k) => ix[t].set(k, v)));
      list(r.timetable && r.timetable.periods).map(p => lesson(p, ix)).filter(x => x && x.short).forEach(x => out.add(x.title)); good++;
    } catch (e) { /* eine Woche weniger */ }
  }));
  return good ? [...out].slice(0, 80) : null;
}
/* Ferien aus Untis oder aus eigenen mehrtägigen Terminen mit „Ferien“ im Titel.
   {now:true, name, days} während der Ferien, {name, days (Schultage), from} davor, sonst null */
export function holidays(st, events, today) {
  const all = (st && st.hol || []).concat(events.filter(e => !e.rep && e.dayEnd && /ferien/i.test(e.title)).map(e => ({ name: e.title.slice(0, 60), from: e.day, to: e.dayEnd })));
  const big = all.filter(h => h.to >= today && diffDays(h.from, h.to) >= 4).sort((a, b) => (a.from < b.from ? -1 : 1)), h = big[0]; if (!h) return null;
  if (h.from <= today) return { now: true, name: h.name, days: diffDays(today, h.to) + 1 };
  if (diffDays(today, h.from) > 200) return null;
  let n = 0; for (let d = today; d < h.from; d = addDays(d, 1)) if (dow(d) % 6 && !all.some(x => x.from <= d && x.to >= d)) n++;
  return { name: h.name, days: n, from: h.from };
}

/* Untis-Einträge eines Tages im Format der Tagesansicht */
export function untisItems(st, day) {
  const w = st && st.weeks && st.weeks[weekStart(day)]; if (!w) return [];
  const base = { ev: null, un: true, area: 'schule', kind: '', occ: day, allDay: false }, hol = w.hol.find(h => h.from <= day && h.to >= day);
  return w.items.filter(x => x.day === day).map(x => ({ ...base, ...x, kind: x.exam ? 'exam' : '' })).concat(hol ? [{ ...base, id: 'hol', title: hol.name, short: '', notes: [], allDay: true, free: true, s: 0, e: 0 }] : []);
}
const mins = ev => { const s = toMin(ev.start), e = toMin(ev.end || ev.start); return [s, e <= s ? 1440 : e]; };
/* Ersetzt Untis diesen selbst eingetragenen Schultermin? Nur Serien im Bereich Schule: der allgemeine Eintrag „Schule“
   in Wochen mit Stundenplan oder Ferien, andere nur, wenn eine Stunde zur gleichen Zeit in Untis steht. */
export function replaced(st, ev, day) {
  const w = st && st.weeks && st.weeks[weekStart(day)]; if (!w || !ev.rep || !ev.start || ev.area !== 'schule' || ev.kind) return false;
  if (w.hol.some(h => h.from <= day && h.to >= day)) return /^(schule|unterricht)$/i.test(ev.title.trim());
  if (!w.items.length) return false;
  if (/^(schule|unterricht)$/i.test(ev.title.trim())) return true;
  const [s, e] = mins(ev); return w.items.some(x => x.day === day && x.s < e && s < x.e);
}
/* Was der Hamster zum Schultag sagt; '' = nichts Besonderes */
export function schoolNews(items, word) {
  const l = items.filter(i => i.un && !i.allDay), on = l.filter(i => !i.off), off = l.filter(i => i.off && !on.some(o => o.s < i.e && i.s < o.e));
  if (!off.length) return '';
  if (!on.length) return word + ' fällt die ganze Schule aus! 🎉';
  const s = Math.min(...on.map(i => i.s)), e = Math.max(...on.map(i => i.e));
  if (off.some(i => i.e <= s)) return word + ' fällt am Anfang was aus: Schule erst um ' + toTime(s) + ' Uhr.';
  if (off.some(i => i.s >= e)) return word + ' ist früher Schluss: Schule nur bis ' + toTime(e) + ' Uhr.';
  return word + ' fällt ' + off[0].title + ' aus, ' + toTime(off[0].s) + ' bis ' + toTime(off[0].e) + ' Uhr.';
}
