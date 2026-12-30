/* Abgleich über das Firebase-Konto von Upcurve (REST, kein SDK).
   Gelesen wird Upcurve, geschrieben NUR in die drei eigenen Dokumente (siehe guardWrites). */
export const FB = { projectId: 'gymapp-55e4e', apiKey: 'AIzaSyCUTzkA9ldrds7MQFBAEkSdcSMXPhzMj6c' };
export const G_CID = '45977942325-4uaml2rrbrj3ufnh10n1j3q3i0u8atv2.apps.googleusercontent.com';
export const PARTS = ['core', 'events', 'tasks'];
const ROOT = 'projects/' + FB.projectId + '/databases/(default)/documents';
const own = (uid, p) => ROOT + '/users/' + uid + '/gt/c_planer_' + p;

/* Einzige Stelle, die über Schreibziele entscheidet. Alles außer den eigenen Dokumenten wirft. */
export function guardWrites(uid, writes) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid || '')) throw new Error('Ungültiges Konto');
  const ok = PARTS.map(p => own(uid, p));
  writes.forEach(w => {
    if (Object.keys(w).some(k => k !== 'update' && k !== 'updateMask') || !w.update || !ok.includes(w.update.name) || !w.updateMask || !w.updateMask.fieldPaths.length)
      throw new Error('Schreiben außerhalb des Planers verhindert');
  });
  return writes;
}
/* Gemeinsamer Kalender: genau ein eigenes Dokument, siehe docs/firestore-gemeinsam.rules */
const SHARE = ROOT + '/planer_share/';
export function shareWrite(uid, d) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid || '')) throw new Error('Ungültiges Konto');
  return { update: { name: SHARE + uid, fields: { p: { stringValue: d.p }, n: { stringValue: d.n }, e: { stringValue: d.e } } } };
}
/* Neuer Freunde-Code im Verzeichnis von Upcurve: zeigt nur aufs eigene Konto, überschreibt nie einen vorhandenen */
export function codeWrite(uid, code) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid || '') || !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('Ungültiger Code');
  return { update: { name: ROOT + '/codes/' + code, fields: { u: { stringValue: uid } } }, currentDocument: { exists: false } };
}
const newer = (a, b) => a.ts - b.ts || (JSON.stringify(a) > JSON.stringify(b) ? 1 : JSON.stringify(a) < JSON.stringify(b) ? -1 : 0);
/* Pro Eintrag gewinnt der spätere Stand. push = Einträge, die im Konto fehlen oder älter sind. */
export function merge(local, remote) {
  const L = new Map(local.map(x => [x.id, x])), R = new Map(remote.map(x => [x.id, x])), list = [], push = []; let pulled = 0;
  new Set([...L.keys(), ...R.keys()]).forEach(id => {
    const l = L.get(id), r = R.get(id);
    if (!r || (l && newer(l, r) > 0)) { list.push(l); push.push(l); }
    else { list.push(r); if (!l || newer(r, l) > 0) pulled++; }
  });
  return { list, push, pulled };
}
const q = s => '`' + String(s).replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
export function buildWrite(uid, part, recs, rev) {
  const f = {};
  recs.forEach(x => { const v = JSON.stringify(x); f[x.id] = { mapValue: { fields: { v: { stringValue: v }, h: { stringValue: hash(v) }, d: { booleanValue: !!x.del } } } }; });
  return { update: { name: own(uid, part), fields: { r: { mapValue: { fields: f } }, rev: { stringValue: rev } } }, updateMask: { fieldPaths: recs.map(x => 'r.' + q(x.id)).concat('rev') } };
}
/* Dokument im Sync-Format -> {Feld: Wert} */
export function readChunk(doc) {
  const out = {}, f = doc && doc.fields && doc.fields.r && doc.fields.r.mapValue && doc.fields.r.mapValue.fields || {};
  Object.keys(f).forEach(k => {
    const m = f[k].mapValue && f[k].mapValue.fields || {};
    try { if (m.v && typeof m.v.stringValue === 'string') { const x = JSON.parse(m.v.stringValue); if (x != null) out[k] = x; } } catch (e) { /* kaputter Eintrag: überspringen */ }
  });
  return out;
}

const MSG = {
  EMAIL_NOT_FOUND: 'E-Mail oder Passwort stimmt nicht.', INVALID_PASSWORD: 'E-Mail oder Passwort stimmt nicht.', INVALID_LOGIN_CREDENTIALS: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_EMAIL: 'Die E-Mail-Adresse ist ungültig.', MISSING_PASSWORD: 'Gib ein Passwort ein.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Warte ein paar Minuten.', USER_DISABLED: 'Dieses Konto ist gesperrt.'
};
const err = (m, x) => Object.assign(new Error(m), x);
const authErr = j => { const m = String(j && j.error && j.error.message || ''), k = Object.keys(MSG).find(x => m.startsWith(x)); return err(k ? MSG[k] : m || 'Anmeldung fehlgeschlagen.'); };

export class Cloud {
  /* auth: {uid,email,idToken,refresh,exp} oder null; onAuth speichert Änderungen */
  constructor(auth, onAuth, fetchFn = (...a) => fetch(...a)) { this.auth = auth || null; this.onAuth = onAuth; this.fetch = fetchFn; }
  async post(url, body, form) {
    let r; try { r = await this.fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? body : JSON.stringify(body) }); } catch (e) { throw err('Keine Internetverbindung.', { offline: true }); }
    return [r, await r.json().catch(() => ({}))];
  }
  set(j) { this.auth = { uid: j.localId, email: j.email || '', idToken: j.idToken, refresh: j.refreshToken, exp: Date.now() + ((+j.expiresIn || 3600) - 120) * 1000 }; this.onAuth(this.auth); }
  async signIn(email, password) {
    const [r, j] = await this.post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FB.apiKey, { email, password, returnSecureToken: true });
    if (!r.ok) throw authErr(j); this.set(j);
  }
  async signInGoogle(cred) {
    const [r, j] = await this.post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + FB.apiKey, { postBody: cred + '&providerId=google.com', requestUri: /^https/.test(location.origin) ? location.origin : 'http://localhost', returnSecureToken: true });
    if (!r.ok) throw authErr(j);
    if (j.needConfirmation) throw err('Zu dieser E-Mail gibt es schon ein Konto mit Passwort. Melde dich damit an.');
    this.set(j);
  }
  signOut() { this.auth = null; this.onAuth(null); }
  async token() {
    const a = this.auth; if (!a) throw err('Nicht angemeldet.', { auth: true });
    if (a.idToken && Date.now() < a.exp) return a.idToken;
    const [r, j] = await this.post('https://securetoken.googleapis.com/v1/token?key=' + FB.apiKey, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refresh), true);
    if (!r.ok) throw err(r.status < 500 ? 'Anmeldung abgelaufen. Bitte neu anmelden.' : 'Der Server antwortet nicht.', { auth: r.status < 500 });
    a.idToken = j.id_token; a.refresh = j.refresh_token || a.refresh; a.exp = Date.now() + ((+j.expires_in || 3600) - 120) * 1000; this.onAuth(a); return a.idToken;
  }
  async req(path, body) {
    const tk = await this.token(); let r;
    try { r = await this.fetch('https://firestore.googleapis.com/v1/' + ROOT + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); } catch (e) { throw err('Keine Internetverbindung.', { offline: true }); }
    if (r.status === 404 && !body) return null;
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { this.auth.exp = 0; throw err('Anmeldung abgelaufen. Bitte neu anmelden.', { auth: true }); }
    if (!r.ok) throw err('Konto: ' + String(j.error && j.error.message || r.status).slice(0, 140), { status: r.status });
    return j;
  }
  part(id) { return this.req('/users/' + this.auth.uid + '/gt/' + id); }
  async readOwn(part) { return Object.values(readChunk(await this.part('c_planer_' + part))); }
  /* {p: Kennung der anderen Person, n: Name, e: Termine als Text} oder null */
  async readShare(uid) { const j = await this.req('/planer_share/' + encodeURIComponent(uid)), f = j && j.fields; return f ? Object.fromEntries(['p', 'n', 'e'].map(k => [k, String(f[k] && f[k].stringValue || '')])) : null; }
  writeShare(d) { return this.req(':commit', { writes: [shareWrite(this.auth.uid, d)] }); }
  async findCode(code) { const j = await this.req('/codes/' + code); return j && j.fields && j.fields.u && j.fields.u.stringValue || ''; }
  addCode(code) { return this.req(':commit', { writes: [codeWrite(this.auth.uid, code)] }); }
  async write(byPart) {
    const rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), uid = this.auth.uid, writes = [];
    PARTS.forEach(p => { const l = byPart[p] || []; for (let i = 0; i < l.length; i += 300) writes.push(buildWrite(uid, p, l.slice(i, i + 300), rev)); });
    if (writes.length) await this.req(':commit', { writes: guardWrites(uid, writes) });
  }
}
