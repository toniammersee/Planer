/* Die fünf Ansichten als HTML-Text */
import { store, X, ui, today, minNow, esc, area, areas, dayItems, shown, weekMinutes, exams, sortTasks, gscale, gradeSum, gradeTalk, goalTalk, allSubs, aboSoon, shop, notes, places, rd, noteId, noteText, goals, bdays, debts, pay, templates, paired, wxOn, ic, cv, VERSION } from './ctx.js';
import { gaps, clashes, lanes } from './events.js';
import { hamSvg, hamLook, hamMood, hamLines, HAM_ST } from './hamster.js';
import { addDays, diffDays, dow, longDay, relDay, shortDay, toTime, weekStart, parseDay, MON, WD, dur, ymd } from './dates.js';
import { canRemind } from './remind.js';
import { importOld } from './upcurve.js';
import { schoolNews, holidays } from './untis.js';
import { half, num, level } from './grades.js';
import { euro, shifts, sum as sumMin, owed, wageIn } from './money.js';
import { shopView, spendView, gradeTools } from './extra.js';
import { budgetHtml, budgetTalk, incomeView, payoutHtml } from './cash.js';
import { notesView } from './places.js';
import { mailHtml, mailState, mailsNow } from './mail.js';
import { sky, wxText } from './weather.js';

export const TABS = [['cal', 'Kalender'], ['tasks', 'Aufgaben'], ['today', 'Heute'], ['stats', 'Bilanz'], ['profile', 'Profil']];
const head = (t, s) => '<div><h2>' + t + '</h2>' + (s ? '<p class="muted">' + s + '</p>' : '') + '</div>';
const sec = (t, r, b) => '<section><div class="sec-h"><h3>' + t + '</h3>' + (r ? '<small>' + r + '</small>' : '') + '</div>' + b + '</section>';
const openAct = i => (i.bd ? 'data-act="bday" data-id="' + esc(i.bd.id) + '"' : i.pt ? 'data-act="ptn" data-id="' + esc(i.ev.id) + '" data-day="' + i.occ + '"' : i.un ? 'data-act="lesson" data-id="' + esc(i.id) + '" data-day="' + i.occ + '"' : i.up ? 'data-act="gym" data-day="' + i.occ + '"' + (i.done ? ' data-done="1"' : '') : 'data-act="ev" data-id="' + esc(i.ev.id) + '" data-day="' + i.occ + '"');
const kindPill = k => (k === 'exam' ? '<span class="pill bad">Prüfung</span>' : k === 'due' ? '<span class="pill warn">Abgabe</span>' : '');

function agRow(i, day, bad) {
  const now = minNow(), t = today(), past = !i.allDay && (day < t || (day === t && i.e <= now)), cur = !i.allDay && day === t && i.s <= now && i.e > now && !i.done;
  const sub = [i.pt ? 'von ' + i.pt : i.bd ? 'Geburtstag' : i.un && i.room ? '' : area(i.area).name, i.ev && i.ev.share && paired() ? 'geteilt' : '', i.un ? i.room : i.ev && i.ev.place, i.un ? i.teacher : '', i.un && noteText(noteId(i.day || day, i.s, i.title)) ? 'Notiz' : '', i.noTime ? 'Uhrzeit festlegen' : '', i.cont ? 'seit gestern' : ''].filter(Boolean).map(esc).join(' · ');
  return '<button class="ag' + (past ? ' past' : '') + (cur && !i.off ? ' now' : '') + (i.off ? ' off' : '') + '" style="' + cv(i.area) + '" ' + openAct(i) + '><span class="ag-t">' + (i.allDay ? '<small>' + (i.noTime ? 'offen' : 'ganz&shy;tägig') + '</small>' : '<b>' + toTime(i.s) + '</b><small>' + (i.over || i.e === 1440 ? '24:00' : toTime(i.e)) + '</small>') + '</span>' + ic(i.bd ? 'gift' : i.area) +
    '<span class="ag-b"><b>' + esc(i.title) + '</b><small>' + sub + '</small>' + (bad ? '<span class="pill warn">Überschneidung</span>' : '') + '</span>' + (i.done ? '<span class="pill good">✓ erledigt</span>' : '') + (i.off ? '<span class="pill bad">Entfall</span>' : i.chg ? '<span class="pill warn">Änderung</span>' : '') + kindPill(i.kind) + '</button>';
}
export function taskRow(t) {
  const od = t.due && t.due < today() && !t.done;
  const sb = t.subs || [], ort = t.ort && places().find(p => p.id === t.ort);
  return '<div class="tk' + (t.done ? ' done' : '') + '"' + (t.done ? '' : ' data-tk="' + esc(t.id) + '"') + '><button class="tk-c" data-act="tick" data-id="' + esc(t.id) + '" aria-pressed="' + t.done + '" aria-label="' + esc(t.title) + ' erledigt"><span>' + (t.done ? ic('check') : '') + '</span></button><button class="tk-b" data-act="task" data-id="' + esc(t.id) + '"><b>' + esc(t.title) + '</b><small><span class="adot" style="' + cv(t.area) + '">' + ic(t.area) + '</span>' + esc(area(t.area).name) + (t.due ? ' · <span' + (od ? ' class="od"' : '') + '>' + relDay(t.due, today()) + '</span>' : '') + (sb.length ? ' · ' + sb.filter(s => s.d).length + '/' + sb.length : '') + (ort ? ' · bei ' + esc(ort.n) : '') + '</small></button>' + (t.prio ? '<span class="pill warn">wichtig</span>' : '') + '</div>';
}
function dayList(day, list, withGaps) {
  const bad = clashes(list), rows = list.map(i => [i.allDay ? -1 : i.s, agRow(i, day, bad.has(i))]);
  if (withGaps) { const now = day === today() ? Math.ceil(minNow() / 15) * 15 : 0; gaps(list, Math.max(420, now)).forEach(g => rows.push([g.s - .5, '<button class="gap" data-act="quick" data-day="' + day + '" data-s="' + g.s + '">frei ' + (g.s <= now || g.s === 420 ? '' : 'ab ' + toTime(g.s) + ' ') + 'bis ' + toTime(g.e) + '</button>'])); }
  rows.sort((a, b) => a[0] - b[0]);
  return rows.map(r => r[1]).join('');
}

export function vToday() {
  const t = today(), now = minNow(), list = dayItems(t), hour = Math.floor(now / 60), tasks = store.tasks;
  const open = sortTasks(tasks.filter(x => !x.done && x.due && x.due <= t)), doneT = tasks.filter(x => x.done && x.doneAt && ymd(x.doneAt) === t), ex = exams();
  const real = list.filter(i => !i.off && !i.free), rest = real.some(i => !i.allDay && i.e > now && !i.done), next = dayItems(addDays(t, 1)), over = open.filter(x => x.due < t).length;
  let h = head('Heute', longDay(t));
  if (store.cfg('ham', true)) {
    const lk = hamLook(X.up, t), mood = hamMood({ cheer: ui.cheer > Date.now(), overdue: over, hour });
    const L = hamLines({ items: list, now, today: t, dueToday: open.length - over, overdue: over, doneToday: doneT.length, exams: ex, news: hour >= 16 ? schoolNews(next, 'Morgen') : list.some(i => i.un && i.e > now) ? schoolNews(list, 'Heute') : '', streak: streakNow(), tomorrow: next.find(i => !i.allDay && !i.off), hour });
    if (ex.some(x => x.kind === 'exam') && gradeSum(t).avg != null) { const g = gradeTalk(t)[0]; if (ex.some(x => g.startsWith(x.title))) { const i = L.findIndex(x => x.startsWith(ex[0].title)); if (i >= 0) L[i] = g; else L.push(g); } }
    const ab = aboSoon(7)[0], go = goalTalk(); if (ab) L.push('Denk an ' + ab.a.n + ': Du kannst nur noch bis ' + relDay(ab.d.by, t) + ' kündigen.'); if (go) L.push(go.t); if (budgetTalk()) L.push(budgetTalk());
    h += '<div class="hamc"><button class="hamc-h" data-act="ham" aria-label="' + esc(lk.name) + ' antippen">' + hamSvg(lk.st, mood, ui.cheer > Date.now() ? 'cheer' : '', lk.o) + '</button><div class="hamb" aria-live="polite">' + esc(ui.cheer > Date.now() ? ui.cheerMsg : L[ui.ham % L.length]) + '</div></div>';
  }
  const wx = wxOn(t); if (wx) h += '<button class="hol wx" data-act="wx"><span>' + sky(wx.c)[1] + '</span><span>' + wxText(wx, hour) + '</span></button>';
  const hd = holidays(X.un, store.events, t);
  if (hd) h += '<p class="hol"><span>🏖️</span><span>' + (hd.now ? esc(hd.name) + ': noch <b>' + hd.days + (hd.days === 1 ? ' Tag' : ' Tage') + '</b>' : hd.days ? 'Noch <b>' + hd.days + (hd.days === 1 ? ' Schultag' : ' Schultage') + '</b> bis ' + esc(hd.name) : esc(hd.name) + ' stehen vor der Tür!') + '</span></p>';
  h += sec('Dein Tag', real.length ? (real.length === 1 ? '1 Eintrag' : real.length + ' Einträge') : '', '<div class="card agenda">' + (dayList(t, list, true) || '<p class="empty">Für heute steht nichts mehr an.</p>') + '</div>');
  if (!rest && next.length) h += sec('Morgen', '', '<div class="card agenda">' + dayList(addDays(t, 1), next) + '</div>');
  const gl = goals(t);
  h += sec('Tagesziele', gl.length ? gl.filter(g => g.d).length + ' von ' + gl.length : '', '<div class="card tks">' + gl.map((g, i) => '<div class="tk' + (g.d ? ' done' : '') + '"><button class="tk-c" data-act="goal" data-i="' + i + '" aria-pressed="' + g.d + '" aria-label="' + esc(g.t) + ' geschafft"><span>' + (g.d ? ic('check') : '') + '</span></button><button class="tk-b" data-act="goals"><b>' + esc(g.t) + '</b></button></div>').join('') + (gl.length < 3 ? '<button class="gap" data-act="goals">+ ' + (gl.length ? 'Noch ein Ziel' : 'Was willst du heute schaffen?') + '</button>' : '') + '</div>');
  h += sec('Zu erledigen', open.length + doneT.length ? doneT.length + ' von ' + (open.length + doneT.length) : '', '<div class="card tks">' + (open.concat(doneT).map(taskRow).join('') || '<p class="empty" style="padding-block:8px">Keine Aufgaben für heute.</p>') + '</div>');
  if (X.mail) h += sec('Wichtige Mails', mailsNow().length || '', mailHtml());
  if (budgetHtml()) h += sec('Wochenbudget', '', budgetHtml());
  if (ex.length) h += sec('Prüfungen und Abgaben', '', '<div class="card list">' + ex.map(x => { const n = diffDays(t, x.day); return '<button class="lrow" style="' + cv(x.ev.area) + '" data-act="ev" data-id="' + esc(x.ev.id) + '" data-day="' + x.day + '">' + ic(x.ev.area) + '<span class="grow"><b>' + esc(x.title) + '</b><small>' + longDay(x.day) + '</small></span><span class="pill ' + (n <= 3 ? 'bad' : n <= 7 ? 'warn' : '') + '">' + (n ? n === 1 ? 'morgen' : 'in ' + n + ' Tagen' : 'heute') + '</span></button>'; }).join('') + '</div>');
  return h;
}
/* Streak nur zeigen, wenn Upcurve sie gestern oder heute gemeldet hat */
export function streakNow() { const p = X.up.pub; return p && p.ts && ymd(p.ts) >= addDays(today(), -1) ? p.st : 0; }

const chips = () => '<div class="chips" role="group" aria-label="Bereiche filtern">' + areas().map(a => '<button class="chip" style="' + cv(a.id) + '" data-act="filter" data-id="' + a.id + '" aria-pressed="' + !ui.off.has(a.id) + '">' + ic(a.id) + esc(a.name) + '</button>').join('') + '</div>';
const nav = (label, back) => '<div class="daynav"><button class="ib" data-act="' + back + '" data-n="-1" aria-label="Zurück">' + ic('back') + '</button><b>' + label + '</b><button class="ib" data-act="' + back + '" data-n="1" aria-label="Weiter">' + ic('chev') + '</button></div>';
const weekLabel = w => shortDay(w) + ' – ' + shortDay(addDays(w, 6));

export function vCal() {
  const t = today(), d = ui.day, wk = ui.cal === 'week', m = parseDay(d);
  let h = '<div class="sec-h">' + head('Kalender') + '<button class="link" data-act="go-today">Heute</button></div><div class="seg"><button data-act="cal" data-v="week" aria-pressed="' + wk + '">Woche</button><button data-act="cal" data-v="month" aria-pressed="' + !wk + '">Monat</button></div>' + chips();
  h += '<section>' + nav(wk ? weekLabel(weekStart(d)) : MON[m.getMonth()] + ' ' + m.getFullYear(), 'cal-nav') + '<div id="swipe">' + (wk ? week(d, t) : month(d, t)) + '</div></section>';
  const l = shown(dayItems(d)), wx = wxOn(d);
  return h + sec(d === t ? 'Heute' : longDay(d), wx ? sky(wx.c)[1] + ' ' + wx.lo + ' bis ' + wx.hi + ' Grad' : '', '<div class="card agenda">' + (dayList(d, l) || '<p class="empty">Nichts geplant.</p>') + '<button class="gap" data-act="quick" data-day="' + d + '">+ Eintragen</button></div>');
}
const PX = 46;
function week(d, t) {
  const w = weekStart(d), days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(w, i)), L = days.map(x => { const l = shown(dayItems(x)); return l.filter(i => !i.off || !l.some(o => o.un && !o.off && o.s < i.e && i.s < o.e)); });
  const from = Math.min(6, ...L.flat().filter(i => !i.allDay).map(i => Math.floor(i.s / 60))), y = min => (min - from * 60) / 60 * PX;
  let h = '<div class="card wk"><div class="wk-h"><span></span>' + days.map(x => '<button class="' + (x === t ? 'today' : '') + (x === d ? ' sel' : '') + '" data-act="day" data-day="' + x + '" aria-label="' + longDay(x) + '">' + WD[dow(x)] + '<b>' + parseDay(x).getDate() + '</b></button>').join('') + '</div>';
  if (L.some(l => l.some(i => i.allDay))) h += '<div class="wk-all"><span></span>' + L.map(l => '<div>' + l.filter(i => i.allDay).map(i => '<button class="ad" style="' + cv(i.area) + '" ' + openAct(i) + '>' + esc(i.title) + '</button>').join('') + '</div>').join('') + '</div>';
  h += '<div class="wk-s" data-from="' + from + '" data-px="' + PX + '"><div class="wk-g" style="height:' + y(1440) + 'px">';
  for (let i = from; i < 24; i++) h += '<div class="wk-hr" style="top:' + (i - from) * PX + 'px"><span>' + i + '</span></div>';
  h += '<span></span>' + L.map((l, k) => {
    const ln = lanes(l), bad = clashes(l);
    return '<div class="wk-d' + (days[k] === t ? ' today' : '') + '"><button class="slot" data-act="slot" data-day="' + days[k] + '" aria-label="' + longDay(days[k]) + ': neuer Eintrag"></button>' + l.filter(i => !i.allDay).map(i => { const [a, n] = ln.get(i); return '<button class="bl' + (bad.has(i) ? ' clash' : '') + (i.off ? ' off' : i.chg ? ' chg' : '') + '" style="' + cv(i.area) + ';top:' + y(i.s) + 'px;height:' + Math.max(20, y(i.e) - y(i.s) - 1) + 'px;left:' + a * 100 / n + '%;width:' + 100 / n + '%" ' + openAct(i) + ' aria-label="' + esc(i.title) + ', ' + toTime(i.s) + ' bis ' + toTime(i.e) + (i.off ? ', fällt aus' : '') + '">' + (!i.un && i.e - i.s >= 45 || n > 1 ? ic(i.area) : '') + (n < 2 ? '<span>' + esc(i.un && i.short || i.title) + '</span>' : '') + '</button>'; }).join('') + '</div>';
  }).join('');
  if (days.includes(t) && minNow() >= from * 60) h += '<div class="nowl" style="top:' + y(minNow()) + 'px"></div>';
  return h + '</div></div></div>';
}
function month(d, t) {
  const first = d.slice(0, 8) + '01', s = weekStart(first), n = Math.ceil((diffDays(s, first) + new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate()) / 7) * 7;
  let h = '<div class="card"><div class="cal-h">' + [1, 2, 3, 4, 5, 6, 0].map(x => '<span>' + WD[x] + '</span>').join('') + '</div><div class="cal">';
  for (let i = 0; i < n; i++) {
    const x = addDays(s, i), ar = [...new Set(shown(dayItems(x)).filter(k => !k.off && !k.free).map(k => k.area))];
    h += '<button class="cd' + (x.slice(0, 7) !== d.slice(0, 7) ? ' out' : '') + (x === t ? ' today' : '') + (x === d ? ' sel' : '') + '" data-act="day" data-day="' + x + '" aria-label="' + longDay(x) + (ar.length ? ': ' + esc(ar.map(a => area(a).name).join(', ')) : '') + '">' + parseDay(x).getDate() + '<span class="dots">' + ar.slice(0, 4).map(a => '<i style="' + cv(a) + '"></i>').join('') + '</span></button>';
  }
  return h + '</div></div>';
}

export function vTasks() {
  const nk = shop().filter(x => !x.d).length, sg = '<div class="seg"><button data-act="tl" data-v="tasks" aria-pressed="' + (ui.tl === 'tasks') + '">Aufgaben</button><button data-act="tl" data-v="shop" aria-pressed="' + (ui.tl === 'shop') + '">Einkaufen' + (nk ? ' (' + nk + ')' : '') + '</button><button data-act="tl" data-v="notes" aria-pressed="' + (ui.tl === 'notes') + '">Notizen</button></div>', nn = notes().length;
  if (ui.tl === 'notes') return head('Notizen', nn ? (nn === 1 ? '1 Notiz' : nn + ' Notizen') : 'Schnell festgehalten') + sg + notesView();
  if (ui.tl === 'shop') return head('Einkaufen', nk ? (nk === 1 ? 'Eine Sache fehlt' : nk + ' Sachen fehlen') : 'Alles da') + sg + shopView();
  const t = today(), end = addDays(weekStart(t), 6), l = shown(sortTasks(store.tasks)), o = l.filter(x => !x.done), done = l.filter(x => x.done).sort((a, b) => b.doneAt - a.doneAt);
  const G = [['Überfällig', o.filter(x => x.due && x.due < t)], ['Heute', o.filter(x => x.due === t)], ['Diese Woche', o.filter(x => x.due > t && x.due <= end)], ['Später', o.filter(x => x.due > end)], ['Ohne Datum', o.filter(x => !x.due)]];
  let h = head('Aufgaben', o.length ? o.length + ' offen' : 'Alles erledigt') + sg + chips();
  G.forEach(g => { if (g[1].length) h += sec(g[0], g[1].length, '<div class="card tks">' + g[1].map(taskRow).join('') + '</div>'); });
  if (!o.length) h += '<div class="card"><p class="empty">Keine offenen Aufgaben. Mit dem Plus unten rechts legst du eine an, zum Beispiel „Aufgabe Vokabeln bis Freitag“.</p></div>';
  if (done.length) h += '<section><button class="link" style="align-self:flex-start" data-act="show-done" aria-expanded="' + ui.done + '">Erledigt (' + done.length + ') ' + (ui.done ? 'ausblenden' : 'anzeigen') + '</button>' + (ui.done ? '<div class="card tks">' + done.slice(0, 100).map(taskRow).join('') + '</div>' : '') + '</section>';
  return h;
}

const hrs = m => (Math.round(m / 6) / 10).toLocaleString('de-DE');
const statSeg = () => '<div class="seg"><button data-act="stat" data-v="time" aria-pressed="' + (ui.stat === 'time') + '">Zeit</button><button data-act="stat" data-v="grades" aria-pressed="' + (ui.stat === 'grades') + '">Noten</button><button data-act="stat" data-v="money" aria-pressed="' + (ui.stat === 'money') + '">Geld</button></div>';
function vMoney() {
  const m = parseDay(ui.mon), from = ui.mon.slice(0, 8) + '01', to = ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0, 12)), p = pay(), l = shifts(store.events, from, to, today(), minNow()), done = l.filter(x => x.done), wg = wageIn(p, from.slice(0, 7)), M = a => a / 60 * wg, D = debts(), open = D.filter(d => !d.paid), old = D.filter(d => d.paid);
  const drow = d => '<div class="tk' + (d.paid ? ' done' : '') + '"><button class="tk-c" data-act="debt-paid" data-id="' + esc(d.id) + '" aria-pressed="' + d.paid + '" aria-label="' + esc(d.who) + ' beglichen"><span>' + (d.paid ? ic('check') : '') + '</span></button><button class="tk-b" data-act="debt" data-id="' + esc(d.id) + '"><b>' + esc(d.who) + '</b><small>' + [d.note, d.day ? 'seit ' + relDay(d.day, today()) : '', d.kz ? 'Kassenzettel' : ''].filter(Boolean).map(esc).join(' · ') + '</small></button><b class="' + (d.dir === 'in' ? 'plus' : 'minus') + '">' + (d.dir === 'in' ? '+' : '−') + euro(d.amt) + '</b></div>';
  let h = head('Bilanz', 'Dein Geld') + statSeg() + nav(MON[m.getMonth()] + ' ' + m.getFullYear(), 'mon-nav') + '<div class="card col">' +
    (wg ? '<div class="row" style="align-items:baseline"><span class="big">' + euro(M(sumMin(done))) + '</span><span class="grow muted">verdient</span></div><p>' + hrs(sumMin(done)) + ' Std. gearbeitet' + (l.length > done.length ? ', mit den geplanten Schichten werden es ' + euro(M(sumMin(l))) : '') + '. Stundenlohn: ' + euro(wg) + '.</p>' : '<p>Trag deinen Stundenlohn ein, dann rechnet der Planer aus deinen Arbeitsterminen aus, was du verdienst.</p>') +
    '<div class="row"><button class="btn primary grow" data-act="shift">Schichten eintragen</button><button class="btn" data-act="pay">' + (wg ? 'Lohn ändern' : 'Lohn eintragen') + '</button></div>' + payoutHtml(from.slice(0, 7)) + '</div>';
  if (l.length) h += sec('Arbeit', l.length === 1 ? '1 Schicht' : l.length + ' Schichten', '<div class="card list">' + l.map(x => '<button class="lrow" style="' + cv('arbeit') + '" data-act="ev" data-id="' + esc(x.ev.id) + '" data-day="' + x.day + '">' + ic('arbeit') + '<span class="grow"><b>' + esc(x.ev.title) + '</b><small>' + relDay(x.day, today()) + ' · ' + x.ev.start + '–' + x.ev.end + (x.ev.brk ? ' · ' + x.ev.brk + ' Min. Pause' : '') + '</small></span><span class="r">' + (wg ? euro(M(x.min)) : hrs(x.min) + ' Std.') + '</span></button>').join('') + '</div>');
  h += incomeView(from, to) + spendView(from, to) + '<button class="btn" data-act="year">Jahresübersicht</button>';
  const a = owed(D, 'in'), b = owed(D, 'out');
  return h + sec('Schulden', [a ? 'du bekommst ' + euro(a) : '', b ? 'du schuldest ' + euro(b) : ''].filter(Boolean).join(', '), '<div class="card tks">' + (open.concat(old.slice(-10).reverse()).map(drow).join('') || '<p class="empty" style="padding-block:8px">Keine offenen Beträge.</p>') + '</div><div class="row"><button class="btn grow" data-act="debt">Betrag eintragen</button><button class="btn grow" data-act="kz" data-to="sc">Kassenzettel scannen</button></div>') + '<p class="muted small">Der Verdienst ist brutto und zählt alle Termine mit Uhrzeit im Bereich ' + esc(area('arbeit').name) + '.</p>';
}
/* Eine Säule je Fach, beste zuerst; antippen öffnet das Fach. Die Liste darunter zeigt dieselben Werte als Text. */
function gradeBars(S, avg) {
  const sc = gscale(), l = S.filter(s => s.a != null).sort((a, b) => level(b.a, sc) - level(a.a, sc) || (a.n < b.n ? -1 : 1)); if (!l.length) return '';
  const sh = n => { const i = Object.values(X.un && X.un.weeks || {}).flatMap(w => w.items).find(x => x.title === n && x.short); return (i ? i.short : n).slice(0, 4); };
  return '<div class="card col"><b class="ct">Deine Fächer im Vergleich</b><div class="gbs"><div class="gb-l" style="bottom:calc(20px + ' + level(avg, sc) * 130 + 'px)"></div>' + l.map(s => '<button class="gb" data-act="sub" data-n="' + esc(s.n) + '" aria-label="' + esc(s.n) + ', Schnitt ' + num(s.a) + '"><span>' + num(s.a) + '</span><i style="height:' + Math.max(3, level(s.a, sc) * 130) + 'px"></i><small>' + esc(sh(s.n)) + '</small></button>').join('') + '</div><p class="muted small gb-k"><i></i>Gesamtschnitt ' + num(avg) + (sc.up ? '' : ' · höhere Säule heißt bessere Note') + '</p></div>';
}
function vGrades() {
  const G = gradeSum(ui.hj, half(ui.hj).id === half(today()).id ? allSubs() : []), S = G.S, k = S.filter(s => s.a != null).length, ch = ui.cheer > Date.now();
  let h = head('Bilanz', 'Deine Noten') + statSeg() + nav(G.H.label, 'hj-nav');
  if (store.cfg('ham', true)) { const lk = hamLook(X.up, today()), L = gradeTalk(ui.hj); h += '<div class="hamc"><button class="hamc-h" data-act="ham" aria-label="' + esc(lk.name) + ' antippen">' + hamSvg(lk.st, ch ? 'cheer' : 'happy', ch ? 'cheer' : '', lk.o) + '</button><div class="hamb" aria-live="polite">' + esc(ch ? ui.cheerMsg : L[ui.ham % L.length]) + '</div></div>'; }
  const part = (t, v) => '<div class="grow"><small>' + t + '</small><b>' + (v == null ? '–' : num(v)) + '</b></div>';
  h += '<div class="card col"><div class="row" style="align-items:baseline"><span class="big">' + (G.avg == null ? '–' : num(G.avg)) + '</span><span class="grow muted">Gesamtschnitt' + (k ? ' aus ' + (k === 1 ? '1 Fach' : k + ' Fächern') : '') + '</span></div><div class="row parts">' + part('Klausuren', G.s) + part('Sonstige Noten', G.m) + '</div><button class="btn primary" data-act="grade">Note eintragen</button></div>' + gradeBars(S, G.avg);
  const cnt = s => [['s', 'Klausur', 'Klausuren'], ['m', 'sonstige', 'sonstige']].map(([x, a, b]) => { const n = s.l.filter(g => g.kind === x).length; return n ? n + ' ' + (n === 1 ? a : b) : ''; }).filter(Boolean).join(', ') || 'noch keine Note';
  return h + (S.length ? '<div class="card list">' + S.map(s => '<button class="lrow" data-act="sub" data-n="' + esc(s.n) + '"><span class="grow"><b>' + esc(s.n) + '</b><small>' + cnt(s) + (s.w > 1 ? ' · zählt doppelt' : '') + (s.goal != null ? ' · Ziel ' + num(s.goal) + (s.a != null && (gscale().up ? s.a >= s.goal : s.a <= s.goal) ? ' ✓' : '') : '') + '</small></span><b>' + (s.a == null ? '–' : num(s.a)) + '</b>' + ic('chev') + '</button>').join('') + '</div>' : '<div class="card"><p class="empty">Trag deine erste Note ein oder leg unten deine Fächer an.</p></div>') +
    '<button class="btn" data-act="subs">Fächer bearbeiten</button>' + gradeTools() + '<button class="btn" data-act="gset">Notensystem und Gewichtung</button>';
}
export function vStats() {
  if (ui.stat === 'grades') return vGrades(); if (ui.stat === 'money') return vMoney();
  const w = weekStart(ui.bil), cur = weekMinutes(w), old = weekMinutes(addDays(w, -7)), A = areas(), sum = o => Object.values(o).reduce((a, b) => a + b, 0), S = sum(cur), max = Math.max(60, ...A.map(a => Math.max(cur[a.id] || 0, a.goal * 60)));
  const miss = A.filter(a => a.goal && (cur[a.id] || 0) < a.goal * 60).sort((a, b) => (cur[a.id] || 0) / a.goal - (cur[b.id] || 0) / b.goal)[0];
  const drop = A.map(a => [a, (old[a.id] || 0) - (cur[a.id] || 0)]).filter(x => x[1] >= 60).sort((a, b) => b[1] - a[1])[0];
  const say = !S ? 'In dieser Woche ist noch nichts mit Uhrzeit eingetragen.' : miss ? miss.name + ' kommt zu kurz: ' + hrs(cur[miss.id] || 0) + ' von ' + miss.goal + ' Std.' : A.some(a => a.goal) ? 'Alle Wochenziele erreicht. Stark!' : drop ? drop[0].name + ' ist am stärksten zurückgegangen: ' + hrs(drop[1]) + ' Std. weniger als in der Vorwoche.' : 'Kein Bereich ist gegenüber der Vorwoche zurückgefallen.';
  const df = S - sum(old), diff = m => (m > 0 ? '+' : m < 0 ? '−' : '±') + hrs(Math.abs(m));
  return head('Bilanz', 'So verteilt sich deine Woche') + statSeg() + nav(w === weekStart(today()) ? 'Diese Woche' : weekLabel(w), 'bil-nav') +
    '<div class="card col"><div class="row" style="align-items:baseline"><span class="big">' + hrs(S) + '</span><span class="grow muted">Std. verplant</span><span class="muted small">' + diff(df) + ' Std. zur Vorwoche</span></div><p>' + esc(say) + '</p></div>' +
    '<div class="card list">' + A.map(a => { const m = cur[a.id] || 0; return '<div class="bz" style="' + cv(a.id) + '">' + ic(a.id) + '<b style="font-weight:500">' + esc(a.name) + '</b><span class="v">' + hrs(m) + (a.goal ? ' / ' + a.goal : '') + ' Std. <small>' + (m || old[a.id] ? diff(m - (old[a.id] || 0)) : '') + '</small></span><div class="track"><i style="width:' + m / max * 100 + '%"></i>' + (a.goal ? '<u style="left:calc(' + a.goal * 60 / max * 100 + '% - 2px)"></u>' : '') + '</div></div>'; }).join('') + '</div>' +
    '<p class="muted small">Die kleine Zahl ist der Unterschied zur Vorwoche. Wochenziele setzt du unter Profil → Bereiche.</p>';
}

const row = (act, icon, t, s, r) => '<button class="lrow" data-act="' + act + '">' + ic(icon) + '<span class="grow"><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</span>' + (r ? '<span class="r">' + r + '</span>' : '') + ic('chev') + '</button>';
export function vProfile() {
  const a = X.cloud.auth, lk = hamLook(X.up, today()), s = X.sync, old = a ? importOld(X.up) : { events: [], tasks: [] }, nOld = old.events.length + old.tasks.length, plan = X.up.chunks.core;
  let h = head('Profil');
  h += '<div class="card col"><div class="hamc"><button class="hamc-h" data-act="ham" aria-label="' + esc(lk.name) + ' antippen">' + hamSvg(lk.st, 'happy', '', lk.o) + '</button><div class="grow"><h3>' + esc(lk.name) + '</h3><p class="muted small">' + HAM_ST[lk.st][1] + (X.up.pub ? ' · Level ' + X.up.pub.lv : '') + (streakNow() ? ' · 🔥 ' + streakNow() + (streakNow() === 1 ? ' Tag' : ' Tage') : '') + '</p><p class="muted small">' + (a ? 'Aussehen änderst du in Upcurve.' : 'Melde dich an, dann kommt dein Hamster aus Upcurve.') + '</p></div></div><label class="sw"><span>Hamster zeigen</span><input type="checkbox" data-cfg="ham"' + (store.cfg('ham', true) ? ' checked' : '') + '></label></div>';
  h += sec('Konto', '', '<div class="card list">' + row('account', 'cloud', a ? esc(a.email || 'Angemeldet') : 'Mit Upcurve verbinden', a ? (s.err ? '<span class="od">' + esc(s.err) + '</span>' : s.st === 'off' ? 'Offline, wird nachgeholt' : 'Abgleich aktiv') : 'Trainings, Streak und Hamster holen, Termine sichern') + (nOld && !store.cfg('oldDone', false) ? row('old', 'save', 'Alte Planer-Einträge übernehmen', nOld + (nOld === 1 ? ' Eintrag' : ' Einträge') + ' in Upcurve gefunden') : '') + '</div>' +
    (a && X.up.at && !X.up.pub ? '<p class="muted small">Level und Streak fehlen noch: Öffne in Upcurve einmal den Bereich „Freunde“, dann erscheinen sie hier.</p>' : ''));
  const pr = X.pair, nb = bdays().length, nt = templates().length, wp = store.cfg('wx', null);
  h += sec('Planen', '', '<div class="card list">' + row('pair', 'freundin', 'Gemeinsamer Kalender', !paired() ? 'Einzelne Termine gegenseitig teilen' : pr && pr.st === 'ok' ? 'Verbunden mit ' + esc(pr.n || 'der anderen Person') : pr && (pr.st === 'rules' || pr.st === 'err') ? '<span class="od">Prüfen</span>' : 'Warte auf die andere Person') + row('bdays', 'gift', 'Geburtstage', nb ? nb + ' eingetragen' : 'Mit Erinnerung und Geschenkideen') + row('tpls', 'copy', 'Vorlagen', nt ? nt + ' gespeichert' : 'Für Termine, die oft vorkommen') + row('orte', 'pin', 'Orte', places().length ? places().length + ' angelegt' : 'Aufgaben melden sich, wenn du da bist') + row('wx', 'sun', 'Wetter', wp ? esc(wp.n) : 'Ort festlegen') + '</div>');
  h += sec('Einstellungen', '', '<div class="card list">' + row('areas', 'tag', 'Bereiche', 'Name, Farbe, Wochenziel') + (plan ? row('gymtimes', 'gym', 'Gym-Uhrzeiten', 'Wann du an welchem Tag trainierst') : '') + row('untis', 'schule', 'Untis', !X.un ? 'Stundenplan und Entfall automatisch holen' : X.un.err ? '<span class="od">' + esc(X.un.err) + '</span>' : 'Verbunden, Stand ' + relDay(ymd(X.un.at), today()) + ' ' + toTime(new Date(X.un.at).getHours() * 60 + new Date(X.un.at).getMinutes())) + (X.un && X.un.abs ? row('absent', 'tasks', 'Fehlzeiten', (n => (n ? n + ' noch offen' : 'Alles entschuldigt'))(X.un.abs.filter(a => !a.ok).length)) : '') + row('mail', 'mail', 'Mails', mailState()) + row('reminders', 'bell', 'Erinnerungen', canRemind() ? '' : 'Nur in der Android-App') + row('lock', 'lock', 'App-Sperre', 'Mit Fingerabdruck öffnen', rd('planer.lock', false) ? 'An' : 'Aus') + row('look', 'moon', 'Aussehen', '', store.cfg('look', 'dark') === 'light' ? 'Hell' : 'Dunkel') + '</div>');
  h += sec('Backup', '', '<div class="card col"><p class="muted small">Speichert alle Termine, Aufgaben und Einstellungen in einer Datei.</p><div class="row"><button class="btn grow" data-act="export">Exportieren</button><button class="btn grow" data-act="import">Importieren</button></div></div>');
  return h + '<p class="muted small" style="text-align:center">Planer ' + VERSION + '</p>';
}
