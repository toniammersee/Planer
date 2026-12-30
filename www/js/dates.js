/* Tage sind Texte 'JJJJ-MM-TT', Uhrzeiten 'HH:MM' oder Minuten seit Mitternacht. Alles Ortszeit. */
export const p2 = n => String(n).padStart(2, '0');
export const ymd = d => { const x = d instanceof Date ? d : new Date(d); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); };
/* Mittags rechnen: so verschiebt die Zeitumstellung keinen Tag */
export const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
export const dow = s => parseDay(s).getDay();
export const weekStart = s => addDays(s, -((dow(s) + 6) % 7));
export const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && ymd(parseDay(s)) === s;
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const toTime = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };
export const nowMin = d => d.getHours() * 60 + d.getMinutes();
export const atTime = (day, min) => { const d = parseDay(day); d.setHours(0, min, 0, 0); return d; };

/* 'JJJJ-MM' um n Monate weiter */
export const addMonth = (m, n) => { const i = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return Math.floor(i / 12) + '-' + p2(i % 12 + 1); };
export const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const longDay = s => WDL[dow(s)] + ', ' + parseDay(s).getDate() + '. ' + MON[parseDay(s).getMonth()];
export const shortDay = s => { const d = parseDay(s); return d.getDate() + '.' + (d.getMonth() + 1) + '.'; };
export function relDay(s, today) {
  const n = diffDays(today, s);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'gestern';
  if (n > 1 && n < 7) return WDL[dow(s)];
  return WD[dow(s)] + ', ' + shortDay(s) + (s.slice(0, 4) !== today.slice(0, 4) ? s.slice(0, 4) : '');
}
export function dur(min) {
  min = Math.round(min);
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return m + ' Min.';
  return m ? h + ':' + p2(m) + ' Std.' : h + (h === 1 ? ' Stunde' : ' Stunden');
}
