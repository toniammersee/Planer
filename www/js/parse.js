/* Schnelleingabe: feste Regeln, kein Netz. „Volleyball Fr 18–20 jede Woche“ -> Felder.
   Erkanntes wird aus dem Text genommen, der Rest ist der Titel. */
import { addDays, dow, ymd, nowMin, toTime, isDay, p2, weekStart } from './dates.js';

const L = '(?<![\\p{L}\\p{N}])', R = '(?![\\p{L}\\p{N}])';
const rx = s => new RegExp(L + '(?:' + s + ')' + R, 'iu');
const WDS = [['sonntags?', 'so'], ['montags?', 'mo'], ['dienstags?', 'di'], ['mittwochs?', 'mi'], ['donnerstags?', 'do'], ['freitags?', 'fr'], ['samstags?|sonnabends?', 'sa']];
const WDP = WDS.map(w => w.join('|')).join('|');
const wdOf = t => WDS.findIndex(w => new RegExp('^(?:' + w.join('|') + ')$', 'i').test(t));
const MONS = ['jan(?:uar)?', 'feb(?:ruar)?', 'mär(?:z)?|maerz', 'apr(?:il)?', 'mai', 'juni?', 'juli?', 'aug(?:ust)?', 'sep(?:t(?:ember)?)?', 'okt(?:ober)?', 'nov(?:ember)?', 'dez(?:ember)?'];

const NUM = ['eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const SUBJ = 'schule|unterricht|mathe(?:matik)?|deutsch|englisch|französisch|spanisch|latein|italienisch|bio(?:logie)?|chemie|physik|geschichte|geo(?:graphie|grafie)?|erdkunde|informatik|wirtschaft|politik|sozialkunde|religion|ethik|kunst|musik|philosophie|vokabeln|hausaufgaben?|klausur(?:en)?|schulaufgabe|referat|seminar|lernen|abi(?:tur)?';
/* Reihenfolge zählt: Eindeutiges zuerst */
const AREA = [
  ['volley', 'volleyball|beachvolleyball|beachen|volley|spieltag'],
  ['gym', 'gym|fitness(?:studio)?|krafttraining|workout|push|pull|beintag|oberkörper|unterkörper'],
  ['freundin', 'freundin|date|jahrestag'],
  ['arbeit', 'arbeit(?:en)?|schicht|job|nebenjob|frühschicht|spätschicht|nachtschicht|meeting'],
  ['familie', 'familie(?:nfeier)?|mama|papa|mutter|vater|eltern|oma|opa|bruder|schwester|tante|onkel|cousin|cousine'],
  ['freunde', 'freunde|freunden|kumpels?|jungs|mädels|party|feiern'],
  ['schule', SUBJ]
];
const EXAM = 'klausur|prüfung|schulaufgabe|kurzarbeit|stegreifaufgabe|ex|abfrage|test';
const DUE = 'abgabe|abgeben';

export function guessArea(text) {
  for (const [id, p] of AREA) if (rx(p).test(text)) return id;
  if (rx(EXAM + '|' + DUE).test(text)) return 'schule';
  return 'sonst';
}

export function parseQuick(text, now = new Date()) {
  let t = ' ' + String(text || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim() + ' ';
  const today = ymd(now), o = { type: '', title: '', area: 'sonst', day: '', dayEnd: '', start: '', end: '', rep: null, kind: '', prio: 0 };
  /* Stück suchen, herausnehmen, Treffer liefern */
  const take = (src, ok) => {
    const m = t.match(src instanceof RegExp ? src : rx(src));
    if (!m || (ok && !ok(m))) return null;
    t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length);
    return m;
  };
  /* Gesprochenes und Ausgeschriebenes: „um halb sieben“, „viertel nach acht“, „18 Uhr 30“, „Samstag Abend um acht“ */
  const num = w => (/^\d+$/.test(w) ? +w : NUM.indexOf(w.toLowerCase()) + 1), NW = '(\\d{1,2}|' + NUM.slice().reverse().join('|') + ')', sub = (re, f) => { t = t.replace(new RegExp(L + re + R, 'giu'), f); };
  sub('viertel (vor|nach) ' + NW + '(?: uhr)?', (_, a, h) => 'um ' + (/vor/i.test(a) ? (num(h) + 23) % 24 + ':45' : num(h) + ':15') + ' Uhr');
  sub('von ' + NW + '(?: uhr)? bis ' + NW + '(?: uhr)?(?=\\s*(?:$|[^\\s.\\d]))', (x, a, b) => (/\d/.test(a + b) ? x : 'von ' + num(a) + ' bis ' + num(b) + ' Uhr'));
  sub('(um|ab|gegen|halb|bis) (' + NUM.join('|') + ')(?: uhr)?', (x, a, h) => (a.toLowerCase() === 'bis' ? x : a + ' ' + num(h) + (/halb/i.test(a) ? '' : ' Uhr')));
  sub('(' + NUM.join('|') + ') uhr', (_, h) => num(h) + ' Uhr'); sub('(\\d{1,2}) uhr ([0-5]\\d)', '$1:$2 Uhr');
  let pm = false;
  sub('(heute|morgen|übermorgen|' + WDP + ')\\s?(früh|vormittag|mittag|nachmittag|abend|nacht)', (_, a, b) => { if (/abend|nachmittag/i.test(b)) pm = true; return a; });
  sub('(?:abends|nachmittags|am (?:abend|nachmittag))', () => { pm = true; return ''; }); sub('(?:morgens|vormittags|am vormittag)', '');
  t = ' ' + t.replace(/\s+/g, ' ').trim() + ' ';
  const raw = t;
  if (/!{1,3}\s*$/.test(t) || rx('wichtig').test(t)) { o.prio = 1; take('wichtig'); t = t.replace(/!+\s*$/, ' '); }
  if (take(/^\s*(?:aufgabe|to-?do|task)\s*:?(?=\s)/i)) o.type = 'task';
  else if (rx('hausaufgaben?|erledigen').test(t) && !o.type) o.type = 'task';

  /* Wiederholung */
  let weekly = false, n = 1;
  if (take('jeden tag|täglich')) o.rep = { f: 'daily', wd: [], n: 1, until: '' };
  if (take('(?:alle|jede) (?:zwei|2|zweite) wochen?|zweiwöchentlich|14-tägig')) { weekly = true; n = 2; }
  if (take('jede woche|wöchentlich|jeweils')) weekly = true;

  /* Datum */
  const year = (d, m, y) => {
    if (y) { const s = (y.length === 2 ? '20' + y : y) + '-' + p2(m) + '-' + p2(d); return isDay(s) ? s : ''; }
    for (let k = 0; k < 5; k++) { const s = (now.getFullYear() + k) + '-' + p2(m) + '-' + p2(d); if (isDay(s) && s >= today) return s; }
    return '';
  };
  const D = '(\\d{1,2})\\.\\s?(\\d{1,2})\\.?((?:20)?\\d\\d)?', noClock = '(?!\\s*(?:uhr|h)(?![\\p{L}]))';
  let m = take(new RegExp('(?<![\\p{L}\\p{N}.:])(?:vom |von )?(?:(\\d{1,2})\\.(?:(\\d{1,2})\\.)?((?:20)?\\d\\d)?)\\s?(?:-|bis)\\s?' + D + '(?![\\p{L}\\p{N}:])' + noClock, 'iu'),
    x => year(x[4], x[5], x[6]) && isDay('2024-' + p2(x[2] || x[5]) + '-' + p2(x[1])));
  if (m) {
    o.dayEnd = year(m[4], m[5], m[6]);
    let s = o.dayEnd.slice(0, 4) + '-' + p2(m[2] || m[5]) + '-' + p2(m[1]);
    if (s > o.dayEnd) s = (+o.dayEnd.slice(0, 4) - 1) + s.slice(4);
    if (isDay(s) && s < o.dayEnd) o.day = s; else { o.day = o.dayEnd; o.dayEnd = ''; }
  }
  if (!o.day && (m = take(new RegExp('(?<![\\p{L}\\p{N}.:])(?:am |bis |zum )*' + D + '(?![\\p{L}\\p{N}:])' + noClock, 'iu'), x => year(x[1], x[2], x[3])))) o.day = year(m[1], m[2], m[3]);
  if (!o.day) for (let i = 0; i < 12 && !o.day; i++) if ((m = take('(?:am |bis |zum )*(\\d{1,2})\\.? (?:' + MONS[i] + ')\\.?(?: (20\\d\\d))?', x => year(x[1], i + 1, x[2])))) o.day = year(m[1], i + 1, m[2]);
  if (!o.day && take('(?:bis )?übermorgen')) o.day = addDays(today, 2);
  if (!o.day && take('(?:bis )?morgen')) o.day = addDays(today, 1);
  if (!o.day && (m = take('(?:bis )?heute(?: (?:abend|nacht|nachmittag|mittag))?'))) o.day = today;
  if (!o.day && (m = take('in (\\d{1,3}|einem|zwei|drei) (tag(?:en)?|wochen?)'))) o.day = addDays(today, (+m[1] || { einem: 1, einer: 1, zwei: 2, drei: 3 }[m[1].toLowerCase()] || 1) * (/^w/i.test(m[2]) ? 7 : 1));

  /* Wochentage */
  const plural = new RegExp(L + '(?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)' + R, 'iu').test(t);
  const next = !o.day && !!take('nächste woche');
  let wd = [], range = false, wdDay = false;
  const pre = '(?:(jeden|jede) |(?:bis |am |zum |an |nächsten |nächster |diesen |kommenden )*)';
  /* „So“, „Do“, „Mi“ nur als Wochentag, wenn groß geschrieben */
  const cap = x => (!o.day || plural || x.map(w => w && wdOf(w)).includes(dow(o.day))) && x.filter(Boolean).every(w => w.length > 2 || /^\p{Lu}/u.test(w) || raw === raw.toLowerCase());
  if ((m = take(pre + '(' + WDP + ')\\.?\\s?(?:-|bis)\\s?(' + WDP + ')', x => cap([x[2], x[3]])))) {
    range = true; if (m[1]) weekly = true;
    for (let a = wdOf(m[2]), b = wdOf(m[3]), i = a; ; i = (i + 1) % 7) { wd.push(i); if (i === b) break; }
  } else if ((m = take(pre + '((?:' + WDP + ')\\.?(?:(?:,? und |, ?| ?\\+ ?| ?/ ?| )(?:' + WDP + '))*)', x => cap(x[2].split(/[^\p{L}]+/u).filter(w => wdOf(w) >= 0))))) {
    if (m[1]) weekly = true;
    m[2].split(/[^\p{L}]+/u).forEach(w => { const i = wdOf(w); if (i >= 0 && !wd.includes(i)) wd.push(i); });
  }
  if (plural || wd.length > 1) weekly = true;

  /* Uhrzeit */
  const HM = '(\\d{1,2})(?:[:.](\\d\\d))?', ok = (h, mi) => +h <= 24 && +(mi || 0) < 60, min = (h, mi) => (+h * 60 + +(mi || 0)) % 1440;
  const notPage = '(?<!(?:seiten?|s\\.|kapitel|kap\\.|nr\\.?|nummer|aufgaben?|übung(?:en)?|lektion|unit|klasse|teil)\\s?\\d*)';
  let s = -1, e = -1;
  if ((m = take(new RegExp('(?<![\\p{L}\\p{N}.:])' + notPage + '(?:von |um |ab )?' + HM + '\\s?(?:uhr|h)?\\s?(?:-|bis)\\s?' + HM + '(?![\\p{N}.:%€])(?:\\s?(?:uhr|h))?(?!\\p{L})', 'iu'), x => ok(x[1], x[2]) && ok(x[3], x[4])))) { s = min(m[1], m[2]); e = min(m[3], m[4]); }
  else if ((m = take('(?:um |ab |gegen )?halb (\\d{1,2})(?: uhr)?', x => +x[1] >= 1 && +x[1] <= 24))) s = min(m[1]) - 30;
  else if ((m = take('(?:um |ab |gegen )?' + HM + '\\s?(?:uhr|h)', x => ok(x[1], x[2]))) || (m = take('(?:um |ab |gegen )' + HM, x => ok(x[1], x[2]))) || (m = take('(\\d{1,2}):(\\d\\d)', x => ok(x[1], x[2])))) {
    s = min(m[1], m[2]);
    let q; if ((q = take('(?:für )?(\\d(?:[.,]5)?) (?:std\\.?|stunden?)'))) e = s + parseFloat(q[1].replace(',', '.')) * 60;
  }
  if (pm && s >= 60 && s < 720) { s += 720; if (e >= 0 && e < 720) e += 720; }
  if (s < 0 && s !== -1) s += 1440;
  if (s >= 0) { if (e < 0 || e % 1440 === s) e = s + 60; o.start = toTime(s); o.end = toTime(e); o.dayEnd = ''; }

  if (wd.length && !o.day) {
    let d = next ? addDays(weekStart(today), 7) : today;
    if (!next && wd.includes(dow(d)) && s >= 0 && s <= nowMin(now)) d = addDays(d, 1);
    while (!wd.includes(dow(d))) d = addDays(d, 1);
    o.day = d; wdDay = true;
  } else if (next) o.day = addDays(today, 7);
  if (weekly && !o.rep) o.rep = { f: 'weekly', wd: wd.length ? wd.slice().sort() : [dow(o.day || today)], n, until: '' };
  if (range && !o.start && !o.rep) o.dayEnd = '';

  if (rx(EXAM).test(t)) o.kind = 'exam'; else if (rx(DUE).test(t)) o.kind = 'due';
  o.area = guessArea(t);
  if (!o.type) o.type = o.day || o.start || o.rep ? 'event' : 'task';
  if (o.type === 'event' && !o.day) o.day = s >= 0 && s <= nowMin(now) && !(o.rep && o.rep.f === 'weekly') ? addDays(today, 1) : today;
  if (o.type === 'task') { o.start = o.end = o.dayEnd = ''; o.rep = null; o.kind = ''; }

  o.title = t.replace(/\s+/g, ' ').replace(/^[\s,;:.\-]+|[\s,;:\-]+$/g, '').replace(/^(?:um|am|bis|von)\s|\s(?:um|am|bis|von|ab)$/gi, '').trim();
  if (o.title) o.title = o.title[0].toUpperCase() + o.title.slice(1);
  return o;
}
