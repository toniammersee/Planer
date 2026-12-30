/* Wichtige Mails aus Gmail. Abruf und Sortieren macht der Android-Teil (MailCheck.kt), hier ist die Anzeige.
   X.mail = {user, am, pm: Uhrzeit oder '', words, vip, from: {Adresse: 1|-1}, done: [], l: [{id, n, a, s, at, seen, imp, why}], at, err}
   Alles bleibt auf dem Gerät und kommt nicht ins Konto. */
import { X, ui, today, esc, ic, wr } from './ctx.js';
import { wrap, inp, errLine } from './form.js';
import { parseQuick } from './parse.js';
import { isTime, relDay, ymd } from './dates.js';
const PN = () => window.Capacitor.Plugins.PlanerNative, native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const WORDS = ['Rechnung', 'Mahnung', 'Frist', 'Termin', 'Vertrag', 'Kündigung', 'Bewerbung', 'Schule', 'Klausur', 'Abgabe', 'Schicht', 'Dienstplan', 'Sicherheit'];
const save = () => wr('planer.mail', X.mail), split = s => [...new Set(String(s).split(/[,;\n]/).map(x => x.trim().slice(0, 80)).filter(x => x.length > 1))].slice(0, 60);
const cfg = m => JSON.stringify({ am: m.am, pm: m.pm, words: m.words, vip: m.vip, from: m.from, done: m.done });
const ERR = { AUTH: 'Google hat den Zugang abgelehnt. Prüfe Adresse und App-Passwort.', NET: 'Gmail ist gerade nicht erreichbar. Prüfe die Internetverbindung.' };

export const isImp = m => { const f = X.mail.from[m.a]; return f ? f > 0 : !!m.imp; };
/* Auf Heute: wichtig, nicht abgehakt und ungelesen oder von heute */
export const mailsNow = () => (X.mail ? X.mail.l.filter(m => isImp(m) && !X.mail.done.includes(m.id) && (!m.seen || ymd(m.at) === today())) : []);
const when = at => { const d = ymd(at), t = new Date(at); return d === today() ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : relDay(d, today()); };
const mrow = m => '<button class="lrow' + (m.seen ? ' mread' : '') + '" data-act="mailv" data-id="' + esc(m.id) + '">' + ic('mail') + '<span class="grow"><b class="nt">' + esc(m.n) + '</b><small class="nt">' + esc(m.s) + '</small></span><span class="r">' + when(m.at) + '</span></button>';
export function mailHtml() {
  if (!X.mail) return ''; const l = mailsNow(), n = X.mail.l.length;
  return '<div class="card list">' + (X.mail.err === 'AUTH' ? '<button class="lrow" data-act="mail">' + ic('mail') + '<span class="grow"><b class="od">Gmail neu verbinden</b><small>Das App-Passwort gilt nicht mehr</small></span>' + ic('chev') + '</button>' : '') + l.slice(0, 5).map(mrow).join('') + '<button class="lrow" data-act="mails"><span class="grow"><small>' + (l.length > 5 ? 'Noch ' + (l.length - 5) + ' wichtige' : l.length ? 'Alle Mails der letzten Woche' : 'Keine neuen wichtigen Mails') + (n ? '' : '. Letzte Woche kam nichts an.') + '</small></span>' + ic('chev') + '</button></div>';
}
export const mailState = () => (!X.mail ? 'Die wichtigen auf einen Blick' : X.mail.err ? '<span class="od">' + (X.mail.err === 'AUTH' ? 'Neu verbinden' : 'Gerade nicht erreichbar') + '</span>' : [X.mail.am, X.mail.pm].filter(Boolean).length ? 'Nachricht um ' + [X.mail.am, X.mail.pm].filter(Boolean).join(' und ') + ' Uhr' : 'Ohne Nachricht');

const sw = (l, k, d) => '<label class="sw"><span>' + l + '</span><input type="checkbox" data-d="' + k + '" data-re="1"' + (d[k] ? ' checked' : '') + '></label>';
export const MAIL = {
  mail: s => {
    const d = s.d; if (!s.native) return wrap('Wichtige Mails', '<p>Das geht nur in der Android-App.</p>');
    if (!X.mail || X.mail.err === 'AUTH') return wrap('Gmail verbinden', '<p>Der Planer sucht die wichtigen Mails heraus und meldet sie dir gesammelt, zum Beispiel morgens.</p><ol class="steps"><li>Schalte bei Google die Bestätigung in zwei Schritten ein, falls sie noch aus ist.</li><li>Öffne <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">App-Passwörter</a> und leg eins mit dem Namen „Planer“ an.</li><li>Kopier die 16 Buchstaben hier hinein.</li></ol>' + inp('Gmail-Adresse', 'user', d, 'email', 'maxlength="200" autocomplete="off" autocapitalize="off"') + inp('App-Passwort (nicht dein normales Passwort)', 'pass', d, 'password', 'maxlength="40" autocomplete="off" autocapitalize="off"') + errLine(s) + '<button class="btn primary" data-act="mail-join"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Einen Moment …' : 'Verbinden') + '</button>' + (X.mail ? '<button class="btn danger" data-act="mail-off">Gmail trennen</button>' : '') + '<p class="muted small">Ein App-Passwort erlaubt vollen Zugriff auf dein Postfach. Der Planer liest damit nur Absender, Betreff und Uhrzeit. Er speichert es verschlüsselt auf diesem Handy, nicht in deinem Konto. Bei Google kannst du es jederzeit löschen.</p>');
    return wrap('Wichtige Mails', '<p class="muted small">' + esc(X.mail.user) + '</p>' + sw('Morgens melden', 'amOn', d) + (d.amOn ? inp('Uhrzeit morgens', 'am', d, 'time') : '') + sw('Abends melden', 'pmOn', d) + (d.pmOn ? inp('Uhrzeit abends', 'pm', d, 'time') : '') + '<label class="field"><span>Immer wichtig: Absender (mit Komma trennen)</span><textarea class="in" data-d="vip" maxlength="2000" placeholder="Zahnarzt, schule.de">' + esc(d.vip) + '</textarea></label><label class="field"><span>Wichtige Wörter im Betreff</span><textarea class="in" data-d="words" maxlength="2000">' + esc(d.words) + '</textarea></label>' + errLine(s) + '<button class="btn primary" data-act="mail-save">Speichern</button><p class="muted small">Die Nachricht kann ein paar Minuten später kommen. Werbung und Newsletter zählen nie als wichtig, außer du wählst den Absender selbst.</p><button class="btn danger" data-act="mail-off">Gmail trennen</button>');
  },
  mails: s => { const l = X.mail ? X.mail.l : [], a = l.filter(isImp), b = l.filter(m => !isImp(m)), v = s.d.v === 'rest' ? b : a; return wrap('Mails', '<div class="seg"><button data-act="mails-v" data-v="imp" aria-pressed="' + (s.d.v !== 'rest') + '">Wichtig (' + a.length + ')</button><button data-act="mails-v" data-v="rest" aria-pressed="' + (s.d.v === 'rest') + '">Aussortiert (' + b.length + ')</button></div>' + errLine(s) + '<div class="card list">' + (v.map(mrow).join('') || '<p class="empty">Hier ist nichts.</p>') + '</div><div class="row"><button class="btn grow" data-act="mail-now"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Einen Moment …' : 'Neu laden') + '</button><button class="btn grow" data-act="mail">Einstellungen</button></div><p class="muted small">Posteingang der letzten sieben Tage, höchstens 100 Mails.</p>'); },
  mailv: s => {
    const m = X.mail && X.mail.l.find(x => x.id === s.d.id); if (!m) return wrap('Mail', '<p>Diese Mail ist nicht mehr in der Liste.</p>'); const f = X.mail.from[m.a] || 0, i = isImp(m);
    return wrap('Mail', '<div class="card col"><div><b class="nt">' + esc(m.s) + '</b><p class="muted small nt">' + esc(m.n) + (m.a && m.a !== m.n ? ' · ' + esc(m.a) : '') + ' · ' + when(m.at) + '</p></div><p class="muted small">' + (f ? 'Diesen Absender hast du selbst eingestuft.' : i ? 'Wichtig, weil: ' + esc(m.why) : 'Aussortiert, zum Beispiel als Werbung oder automatische Mail.') + '</p></div><button class="btn primary" data-act="mail-open">Gmail öffnen</button><div class="row"><button class="btn grow" data-act="mail-task">Zur Aufgabe machen</button><button class="btn grow" data-act="mail-ev">Zum Termin machen</button></div>' +
      (m.a ? '<div class="field"><span>Mails von diesem Absender</span><div class="seg">' + [[1, 'Immer wichtig'], [0, 'Automatisch'], [-1, 'Nie wichtig']].map(x => '<button data-act="mail-from" data-v="' + x[0] + '" aria-pressed="' + (f === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' : '') + errLine(s) + (i && !X.mail.done.includes(m.id) ? '<button class="btn" data-act="mail-done">Erledigt, nicht mehr auf Heute zeigen</button>' : ''));
  }
};

let run = null, tm = 0;
/* Abrufen, höchstens alle zehn Minuten. draw = Bildschirm neu zeichnen */
export function mails(draw, force) {
  const m = X.mail; if (!m || !native() || (!force && (m.err === 'AUTH' || Date.now() - (m.try || 0) < 6e5))) return Promise.resolve(); if (run) return run; m.try = Date.now();
  return run = PN().mailSync({ config: cfg(m), fetch: true }).then(r => { if (X.mail !== m) return; m.l = r.l; m.at = Date.now(); m.err = ''; const have = new Set(r.l.map(x => x.id)); m.done = m.done.filter(x => have.has(x)); }).catch(e => { if (X.mail === m) m.err = e.code === 'AUTH' ? 'AUTH' : 'NET'; }).then(() => { run = null; if (X.mail === m) { save(); draw(); } });
}
/* Geänderte Regeln dem Hintergrunddienst geben */
const push = () => { save(); clearTimeout(tm); tm = setTimeout(() => { if (X.mail) PN().mailSync({ config: cfg(X.mail), fetch: false }).catch(() => {}); }, 800); };

export const mailActs = k => {
  const D = () => ui.sheet.d, cur = () => X.mail && X.mail.l.find(x => x.id === D().id);
  return {
    mail: () => { const m = X.mail; k.open('mail', m && m.err !== 'AUTH' ? { amOn: !!m.am, am: m.am || '07:00', pmOn: !!m.pm, pm: m.pm || '19:00', vip: m.vip.join(', '), words: m.words.join(', ') } : { user: m ? m.user : '', pass: '' }, { native: native() }); },
    'mail-join': async () => {
      const s = ui.sheet, d = s.d, user = d.user.trim().toLowerCase(), pass = d.pass.replace(/\s/g, '').toLowerCase(); if (s.busy) return;
      if (!/^[^\s@"\\]+@[^\s@"\\]+\.[a-z]{2,}$/.test(user)) return k.fail('Prüfe die Gmail-Adresse.'); if (!/^[a-z]{16}$/.test(pass)) return k.fail('Das ist kein App-Passwort. Es besteht aus genau 16 Buchstaben. Nimm nicht dein normales Google-Passwort.');
      const o = X.mail, m = { user, am: '07:00', pm: '', words: WORDS, vip: [], from: {}, done: [], ...(o ? { am: o.am, pm: o.pm, words: o.words, vip: o.vip, from: o.from, done: o.done } : {}), l: [], at: 0, err: '' };
      s.busy = true; s.err = ''; k.paint(); let r, err = ''; try { r = await PN().mailJoin({ user, pass, config: cfg(m) }); } catch (e) { err = ERR[e.code] || 'Das hat nicht geklappt. Hast du die neueste Version der App?'; }
      s.busy = false; if (err) { if (ui.sheet === s) { s.err = err; k.paint(); } return; }
      d.pass = ''; X.mail = { ...m, l: r.l, at: Date.now(), try: Date.now() }; save(); if (ui.sheet === s) k.close(); k.render(); k.toast('Gmail verbunden'); k.plan();
    },
    'mail-save': () => { const d = D(), m = X.mail; if ((d.amOn && !isTime(d.am)) || (d.pmOn && !isTime(d.pm))) return k.fail('Wähle eine Uhrzeit.'); Object.assign(m, { am: d.amOn ? d.am : '', pm: d.pmOn ? d.pm : '', vip: split(d.vip), words: split(d.words) }); save(); k.close(); k.toast('Gespeichert'); (run || Promise.resolve()).then(() => mails(k.render, true)); },
    'mail-off': async () => { const s = ui.sheet; try { await PN().mailOff(); } catch (e) { if (ui.sheet === s) k.fail('Das Trennen hat nicht geklappt. Versuch es noch einmal.'); return; } clearTimeout(tm); X.mail = null; localStorage.removeItem('planer.mail'); if (ui.sheet === s) k.close(); k.render(); k.toast('Gmail getrennt. Lösch jetzt noch das App-Passwort bei Google.'); },
    mails: () => k.open('mails', { v: 'imp' }), 'mails-v': el => { D().v = el.dataset.v; k.paint(); },
    'mail-now': async () => { const s = ui.sheet; s.busy = true; s.err = ''; k.paint(); await mails(k.render, true); s.busy = false; if (ui.sheet === s) { s.err = X.mail && X.mail.err ? ERR[X.mail.err] : ''; k.paint(); } },
    mailv: el => k.open('mailv', { id: el.dataset.id }),
    'mail-open': () => { PN().mailOpen().catch(() => k.fail('Auf diesem Handy ist kein Mailprogramm eingerichtet.')); },
    'mail-from': el => { const m = cur(), v = +el.dataset.v; if (!m) return; if (v) X.mail.from[m.a] = v; else delete X.mail.from[m.a]; push(); k.paint(); k.render(); },
    'mail-done': () => { const m = cur(); if (m && !X.mail.done.includes(m.id)) X.mail.done.push(m.id); push(); k.close(); k.render(); },
    'mail-task': () => { const m = cur(); if (m) { const p = parseQuick('Aufgabe ' + m.s); k.open('task', { id: '', title: m.s, area: p.area, due: p.day, prio: '0', note: 'Mail von ' + m.n, subs: [], sub: '', ort: '' }); } },
    'mail-ev': () => { const m = cur(); if (m) { const p = parseQuick(m.s), day = p.day || today(); k.openEv({ ...p, id: '', title: m.s, day, note: 'Mail von ' + m.n }, day); } }
  };
};
