/* Die acht Bereiche. Farbe immer [dunkles Design, helles Design]. */
export const COLORS = {
  blau: ['#8DB4FF', '#2F6FDE'], lila: ['#B7A1F7', '#7B57DB'], mint: ['#5EE0D8', '#0B7F78'], rosa: ['#F58CB8', '#CC3F7E'], gelb: ['#F2C94C', '#8A6406'],
  orange: ['#FF9A5C', '#B54411'], gruen: ['#6FD6A3', '#17724A'], grau: ['#9C99B3', '#5F5C74'], rot: ['#FF7A8C', '#CC2F46'], eis: ['#8ED0F5', '#1F6694']
};
export const AREAS = [
  ['schule', 'Schule', 'blau'], ['gym', 'Gym', 'lila'], ['freunde', 'Freunde', 'mint'], ['freundin', 'Freundin', 'rosa'],
  ['arbeit', 'Arbeit', 'gelb'], ['volley', 'Volleyball', 'orange'], ['familie', 'Familie', 'gruen'], ['sonst', 'Sonstiges', 'grau']
];
export const AREA_IDS = AREAS.map(a => a[0]);
