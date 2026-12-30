/* Terminlogik ohne Oberfläche.
   Termin: {id, ts, title, area, day, dayEnd, start, end, place, note, kind, rep, skip, pauses, remind}
   rep: null oder {f:'daily'|'weekly', wd:[0-6], n:1|2, until:'JJJJ-MM-TT'|''}
   start '' = ganztägig. end <= start = geht über Mitternacht. */
import { addDays, diffDays, dow, weekStart, toMin, toTime, isDay, isTime } from './dates.js';

let seq = 0;
export const uid = () => Date.now().toString(36) + (seq++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 7);

export function inPause(ev, day) { return (ev.pauses || []).some(p => p.from <= day && p.to >= day); }

/* Beginnt der Termin an diesem Tag? */
export function occurs(ev, day) {
  if (ev.del || day < ev.day) return false;
  const r = ev.rep;
  if (!r) return day === ev.day;
  if (r.until && day > r.until) return false;
  if ((ev.skip || []).includes(day) || inPause(ev, day)) return false;
  if (r.f === 'daily') return true;
  if (!(r.wd && r.wd.length ? r.wd : [dow(ev.day)]).includes(dow(day))) return false;
  return Math.round(diffDays(weekStart(ev.day), weekStart(day)) / 7) % (r.n || 1) === 0;
}

const span = ev => { const s = toMin(ev.start); let e = toMin(ev.end || ev.start); if (e <= s) e += 1440; return [s, e]; };

/* Alles, was an einem Tag zu sehen ist: Termine des Tages, Rest vom Vortag, mehrtägige */
export function itemsOn(events, day) {
  const out = [], prev = addDays(day, -1);
  for (const ev of events) {
    if (ev.del) continue;
    const base = { ev, title: ev.title, area: ev.area, kind: ev.kind || '' };
    if (!ev.start) {
      const len = ev.dayEnd ? Math.max(0, diffDays(ev.day, ev.dayEnd)) : 0;
      if (!ev.rep) { if (day >= ev.day && day <= addDays(ev.day, len)) out.push({ ...base, occ: ev.day, allDay: true, s: 0, e: 0 }); }
      else for (let i = 0; i <= Math.min(len, 31); i++) if (occurs(ev, addDays(day, -i))) { out.push({ ...base, occ: addDays(day, -i), allDay: true, s: 0, e: 0 }); break; }
      continue;
    }
    const [s, e] = span(ev);
    if (occurs(ev, day)) out.push({ ...base, occ: day, allDay: false, s, e: Math.min(e, 1440), over: e > 1440 });
    if (e > 1440 && occurs(ev, prev)) out.push({ ...base, occ: prev, allDay: false, s: 0, e: e - 1440, cont: true });
  }
  return sortItems(out);
}
export const sortItems = a => a.sort((x, y) => (y.allDay - x.allDay) || x.s - y.s || x.e - y.e || (x.title < y.title ? -1 : 1));

function union(items) {
  const m = [];
  items.filter(i => !i.allDay && !i.off && !i.pt).sort((a, b) => a.s - b.s).forEach(i => {
    const l = m[m.length - 1];
    if (l && i.s <= l[1]) l[1] = Math.max(l[1], i.e); else m.push([i.s, i.e]);
  });
  return m;
}
/* Freie Zeit zwischen from und to, mindestens min Minuten lang */
export function gaps(items, from = 420, to = 1320, min = 60) {
  const out = []; let c = from;
  for (const [s, e] of union(items)) {
    if (Math.min(s, to) - c >= min) out.push({ s: c, e: Math.min(s, to) });
    c = Math.max(c, e);
  }
  if (to - c >= min) out.push({ s: c, e: to });
  return out;
}
/* Einträge, die sich überschneiden. off = fällt aus, pt = Termin der anderen Person: belegen keine Zeit */
export function clashes(items) {
  const t = items.filter(i => !i.allDay && !i.off && !i.pt), out = new Set();
  t.forEach((a, i) => t.slice(i + 1).forEach(b => { if (a.s < b.e && b.s < a.e) { out.add(a); out.add(b); } }));
  return out;
}
/* Spalten für überlappende Einträge im Zeitraster: Map Eintrag -> [Spalte, Spaltenzahl] */
export function lanes(items) {
  const res = new Map(); let grp = [], end = -1;
  const flush = () => { const n = Math.max(0, ...grp.map(g => g.l)) + 1; grp.forEach(g => res.set(g.i, [g.l, n])); grp = []; };
  items.filter(i => !i.allDay).sort((a, b) => a.s - b.s || b.e - a.e).forEach(i => {
    if (i.s >= end) { flush(); end = -1; }
    let l = 0; while (grp.some(g => g.l === l && g.i.e > i.s)) l++;
    grp.push({ i, l }); end = Math.max(end, i.e);
  });
  flush();
  return res;
}
export function areaMinutes(items) {
  const by = {}, out = {};
  items.forEach(i => (by[i.area] = by[i.area] || []).push(i));
  Object.keys(by).forEach(a => { const m = union(by[a]).reduce((n, [s, e]) => n + e - s, 0); if (m) out[a] = m; });
  return out;
}

const shiftDays = (l, n) => (l || []).map(d => addDays(d, n));
/* Serie ändern. patch enthält die neuen Felder (day = neuer Tag dieses Termins). Liefert alle geänderten Datensätze. */
export function editSeries(ev, occ, patch, scope) {
  if (!ev.rep) return [{ ...ev, ...patch }];
  if (scope === 'one') {
    return [{ ...ev, skip: [...new Set([...(ev.skip || []), occ])] },
      { ...ev, ...patch, id: uid(), rep: null, skip: [], pauses: [] }];
  }
  const nd = patch.day || occ, move = diffDays(occ, nd);
  const same = !patch.rep || JSON.stringify((patch.rep.wd || []).slice().sort()) === JSON.stringify((ev.rep.wd || []).slice().sort());
  const rep = patch.rep === null ? null : { ...ev.rep, ...(patch.rep || {}) };
  if (rep && rep.f === 'weekly' && same) rep.wd = (rep.wd && rep.wd.length ? rep.wd : [dow(ev.day)]).map(w => (((w + move) % 7) + 7) % 7);
  if (scope === 'all' || occ <= ev.day) {
    return [{ ...ev, ...patch, day: rep ? addDays(ev.day, move) : nd, rep, skip: shiftDays(ev.skip, move) }];
  }
  return [{ ...ev, rep: { ...ev.rep, until: addDays(occ, -1) } },
    { ...ev, ...patch, id: uid(), day: nd, rep, skip: shiftDays((ev.skip || []).filter(d => d >= occ), move) }];
}
export function removeSeries(ev, occ, scope) {
  if (!ev.rep || scope === 'all' || (scope === 'from' && occ <= ev.day)) return [{ id: ev.id, del: true }];
  if (scope === 'one') return [{ ...ev, skip: [...new Set([...(ev.skip || []), occ])] }];
  return [{ ...ev, rep: { ...ev.rep, until: addDays(occ, -1) } }];
}

/* Nächstes Vorkommen ab einem Tag (für Prüfungen und Vorschau) */
export function nextOcc(ev, from, max = 400) {
  if (!ev.rep) return ev.day >= from && !ev.del ? ev.day : null;
  for (let i = 0, d = from < ev.day ? ev.day : from; i < max; i++, d = addDays(d, 1)) if (occurs(ev, d)) return d;
  return null;
}

const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const days = a => (Array.isArray(a) ? a.filter(isDay) : []);
/* Fremde Daten (Backup, Konto) auf gültige Felder bringen; null = unbrauchbar */
export function cleanEvent(x, areas) {
  if (!x || typeof x !== 'object' || !x.id) return null;
  if (x.del) return { id: str(x.id, 80), ts: +x.ts || 0, del: true };
  if (!isDay(x.day) || !str(x.title, 200).trim()) return null;
  const start = isTime(x.start) ? x.start : '';
  let rep = null;
  if (x.rep && (x.rep.f === 'daily' || x.rep.f === 'weekly')) rep = { f: x.rep.f, wd: (Array.isArray(x.rep.wd) ? x.rep.wd : []).filter(w => Number.isInteger(w) && w >= 0 && w < 7), n: x.rep.n === 2 ? 2 : 1, until: isDay(x.rep.until) ? x.rep.until : '' };
  return {
    id: str(x.id, 80), ts: +x.ts || 0, title: str(x.title, 200), area: areas.includes(x.area) ? x.area : 'sonst', day: x.day,
    dayEnd: !start && isDay(x.dayEnd) && x.dayEnd > x.day ? x.dayEnd : '', start, end: start ? (isTime(x.end) && x.end !== start ? x.end : toTime(toMin(start) + 60)) : '',
    place: str(x.place, 200), note: str(x.note, 4000), kind: ['exam', 'due'].includes(x.kind) ? x.kind : '', rep,
    skip: days(x.skip), pauses: (Array.isArray(x.pauses) ? x.pauses : []).filter(p => p && isDay(p.from) && isDay(p.to)).map(p => ({ from: p.from, to: p.to })),
    remind: Number.isFinite(x.remind) ? x.remind : null,
    /* brk = unbezahlte Pause in Minuten, share = im gemeinsamen Kalender sichtbar */
    ...(start && +x.brk > 0 ? { brk: Math.min(600, Math.round(+x.brk)) } : {}), ...(x.share === true ? { share: true } : {})
  };
}
export const cleanSubs = l => (Array.isArray(l) ? l : []).filter(s => s && str(s.t, 200).trim()).slice(0, 40).map(s => ({ t: str(s.t, 200).trim(), d: !!s.d }));
export function cleanTask(x, areas) {
  if (!x || typeof x !== 'object' || !x.id) return null;
  if (x.del) return { id: str(x.id, 80), ts: +x.ts || 0, del: true };
  if (!str(x.title, 200).trim()) return null;
  return { id: str(x.id, 80), ts: +x.ts || 0, title: str(x.title, 200), area: areas.includes(x.area) ? x.area : 'sonst', due: isDay(x.due) ? x.due : '', prio: x.prio ? 1 : 0, note: str(x.note, 4000), done: !!x.done, doneAt: +x.doneAt || 0, ...((l => (l.length ? { subs: l } : {}))(cleanSubs(x.subs))), ...(/^ort:[\w-]{1,60}$/.test(x.ort) ? { ort: x.ort } : {}) };
}
