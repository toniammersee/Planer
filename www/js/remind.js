/* Erinnerungen berechnen (rein) und auf Android planen. */
import { itemsOn } from './events.js';
import { addDays, ymd, atTime, toTime, diffDays } from './dates.js';
export const MAX = 200, AHEAD = 14;

/* off = Bereiche ohne Erinnerung. ev.remind: null = Standard, -1 = aus, sonst Minuten vorher.
   x.hide(ev, Tag) = von Untis ersetzt, x.school(Tag) = Untis-Stunden: erinnert vor der ersten, die stattfindet */
export function reminders(events, tasks, now, off = ['gym'], x = {}) {
  const today = ymd(now), out = [], add = (at, title, body, far = AHEAD, more) => { if (at > now && diffDays(today, ymd(at)) <= far) out.push({ at, title, body, ...more }); };
  for (let n = 0; n <= AHEAD + 7; n++) {
    const day = addDays(today, n);
    const first = x.school && !off.includes('schule') && x.school(day).filter(l => !l.allDay && !l.off).sort((a, b) => a.s - b.s)[0];
    if (first) add(new Date(atTime(day, first.s) - 18e5), 'Schule: ' + first.title, 'Um ' + toTime(first.s) + ' Uhr' + (first.room ? ' · ' + first.room : ''));
    (x.bday ? x.bday(day) : []).forEach(t => { add(atTime(addDays(day, -1), 17 * 60), '🎂 ' + t, 'Morgen'); add(atTime(day, 540), '🎂 ' + t, 'Heute, gratulieren nicht vergessen!'); });
    itemsOn(events, day).forEach(i => {
      const ev = i.ev; if (i.occ !== day || (x.hide && x.hide(ev, day)) || off.includes(ev.area) || ev.remind === -1) return;
      if (ev.kind === 'exam' || ev.kind === 'due') add(atTime(addDays(day, -1), 17 * 60), ev.title, ev.kind === 'exam' ? 'Morgen ist Prüfung.' : 'Morgen ist Abgabe.');
      if (!i.allDay && (!ev.kind || ev.remind != null)) { const m = ev.remind == null ? 30 : ev.remind; add(new Date(atTime(day, i.s) - m * 6e4), ev.title, (m >= 1440 ? 'Morgen um ' : 'Um ') + toTime(i.s) + ' Uhr' + (ev.place ? ' · ' + ev.place : '')); }
    });
  }
  /* Morgengruß vom Hamster: x.morning(Tag) = {min, title, body} oder null */
  if (x.morning) for (let n = 0; n <= AHEAD; n++) { const d = addDays(today, n), m = x.morning(d); if (m) add(atTime(d, m.min), m.title, m.body); }
  /* Abendfrage nach Ausgaben, antworten geht direkt in der Nachricht */
  if (x.evening) for (let n = 0; n <= AHEAD; n++) { const d = addDays(today, n), m = x.evening(d); if (m) add(atTime(d, m.min), m.title, m.body, AHEAD, { actionTypeId: 'SPEND', extra: { go: 'spend', day: d } }); }
  (x.abos || []).forEach(a => [7, 1].forEach(n => add(atTime(addDays(a.by, -n), 17 * 60), a.n + ' kündigen?', n === 1 ? 'Morgen ist der letzte Tag, sonst läuft der Vertrag weiter.' : 'Noch eine Woche Zeit, sonst läuft der Vertrag weiter.', 90)));
  tasks.forEach(t => { if (!t.done && t.due && !off.includes(t.area)) add(atTime(t.due, 480), t.title, 'Heute fällig'); });
  return out.sort((a, b) => a.at - b.at).slice(0, MAX).map((x, i) => ({ id: 1000 + i, ...x }));
}
/* Der Tag in zwei Sätzen. items = Einträge des Tages, due = fällige Aufgaben, ex = [{title, n: Tage}] */
export function morningText(items, due, ex) {
  const l = items.filter(i => !i.off && !i.pt), t = l.filter(i => !i.allDay && !i.cont).sort((a, b) => a.s - b.s), bd = l.find(i => i.bd), all = l.filter(i => i.allDay && !i.bd && !i.noTime);
  const les = t.filter(i => i.un), rest = t.filter(i => !i.un), nm = i => i.title + ' um ' + toTime(i.s);
  let a = les.length ? 'Schule von ' + toTime(les[0].s) + ' bis ' + toTime(Math.max(...les.map(i => i.e))) + (rest.length ? ', dazu ' + rest.slice(0, 2).map(nm).join(' und ') : '') : rest.length ? 'Heute: ' + rest.slice(0, 3).map(nm).join(', ') : all.length ? 'Heute: ' + all.slice(0, 2).map(i => i.title).join(', ') : 'Heute ist nichts geplant, genieß den Tag';
  if (rest.length > (les.length ? 2 : 3)) a += ' und mehr';
  const e = ex[0], b = bd ? bd.title : e && e.n === 0 ? e.title + ' steht an, du packst das! 🍀' : due ? (due === 1 ? 'Eine Aufgabe ist' : due + ' Aufgaben sind') + ' fällig' + (e && e.n <= 7 ? ', und ' + (e.n === 1 ? 'morgen' : 'in ' + e.n + ' Tagen') + ' ist ' + e.title : '') + '.' : e && e.n <= 7 ? (e.n === 1 ? 'Morgen' : 'In ' + e.n + ' Tagen') + ' ist ' + e.title + '.' : 'Aufgaben sind keine fällig.';
  return a + '. ' + b;
}
const LN = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins.LocalNotifications;
export const canRemind = () => !!LN();
let run = Promise.resolve();
export function schedule(list, ask) {
  run = run.catch(() => {}).then(async () => {
    const L = LN(); if (!L) return 'no';
    let p = await L.checkPermissions(); if (p.display !== 'granted' && ask) p = await L.requestPermissions();
    const old = await L.getPending(); if (old.notifications.length) await L.cancel({ notifications: old.notifications.map(n => ({ id: n.id })) });
    if (p.display !== 'granted') return 'denied';
    if (list.some(n => n.actionTypeId) && L.registerActionTypes) await L.registerActionTypes({ types: [{ id: 'SPEND', actions: [{ id: 'amt', title: 'Betrag eintragen', input: true, inputButtonTitle: 'Speichern', inputPlaceholder: '7,50 Döner' }] }] });
    if (list.length) await L.schedule({ notifications: list.map(n => ({ ...(n.actionTypeId ? { actionTypeId: n.actionTypeId, extra: n.extra } : {}), id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
    return 'ok';
  });
  return run;
}
