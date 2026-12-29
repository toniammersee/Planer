/* Erinnerungen berechnen (rein) und auf Android planen. */
import { itemsOn } from './events.js';
import { addDays, ymd, atTime, toTime, diffDays } from './dates.js';
export const MAX = 200, AHEAD = 14;

/* off = Bereiche ohne Erinnerung. ev.remind: null = Standard, -1 = aus, sonst Minuten vorher */
export function reminders(events, tasks, now, off = ['gym']) {
  const today = ymd(now), out = [], add = (at, title, body) => { if (at > now && diffDays(today, ymd(at)) <= AHEAD) out.push({ at, title, body }); };
  for (let i = 0; i <= AHEAD + 7; i++) {
    const day = addDays(today, i);
    itemsOn(events, day).forEach(x => {
      const ev = x.ev; if (x.occ !== day || off.includes(ev.area) || ev.remind === -1) return;
      if (ev.kind === 'exam' || ev.kind === 'due') add(atTime(addDays(day, -1), 17 * 60), ev.title, ev.kind === 'exam' ? 'Morgen ist Prüfung.' : 'Morgen ist Abgabe.');
      if (!x.allDay && (!ev.kind || ev.remind != null)) { const m = ev.remind == null ? 30 : ev.remind; add(new Date(atTime(day, x.s) - m * 6e4), ev.title, (m >= 1440 ? 'Morgen um ' : 'Um ') + toTime(x.s) + ' Uhr' + (ev.place ? ' · ' + ev.place : '')); }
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
