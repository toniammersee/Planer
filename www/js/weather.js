/* Wetter von Open-Meteo. Es gehen nur Ortsname (bei der Suche) und gerundete Koordinaten hinaus. */
const C = [[0, '☀️', 'sonnig'], [2, '🌤️', 'leicht bewölkt'], [3, '☁️', 'bewölkt'], [48, '🌫️', 'neblig'], [57, '🌦️', 'Nieselregen'], [67, '🌧️', 'Regen'], [77, '🌨️', 'Schnee'], [82, '🌧️', 'Schauer'], [86, '🌨️', 'Schneeschauer'], [99, '⛈️', 'Gewitter']];
export const sky = c => C.find(x => c <= x[0]) || C[2];
async function get(url, f) { let r; try { r = await f(url); } catch (e) { throw new Error('Keine Internetverbindung.'); } if (!r.ok) throw new Error('Der Wetterdienst antwortet nicht.'); return r.json(); }
export async function places(name, f = u => fetch(u)) {
  const j = await get('https://geocoding-api.open-meteo.com/v1/search?count=5&language=de&format=json&name=' + encodeURIComponent(name), f);
  return (j.results || []).filter(x => Number.isFinite(x.latitude) && Number.isFinite(x.longitude)).map(x => ({ n: String(x.name).slice(0, 60), sub: [x.admin1, x.country].filter(Boolean).join(', ').slice(0, 80), lat: Math.round(x.latitude * 100) / 100, lon: Math.round(x.longitude * 100) / 100 }));
}
export async function forecast(p, f = u => fetch(u)) {
  const j = await get('https://api.open-meteo.com/v1/forecast?latitude=' + (+p.lat) + '&longitude=' + (+p.lon) + '&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=precipitation_probability&timezone=auto&forecast_days=7', f), d = j.daily || {}, h = j.hourly || {}, out = {};
  (d.time || []).forEach((t, i) => { if (Number.isFinite(d.temperature_2m_max[i])) out[t] = { c: d.weather_code[i], hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), r: [] }; });
  (h.time || []).forEach((t, i) => { const x = out[t.slice(0, 10)]; if (x) x.r[+t.slice(11, 13)] = h.precipitation_probability[i] || 0; });
  return out;
}
/* „8 bis 15 Grad, bewölkt, ab 16 Uhr wahrscheinlich Regen“; hour = ab dieser Stunde schauen */
export function wxText(w, hour = 0) {
  const h = w.r.findIndex((p, i) => i >= hour && p >= 50), snow = w.hi <= 1, what = snow ? 'Schnee' : 'Regen';
  return w.lo + ' bis ' + w.hi + ' Grad, ' + sky(w.c)[2] + (h < 0 ? '' : h <= hour ? ', ' + what + ' wahrscheinlich' : ', ab ' + h + ' Uhr ' + what + ' wahrscheinlich');
}
