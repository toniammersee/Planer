/* Erzeugt alle App-Icons aus einer Zeichnung: node scripts/icons.cjs */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const art = '<rect x="50" y="58" width="92" height="86" rx="16" fill="#1B1233"/><path d="M72 48v18M120 48v18" stroke="#1B1233" stroke-width="10" stroke-linecap="round"/><path d="M50 82h92" stroke="#B7A1F7" stroke-width="5"/><path d="M76 112l14 14 27-29" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
const svg = (bg, k) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="100%" height="100%">' + bg + '<g transform="translate(96 97) scale(' + k + ') translate(-96 -96)">' + art + '</g></svg>';
const full = '<rect width="192" height="192" fill="#B7A1F7"/>', round = '<rect width="192" height="192" rx="44" fill="#B7A1F7"/>', circ = '<circle cx="96" cy="96" r="96" fill="#B7A1F7"/>';
const jobs = [['www/icons/icon-192.png', 192, round, 1], ['www/icons/icon-512.png', 512, round, 1], ['www/icons/favicon-32.png', 32, round, 1.2], ['www/icons/apple-touch-icon.png', 180, full, 1], ['www/icons/maskable-512.png', 512, full, .85]];
Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }).forEach(([d, f]) => { const p = 'android-res/mipmap-' + d + '/ic_launcher'; jobs.push([p + '.png', 48 * f, round, 1], [p + '_round.png', 48 * f, circ, .9], [p + '_foreground.png', 108 * f, '', .68]); });
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  for (const [f, s, bg, k] of jobs) { await p.setViewportSize({ width: s, height: s }); await p.setContent('<body style="margin:0;overflow:hidden;height:' + s + 'px">' + svg(bg, k)); fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); await p.screenshot({ path: path.join(root, f), omitBackground: true }); }
  await b.close();
})();
