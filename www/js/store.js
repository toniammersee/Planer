/* Speicher: drei Listen von Datensätzen (core = Einstellungen, events, tasks), jeder mit id und ts. */
import { cleanEvent, cleanTask, uid } from './events.js';
import { AREA_IDS } from './areas.js';
const KEY = 'planer.v1';
export const LISTS = ['core', 'events', 'tasks'];

const cleanCore = x => (x && typeof x === 'object' && x.id ? { id: String(x.id).slice(0, 80), ts: +x.ts || 0, ...(x.del ? { del: true } : { val: x.val }) } : null);
export function cleanAll(d) {
  const f = { core: cleanCore, events: x => cleanEvent(x, AREA_IDS), tasks: x => cleanTask(x, AREA_IDS) }, out = {};
  LISTS.forEach(k => { const m = new Map(); (Array.isArray(d && d[k]) ? d[k] : []).forEach(x => { const c = f[k](x); if (c) m.set(c.id, c); }); out[k] = [...m.values()]; });
  return out;
}
export class Store {
  constructor(ls) {
    this.ls = ls; this.undoList = null; this.onChange = () => {}; this.bad = false;
    this.load();
  }
  load() {
    const raw = this.ls.getItem(KEY); let d = {};
    if (raw) try { d = JSON.parse(raw); } catch (e) { this.bad = true; try { this.ls.setItem(KEY + '.defekt', raw); } catch (x) { /* voll */ } }
    this.d = cleanAll(d);
  }
  save() { try { this.ls.setItem(KEY, JSON.stringify(this.d)); return true; } catch (e) { return false; } }
  get events() { return this.d.events.filter(x => !x.del); }
  get tasks() { return this.d.tasks.filter(x => !x.del); }
  /* Datensätze ablegen. Der alte Stand wird für „Rückgängig“ gemerkt. */
  put(changes, keepUndo = true) {
    const undo = {}, now = Date.now();
    Object.keys(changes).forEach(k => {
      undo[k] = [];
      changes[k].forEach(x => {
        const i = this.d[k].findIndex(y => y.id === x.id), old = i >= 0 ? this.d[k][i] : null;
        const rec = { ...x, ts: Math.max(now, old ? old.ts + 1 : 0) };
        undo[k].push(old || { id: x.id, del: true });
        if (i >= 0) this.d[k][i] = rec; else this.d[k].push(rec);
      });
    });
    if (keepUndo) this.undoList = undo;
    const ok = this.save(); this.onChange(ok); return ok;
  }
  /* Einträge der anderen Person übernehmen, ihre Zeitstempel bleiben. Liefert die Zahl der Neuerungen. */
  take(list) { let n = 0; list.forEach(x => { const i = this.d.core.findIndex(y => y.id === x.id); if (i < 0) this.d.core.push(x); else if (x.ts > this.d.core[i].ts) this.d.core[i] = x; else return; n++; }); if (n) this.save(); return n; }
  undo() { const u = this.undoList; this.undoList = null; if (u) this.put(u, false); return !!u; }
  cfg(id, def) { const x = this.d.core.find(c => c.id === id); return x && !x.del && x.val !== undefined && x.val !== null ? x.val : def; }
  setCfg(id, val) { return this.put({ core: [{ id, val }] }, false); }
  replace(lists) { this.d = cleanAll(lists); return this.save(); }
  export() { return JSON.stringify({ app: 'planer', v: 1, at: new Date().toISOString(), ...this.d }, null, 1); }
  /* Backup: vorhandene Einträge bleiben, die aus der Datei kommen dazu oder ersetzen gleiche */
  import(text) {
    let d; try { d = JSON.parse(text); } catch (e) { throw new Error('Das ist keine Backup-Datei.'); }
    if (!d || d.app !== 'planer') throw new Error('Das ist keine Backup-Datei vom Planer.');
    const c = cleanAll(d), ch = {}; let n = 0;
    LISTS.forEach(k => { ch[k] = c[k].filter(x => !x.del); if (k !== 'core') n += ch[k].length; });
    this.put(ch); return n;
  }
}
export { uid };
