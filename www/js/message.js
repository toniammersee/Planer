/* Geteilte Nachricht -> Terminvorschlag. Der Nutzer prüft ihn immer vor dem Speichern. */
import { parseQuick } from './parse.js';
const HEAD = /^\s*\[?(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4}),?\s+\d{1,2}:\d\d(?::\d\d)?\]?\s*(?:-\s*)?[^:\n]{1,60}:\s*/;
const HI = /^(?:hey+|hi+|hallo|moin|servus|na|also|okay|ok|ja|du|bro|digga|leute)(?![\p{L}])[\s,!.]*/iu;
const ASK = /^(?:(?:wollen|sollen|können|gehen) wir(?: (?:uns|mal|vielleicht|zusammen))*|(?:hast|hättest) du (?:zeit|lust|bock)(?: auf)?|(?:lust|bock) auf|kommst du(?: mit)?|wie wär'?s mit|wie wäre es mit)(?![\p{L}])[\s,]*/iu;
export function parseMessage(text, now = new Date()) {
  const raw = String(text || '').trim().slice(0, 4000), m = raw.match(HEAD); let base = now;
  if (m) { const d = new Date(+(m[3].length === 2 ? '20' + m[3] : m[3]), m[2] - 1, +m[1], 12); if (d <= now && now - d < 60 * 864e5) base = d; }
  const body = raw.split('\n').map(l => l.replace(HEAD, '')).join('\n'), all = parseQuick(body.replace(/!+/g, ' '), base);
  const S = body.split(/\n+|[!?]+|(?<!\d)\.\s/).map(s => s.trim()).filter(Boolean), score = s => { const p = parseQuick(s, base); return (p.start ? 2 : 0) + (p.type === 'event' ? 1 : 0); };
  const best = S.reduce((a, s) => (score(s) > score(a) ? s : a), S[0] || '');
  let t = parseQuick(best, base).title, o; do { o = t; t = t.replace(HI, '').replace(ASK, ''); } while (o !== t);
  t = t.replace(/^(?:wir )?treffen (?:wir )?uns(?![\p{L}])/iu, 'Treffen').replace(/[\s,;:.?!]+$/, '').trim().slice(0, 100);
  return { ...all, type: 'event', title: t ? t[0].toUpperCase() + t.slice(1) : 'Termin', found: all.type === 'event', note: raw };
}
