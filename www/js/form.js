/* Bausteine für die Bottom-Sheets */
import { esc, areas, ic, cv } from './ctx.js';

export const wrap = (t, b) => '<div class="scrim" data-act="close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(t) + '"><div class="sheet-h"><h3>' + esc(t) + '</h3><button class="ib" data-act="close" aria-label="Schließen">' + ic('x') + '</button></div>' + b + '</section>';
export const inp = (l, k, d, type, x = '') => '<label class="field"><span>' + l + '</span><input class="in" type="' + type + '" data-d="' + k + '" value="' + esc(d[k]) + '" ' + x + '></label>';
export const sel = (l, k, d, o, re) => '<label class="field"><span>' + l + '</span><select class="in" data-d="' + k + '"' + (re ? ' data-re="1"' : '') + '>' + o.map(x => '<option value="' + x[0] + '"' + (String(d[k]) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>';
export const pick = cur => '<div class="field"><span>Bereich</span><div class="chips wrapd">' + areas().map(a => '<button class="chip" style="' + cv(a.id) + '" data-act="pick" data-id="' + a.id + '" aria-pressed="' + (a.id === cur) + '">' + ic(a.id) + esc(a.name) + '</button>').join('') + '</div></div>';
export const seg = (k, cur, o) => '<div class="seg">' + o.map(x => '<button data-act="seg" data-k="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
export const errLine = s => (s.err ? '<p class="err" role="alert">' + esc(s.err) + '</p>' : '');
