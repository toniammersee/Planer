/* Daten aus Upcurve lesen und in Gym-Einträge für den Planer übersetzen. Schreibt nichts. */
import { addDays, dow, isDay, isTime, toMin, atTime, ymd } from './dates.js';
import { readChunk } from './sync.js';
import { cleanEvent, cleanTask } from './events.js';
import { AREA_IDS } from './areas.js';

export const emptyUp = () => ({ revs: {}, chunks: {}, pub: null, at: 0 });
const want = (id, since) => ['core', 'templates', 'pauses', 'events', 'tasks'].includes(id) || (/^workouts_\d{4}-\d\d$/.test(id) && id.slice(9) >= since);

/* Nur das Nötige aufheben, damit der Speicher klein bleibt */
function slim(id, r) {
  if (id === 'core') { const s = r.settings || {}; return { plan: r.plan || {}, settings: { hamName: s.hamName, hamFur: s.hamFur, ham: s.cos && s.cos.ham } }; }
  const l = Object.values(r).filter(x => x && typeof x === 'object');
  if (id === 'templates') return l.map(t => ({ id: t.id, name: t.name }));
  if (id.startsWith('workouts')) return l.map(w => ({ id: w.id, day: w.day, start: w.start, end: w.end, name: w.name }));
  return l;
}
export async function pull(cloud, up, today) {
  const since = addDays(today, -100).slice(0, 7), head = await cloud.part('head');
  const f = head && head.fields && head.fields.chunks && head.fields.chunks.mapValue && head.fields.chunks.mapValue.fields || {};
  const out = { revs: {}, chunks: {}, pub: up.pub, at: Date.now() };
  await Promise.all(Object.keys(f).filter(id => want(id, since)).map(async id => {
    const rev = f[id].stringValue || '';
    if (up.revs[id] === rev && up.chunks[id]) out.chunks[id] = up.chunks[id];
    else out.chunks[id] = slim(id, readChunk(await cloud.part('c_' + id)));
    out.revs[id] = rev;
  }));
  try {
    const p = await cloud.req('/pub/' + cloud.auth.uid), n = k => +(p && p.fields && p.fields[k] && (p.fields[k].integerValue || p.fields[k].doubleValue)) || 0;
    out.pub = p ? { lv: n('lv'), st: n('st'), ts: n('ts'), code: String(p.fields && p.fields.code && p.fields.code.stringValue || '') } : null;
  } catch (e) { if (e.offline || e.auth) throw e; }
  return out;
}

const list = (up, id) => (Array.isArray(up.chunks[id]) ? up.chunks[id] : []);
const workouts = up => Object.keys(up.chunks).filter(k => k.startsWith('workouts_')).flatMap(k => list(up, k));
export function planned(up, day) {
  const core = up.chunks.core; if (!core || !core.plan) return null;
  if (list(up, 'pauses').some(p => p && p.from <= day && p.to >= day)) return null;
  const t = list(up, 'templates').find(x => x.id === core.plan[dow(day)]);
  return t ? String(t.name || 'Training').slice(0, 60) : null;
}
/* Gym-Einträge eines Tages.
   times = {Wochentag: {s, e}}, ex(day) = Ausnahme {hide} oder {to, s, e} des geplanten Trainings dieses Tages */
export function gymItems(up, day, today, times, ex, moves = []) {
  const out = [], done = workouts(up).filter(w => w.day === day && +w.start);
  done.forEach(w => {
    const from = new Date(+w.start), day0 = atTime(day, 0), s = Math.max(0, Math.min(1439, Math.round((from - day0) / 6e4)));
    const len = Math.max(1, Math.min(360, Math.round(((+w.end || +w.start) - w.start) / 6e4)));
    out.push(gym(String(w.name || 'Training').slice(0, 60), day, s, Math.min(1440, s + len), { done: true }));
  });
  if (done.length || day < today) return out;
  const add = (src, t) => { const name = planned(up, src); if (!name) return; const ok = t && isTime(t.s) && isTime(t.e); let e = ok ? toMin(t.e) : 0; const s = ok ? toMin(t.s) : 0; if (ok && e <= s) e = 1440; out.push(gym(name, src, s, e, { noTime: !ok })); };
  const x = ex(day);
  if (!x || (!x.hide && (!x.to || x.to === day))) add(day, x && x.s ? x : times[dow(day)]);
  moves.filter(m => m.to === day && m.from !== day).forEach(m => add(m.from, m.s ? m : times[dow(m.from)]));
  return out;
}
const gym = (title, occ, s, e, o) => ({ ev: null, up: true, title, area: 'gym', kind: '', occ, s, e, allDay: !!o.noTime, ...o });

/* Alte Planer-Einträge aus Upcurve in das neue Format bringen */
const CAT = { schule: 'schule', arbeit: 'arbeit', volley: 'volley', gym: 'gym' };
export function importOld(up) {
  const events = list(up, 'events').map(e => {
    if (!isDay(e.day)) return null;
    const wd = [dow(e.day)], rep = e.rep === 'daily' ? { f: 'daily', wd: [], n: 1, until: e.until } : e.rep === 'weekly' ? { f: 'weekly', wd, n: 1, until: e.until } : null;
    return cleanEvent({ id: 'alt-' + e.id, title: e.title, area: CAT[e.cat] || 'sonst', day: e.day, start: e.time, end: e.end, kind: /pr[üu]f|klausur|exam/i.test(e.kind) ? 'exam' : /abgabe|due/i.test(e.kind) ? 'due' : '', rep, skip: e.skip, note: e.note, remind: +e.rem >= 0 ? +e.rem : null }, AREA_IDS);
  }).filter(Boolean);
  const tasks = list(up, 'tasks').map(t => cleanTask({ id: 'alt-' + t.id, title: t.title, area: CAT[t.cat] || 'sonst', due: t.due, prio: +t.prio > 0, note: t.note, done: t.done, doneAt: t.doneAt }, AREA_IDS)).filter(Boolean);
  return { events, tasks };
}
export { ymd };
