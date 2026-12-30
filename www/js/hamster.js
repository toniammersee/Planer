/* Hamster-Begleiter. Zeichnung unverändert aus Upcurve (hamSvg), Stimmung und Sprüche sind für den Planer. */
import { dur, toTime, diffDays } from './dates.js';
export const HAM_ST=[[1,'Flauschig'],[10,'Hantel-Neuling'],[20,'Stirnband-Profi'],[35,'Kraftpaket'],[50,'Bodybuilder']];
export function hamStage(lv){let s=0;HAM_ST.forEach((x,i)=>{if(lv>=x[0])s=i});return s}
/* Fell, Bauch, Schatten, Pfoten */
export const HAM_FUR=[['gold','Goldbraun',['#e9a86b','#fbe6cc','#c9844a','#f3c9a0']],['grau','Grau',['#a9a4a0','#ece8e3','#7d7772','#e9c9b8']],['weiss','Weiß',['#f1ece4','#ffffff','#c9c0b4','#f6cfc4']],['schoko','Schoko',['#8a5a3c','#e7c9a8','#5e3a24','#d9a98a']],['golden','Goldglanz',['#f5c542','#fff1b8','#c9961c','#ffd98a']]];
export function hamSvg(st,mood,cls,o){
  const F=(HAM_FUR.find(f=>f[0]===o.fur)||HAM_FUR[0])[2],B=F[0],C=F[1],D=F[2],P=F[3],K='#2b1d14';
  const chub=o.chub?7:0;
  let s='<svg class="ham '+(cls||'')+(o.glow||o.fur==='golden'?' hglow':'')+'" viewBox="0 0 120 120" aria-hidden="true"><g class="hb">';
  if(o.out==='cape')s+='<path d="M34 50 Q60 44 86 50 L98 108 Q60 116 22 108 Z" fill="#d8344a"/><path d="M34 50 Q60 44 86 50" stroke="#a0202f" stroke-width="3" fill="none"/>';
  s+='<ellipse cx="60" cy="113" rx="'+(30+st*2+chub)+'" ry="4.5" fill="#000" opacity=".22"/>';
  s+='<ellipse cx="46" cy="107" rx="9" ry="5" fill="'+P+'"/><ellipse cx="74" cy="107" rx="9" ry="5" fill="'+P+'"/>';
  const bw=30+st*2.2+chub;
  s+='<ellipse cx="60" cy="'+(81+chub/3)+'" rx="'+bw+'" ry="'+(28+chub/2)+'" fill="'+B+'"/>';
  if(st>=3&&!chub)s+='<ellipse cx="60" cy="74" rx="'+(bw+3)+'" ry="17" fill="'+B+'"/>';
  s+='<ellipse cx="60" cy="'+(87+chub/3)+'" rx="'+(18+st+chub*1.4)+'" ry="'+(18+chub/2)+'" fill="'+C+'"/>';
  if(st>=4&&!chub)s+='<path d="M55 86 h4 M61 86 h4 M55 92 h4 M61 92 h4 M56 98 h3 M61 98 h3" stroke="'+D+'" stroke-width="1.6" stroke-linecap="round"/>';
  /* Arme */
  const up=mood==='cheer',flex=(st>=2&&mood!=='sad'&&mood!=='tired'&&mood!=='love'&&mood!=='sick')||up,armsUp=[];
  if(flex){
    const t=4+Math.max(st,1)*1.3,sx=60-bw+6;
    const arm=m=>'<g'+(m?' transform="translate(120,0) scale(-1,1)"':'')+'><path d="M'+sx+' 78 Q'+(sx-14)+' 80 '+(sx-17)+' 70" stroke="'+B+'" stroke-width="'+(t*2)+'" stroke-linecap="round" fill="none"/><circle cx="'+(sx-9)+'" cy="'+(73-st*0.3)+'" r="'+(t*0.95+1)+'" fill="'+B+'"/><path d="M'+(sx-17)+' 70 L'+(sx-17)+' 56" stroke="'+B+'" stroke-width="'+(t*1.6)+'" stroke-linecap="round"/><circle cx="'+(sx-17)+'" cy="53" r="'+(4.5+st*0.6)+'" fill="'+P+'"/><path d="M'+(sx-10)+' 72 q3 -3 6 0" stroke="'+D+'" stroke-width="1.2" fill="none" opacity=".6"/></g>';
    armsUp.push(arm(false),arm(true));
  }else if(st>=1&&mood!=='sad'&&mood!=='love'&&mood!=='sick'){
    s+='<ellipse cx="44" cy="78" rx="5.5" ry="4.5" fill="'+P+'"/>';
    s+='<g class="hdb"><ellipse cx="'+(60+bw-4)+'" cy="84" rx="6.5" ry="9" fill="'+B+'"/><rect x="'+(60+bw-15)+'" y="93" width="24" height="3.4" rx="1.7" fill="#7b8794"/><rect x="'+(60+bw-18)+'" y="87.5" width="6" height="14" rx="2" fill="#4a5563"/><rect x="'+(60+bw+6)+'" y="87.5" width="6" height="14" rx="2" fill="#4a5563"/><circle cx="'+(60+bw-3)+'" cy="94.5" r="4.2" fill="'+P+'"/></g>';
  }else s+='<ellipse cx="49" cy="77" rx="5.5" ry="4.5" fill="'+P+'"/><ellipse cx="71" cy="77" rx="5.5" ry="4.5" fill="'+P+'"/>';
  s+=armsUp.join('');
  if(mood==='sick')s+='<path d="M14 92 Q60 70 106 92 L108 113 Q60 120 12 113 Z" fill="#7aa7e8"/><path d="M14 92 Q60 70 106 92" stroke="#fff" stroke-width="5" fill="none" opacity=".85"/><path d="M30 100 l8 8 M50 96 l8 8 M70 96 l8 8 M90 100 l6 6" stroke="#5a86c8" stroke-width="2.4" stroke-linecap="round"/>';
  /* Kopf */
  s+='<circle cx="35" cy="24" r="10" fill="'+B+'"/><circle cx="35" cy="24" r="5.8" fill="#f4a6a6"/><circle cx="85" cy="24" r="10" fill="'+B+'"/><circle cx="85" cy="24" r="5.8" fill="#f4a6a6"/>';
  s+='<ellipse cx="60" cy="47" rx="'+(33+chub/2)+'" ry="28" fill="'+B+'"/><ellipse cx="60" cy="57" rx="'+(23+chub/2)+'" ry="16" fill="'+C+'"/>';
  s+='<path d="M54 22 q6 -6 12 0" stroke="'+D+'" stroke-width="2" fill="none" stroke-linecap="round" opacity=".55"/>';
  if(st>=2&&!['cap','santa','witch'].includes(o.out))s+='<path d="M28 35 q32 -12 64 0" stroke="#ef4f5f" stroke-width="6.5" fill="none" stroke-linecap="round"/><path d="M91 35 l9 -4 l-2 8 z M91 35 l8 6 l-8 1 z" fill="#ef4f5f"/><path d="M48 30.5 h24" stroke="#fff" stroke-width="1.4" opacity=".6" stroke-linecap="round"/>';
  /* Gesicht */
  const eyes='<g class="heye"><circle cx="47" cy="46" r="6" fill="'+K+'"/><circle cx="73" cy="46" r="6" fill="'+K+'"/><circle cx="49.2" cy="43.6" r="2.2" fill="#fff"/><circle cx="75.2" cy="43.6" r="2.2" fill="#fff"/><circle cx="45" cy="48.5" r="1" fill="#fff"/><circle cx="71" cy="48.5" r="1" fill="#fff"/></g>';
  if(mood==='sleepy')s+='<path d="M41 47 q6 4 12 0 M67 47 q6 4 12 0" stroke="'+K+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  else if(mood==='tired')s+='<path d="M41 46 h12 M67 46 h12" stroke="'+K+'" stroke-width="2.6" stroke-linecap="round"/><path d="M42 49 q5 3 10 0 M68 49 q5 3 10 0" stroke="'+K+'" stroke-width="1.4" fill="none" opacity=".5"/><path d="M88 30 q3 6 0 9 q-3 -3 0 -9z" fill="#7cc3ff" class="hsw"/><path d="M30 36 q2.5 5 0 7 q-2.5 -2 0 -7z" fill="#7cc3ff" class="hsw hsw2"/>';
  else if(mood==='sick')s+='<path d="M41 47 q6 3.5 12 0 M67 47 q6 3.5 12 0" stroke="'+K+'" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M42 44 h10 M68 44 h10" stroke="'+K+'" stroke-width="1.2" opacity=".35"/>';
  else if(mood==='cheer'||mood==='love')s+='<path d="M41 48 q6 -7 12 0 M67 48 q6 -7 12 0" stroke="'+K+'" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  else{
    s+=eyes;
    if(mood==='sad')s+='<path d="M39 37 l11 3 M81 37 l-11 3" stroke="'+K+'" stroke-width="2" stroke-linecap="round"/><path d="M80 52 q2.5 5 0 7 q-2.5 -2 0 -7z" fill="#7cc3ff"/>';
    if(mood==='angry')s+='<path d="M39 35 l12 6 M81 35 l-12 6" stroke="'+K+'" stroke-width="2.6" stroke-linecap="round"/><path d="M92 20 l4 -4 M95 24 l5 -1 M90 16 l0 -5" stroke="#ef4f5f" stroke-width="2.2" stroke-linecap="round"/>';
  }
  if(o.out==='sun')s+='<path d="M36 42 h48" stroke="#111" stroke-width="2.4"/><rect x="37" y="40" width="19" height="12" rx="5" fill="#111"/><rect x="64" y="40" width="19" height="12" rx="5" fill="#111"/><path d="M41 43 l5 0" stroke="#fff" stroke-width="1.6" opacity=".7" stroke-linecap="round"/><path d="M68 43 l5 0" stroke="#fff" stroke-width="1.6" opacity=".7" stroke-linecap="round"/>';
  const ck=mood==='angry'?'#ef4f5f':'#f59a9a';
  s+='<ellipse cx="37" cy="58" rx="'+(6.5+chub/3)+'" ry="'+(3.8+chub/4)+'" fill="'+ck+'" opacity="'+(mood==='angry'||mood==='love'?.85:.6)+'"/><ellipse cx="83" cy="58" rx="'+(6.5+chub/3)+'" ry="'+(3.8+chub/4)+'" fill="'+ck+'" opacity="'+(mood==='angry'||mood==='love'?.85:.6)+'"/>';
  s+='<ellipse cx="60" cy="53.5" rx="'+(mood==='sick'?4.2:3.2)+'" ry="'+(mood==='sick'?3.2:2.3)+'" fill="'+(mood==='sick'?'#e2445a':'#e57b8a')+'"/>';
  if(mood==='sick')s+='<path d="M61 61 l17 -6" stroke="#e9eef3" stroke-width="3.4" stroke-linecap="round"/><circle cx="79.5" cy="54.5" r="2.8" fill="#ef4f5f"/><ellipse cx="60" cy="61" rx="3" ry="2.2" fill="'+K+'"/><rect x="45" y="19" width="30" height="10" rx="5" fill="#9fd3ff" opacity=".95"/><path d="M50 24 h20" stroke="#fff" stroke-width="1.4" opacity=".7" stroke-linecap="round"/>';
  if(mood==='sad')s+='<path d="M54 62 q6 -4.5 12 0" stroke="'+K+'" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  else if(mood==='sleepy')s+='<ellipse cx="60" cy="60" rx="2.6" ry="2" fill="'+K+'"/><text x="92" y="20" font-size="11" font-weight="800" fill="var(--accent)" class="hz">z</text><text x="100" y="11" font-size="8" font-weight="800" fill="var(--accent)" class="hz hz2">z</text>';
  else if(mood==='tired')s+='<ellipse cx="60" cy="61" rx="3.4" ry="2.8" fill="'+K+'"/>';
  else if(mood==='angry')s+='<path d="M54 62 h12" stroke="'+K+'" stroke-width="2" stroke-linecap="round"/>';
  else if(mood==='cheer')s+='<path d="M52 57.5 q8 10 16 0 z" fill="'+K+'"/><path d="M55 61 q5 3 10 0" fill="#e57b8a"/>';
  else s+='<rect x="57.6" y="58.2" width="4.8" height="4.2" rx="1" fill="#fff"/><path d="M53.5 57 q3.25 3.6 6.5 0 q3.25 3.6 6.5 0" stroke="'+K+'" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  if(mood==='love')s+='<g class="hht"><path d="M92 22 c0 -4 6 -4 6 0 c0 -4 6 -4 6 0 c0 4 -6 7 -6 9 c0 -2 -6 -5 -6 -9z" fill="#ff6b8b"/><path d="M14 30 c0 -3 4.5 -3 4.5 0 c0 -3 4.5 -3 4.5 0 c0 3 -4.5 5 -4.5 7 c0 -2 -4.5 -4 -4.5 -7z" fill="#ff6b8b"/></g>';
  if(st>=3&&!chub)s+='<path d="M46 79 q7 4.5 14 0 M60 79 q7 4.5 14 0" stroke="'+D+'" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
  if(st>=4)s+='<path d="M41 71 q19 14 38 0" stroke="#f5c542" stroke-width="2.8" stroke-dasharray="3 1.6" fill="none"/><circle cx="60" cy="79" r="4.6" fill="#f5c542" stroke="#c9961c" stroke-width="1"/><text x="60" y="81.4" text-anchor="middle" font-size="6" font-weight="800" fill="#7a5a08">$</text>';
  /* Hüte und Schleife */
  if(o.out==='bow')s+='<g transform="translate(84,14) rotate(18)"><path d="M0 0 l-11 -7 v14z M0 0 l11 -7 v14z" fill="#ff6b9a"/><circle r="3.4" fill="#e04a7c"/></g>';
  if(o.out==='cap')s+='<path d="M29 32 Q31 8 60 8 Q89 8 91 32 Z" fill="#3f7ee8"/><path d="M60 8 v24" stroke="#2c5fb8" stroke-width="1.5"/><circle cx="60" cy="9" r="2.6" fill="#2c5fb8"/><path d="M86 30 Q104 28 110 34 Q96 38 84 35 Z" fill="#2c5fb8"/>';
  if(o.out==='party')s+='<path d="M48 23 L60 -6 L72 23 Z" fill="#b07cff"/><path d="M52 14 l4 0 M60 5 l3 0 M63 17 l4 0" stroke="#ffe27a" stroke-width="2.6" stroke-linecap="round"/><circle cx="60" cy="-6" r="4" fill="#ffe27a"/><path d="M47 23 h26" stroke="#ff6b9a" stroke-width="3.4" stroke-linecap="round"/>';
  if(o.out==='santa')s+='<path d="M30 30 Q40 2 70 4 Q92 6 100 26 L92 26 Q84 14 72 14 Q50 14 30 30Z" fill="#d8344a"/><path d="M27 31 Q60 15 92 28" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="99" cy="28" r="5.5" fill="#fff"/>';
  if(o.out==='witch')s+='<path d="M22 30 Q60 18 98 30 Q60 36 22 30Z" fill="#2a2140"/><path d="M42 27 L58 -6 L66 -2 L78 27 Z" fill="#2a2140"/><path d="M44 24 Q60 20 77 24" stroke="#ff9a3c" stroke-width="3.2" fill="none"/>';
  if(o.out==='crown')s+='<path d="M40 22 L42 4 L51 14 L60 1 L69 14 L78 4 L80 22 Z" fill="#f5c542" stroke="#c9961c" stroke-width="1.4"/><circle cx="60" cy="15" r="2.6" fill="#ef4f5f"/><circle cx="48" cy="18" r="1.8" fill="#5ea8ff"/><circle cx="72" cy="18" r="1.8" fill="#5ea8ff"/>';
  if(st>=4||o.glow||o.fur==='golden')s+='<path d="M98 30 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2z" fill="#ffe27a" class="hsp"/>'+(o.glow||o.fur==='golden'?'<path d="M14 60 l1.5 -4 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5z" fill="#ffe27a" class="hsp hsp2"/>':'');
  return s+'</g></svg>';
}

const OUT = ['bow', 'cap', 'sun', 'party', 'cape', 'crown', 'santa', 'witch', 'goldfur'];
export function hamLook(up, today) {
  const s = up.chunks.core && up.chunks.core.settings || {}, md = today.slice(5);
  let out = OUT.includes(s.ham) ? s.ham : '', fur = HAM_FUR.some(f => f[0] === s.hamFur) ? s.hamFur : 'gold';
  if (out === 'goldfur') { out = ''; fur = 'golden'; }
  if (/^12-2[456]$/.test(md)) out = 'santa'; else if (md === '12-31' || md === '01-01') out = 'party'; else if (md === '10-31') out = 'witch';
  return { name: String(s.hamName || '').trim().slice(0, 16) || 'Hamsti', st: hamStage(up.pub ? up.pub.lv : 1), o: { fur, out, glow: !!(up.pub && up.pub.st >= 7) } };
}
/* c = {cheer, overdue, hour} */
export function hamMood(c) {
  if (c.cheer) return 'cheer';
  if (c.overdue) return 'sad';
  return c.hour >= 22 || c.hour < 6 ? 'sleepy' : 'happy';
}
/* c = {items, now (Minuten), today, dueToday, overdue, doneToday, exams:[{title,day}], news (Untis), streak, tomorrow, hour} */
export function hamLines(c) {
  const L = c.news ? [c.news] : [], t = c.items.filter(i => !i.allDay && !i.off), cur = t.find(i => i.s <= c.now && i.e > c.now && !i.done), next = t.find(i => i.s > c.now && !i.done);
  if (c.overdue) L.push(c.overdue === 1 ? 'Da ist noch eine Aufgabe überfällig. Bringen wir sie hinter uns?' : c.overdue + ' Aufgaben sind überfällig. Fang mit der kleinsten an!');
  if (next) {
    const free = next.s - Math.max(c.now, cur ? cur.e : 0);
    L.push('Um ' + toTime(next.s) + ' Uhr: ' + next.title + '.' + (free >= 60 ? ' ' + (cur ? 'Dazwischen' : 'Davor') + ' hast du ' + dur(free) + ' frei.' : free >= 10 ? ' Noch ' + free + ' Minuten' + (cur ? ' Pause dazwischen.' : '.') : ' Gleich geht’s los!'));
  } else if (cur) L.push(cur.title + ' noch bis ' + toTime(cur.e) + ' Uhr, danach hast du frei.');
  else if (t.length) L.push('Für heute sind alle Termine durch. Feierabend!');
  const ex = c.exams[0]; if (ex) { const n = diffDays(c.today, ex.day); if (n <= 14) L.push(n === 0 ? ex.title + ' ist heute. Du packst das! 🍀' : ex.title + (n === 1 ? ' ist morgen. Früh ins Bett!' : ' in ' + n + ' Tagen. Heute schon was gelernt?')); }
  if (c.dueToday) L.push(c.dueToday === 1 ? 'Eine Aufgabe steht heute noch an.' : c.dueToday + ' Aufgaben stehen heute noch an.');
  else if (c.doneToday) L.push('Alle Aufgaben für heute erledigt. Stark! 🎉');
  const g = c.items.find(i => i.up); if (g) L.push(g.done ? g.title + ' ist im Kasten. 💪' : 'Heute steht ' + g.title + ' an. Tasche gepackt?');
  if (c.streak >= 2) L.push('Deine Gym-Streak steht bei ' + c.streak + ' Tagen. 🔥');
  if (!t.length) L.push('Heute ist noch nichts geplant. Zeit für dich!');
  if (c.hour >= 21 && c.tomorrow) L.push('Morgen geht’s um ' + toTime(c.tomorrow.s) + ' Uhr los: ' + c.tomorrow.title + '.');
  if (L.length < 3) L.push('Ich pass auf deinen Kalender auf.');
  return L;
}
