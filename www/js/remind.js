/* Erinnerungen berechnen (rein) und auf Android planen. */
import { itemsOn } from './events.js';
import { addDays, ymd, atTime, toTime, diffDays } from './dates.js';
export const MAX = 200, AHEAD = 14;

/* off = Bereiche ohne Erinnerung. ev.remind: null = Standard, -1 = aus, sonst Minuten vorher.
   x.hide(ev, Tag) = von Untis ersetzt, x.school(Tag) = Untis-Stunden: erinnert vor der ersten, die stattfindet */
export function reminders(events, tasks, now, off = ['gym'], x = {}) {
  const today = ymd(now), out = [], add = (at, title, body) => { if (at > now && diffDays(today, ymd(at)) <= AHEAD) out.push({ at, title, body }); };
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
  tasks.forEach(t => { if (!t.done && t.due && !off.includes(t.area)) add(atTime(t.due, 480), t.title, 'Heute fällig'); });
  return out.sort((a, b) => a.at - b.at).slice(0, MAX).map((x, i) => ({ id: 1000 + i, ...x }));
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
    if (list.length) await L.schedule({ notifications: list.map(n => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
    return 'ok';
  });
  return run;
}
