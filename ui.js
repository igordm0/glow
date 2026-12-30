// ===== Glow – wspólne elementy wyglądu: ikony, karty, wiersze, wykresy =====
import { S, esc, moneyNum, moneyShort, catById, rootCat, norm, beforeRender, fmt, fmt1, trigger, onAction, renderNow } from './core.js';

// ---------- Ikony (białe symbole na kolorowych kaflach, jak w aplikacjach Apple) ----------
export const IC = {
  food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.5S15.5 3 17 3z"/>',
  cart: '<path d="M3 4h2.5l2.3 11h10l2.2-8H6.3"/><circle cx="9" cy="19.5" r="1.2"/><circle cx="17" cy="19.5" r="1.2"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
  cross: '<path d="M12 4.5v15M4.5 12h15"/>',
  car: '<path d="M4 16v-3.5l2-5.5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 7l2 5.5V16zM4 12.5h16M6 16v2.5M18 16v2.5"/>',
  loop: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7"/>',
  bank: '<path d="M3.5 9.5L12 4l8.5 5.5zM5.5 12.5v5M10 12.5v5M14 12.5v5M18.5 12.5v5M3.5 20.5h17"/>',
  trend: '<path d="M3 17l6-6 4 4 8-9M15.5 6H21v5.5"/>',
  plan: '<path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9"/><circle cx="15.2" cy="7" r="2.3"/><circle cx="8.8" cy="17" r="2.3"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  alert: '<path stroke-width="3" d="M12 4.5v9M12 19v.1"/>',
  moon: '<path d="M20.5 14.2A8.7 8.7 0 0 1 9.8 3.5a8.7 8.7 0 1 0 10.7 10.7z"/>',
  scale: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7.5 10a6.5 6.5 0 0 1 9 0l-2.3 2.5h-4.4z"/>',
  gym: '<path d="M7 7v10M17 7v10M3.5 9.5v5M20.5 9.5v5M7 12h10"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9 21l2.5-6-2-2.5 1.5-5 3.5 1.5 2 2.5 2 .7M11.5 15l3 2.5L15.5 21M7 11l1.5-3 2.5-.5"/>',
  work: '<rect x="2.5" y="7" width="19" height="13" rx="3"/><path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7M2.5 12.5h19"/>',
  check: '<circle cx="12" cy="12" r="9.2"/><path d="M8 12.2l2.8 2.8L16 9.5"/>',
  tick: '<path d="M5.5 12.5l4.2 4.2 8.8-9.4"/>',
  ring: '<circle cx="12" cy="12" r="9.2"/>',
  card: '<rect x="2.5" y="5.5" width="19" height="14" rx="3.5"/><path d="M2.5 10.5h19"/>',
  knife: '<path d="M20 4L9.5 14.5M20 4c.5 5-2.5 9-7.5 11.5l-3-1M9.5 14.5L4 20"/>',
  shirt: '<path d="M8.5 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5.5-3a3.5 3.5 0 0 1-7 0z"/>',
  laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="2"/><path d="M2.5 19h19"/>',
  box: '<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.500V21"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.500c.3-3.600 2.700-5.500 6-5.500s5.700 1.900 6 5.500M15.500 5.200a3 3 0 0 1 0 5.600M17.500 14.500c2 .7 3.200 2.400 3.500 5"/>',
  gift: '<rect x="4" y="9" width="16" height="11.5" rx="2"/><path d="M4 13.500h16M12 9v11.500M12 9c-1.500-5-6.500-4.500-5-1 .4.800 2 1 5 1zM12 9c1.500-5 6.500-4.500 5-1-.4.800-2 1-5 1z"/>',
  tooth: '<path d="M12 6.500c-2-2-7.500-2-7.500 3 0 4 1.500 5 2 8.500.3 2 2.300 2 2.800 0 .5-2.200.7-4 2.700-4s2.200 1.800 2.700 4c.5 2 2.500 2 2.800 0 .5-3.500 2-4.500 2-8.500 0-5-5.500-5-7.500-3z"/>',
  pill: '<rect x="2.500" y="8" width="19" height="8" rx="4" transform="rotate(-40 12 12)"/><path d="M9.500 8.900l5.200 6.200"/>',
  scissors: '<circle cx="6" cy="6.500" r="2.500"/><circle cx="6" cy="17.500" r="2.500"/><path d="M8 8l12 9M8 16L20 7"/>',
  fuel: '<path d="M4.500 20.500V5.500a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v15M3 20.500h12M7 9.500h4M13.500 12h2a1.500 1.500 0 0 1 1.500 1.500V16a1.600 1.600 0 0 0 3.200 0V9L17 5.500"/>',
  train: '<rect x="5" y="3.500" width="14" height="13" rx="3"/><path d="M5 11h14M8.500 20.500l1.500-4M15.500 20.500l-1.500-4M9 14h.1M15 14h.1"/>',
  wrench: '<path d="M14.500 6.500a4.200 4.200 0 0 1 5.300-2.300l-2.600 2.600.5 2 2 .5 2.300-2.500a4.200 4.200 0 0 1-5.600 5L8 20.200a2.100 2.100 0 0 1-3-3L13.500 9z" transform="translate(-1.200 .3)"/>',
  house: '<path d="M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>',
  phone: '<rect x="6.500" y="2.500" width="11" height="19" rx="3"/><path d="M10.500 18.500h3"/>',
  drop: '<path d="M12 3.500c3.500 4 6 7 6 10.300a6 6 0 0 1-12 0C6 10.500 8.500 7.500 12 3.500z"/>',
  cap: '<path d="M2.500 9.500L12 5l9.500 4.500L12 14zM6.500 11.500V16c3 2.700 8 2.700 11 0v-4.500M21.500 9.500V15"/>',
  book: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/>',
  play: '<path d="M8 5.500l10.500 6.500L8 18.500z"/>',
  music: '<circle cx="7" cy="17.500" r="2.700"/><circle cx="17" cy="15.500" r="2.700"/><path d="M9.700 17.500V6.500l10-2v11"/>',
  spark: '<path d="M12 3.500c.8 5 3 7.500 8.500 8.500-5.500 1-7.700 3.500-8.500 8.500-.8-5-3-7.500-8.500-8.500 5.500-1 7.700-3.500 8.500-8.500z"/>',
  cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 10.800a3.900 3.900 0 0 1-.5 7.700z"/>',
  plane: '<path d="M21 3.500L3 10.500l6.500 3 3 6.500zM9.500 13.500L21 3.500"/>',
  bed: '<path d="M3 5.500v13M3 15.500h18v3M21 15.500v-2.500a3 3 0 0 0-3-3h-7v5.500"/><circle cx="7" cy="11.500" r="1.800"/>',
  ticket: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14.500 6v12"/>',
  dots: '<path stroke-width="3.200" d="M6 12h.1M12 12h.1M18 12h.1"/>',
  in: '<path d="M12 4v14M6 12.500l6 6 6-6"/>',
  swap: '<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>',
  cash: '<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><circle cx="12" cy="12" r="2.800"/><path d="M6 12h.1M18 12h.1"/>',
  cal: '<rect x="3.500" y="4.500" width="17" height="16" rx="3.500"/><path d="M3.500 9.500h17M8 2.500v4M16 2.500v4"/>',
  pin: '<path d="M12 21c4.500-4.800 6.500-8 6.500-11a6.500 6.500 0 0 0-13 0c0 3 2 6.200 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  tag: '<path d="M3.500 11.500V5a1.500 1.500 0 0 1 1.500-1.500h6.500l9 9-8 8z"/><path d="M8 8h.1" stroke-width="3"/>',
  flag: '<path d="M5.500 21V4M5.500 4.500c4-2 7.500 2 13 0v9c-5.500 2-9-2-13 0"/>',
  camera: '<path d="M3 8.500a2 2 0 0 1 2-2h2.500L9 4h6l1.500 2.500H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.700"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4"/>',
  list: '<path d="M9 6.500h11.500M9 12h11.500M9 17.500h11.500M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1"/>',
  target: '<circle cx="12" cy="12" r="8.800"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.1" stroke-width="3"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="3"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  shield: '<path d="M12 3l7.500 2.800v5.700c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V5.800z"/>',
  truck: '<path d="M2.500 16.500v-10h11.500v10M14 9.500h4l3.500 4v3h-2M9 16.500h6"/><circle cx="6.700" cy="17" r="2"/><circle cx="17.300" cy="17" r="2"/>',
  pencil: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>',
  doc: '<path d="M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500M9 12.500h6M9 16.500h6"/>',
  up: '<path d="M12 20V6M6 11.500l6-6 6 6"/>',
  down: '<path d="M12 4v11M7 10.500l5 5 5-5M4.500 20h15"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h.1"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.7-4.200 3.500-6.300 7.500-6.300s6.800 2.100 7.500 6.300"/>',
  bolt: '<path d="M13 3L5 13.500h6L10.500 21 19 10.500h-6z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.300l3.500 2"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20.500 20.500"/>',
  game: '<path d="M7.500 7.500h9a5 5 0 0 1 5 5.300l-.3 3.200a2.400 2.400 0 0 1-4.300 1.200L15.200 15H8.800l-1.700 2.200A2.400 2.400 0 0 1 2.800 16l-.3-3.200a5 5 0 0 1 5-5.300zM7 11h3M8.500 9.500v3M15.500 11h.1M17.500 12.500h.1"/>',
  body: '<circle cx="12" cy="5" r="2.500"/><path d="M5 10.500c4.500 1.300 9.500 1.300 14 0M12 11.500v4l-3 5.500M12 15.500l3 5.500"/>',
  bag: '<path d="M5 8h14l1 12.500H4zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.800v3M12 18.200v3M2.800 12h3M18.200 12h3M5.500 5.500l2.100 2.100M16.400 16.400l2.100 2.100M5.500 18.500l2.100-2.100M16.400 7.600l2.100-2.100"/>',
};
export const svg = (n, size = 18, w = 2.2) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${IC[n] || IC.tag}</svg>`;
export const tile = (ic, col = '#8E8E93', cls = '') => `<span class="tile ${cls}" style="--c:${col}">${svg(ic, cls.includes('xl') ? 36 : 18)}</span>`;
export const CHEV = '<svg class="chev" aria-hidden="true" width="8" height="14" viewBox="0 0 8 14"><path d="M1 1l6 6-6 6"/></svg>';
export const CHEV_DN = '<svg class="chev-dn" aria-hidden="true" width="12" height="8" viewBox="0 0 12 8"><path d="M1.5 1.500L6 6l4.500-4.500"/></svg>';
const COL = { orange: '#FF9500', green: '#34C759', pink: '#FF2D55', red: '#FF3B30', blue: '#007AFF', indigo: '#5856D6', teal: '#30B0C7', gray: '#8E8E93', purple: '#AF52DE', dark: '#48484A' };
export { COL };

// --- ikona i kolor kategorii: własny wybór (pole icon) → nazwa → kategoria nadrzędna ---
const CAT_WORDS = [
  [/nocleg/, 'bed'], [/transport na wyj/, 'train'], [/atrakcj/, 'ticket'], [/zakupy na wyj/, 'bag'], [/wyjazd/, 'plane'],
  [/spozyw|supermarket|zabka/, 'cart'], [/gry|rozryw|skin/, 'game'], [/na miescie|dostaw|fast food|restaur|jedzen/, 'food'],
  [/ubran|odziez/, 'shirt'], [/elektronik/, 'laptop'], [/amazon|online|paczk/, 'box'], [/znajom|wyjsci/, 'people'], [/prezent/, 'gift'], [/przyjemn/, 'star'],
  [/^sport|silown/, 'gym'], [/zeb|orto|aparat/, 'tooth'], [/aptek|lekarz/, 'pill'], [/higien|fryz|kosmet/, 'scissors'], [/zdrow/, 'cross'],
  [/paliw/, 'fuel'], [/komunikac|taxi|pociag/, 'train'], [/auto|parking|mechan/, 'wrench'], [/transport/, 'car'],
  [/telefon|rat[ay]/, 'phone'], [/chemi/, 'drop'], [/mam[ay]|dom|rachun|oplaty$/, 'house'], [/studia|nauk/, 'cap'], [/kurs/, 'book'],
  [/film|serial|youtube/, 'play'], [/muzy/, 'music'], [/^ai |narzedz/, 'spark'], [/apple|chmur/, 'cloud'], [/premium/, 'star'], [/subskry/, 'loop'],
  [/bank/, 'bank'], [/rozne|^inne$/, 'dots'], [/wyplat|pensj|prac/, 'work'], [/rent/, 'shield'], [/zwrot|sprzed/, 'swap'], [/wplyw/, 'in'],
];
const byWords = (name) => { const n = norm(name); return CAT_WORDS.find(([re]) => re.test(n))?.[1]; };
export function catIcon(id) {
  const c = catById(id);
  if (c.none) return 'dots';
  if (c.icon && IC[c.icon]) return c.icon;
  return byWords(c.name) || (c.parentId ? catIcon(c.parentId) : 'tag');
}
export function catColor(id) {
  const c = rootCat(id), col = (c.color || '#8e8e93').toLowerCase();
  if (col === '#34c759' && c.name === 'Jedzenie') return COL.orange;
  // czerwony znaczy tylko „ponad limit”, więc żadna kategoria nie jest czerwona ani różowa (róż jest prawie nie do odróżnienia)
  if (col === '#ff3b30') return '#00c7be';
  if (col === '#ff2d55') return '#7a5af0';
  return col === '#ffcc00' ? '#F0AD00' : col;
}
export const catTile = (id, cls) => tile(catIcon(id), catColor(id), cls);
const REC = [[/netflix/, 'play', '#E50914'], [/disney|hbo|\bmax\b|prime/, 'play', '#1B4FD6'], [/youtube/, 'play', '#FF0033'], [/spotify/, 'music', '#1DB954'], [/claude|anthropic/, 'spark', '#D97757'], [/chatgpt|openai/, 'spark', '#10A37F'],
  [/icloud|google one|apple/, 'cloud', '#3693F3'], [/telefon|rata|raty|iphone/, 'phone', COL.dark], [/orto|aparat|zab|zeb|higieniz/, 'tooth', '#00C7BE'], [/silown|karnet|gym/, 'gym', COL.pink], [/fryz/, 'scissors', COL.teal],
  [/mam[ay]|rachun/, 'house', COL.teal], [/wyplat|dsc/, 'work', COL.green], [/rent/, 'shield', COL.green], [/auto|samoch|prawo jazdy/, 'car', COL.blue]];
export function recTile(r, cls) {
  const n = norm(r.name), hit = REC.find(([re]) => re.test(n));
  if (hit) return tile(hit[1], hit[2], cls);
  if (r.categoryId) return catTile(r.categoryId, cls);
  return tile(r.type === 'income' ? 'in' : 'loop', r.type === 'income' ? COL.green : COL.purple, cls);
}
export function goalTile(g, cls) {
  const n = norm(g.name);
  const [ic, col] = /c\+e|prawo|ciez/.test(n) ? ['truck', COL.orange] : /auto|samoch/.test(n) ? ['car', COL.blue] : /mieszk|wklad|dom/.test(n) ? ['house', COL.teal] : /poduszk|awar/.test(n) ? ['shield', COL.green] : /wakac|wyjazd|podroz/.test(n) ? ['plane', COL.purple] : ['flag', COL.indigo];
  return tile(ic, col, cls);
}

// ---------- Kwoty ----------
/** Bez groszy: 2 550 */
export const mr = (g) => moneyShort(Math.round((g || 0) / 100) * 100);
export const zl = (g) => `${moneyNum(g)}\u00a0zł`;
export const zr = (g) => `${mr(g)}\u00a0zł`;
export const signedZl = (g, round) => `${g < 0 ? '−' : g ? '+' : ''}${round ? mr(Math.abs(g)) : moneyNum(Math.abs(g))}\u00a0zł`;
export const pct1 = (x) => `${x < 0 ? '−' : '+'}${(Math.round(Math.abs(x) * 1000) / 10).toFixed(1).replace('.', ',')}%`;
export const tone = (x) => (x > 0 ? 'is-in' : x < 0 ? 'is-warn' : '');
/** 6 h 42 min z liczby godzin */
export const hoursParts = (h) => { const m = Math.round((h || 0) * 60); return [Math.floor(m / 60), m % 60]; };
export const hm = (h) => { const [a, b] = hoursParts(h); return b ? `${a} h ${b} min` : `${a} h`; };
export const hmBig = (h, cls = '') => { const [a, b] = hoursParts(h); return `<span class="big ${cls}">${a}<i>h</i> ${String(b).padStart(2, '0')}<i>min</i></span>`; };

// ---------- Klocki ----------
export const P = (o) => ` data-p="${esc(JSON.stringify(o))}"`;
export const to = (page, o) => ` data-open="${page}"${o ? P(o) : ''}`;
export const act = (name, o) => ` data-do="${name}"${o ? P(o) : ''}`;
export const big = (n, unit = '', cls = '') => `<span class="big ${cls}">${n}${unit ? `<i>${unit}</i>` : ''}</span>`;
/** Wiersz listy. t – tytuł (HTML już zabezpieczony), v – wartość, attrs – to(...) albo act(...) */
export function row({ t, sub = '', v = '', vsub = '', lead = '', attrs = '', chev, cls = '', vcls = '', after = '' }) {
  const tag = attrs ? 'button' : 'div', ch = chev ?? attrs.includes('data-open');
  return `<${tag} class="row ${cls}"${attrs}>${lead}<span class="row-in"><span class="row-t"><span class="row-n">${t}</span>${sub ? `<small>${sub}</small>` : ''}</span>${v !== '' || vsub ? `<span class="row-v ${vcls}">${v}${vsub ? `<small>${vsub}</small>` : ''}</span>` : ''}${after}${ch ? CHEV : ''}</span></${tag}>`;
}
export const card = (inner, cls = '') => (inner ? `<section class="card ${cls}">${inner}</section>` : '');
export const list = (rows, cls = '') => { const r = rows.filter(Boolean); return r.length ? `<section class="card list ${cls}">${r.join('')}</section>` : ''; };
const OPENED = new Set();
/** Długa lista: najpierw kilka wierszy, reszta po stuknięciu. id – nazwa listy, unikalna w aplikacji. */
export const fold = (id, rows, n = 5) => { const r = rows.filter(Boolean); return list(OPENED.has(id) || r.length <= n + 1 ? r : [...r.slice(0, n), `<button class="row is-link"${act('unfold', { id })}><span class="row-in"><span class="row-t">Show All ${r.length}</span></span></button>`]); };
onAction('unfold', ({ id }) => { OPENED.add(id); renderNow(); });
export const sec = (t, right = '') => `<div class="sec"><h2>${t}</h2>${right}</div>`;
export const link = (t, attrs) => `<button class="link"${attrs}>${t}</button>`;
export const note = (t) => (t ? `<p class="note">${t}</p>` : '');
export const pill = (t, attrs) => `<button class="pill-btn"${attrs}>${t}</button>`;
export const wide = (t, attrs, cls = '') => `<button class="wide-btn ${cls}"${attrs}>${t}</button>`;
export const empty = (ic, t, s = '') => `<div class="empty">${svg(ic, 44, 1.6)}<b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>`;
export const seg = (items, cur, action, extra = {}) => `<div class="segc" role="tablist">${items.map(([k, l]) => `<button role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}"${act(action, { ...extra, k })}>${l}</button>`).join('')}</div>`;
export const bar = (x, col = '', cls = '') => `<span class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (x || 0) * 100)).toFixed(1)}%${col ? `;--c:${col}` : ''}"></i></span>`;
export const stats = (rows) => `<div class="stats">${rows.filter(Boolean).map(([k, v, cls = '']) => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`).join('')}</div>`;
/** Karta jak w Apple Health: ikona i nazwa w kolorze, duża liczba, mini wykres po prawej. */
export const hcard = ({ t, ic, tc, val, sub = '', graph = '', when = '', attrs = '', cls = '', chev = true }) => `<button class="card hc ${cls}"${attrs}><span class="hc-h" style="--t:var(--t-${tc})">${svg(ic)}<span>${t}</span>${when ? `<em>${when}</em>` : ''}${chev ? CHEV : ''}</span><span class="hc-b"><span>${val}${sub ? `<small>${sub}</small>` : ''}</span>${graph}</span></button>`;
/** Nagłówek zakładki. */
export const head = (title, { over = '', right = '' } = {}) => `<header class="lh"><div>${over ? `<p>${over}</p>` : ''}<h1>${title}</h1></div>${right}</header>`;
/** Wybór miesiąca: natywne koło iOS (niewidoczne pole na etykiecie). */
export const monthPick = (value, label, action, max) => `<label class="mpick"><span>${label}</span>${CHEV_DN}<input type="month" value="${value}" ${max ? `max="${max}"` : ''} data-change="${action}" aria-label="Choose month"></label>`;

// ---------- Mini wykresy do kart ----------
export function spark(values, col = COL.blue, w = 112, h = 44) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return '';
  const min = Math.min(...v), max = Math.max(...v), X = (i) => 3 + (i / (v.length - 1)) * (w - 8), Y = (y) => (max === min ? h / 2 : 4 + (1 - (y - min) / (max - min)) * (h - 8));
  return `<svg class="spark" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none"><path d="${v.map((y, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join('')}" stroke="${col}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(v[v.length - 1]).toFixed(1)}" r="3.5" fill="${col}"/></svg>`;
}
export function minibars(values, col, h = 44) {
  const max = Math.max(...values.map((v) => v || 0), 0.0001);
  return `<span class="minib" aria-hidden="true" style="height:${h}px;--c:${col}">${values.map((v, i) => `<i class="${i === values.length - 1 ? 'on' : ''} ${v ? '' : 'nil'}" style="height:${Math.max(4, ((v || 0) / max) * h).toFixed(0)}px"></i>`).join('')}</span>`;
}

// ---------- Wykresy do ekranów szczegółów (własne SVG/HTML, dotyk pokazuje wartość z danego dnia) ----------
const CH = new Map();
let chId = 0;
beforeRender(() => { CH.clear(); chId = 0; });
function ticks(min, max, zero) {
  if (zero) min = Math.min(0, min);
  if (max === min) { max += 1; min = zero ? 0 : min - 1; }
  const raw = (max - min) / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw * 0.999) || raw;
  const lo = zero && min >= 0 ? 0 : Math.floor(min / step + 1e-9) * step, hi = lo + Math.max(2, Math.ceil((max - lo) / step - 1e-9)) * step;
  const out = []; for (let t = lo; t <= hi + step / 1e6; t += step) out.push(t);
  return { lo, hi, out };
}
/**
 * type: 'bars' | 'line'. pts: [{ v, l (podpis pod osią), full (podpis przy dotknięciu), on }].
 * big(v) → HTML dużej liczby; head: { l, big, s } – to, co widać bez dotykania.
 */
export function chart({ type = 'bars', pts, color = COL.blue, h = 150, head: hd = null, big: bigFn, axis = true, tick = (v) => mr(v), goal = null, second = null, values = null, soft = true, nonzero = false, zeroBase = false }) {
  const id = `c${++chId}`, has = pts.some((p) => p.v != null);
  // dotknięcie: rzadkie słupki od razu otwierają szczegóły (pts[i].go), gęste wykresy zatrzymują odczyt z przyciskiem „Show”
  const dense = type !== 'bars' || pts.length > 16;
  CH.set(id, { pts, bigFn, type, dense });
  const noS = hd && !hd.s && !pts.some((p) => p.s);
  const readout = hd ? `<div class="ro ${noS ? 'no-s' : ''}"><span class="ro-l">${hd.l}</span>${hd.big}<span class="ro-s">${hd.s || '&nbsp;'}</span></div>` : '';
  if (!has) return `${readout}<p class="ch-empty">No data for this period yet</p>`;
  const vals = [...pts.map((p) => p.v), ...(second ? second.pts : []), goal].filter((v) => v != null);
  const zero = (type === 'bars' || zeroBase) && !nonzero;
  const T = ticks(Math.min(...vals), Math.max(...vals), zero), Y = (v) => ((v - T.lo) / (T.hi - T.lo)) * 100;
  const grid = axis ? T.out.map((t) => `<span class="gr" style="bottom:${Y(t).toFixed(2)}%"><em>${tick(t)}</em></span>`).join('') : '';
  const goalL = goal != null ? `<span class="goal-l" style="bottom:${Y(goal).toFixed(2)}%"></span>` : '';
  let body;
  if (type === 'bars') {
    const top = axis ? 100 / (T.hi - T.lo) : 100 / Math.max(...vals);
    body = `<div class="bars ${pts.length > 16 ? 'many' : ''} ${!dense && pts.some((p) => p.go) ? 'can-go' : ''}">${pts.map((p) => `<span class="${p.on || !soft ? 'on' : ''}">${values && p.v ? `<em>${values(p.v)}</em>` : ''}<i style="height:${p.v ? Math.max(1.5, (p.v - (axis ? T.lo : 0)) * top * (values ? 0.86 : 1)).toFixed(2) : 0}%"></i></span>`).join('')}</div>`;
  } else {
    const n = pts.length, X = (i) => (n < 2 ? 50 : (i / (n - 1)) * 100);
    const path = (vv) => { let d = ''; vv.forEach((v, i) => { if (v != null) d += `${d ? 'L' : 'M'}${X(i).toFixed(2)} ${(100 - Y(v)).toFixed(2)}`; }); return d; };
    const main = path(pts.map((p) => p.v)), idx = pts.map((p, i) => (p.v != null ? i : -1)).filter((i) => i >= 0), a = idx[0], z = idx[idx.length - 1];
    body = `<svg class="ln" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${idx.length > 1 ? `<path d="${main}L${X(z).toFixed(2)} 100L${X(a).toFixed(2)} 100Z" fill="url(#${id}g)"/>` : ''}${second ? `<path class="ln2" d="${path(second.pts)}"/>` : ''}<path class="ln1" d="${main}" stroke="${color}"/></svg>
      <span class="dot" style="left:${X(z).toFixed(2)}%;bottom:${Y(pts[z].v).toFixed(2)}%"></span><span class="cur"></span>`;
  }
  const every = pts.length <= 12 ? 1 : 0;
  const labels = every ? `<div class="xlab">${pts.map((p) => `<span class="${p.on ? 'on' : ''}">${p.l || ''}</span>`).join('')}</div>`
    : `<div class="xlab ends">${[0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((i) => `<span>${pts[i].l || ''}</span>`).join('')}</div>`;
  return `<div class="chart" data-chart="${id}" style="--c:${color}">${readout}<div class="plot ${axis ? 'axis' : ''} is-${type}" style="height:${h}px">${grid}${goalL}${body}</div>${labels}</div>`;
}
let scrub = null, down = null; // down: początek dotknięcia, żeby odróżnić stuknięcie od przeciągania
const pointAt = (plot, d, x) => {
  const r = plot.querySelector('.bars, .ln').getBoundingClientRect(), n = d.pts.length, f = Math.max(0, Math.min(0.9999, (x - r.left) / r.width));
  return d.type === 'bars' ? Math.floor(f * n) : Math.round(f * (n - 1));
};
function scrubAt(e) {
  const plot = e.target.closest?.('.plot'), box = plot?.closest('[data-chart]');
  if (e.type === 'pointerdown') { down = box ? { x: e.clientX, y: e.clientY, moved: false } : null; if (!box && scrub?.pin && !e.target.closest?.('.ro-go')) endScrub(true); }
  else if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
  if (!box) return;
  const d = CH.get(box.dataset.chart); if (!d) return;
  const n = d.pts.length; let i = pointAt(plot, d, e.clientX);
  if (d.pts[i].v == null) { let best = null; d.pts.forEach((p, k) => { if (p.v != null && (best == null || Math.abs(k - i) < Math.abs(best - i))) best = k; }); if (best == null) return; if (d.type === 'line') i = best; }
  const p = d.pts[i], ro = box.querySelector('.ro');
  if (scrub?.box !== box) endScrub(true);
  if (!scrub) scrub = { box, html: ro?.innerHTML, i: -1 };
  clearTimeout(scrub.t); scrub.pin = false;
  if (scrub.i === i) return;
  if (scrub.i >= 0) { try { navigator.vibrate?.(4); } catch { /* brak */ } }
  scrub.i = i;
  if (ro) ro.innerHTML = `<span class="ro-l">${p.full || p.l || ''}</span>${p.v == null ? '<span class="big">—</span>' : d.bigFn(p.v)}<span class="ro-s">${p.s || '&nbsp;'}</span>${d.dense && p.go && p.v != null ? `<button class="ro-go"${p.go.d ? act(p.go.d, p.go.p) : to(p.go.o, p.go.p)}>Show</button>` : ''}`;
  box.classList.add('is-scrub');
  if (d.type === 'bars') plot.querySelectorAll('.bars > span').forEach((s, k) => s.classList.toggle('sel', k === i));
  else { const c = plot.querySelector('.cur'); c.style.left = `${(i / Math.max(1, n - 1)) * 100}%`; }
}
function endScrub(now) {
  if (!scrub) return;
  const s = scrub;
  const run = () => { if (scrub === s) scrub = null; const ro = s.box.querySelector('.ro'); if (ro && s.html != null) ro.innerHTML = s.html; s.box.classList.remove('is-scrub'); s.box.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); };
  clearTimeout(s.t);
  if (now) run(); else if (down && !down.moved) s.pin = true; else s.t = setTimeout(run, 1600);
}
document.addEventListener('click', (e) => {
  const plot = e.target.closest?.('.plot'), box = plot?.closest('[data-chart]'), d = box && CH.get(box.dataset.chart);
  if (!d || d.dense || !down || down.moved) return;
  const p = d.pts[pointAt(plot, d, e.clientX)]; if (!p?.go) return;
  endScrub(true); trigger(p.go);
});
document.addEventListener('pointerdown', scrubAt);
document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || scrub) scrubAt(e); }, { passive: true });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, () => endScrub(false)));
document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && scrub && !e.relatedTarget?.closest?.('.plot')) endScrub(true); });

// pola na ekranach (wybór miesiąca, liczby, przełączniki): data-change="nazwa"
const CHANGES = {};
export const onChange = (name, fn) => { CHANGES[name] = fn; };
document.addEventListener('change', (e) => { const el = e.target.closest?.('[data-change]'); if (el) CHANGES[el.dataset.change]?.(el.type === 'checkbox' ? el.checked : el.value, el); });
document.addEventListener('focusin', (e) => { if (e.target.matches?.('.num-in')) setTimeout(() => e.target.select?.(), 0); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('.num-in')) e.target.blur(); });
// na komputerze etykieta miesiąca otwiera kalendarz po kliknięciu w dowolne miejsce
document.addEventListener('click', (e) => { const i = e.target.closest?.('.mpick input'); if (i && window.matchMedia('(pointer: fine)').matches) { try { i.showPicker?.(); } catch { /* iOS otwiera sam */ } } });
export { S, fmt, fmt1 };
