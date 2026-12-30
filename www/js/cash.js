/* Geld: Auszahlung und Übertrag, andere Einnahmen, Wochenbudget, Jahresübersicht, Umsätze einlesen */
import { store, X, ui, today, esc, ic, minNow, pay, spends, abos, incomes, payouts, budget } from './ctx.js';
import { wrap, inp, errLine } from './form.js';
import { uid } from './events.js';
import { euro, shifts, sum, wageIn, wageBook } from './money.js';
import { catName, cleanIncome, compare, guessCat, incomeIn, monthSpend, topShops, total, weekBudget } from './spend.js';
import { decode, parseCsv, parseShot, parseSpend, review } from './bank.js';
import { MON, addDays, addMonth, isDay, parseDay, relDay, shortDay, weekStart, ymd } from './dates.js';

const dec = s => (String(s).trim() ? +String(s).replace(',', '.') : NaN), com = v => String(v).replace('.', ',');
const mon = m => MON[+m.slice(5, 7) - 1], first = m => m + '-01', last = m => addDays(addMonth(m, 1) + '-01', -1);
const sec = (t, r, b) => '<section><div class="sec-h"><h3>' + t + '</h3>' + (r ? '<small>' + r + '</small>' : '') + '</div>' + b + '</section>';
const earned = m => { const w = wageIn(pay(), m); return w ? sum(shifts(store.events, first(m), last(m), today(), minNow()).filter(x => x.done)) / 60 * w : 0; };
export const book = m => wageBook(payouts(), earned, m);
/* Was im Monat hereinkam: die Auszahlung, sonst der erarbeitete Lohn, dazu andere Einnahmen */
const incomeOf = m => total(incomeIn(incomes(), first(m), last(m), today())), moneyIn = m => { const b = book(m); return Math.round(((b.paid == null ? b.earned : b.paid) + incomeOf(m)) * 100) / 100; };

/* ---------- Teile der Ansichten ---------- */
const restText = (b, m) => (b.over ? 'Das sind ' + euro(b.over) + ' mehr als gerechnet.' : b.rest ? euro(b.rest) + ' fehlen noch und gehen mit in den ' + mon(addMonth(m, 1)) + '.' : b.miss ? euro(b.miss) + ' fehlen, werden aber nicht übertragen.' : 'Das passt genau.');
export function payoutHtml(m) {
  const b = book(m); if (!b.due && b.paid == null) return '';
  return (b.carry ? '<p>Dazu kommen ' + euro(b.carry) + ' aus dem ' + mon(addMonth(m, -1)) + ', zusammen ' + euro(b.due) + '.</p>' : '') + (b.paid == null ? '' : '<p>Ausgezahlt: <b>' + euro(b.paid) + '</b>. ' + restText(b, m) + '</p>') + '<button class="btn" data-act="lo" data-m="' + m + '">' + (b.paid == null ? 'Auszahlung eintragen' : 'Auszahlung ändern') + '</button>';
}
export function incomeView(from, to) {
  const l = incomeIn(incomes(), from, to, today());
  return sec('Andere Einnahmen', l.length ? euro(total(l)) : '', (l.length ? '<div class="card list">' + l.map(x => '<button class="lrow" data-act="inc" data-id="' + esc(x.id) + '"><span class="grow"><b>' + esc(x.t) + '</b><small>' + relDay(x.day, today()) + (x.rep ? ' · jeden Monat' : '') + '</small></span><span class="r">+' + euro(x.amt) + '</span></button>').join('') + '</div>' : '') + '<button class="btn" data-act="inc">Einnahme eintragen</button>');
}
/* Übriges Geld im Monat; null ohne Lohn und Einnahmen */
export const leftOf = (m, S) => { const i = incomeOf(m); return wageIn(pay(), m) || i || book(m).paid != null ? Math.round((moneyIn(m) - S) * 100) / 100 : null; };
export const week = () => { const t = today(), max = budget(); return max ? weekBudget(spends(), max, weekStart(t), t) : null; };
export function budgetHtml() {
  const w = week(); if (!w) return '';
  return '<button class="card bud" data-act="bud"><span class="row"><b class="grow">Diese Woche</b><span>' + euro(w.sum) + ' von ' + euro(w.max) + '</span></span><span class="track' + (w.left < 0 ? ' over' : '') + '"><i style="width:' + Math.min(100, w.sum / w.max * 100) + '%"></i></span><small class="muted">' + (w.left < 0 ? euro(-w.left) + ' über deinem Budget' : 'Noch ' + euro(w.left) + (w.days > 1 && w.left ? ', das sind ' + euro(w.perDay) + ' am Tag' : ' bis Sonntag')) + '</small></button>';
}
export function budgetTalk() {
  const w = week(); if (!w) return '';
  return w.left < 0 ? 'Dein Wochenbudget ist um ' + euro(-w.left) + ' überzogen. Ab Montag geht’s neu los!' : w.sum >= w.max * .8 ? 'Vorsicht, von deinem Wochenbudget sind nur noch ' + euro(w.left) + ' da!' : 'Diese Woche hast du noch ' + euro(w.left) + ' übrig.' + (w.days > 1 ? ' Das sind ' + euro(w.perDay) + ' am Tag.' : '');
}
export function compareText(from, to) {
  const c = compare(spends(), abos(), from, to, today()); if (!c) return ''; const m = mon(c.prev);
  return '<p>' + (c.diff ? euro(Math.abs(c.diff)) + (c.diff < 0 ? ' weniger' : ' mehr') + ' als ' : 'Genauso viel wie ') + (c.part ? 'zur selben Zeit im ' : 'im ') + m + (c.cat ? ', vor allem bei ' + c.cat[0] + ' (' + (c.cat[1] < 0 ? '−' : '+') + euro(Math.abs(c.cat[1])) + ')' : '') + '.</p>';
}
export function shopsHtml(l) {
  const T = topShops(l); return T.length < 2 ? '' : sec('Wo dein Geld hingeht', '', '<div class="card">' + T.map(x => '<div class="ct-r"><span>' + esc(x.t) + ' <small class="muted">' + (x.n === 1 ? 'einmal' : x.n + '-mal') + '</small></span><b>' + euro(x.sum) + '</b><div class="track"><i style="width:' + x.sum / T[0].sum * 100 + '%"></i></div></div>').join('') + '</div>');
}

/* ---------- Fenster ---------- */
const loOut = () => { const d = ui.sheet.d, amt = dec(d.amt); if (!(amt >= 0)) return ''; return restText(wageBook({ ...payouts(), [d.m]: { amt, end: d.end } }, earned, d.m), d.m); };
function yearData(y) {
  const t = today(), out = [];
  for (let i = 1; i <= 12; i++) { const m = y + '-' + String(i).padStart(2, '0'); if (first(m) > t) break; const a = moneyIn(m), b = total(monthSpend(spends(), abos(), first(m), last(m), t)); out.push({ m, a, b, s: Math.round((a - b) * 100) / 100 }); }
  return out;
}
const minus = v => (v < 0 ? '−' : '') + euro(Math.abs(v));
const KINDS = [['out', 'Ausgabe'], ['in', 'Einnahme'], ['pay', 'Lohn']];
const bankRow = (r, i, shot) => '<div class="br' + (r.on ? '' : ' offb') + '"><input type="checkbox" data-b="on" data-i="' + i + '"' + (r.on ? ' checked' : '') + ' aria-label="' + esc(r.t) + ' übernehmen"><div class="grow"><input class="bi" data-b="t" data-i="' + i + '" value="' + esc(r.t) + '" maxlength="80" aria-label="Name"><small class="muted">' + (shot ? '' : shortDay(r.day) + ' · ') + (r.kind === 'out' ? catName(guessCat(r.t, spends())) : '') + (r.dup ? (r.kind === 'out' ? ' · ' : '') + 'steht wohl schon drin' : '') + '</small>' +
  (shot || r.kind !== 'out' ? '<div class="row bk">' + (shot ? '<input class="in" type="date" data-b="day" data-i="' + i + '" value="' + r.day + '" aria-label="Datum">' : '') + '<select class="in" data-b="kind" data-i="' + i + '" aria-label="Art">' + KINDS.map(k => '<option value="' + k[0] + '"' + (r.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>').join('') + '</select>' + (r.kind === 'pay' ? '<select class="in" data-b="m" data-i="' + i + '" aria-label="Lohn für">' + [addMonth(r.day.slice(0, 7), -1), r.day.slice(0, 7)].map(m => '<option value="' + m + '"' + (r.m === m ? ' selected' : '') + '>für ' + mon(m) + '</option>').join('') + '</select>' : '') + '</div>' : '') + '</div><b class="' + (r.kind === 'out' ? '' : 'plus') + '">' + (r.kind === 'out' ? '' : '+') + euro(r.amt) + '</b></div>';
const bankBtn = s => { const n = s.rows.filter(r => r.on).length; return n ? n === 1 ? '1 Buchung übernehmen' : n + ' Buchungen übernehmen' : 'Nichts ausgewählt'; };

export const CASH = {
  lo: s => {
    const d = s.d, b = book(d.m), r = (t, v) => '<div class="lrow"><span class="grow">' + t + '</span><b>' + euro(v) + '</b></div>';
    return wrap('Lohn für ' + mon(d.m), '<div class="card list">' + r('Erarbeitet', b.earned) + (b.carry ? r('Übertrag aus dem ' + mon(addMonth(d.m, -1)), b.carry) + r('Zusammen', b.due) : '') + '</div>' + inp('Wirklich ausgezahlt in Euro', 'amt', d, 'text', 'inputmode="decimal" autocomplete="off"') + '<p id="loout" aria-live="polite">' + loOut() + '</p><label class="sw"><span>Rest nicht übertragen<br><small class="muted">zum Beispiel, wenn es Abzüge waren</small></span><input type="checkbox" data-d="end"' + (d.end ? ' checked' : '') + '></label>' + errLine(s) + '<div class="row">' + (b.paid == null ? '' : '<button class="btn danger" data-act="lo-del">Löschen</button>') + '<button class="btn primary grow" data-act="lo-save">Speichern</button></div>');
  },
  inc: s => { const d = s.d; return wrap(d.id ? 'Einnahme' : 'Neue Einnahme', '<div class="g2">' + inp('Betrag in Euro', 'amt', d, 'text', 'inputmode="decimal" autocomplete="off"') + inp('Datum', 'day', d, 'date') + '</div>' + inp('Wovon', 't', d, 'text', 'maxlength="80" autocomplete="off" placeholder="Taschengeld, Geschenk, Verkauf"') + '<label class="sw"><span>Jeden Monat</span><input type="checkbox" data-d="rep" data-re="1"' + (d.rep ? ' checked' : '') + '></label>' + (d.rep ? inp('Bis (optional)', 'end', d, 'date') : '') + errLine(s) + '<div class="row">' + (d.id ? '<button class="btn danger" data-act="x-del">Löschen</button>' : '') + '<button class="btn primary grow" data-act="inc-save">Speichern</button></div>'); },
  bud: s => wrap('Wochenbudget', '<p>Wie viel willst du pro Woche höchstens ausgeben? Die Woche geht von Montag bis Sonntag. Abos zählen nicht mit.</p>' + inp('Euro pro Woche', 'w', s.d, 'text', 'inputmode="decimal" autocomplete="off"') + errLine(s) + '<div class="row">' + (budget() ? '<button class="btn danger" data-act="bud-del">Entfernen</button>' : '') + '<button class="btn primary grow" data-act="bud-save">Speichern</button></div>'),
  year: s => {
    const d = s.d, l = yearData(d.y), has = l.filter(x => x.a || x.b), max = Math.max(1, ...l.map(x => Math.max(x.a, x.b))), A = total(l.map(x => ({ amt: x.a }))), B = total(l.map(x => ({ amt: x.b }))), x = l.find(y => y.m === d.m) || has[has.length - 1], h = v => (v ? Math.max(2, v / max * 130) : 0);
    return wrap('Jahresübersicht', '<div class="daynav"><button class="ib" data-act="year-nav" data-n="-1" aria-label="Zurück">' + ic('back') + '</button><b>' + d.y + '</b><button class="ib" data-act="year-nav" data-n="1" aria-label="Weiter"' + (d.y >= +today().slice(0, 4) ? ' disabled' : '') + '>' + ic('chev') + '</button></div>' + (!has.length ? '<p class="empty">Für ' + d.y + ' steht noch nichts drin.</p>' :
      '<div class="card col"><div class="row parts"><div class="grow"><small>Eingenommen</small><b>' + euro(A) + '</b></div><div class="grow"><small>Ausgegeben</small><b>' + euro(B) + '</b></div><div class="grow"><small>Gespart</small><b>' + minus(Math.round((A - B) * 100) / 100) + '</b></div></div>' +
      '<div class="yr"><span class="yr-m">' + euro(max) + '</span>' + MON.map((n, i) => { const y = l[i]; return '<button class="yr-c" data-act="year-m" data-m="' + (y ? y.m : '') + '"' + (y ? '' : ' disabled') + ' aria-pressed="' + !!(y && y === x) + '" aria-label="' + n + (y ? ': ' + euro(y.a) + ' eingenommen, ' + euro(y.b) + ' ausgegeben' : '') + '"><span><i class="ya" style="height:' + h(y ? y.a : 0) + 'px"></i><i class="yb" style="height:' + h(y ? y.b : 0) + 'px"></i></span><small>' + n[0] + '</small></button>'; }).join('') + '</div><p class="small yr-k"><i class="ya"></i>Eingenommen<i class="yb"></i>Ausgegeben</p>' +
      '<p aria-live="polite"><b>' + mon(x.m) + ':</b> ' + euro(x.a) + ' eingenommen, ' + euro(x.b) + ' ausgegeben, ' + (x.s < 0 ? euro(-x.s) + ' zu viel.' : euro(x.s) + ' gespart.') + '</p></div>' +
      '<table class="yt"><thead><tr><th>Monat</th><th>Ein</th><th>Aus</th><th>Gespart</th></tr></thead><tbody>' + has.map(y => '<tr><td>' + mon(y.m) + '</td><td>' + euro(y.a) + '</td><td>' + euro(y.b) + '</td><td>' + minus(y.s) + '</td></tr>').join('') + '</tbody></table>'));
  },
  take: s => wrap('Umsätze einlesen', (s.busy ? '<p class="muted" role="status">Einen Moment …</p>' : '') + '<h3>Screenshot</h3>' + (s.native ? '<p>Mach in deiner Bank-App einen Screenshot von den Umsätzen. Wähle ihn hier aus oder teile ihn direkt mit dem Planer. Das Bild bleibt auf deinem Handy.</p><button class="btn primary" data-act="take-shot"' + (s.busy ? ' disabled' : '') + '>Screenshot auswählen</button>' : '<p>Das geht nur in der Android-App.</p>') +
    '<h3>Datei von der Bank</h3><p>Lade im Online-Banking deine Umsätze als CSV-Datei herunter. Bei comdirect findest du das unter Konto & Karte, Umsätze, ganz unten auf der Seite.</p><button class="btn' + (s.native ? '' : ' primary') + '" data-act="take-csv"' + (s.busy ? ' disabled' : '') + '>Datei auswählen</button>' + errLine(s) + '<p class="muted small">Du siehst danach alle Buchungen und entscheidest, welche übernommen werden.</p>'),
  bank: s => wrap('Stimmt das so?', '<p class="muted small">' + (s.shot ? 'Prüfe Namen, Datum und Beträge, bevor du sie übernimmst. ' : '') + (s.gone ? (s.gone === 1 ? 'Eine Buchung hast' : s.gone + ' Buchungen hast') + ' du schon einmal eingelesen, sie fehlt hier. '.replace('sie fehlt', s.gone === 1 ? 'sie fehlt' : 'sie fehlen') : '') + (s.open ? 'Noch nicht gebuchte Umsätze sind nicht dabei. ' : '') + 'Umbuchungen zwischen deinen eigenen Konten wählst du am besten ab.</p><button class="link" data-act="bank-all" style="align-self:flex-start">' + (s.rows.some(r => r.on) ? 'Alle abwählen' : 'Alle auswählen') + '</button><div class="card">' + s.rows.map((r, i) => bankRow(r, i, s.shot)).join('') + '</div>' + errLine(s) + '<button class="btn primary stick" id="bankgo" data-act="bank-save">' + bankBtn(s) + '</button>')
};

/* ---------- Eingaben ---------- */
/* true = hier erledigt */
export function cashInput(el, k) {
  const s = ui.sheet; if (!s) return false;
  if (s.t === 'lo') { document.querySelector('#loout').textContent = loOut(); return true; }
  if (s.t !== 'bank' || !el.dataset.b) return false;
  const r = s.rows[+el.dataset.i], b = el.dataset.b; if (!r) return true;
  if (b === 'on') { r.on = el.checked; el.closest('.br').classList.toggle('offb', !r.on); document.querySelector('#bankgo').textContent = bankBtn(s); } else r[b] = el.value;
  if (b === 'kind' && r.kind === 'pay' && !r.m) r.m = +r.day.slice(8) <= 20 ? addMonth(r.day.slice(0, 7), -1) : r.day.slice(0, 7);
  if (b === 'kind') { r.dup = false; k.paint(); } return true;
}
function show(k, rows, x) {
  const R = review(rows.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)), spends(), incomeIn(incomes(), '2000-01-01', today(), today()), new Set(Object.keys(payouts())), new Set(store.d.core.map(c => c.id)));
  if (!R.rows.length) return k.fail(R.gone ? 'Alles aus dieser Datei hast du schon eingelesen.' : x.shot ? 'Auf dem Bild habe ich keine Beträge gefunden. Achte darauf, dass Händler und Betrag gut zu sehen sind.' : 'In der Datei stehen keine gebuchten Umsätze.');
  k.open('bank', {}, { ...R, ...x });
}
const files = (accept, many) => new Promise(ok => { const f = document.createElement('input'); f.type = 'file'; f.accept = accept; f.multiple = !!many; f.onchange = () => ok([...f.files]); f.click(); });
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(f); });
const SHOTERR = { LOAD: 'Google lädt die Texterkennung gerade noch herunter. Versuch es in ein paar Minuten mit Internet noch einmal.', IMG: 'Das Bild lässt sich nicht öffnen.' };
/* Ein mit dem Planer geteilter Screenshot */
export function sharedShot(k, e) { k.open('take', {}, { native: true }); if (e.err) return k.fail(SHOTERR[e.err] || 'Die Texterkennung hat nicht geklappt.'); show(k, parseShot(e.lines || [], today()), { shot: true }); }
/* Antwort auf die Abendfrage, zum Beispiel „7,50 Döner“ */
export function spendAnswer(k, text, day) {
  if (/^\s*(nein|nichts|nix|ne|nö|nee|keine?|0)\s*[.!]*\s*$/i.test(text)) return k.toast('Stark, nichts ausgegeben! 🎉'); const l = parseSpend(text), d = isDay(day) && day <= today() ? day : today();
  if (!l.length) return k.acts.spend({ dataset: { day: d } });
  if (store.put({ core: l.map(x => ({ id: 'ag:' + uid(), val: { t: x.t, amt: x.amt, cat: guessCat(x.t, spends()), day: d, auto: false } })) })) k.toast(l.length === 1 ? euro(l[0].amt) + ' für ' + l[0].t + ' eingetragen' : l.length + ' Ausgaben eingetragen', true);
}

/* ---------- Aktionen ---------- */
export const cashActs = k => ({
  lo: el => { const m = el.dataset.m, p = payouts()[m]; k.open('lo', { m, amt: p ? com(p.amt) : '', end: !!(p && p.end) }); },
  'lo-save': () => { const d = ui.sheet.d, v = dec(d.amt); if (!(v >= 0 && v <= 1e6)) return k.fail('Gib ein, wie viel du bekommen hast.'); store.setCfg('lo:' + d.m, { amt: Math.round(v * 100) / 100, end: !!d.end }); const t = restText(book(d.m), d.m); k.close(); k.toast(t); },
  'lo-del': () => { store.put({ core: [{ id: 'lo:' + ui.sheet.d.m, del: true }] }); k.close(); k.toast('Auszahlung gelöscht', true); },
  inc: el => { const x = incomes().find(y => y.id === el.dataset.id); k.open('inc', x ? { ...x, amt: com(x.amt) } : { id: '', amt: '', t: '', day: ui.mon.slice(0, 7) === today().slice(0, 7) ? today() : ui.mon.slice(0, 8) + '01', rep: false, end: '' }); },
  'inc-save': () => { const d = ui.sheet.d; if (!(dec(d.amt) > 0 && dec(d.amt) <= 1e6)) return k.fail('Gib einen Betrag ein, zum Beispiel 20.'); if (!isDay(d.day)) return k.fail('Wähle ein Datum.'); if (d.rep && d.end && d.end < d.day) return k.fail('Das Ende liegt vor dem Anfang.'); const v = cleanIncome('x', { ...d, amt: dec(d.amt) }); delete v.id; store.put({ core: [{ id: d.id || 'ei:' + uid(), val: v }] }); ui.mon = v.day; k.close(); k.toast('Gespeichert', true); },
  bud: () => k.open('bud', { w: budget() ? com(budget()) : '' }),
  'bud-save': () => { const v = dec(ui.sheet.d.w); if (!(v > 0 && v <= 1e5)) return k.fail('Gib einen Betrag ein, zum Beispiel 40.'); store.setCfg('bud', { w: Math.round(v * 100) / 100 }); k.close(); k.toast('Wochenbudget gespeichert'); },
  'bud-del': () => { store.setCfg('bud', null); k.close(); k.toast('Wochenbudget entfernt'); },
  year: () => k.open('year', { y: +ui.mon.slice(0, 4), m: ui.mon.slice(0, 7) }), 'year-nav': el => { ui.sheet.d.y += +el.dataset.n; ui.sheet.d.m = ''; k.paint(); }, 'year-m': el => { ui.sheet.d.m = el.dataset.m; k.paint(); },
  take: () => k.open('take', {}, { native: k.native() }),
  'take-csv': async () => { const f = (await files('')) [0]; if (!f) return; if (f.size > 5e6) return k.fail('Die Datei ist zu groß.'); let r = null; try { r = parseCsv(decode(await f.arrayBuffer())); } catch (e) { /* unten */ } if (!r) return k.fail('Das ist keine Umsatzliste. Lade die Umsätze als CSV herunter, nicht als PDF.'); show(k, r.rows.slice(0, 1000), { open: r.open }); },
  'take-shot': async () => {
    const s = ui.sheet, l = await files('image/*', true); if (!l.length || ui.sheet !== s) return; s.busy = true; s.err = ''; k.paint(); const rows = [];
    try { for (const f of l.slice(0, 10)) { const n = parseShot((await window.Capacitor.Plugins.PlanerNative.ocr({ data: await b64(f) })).lines, today()); /* Überlappen sich zwei Bilder, zählt die Buchung einmal */ n.forEach(r => { if (!rows.some(o => o.f !== f && o.day === r.day && o.amt === r.amt && o.t === r.t)) rows.push({ ...r, f }); }); } } catch (e) { s.busy = false; if (ui.sheet === s) k.fail(SHOTERR[e.code] || 'Die Texterkennung hat nicht geklappt.'); return; }
    s.busy = false; if (ui.sheet === s) { k.paint(); show(k, rows, { shot: true }); }
  },
  'bank-all': () => { const s = ui.sheet, on = !s.rows.some(r => r.on); s.rows.forEach(r => { r.on = on; }); k.paint(); },
  'bank-save': () => {
    const s = ui.sheet, l = s.rows.filter(r => r.on), old = spends(), core = [], P = {}; if (!l.length) return k.fail('Wähle mindestens eine Buchung aus.'); if (l.some(r => !isDay(r.day))) return k.fail('Bei einer Buchung fehlt das Datum.');
    l.forEach(r => { const t = r.t.trim() || 'Buchung', id = r.key || uid(); if (r.kind === 'pay') P[r.m] = Math.round(((P[r.m] || 0) + r.amt) * 100) / 100; else core.push(r.kind === 'out' ? { id: 'ag:' + id, val: { t, amt: r.amt, cat: guessCat(t, old), day: r.day, auto: true } } : { id: 'ei:' + id, val: { t, amt: r.amt, day: r.day, rep: false, end: '' } }); });
    Object.keys(P).forEach(m => core.push({ id: 'lo:' + m, val: { amt: P[m], end: false } })); if (!store.put({ core })) return; ui.mon = l[0].day; ui.stat = 'money'; k.close(); k.go('stats'); k.toast(l.length === 1 ? '1 Buchung übernommen' : l.length + ' Buchungen übernommen', true);
  }
});
