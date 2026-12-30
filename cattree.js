// ===== Wspólne drzewo kategorii (strona, import z banku i bot) =====
// Każda kategoria główna może mieć podkategorie (dokument z polem parentId).
// keys – słowa kluczowe ze sklepu/tytułu przelewu, po których import i bot same dobierają kategorię.
// fixed – kategoria stałych opłat: nie liczy się do limitów codziennych wydatków.

export const TREE_VERSION = 5;
export const TRIP = 'Wyjazd';

// v5 – maksymalnie prosto: 3 grupy z limitami (Jedzenie, Przyjemności, Zdrowie) + to, co musi być osobno
// (Transport – na co dzień, Dom i rachunki, Studia i nauka, Subskrypcje – stałe, Wyjazd – automatycznie, Inne).
// Bilety dalekobieżne (Intercity, FlixBus, samolot) i noclegi to zawsze Wyjazd, też kupione przed wyjazdem.
export const TREE = [
  { name: 'Jedzenie', emoji: '🍽️', color: '#34c759', limit: true, subs: [
    ['Zakupy spożywcze', '🛒', ['lidl', 'biedronka', 'carrefour', 'kaufland', 'auchan', 'netto', 'dino', 'stokrotka', 'aldi', 'intermarche', 'polomarket', 'mila', 'zabka', 'lewiatan', 'delikates', 'spolem', 'przepiorka', 'odido', 'abc ', 'groszek', 'freshmarket', 'piekarni', 'piekarz', 'warzywniak', 'rzeznik']],
    ['Na mieście i dostawa', '🍔', ['glovo', 'uber eats', 'pyszne', 'wolt', 'bolt food', 'mcdonalds', 'kfc', 'burger', 'kebab', 'subway', 'pizza', 'dominos', 'max premium', 'popeyes', 'restaur', 'sushi', 'bistro', 'bar ', 'trattoria', 'pierogarnia', 'ramen', 'kawiar', 'starbucks', 'costa', 'coffee', 'cafe', 'lody', 'cukierni', 'green caffe', 'pijalnia']],
  ] },
  { name: 'Przyjemności', emoji: '🎉', color: '#ff2d55', limit: true, subs: [
    ['Gry i rozrywka', '🎮', ['steam', 'playstation', 'riot', 'epic games', 'instant gaming', 'eneba', 'g2a', 'xbox', 'nintendo', 'xsolla', 'battle net', 'csfloat', 'csgofloat', 'cs money', 'tradeit', 'skinport', 'skinbaron', 'kino', 'multikino', 'helios', 'cinema', 'ticketmaster', 'bilet', 'eventim', 'ebilet']],
    ['Ubrania', '👕', ['uniqlo', 'zalando', 'modivo', 'reserved', 'sinsay', 'cropp', 'house', 'h m', 'answear', 'zara', 'bershka', 'pull bear', 'medicine', '4f', 'vinted', 'eobuwie', 'nike', 'adidas', 'ccc', 'deichmann', 'sizeer', 'footshop', 'new balance']],
    ['Elektronika', '💻', ['xkom', 'x kom', 'x-kom', 'mediaexpert', 'rtv euro', 'euro net', 'morele', 'komputronik', 'mediamarkt', 'istore', 'cortland']],
    ['Amazon i zakupy online', '📦', ['amazon', 'amzn', 'allegro', 'aliexpress', 'temu', 'shein', 'olx']],
    ['Znajomi i wyjścia', '🍻', ['zrzutka']],
    ['Prezenty', '🎁', ['prezent', 'voucher', 'kwiaciarni', 'kwiaty', 'siepomaga']],
  ] },
  { name: 'Zdrowie', emoji: '💊', color: '#ff3b30', limit: true, subs: [
    ['Sport i siłownia', '🏋️', ['fabryka cial', 'silown', 'gym', 'fitness', 'zdrofit', 'calypso', 'multisport', 'kfd', 'sfd', 'myprotein', 'olimp', 'allnutrition', 'suplement', 'kreatyn', 'decathlon', 'martes']],
    ['Zęby', '🦷', ['orto', 'aparat', 'dent', 'stomatolog', 'ostap']],
    ['Apteka i lekarz', '🩺', ['apteka', 'doz', 'gemini', 'ziko', 'lux med', 'luxmed', 'medicover', 'enel', 'przychodn', 'lekarz']],
    ['Higiena i fryzjer', '🧴', ['rossmann', 'hebe', 'douglas', 'notino', 'sephora', 'super pharm', 'barber', 'fryz']],
  ] },
  { name: 'Transport', emoji: '🚗', color: '#007aff', subs: [
    ['Paliwo', '⛽', ['orlen', 'shell', 'circle k', 'moya', 'amic', ' bp ', 'lotos', 'stacja paliw']],
    ['Komunikacja i taxi', '🚆', ['jakdojade', 'mpk', 'ztm', 'skycash', 'bolt', 'uber', 'freenow', 'free now', 'itaxi']],
    ['Auto i parking', '🔧', ['parking', 'autostrad', 'viatoll', 'e toll', 'mobilet', 'serwis', 'mechanik', 'wulkaniz', 'myjnia', 'autoczesci', 'inter cars']],
  ] },
  { name: 'Dom i rachunki', emoji: '🏠', color: '#30b0c7', subs: [
    ['Rachunki dla mamy', '👩', []],
    ['Telefon i raty', '📱', ['rata', 'raty', 'abonament', 'doladowanie']],
    ['Dom i chemia', '🧽', ['ikea', 'jysk', 'castorama', 'leroy', 'obi ', 'pepco', 'action', 'tedi', 'kik']],
  ] },
  { name: 'Studia i nauka', emoji: '🎓', color: '#5856d6', subs: [
    ['Studia', '🏛️', ['akademia', 'uczelni', 'uniwersytet', 'politechnik', 'ksiegarn', 'empik', 'ksero', 'drukarn']],
    ['Kursy', '📖', ['udemy', 'coursera', 'skillshare', 'kurs', 'szkolen', 'osk ', 'szkola jazdy', 'word ']],
  ] },
  { name: 'Subskrypcje', emoji: '🔄', color: '#af52de', fixed: true, subs: [
    ['Filmy i seriale', '🎬', ['netflix', 'disney', 'hbo', 'max ', 'canal', 'skyshowtime', 'prime video', 'player pl']],
    ['Muzyka', '🎧', ['spotify', 'tidal', 'apple music']],
    ['YouTube', '▶️', ['youtube']],
    ['AI i narzędzia', '🤖', ['claude', 'anthropic', 'chatgpt', 'openai', 'notion', 'github', 'canva', 'adobe', 'microsoft 365']],
    ['Apple i chmura', '☁️', ['icloud', 'apple', 'google one', 'google', 'dropbox']],
    ['Gry online', '🎮', ['ps plus', 'playstation plus', 'xbox game pass', 'game pass', 'nintendo online']],
    ['Dostawy i premium', '⭐', ['uber one', 'glovo prime', 'amazon prime', 'allegro smart', 'wolt plus']],
  ] },
  { name: TRIP, emoji: '✈️', color: '#32ade6', subs: [
    ['Nocleg', '🏨', ['booking', 'airbnb', 'hotel', 'hostel', 'apartament', 'nocleg', 'trivago', 'agoda']],
    ['Jedzenie na wyjeździe', '🍽️', []],
    ['Transport na wyjeździe', '🚆', ['intercity', 'pkp', 'koleje', 'polregio', 'koleo', 'flixbus', 'regiojet', 'leo express', 'neobus', 'sindbad', 'blablacar', 'omio', 'ryanair', 'wizz', 'easyjet', 'lufthansa', 'esky', 'lot ']],
    ['Atrakcje', '🎟️', []],
    ['Zakupy na wyjeździe', '🛍️', []],
    ['Inne na wyjeździe', '📦', []],
  ] },
  { name: 'Inne', emoji: '📦', color: '#8e8e93', subs: [
    ['Opłaty bankowe', '🏦', ['oplata', 'prowizja', 'odsetki']],
    ['Różne', '❔', []],
  ] },
];

/** Stare kategorie → nowe (v5). Klucz: „Kategoria” albo „Kategoria/Podkategoria”, „Kategoria/*” = wszystkie jej podkategorie. */
export const MIGRATE_V5 = {
  'Zakupy spożywcze': 'Jedzenie/Zakupy spożywcze', 'Zakupy spożywcze/*': 'Jedzenie/Zakupy spożywcze',
  'Jedzenie na mieście': 'Jedzenie/Na mieście i dostawa', 'Jedzenie na mieście/*': 'Jedzenie/Na mieście i dostawa',
  'Gry i rozrywka': 'Przyjemności/Gry i rozrywka', 'Gry i rozrywka/*': 'Przyjemności/Gry i rozrywka',
  'Ubrania': 'Przyjemności/Ubrania', 'Ubrania/*': 'Przyjemności/Ubrania',
  'Elektronika': 'Przyjemności/Elektronika', 'Elektronika/*': 'Przyjemności/Elektronika',
  'Amazon': 'Przyjemności/Amazon i zakupy online', 'Inne/Paczki i zakupy online': 'Przyjemności/Amazon i zakupy online',
  'Znajomi': 'Przyjemności/Znajomi i wyjścia', 'Znajomi/*': 'Przyjemności/Znajomi i wyjścia',
  'Prezenty': 'Przyjemności/Prezenty', 'Prezenty/*': 'Przyjemności/Prezenty',
  'Sport': 'Zdrowie/Sport i siłownia', 'Sport/*': 'Zdrowie/Sport i siłownia', 'Zdrowie/Siłownia i suplementy': 'Zdrowie/Sport i siłownia',
  'Zęby (aparat i dentysta)': 'Zdrowie/Zęby', 'Zęby (aparat i dentysta)/*': 'Zdrowie/Zęby', 'Zdrowie/Dentysta i ortodonta': 'Zdrowie/Zęby',
  'Zdrowie/Apteka': 'Zdrowie/Apteka i lekarz', 'Zdrowie/Lekarz': 'Zdrowie/Apteka i lekarz',
  'Higiena i kosmetyki': 'Zdrowie/Higiena i fryzjer', 'Higiena i kosmetyki/*': 'Zdrowie/Higiena i fryzjer',
  'Transport i paliwo': 'Transport', 'Transport i paliwo/Paliwo': 'Transport/Paliwo', 'Transport i paliwo/Komunikacja': 'Transport/Komunikacja i taxi',
  'Transport i paliwo/Taxi': 'Transport/Komunikacja i taxi', 'Transport i paliwo/Parking i opłaty': 'Transport/Auto i parking', 'Transport i paliwo/Auto': 'Transport/Auto i parking', 'Transport i paliwo/*': 'Transport',
  'Dom i opłaty': 'Dom i rachunki', 'Dom i opłaty/Rachunki dla mamy': 'Dom i rachunki/Rachunki dla mamy', 'Dom i opłaty/Dom i chemia': 'Dom i rachunki/Dom i chemia', 'Dom i opłaty/*': 'Dom i rachunki',
  'Telefon i raty': 'Dom i rachunki/Telefon i raty', 'Telefon i raty/*': 'Dom i rachunki/Telefon i raty',
  'Studia': 'Studia i nauka/Studia', 'Studia/*': 'Studia i nauka/Studia',
  'Kursy i nauka': 'Studia i nauka/Kursy', 'Kursy i nauka/*': 'Studia i nauka/Kursy', 'Prawo jazdy': 'Studia i nauka/Kursy',
};

export const INCOME_TREE = [
  { name: 'Wypłata', emoji: '💼', color: '#34c759', keys: ['wynagrodzenie', 'wyplata', 'pensja', 'dsc'] },
  { name: 'Renta rodzinna', emoji: '🏛️', color: '#00c7be', keys: ['zus', 'renta'] },
  { name: 'Inne wpływy', emoji: '💸', color: '#30b0c7' },
  { name: 'Zwroty i sprzedaż', emoji: '↩️', color: '#5856d6', keys: ['zwrot', 'refund', 'vinted', 'olx'] },
];

/** Na wyjeździe wydatek z kategorii X trafia do podkategorii wyjazdu. null = zostaje (rachunki, raty, abonamenty). */
const TRIP_MAP = {
  'Jedzenie': 'Jedzenie na wyjeździe', 'Przyjemności': 'Atrakcje', 'Transport': 'Transport na wyjeździe', 'Zdrowie': null, 'Dom i rachunki': null, 'Studia i nauka': null,
  'Zakupy spożywcze': 'Jedzenie na wyjeździe', 'Jedzenie na mieście': 'Jedzenie na wyjeździe',
  'Transport i paliwo': 'Transport na wyjeździe', 'Gry i rozrywka': 'Atrakcje', 'Znajomi': 'Inne na wyjeździe',
  'Ubrania': 'Zakupy na wyjeździe', 'Higiena i kosmetyki': 'Zakupy na wyjeździe', 'Prezenty': 'Zakupy na wyjeździe',
  'Inne': 'Inne na wyjeździe', 'Elektronika': 'Zakupy na wyjeździe', 'Amazon': 'Zakupy na wyjeździe', 'Sport': 'Atrakcje',
};
export const tripSubName = (rootName) => (rootName in TRIP_MAP ? TRIP_MAP[rootName] : null);

export const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');

/** Słowa kluczowe → ścieżka „Kategoria/Podkategoria” (dłuższe słowa sprawdzane najpierw). */
export const KEYWORDS = (() => {
  const out = [];
  for (const r of TREE) {
    (r.keys || []).forEach((k) => out.push([k, r.name]));
    for (const [s, , keys] of r.subs) keys.forEach((k) => out.push([k, `${r.name}/${s}`]));
  }
  return out.sort((a, b) => b[0].length - a[0].length);
})();
export const INCOME_KEYWORDS = INCOME_TREE.flatMap((r) => (r.keys || []).map((k) => [k, r.name]));

export function guessPath(text, type = 'expense') {
  const hay = ' ' + plain(text).replace(/[^a-z0-9]+/g, ' ') + ' ';
  for (const [k, path] of type === 'income' ? INCOME_KEYWORDS : KEYWORDS) if (hay.includes(k)) return path;
  return null;
}

/** Znajdź id kategorii po ścieżce „Kategoria/Podkategoria” w liście dokumentów kategorii. */
export function idByPath(cats, path, type = 'expense') {
  if (!path) return null;
  const [rootName, subName] = path.split('/');
  const root = cats.find((c) => !c.parentId && (c.type || 'expense') === type && plain(c.name) === plain(rootName));
  if (!root) return null;
  if (!subName) return root.id;
  return cats.find((c) => c.parentId === root.id && plain(c.name) === plain(subName))?.id || root.id;
}

const dist = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), tripEnd = (x) => x.to || '9999-12-31';
/**
 * Do którego wyjazdu należy płatność z kategorii „Wyjazd”: ta z jego dni, bilet albo nocleg kupiony do 60 dni wcześniej,
 * zakupy na wyjazd do 3 dni przed i to, co zeszło do 3 dni po powrocie. sub – nazwa podkategorii, trips – [{ from, to }].
 */
export function pickTrip(date, sub, trips) {
  const early = /nocleg|transport/i.test(sub || '') ? 60 : 3, on = trips.find((x) => x.from <= date && date <= tripEnd(x)); if (on) return on;
  return trips.filter((x) => x.from > date && dist(date, x.from) <= early).sort((a, b) => (a.from < b.from ? -1 : 1))[0]
    || trips.filter((x) => tripEnd(x) < date && dist(tripEnd(x), date) <= 3).sort((a, b) => (a.from < b.from ? 1 : -1))[0] || null;
}
