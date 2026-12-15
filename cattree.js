// ===== Wspólne drzewo kategorii (strona, import z banku i bot) =====
// Każda kategoria główna może mieć podkategorie (dokument z polem parentId).
// keys – słowa kluczowe ze sklepu/tytułu przelewu, po których import i bot same dobierają kategorię.
// fixed – kategoria stałych opłat: nie liczy się do limitów codziennych wydatków.

export const TREE_VERSION = 4;
/** Kategorie usunięte z drzewa: [ścieżka, dokąd przenieść operacje]. Migracja w core.js (strona). */
export const REMOVED = [
  ['Prawo jazdy', 'Kursy i nauka'],
  ['Zdrowie/Dentysta i ortodonta', 'Zęby (aparat i dentysta)/Dentysta'],
  ['Zdrowie/Siłownia i suplementy', 'Sport/Siłownia'],
];
export const TRIP = 'Wyjazd';

export const TREE = [
  { name: 'Zakupy spożywcze', emoji: '🛒', color: '#34c759', subs: [
    ['Supermarket', '🏬', ['lidl', 'biedronka', 'carrefour', 'kaufland', 'auchan', 'netto', 'dino', 'stokrotka', 'aldi', 'intermarche', 'polomarket', 'mila']],
    ['Żabka i drobne', '🏪', ['zabka', 'lewiatan', 'delikates', 'spolem', 'przepiorka', 'odido', 'abc ', 'groszek', 'freshmarket']],
    ['Piekarnia i targ', '🥖', ['piekarni', 'piekarz', 'targ', 'warzywniak', 'mieso', 'rzeznik']],
  ] },
  { name: 'Jedzenie na mieście', emoji: '🍔', color: '#ff9500', subs: [
    ['Dostawa', '🛵', ['glovo', 'uber eats', 'pyszne', 'wolt', 'bolt food']],
    ['Fast food', '🍟', ['mcdonalds', 'kfc', 'burger', 'kebab', 'subway', 'pizza hut', 'dominos', 'max premium', 'popeyes']],
    ['Restauracje', '🍽️', ['restaur', 'sushi', 'pizz', 'bistro', 'bar ', 'grota', 'dagrasso', 'rozmaryn', 'trattoria', 'pierogarnia', 'ramen']],
    ['Kawa i słodkie', '☕', ['kawiar', 'starbucks', 'costa', 'coffee', 'cafe', 'lody', 'cukierni', 'green caffe', 'pijalnia']],
  ] },
  { name: 'Transport i paliwo', emoji: '🚗', color: '#007aff', subs: [
    ['Paliwo', '⛽', ['orlen', 'shell', 'circle k', 'moya', 'amic', ' bp ', 'lotos', 'stacja paliw']],
    ['Komunikacja', '🚆', ['intercity', 'pkp', 'koleje', 'flixbus', 'jakdojade', 'mpk', 'ztm', 'polregio', 'skycash', 'koleo']],
    ['Taxi', '🚕', ['bolt', 'uber', 'freenow', 'free now', 'itaxi']],
    ['Parking i opłaty', '🅿️', ['parking', 'autostrad', 'viatoll', 'e toll', 'mobilet']],
    ['Auto', '🔧', ['serwis', 'mechanik', 'wulkaniz', 'myjnia', 'autoczesci', 'inter cars']],
  ] },
  { name: 'Dom i opłaty', emoji: '🏠', color: '#30b0c7', subs: [
    ['Rachunki dla mamy', '👩', []],
    ['Dom i chemia', '🧽', ['ikea', 'jysk', 'castorama', 'leroy', 'obi ', 'pepco', 'action', 'tedi', 'kik']],
    ['Media i internet', '💡', ['orange', 'play ', 't mobile', 'plus ', 'upc', 'netia', 'vectra', 'pge', 'tauron', 'enea']],
  ] },
  { name: 'Telefon i raty', emoji: '📱', color: '#5856d6', subs: [
    ['Rata za telefon', '📱', ['rata', 'raty']],
    ['Abonament', '📶', ['abonament', 'doladowanie']],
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
  { name: 'Gry i rozrywka', emoji: '🎮', color: '#ff2d55', subs: [
    ['Gry', '🕹️', ['steam', 'playstation', 'riot', 'epic games', 'instant gaming', 'eneba', 'g2a', 'xbox', 'nintendo', 'xsolla', 'goodgame', 'battle net']],
    ['Skiny', '🔫', ['csfloat', 'csgofloat', 'cs money', 'tradeit', 'skinport', 'casehug', 'skinbaron', 'buff']],
    ['Kino i wydarzenia', '🎬', ['kino', 'multikino', 'helios', 'cinema', 'ticketmaster', 'bilet', 'stage24', 'eventim', 'ebilet', 'legia']],
    ['Hobby', '🎯', []],
  ] },
  { name: 'Ubrania', emoji: '👕', color: '#ffcc00', subs: [
    ['Ubrania', '👖', ['uniqlo', 'zalando', 'modivo', 'reserved', 'sinsay', 'cropp', 'house', 'h m', 'answear', 'zara', 'bershka', 'pull bear', 'medicine', '4f', 'vinted']],
    ['Buty', '👟', ['eobuwie', 'nike', 'adidas', 'ccc', 'deichmann', 'sizeer', 'footshop', 'new balance']],
    ['Akcesoria', '🎒', []],
  ] },
  { name: 'Higiena i kosmetyki', emoji: '🧴', color: '#00c7be', subs: [
    ['Drogeria', '🧴', ['rossmann', 'hebe', 'douglas', 'notino', 'sephora', 'super pharm']],
    ['Fryzjer', '💈', ['barber', 'fryz']],
  ] },
  { name: 'Sport', emoji: '🏋️', color: '#ff6482', subs: [
    ['Siłownia', '🏋️', ['fabryka cial', 'silown', 'gym', 'fitness', 'zdrofit', 'calypso', 'multisport']],
    ['Suplementy', '💪', ['kfd', 'sfd', 'myprotein', 'olimp', 'allnutrition', 'suplement', 'kreatyn']],
    ['Sprzęt sportowy', '👟', ['decathlon', 'martes', 'go sport', 'intersport']],
  ] },
  { name: 'Zdrowie', emoji: '💊', color: '#ff3b30', subs: [
    ['Apteka', '💊', ['apteka', 'doz', 'gemini', 'ziko']],
    ['Lekarz', '🩺', ['lux med', 'luxmed', 'medicover', 'enel', 'przychodn', 'lekarz']],
  ] },
  { name: 'Studia', emoji: '🎓', color: '#5856d6', subs: [
    ['Materiały', '📚', ['ksiegarn', 'empik', 'ksero', 'drukarn']],
    ['Opłaty za studia', '🏛️', ['akademia', 'uczelni', 'uniwersytet', 'politechnik']],
  ] },
  { name: 'Elektronika', emoji: '💻', color: '#8e8e93', subs: [
    ['Sprzęt', '🖥️', ['xkom', 'x kom', 'x-kom', 'mediaexpert', 'rtv euro', 'euro net', 'morele', 'komputronik', 'mediamarkt', 'istore', 'cortland']],
    ['Akcesoria', '🔌', ['kabel', 'ladowark', 'etui', 'sluchawk']],
    ['Naprawy', '🛠️', ['serwis gsm', 'naprawa']],
  ] },
  { name: 'Znajomi', emoji: '🍻', color: '#a2845e', subs: [
    ['Wyjścia', '🍻', []],
    ['Zrzutki i oddane', '🤝', ['zrzutka']],
  ] },
  { name: 'Prezenty', emoji: '🎁', color: '#ff2d55', subs: [
    ['Dla rodziny', '👪', []],
    ['Dla znajomych', '🎉', []],
    ['Kwiaty', '💐', ['kwiaciarni', 'kwiaty']],
  ], keys: ['prezent', 'voucher', 'siepomaga'] },
  { name: 'Zęby (aparat i dentysta)', emoji: '🦷', color: '#64d2ff', subs: [
    ['Aparat', '😁', ['orto', 'aparat']],
    ['Dentysta', '🪥', ['dent', 'stomatolog', 'ostap']],
  ] },
  { name: 'Amazon', emoji: '📦', color: '#ff9f0a', subs: [], keys: ['amazon', 'amzn'] },
  { name: 'Kursy i nauka', emoji: '📖', color: '#5e5ce6', subs: [
    ['Kursy online', '💻', ['udemy', 'coursera', 'skillshare']],
    ['Kursy i szkolenia', '🧑‍🏫', ['kurs', 'szkolen', 'osk ', 'szkola jazdy', 'word ']],
  ] },
  { name: TRIP, emoji: '✈️', color: '#32ade6', subs: [
    ['Nocleg', '🏨', ['booking', 'airbnb', 'hotel', 'hostel', 'apartament', 'nocleg']],
    ['Jedzenie na wyjeździe', '🍽️', []],
    ['Transport na wyjeździe', '🚆', ['ryanair', 'wizz', 'lot ', 'flixbus']],
    ['Atrakcje', '🎟️', []],
    ['Zakupy na wyjeździe', '🛍️', []],
    ['Inne na wyjeździe', '📦', []],
  ] },
  { name: 'Inne', emoji: '📦', color: '#8e8e93', subs: [
    ['Paczki i zakupy online', '🛍️', ['allegro', 'inpost', 'aliexpress', 'temu', 'shein', 'olx']],
    ['Opłaty bankowe', '🏦', ['oplata', 'prowizja', 'odsetki']],
    ['Różne', '❔', []],
  ] },
];

export const INCOME_TREE = [
  { name: 'Wypłata', emoji: '💼', color: '#34c759', keys: ['wynagrodzenie', 'wyplata', 'pensja', 'dsc'] },
  { name: 'Renta rodzinna', emoji: '🏛️', color: '#00c7be', keys: ['zus', 'renta'] },
  { name: 'Inne wpływy', emoji: '💸', color: '#30b0c7' },
  { name: 'Zwroty i sprzedaż', emoji: '↩️', color: '#5856d6', keys: ['zwrot', 'refund', 'vinted', 'olx'] },
];

/** Na wyjeździe wydatek z kategorii X trafia do podkategorii wyjazdu. null = zostaje (rachunki, raty, abonamenty). */
const TRIP_MAP = {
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
