// ===== Glow – wspólny silnik budżetu =====
// Ten sam plik działa na stronie (repo glow) i na serwerze (repo glow-server): strona, widżet i bot pokazują jedną liczbę.
// Zmieniasz tutaj? Skopiuj plik do drugiego repozytorium.
//
// Jak liczymy:
// 1. Każdy wydatek trafia do jednej z grup: codzienne, duże (od 200 zł), zaplanowane (stałe opłaty, zęby, odznaczone przez Igora), wyjazdy.
// 2. Limity to osobne koperty. Liczą się w nich wydatki codzienne i duże, bez zaplanowanych i wyjazdów.
//    Limit „Inne” obejmuje wszystko, co nie ma własnego limitu.
// 3. „Na dziś” = suma tego, co zostało w kopertach, podzielona przez dni do końca miesiąca. Przekroczona koperta daje 0,
//    ale nie zabiera pieniędzy z innych (drogi zakup z Przyjemności nie zabiera budżetu na jedzenie).
// 4. Zwrot pomniejsza zakup, którego dotyczy, zamiast udawać przychód. Zwroty ze sklepów łączą się same (ta sama nazwa),
//    przelew od znajomego za wspólny zakup wskazuje Igor (pole refundOf przy wpływie: id wydatku albo 'none').

export const LARGE = 20000; // grosze
const OTHER = 'Inne', NOT_OTHER = ['Dom i rachunki']; // limit „Inne” zbiera też kategorie bez własnego limitu (np. Transport), ale nie rachunki
const TRIP = 'Wyjazd';
const PLANNED_DEFAULT = ['Zęby']; // poza limitami, dopóki Igor nie zmieni przełącznika przy kategorii (pole noLimit)
const ORDER = ['Jedzenie', 'Przyjemności', 'Zdrowie'];
export const plainKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const monthDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

/** Które wydatki to stałe opłaty: Map(id wydatku → id opłaty). Najpierw po nazwie, potem po samej kategorii (najwyżej jeden wydatek na opłatę). */
export function matchBills(tx, recs, keyOf = null) {
  const out = new Map(), bills = recs.filter((r) => r.type !== 'income');
  const near = (r, t) => r.approx || !r.amount || (t.amount >= r.amount * 0.6 && t.amount <= r.amount * 1.4);
  const inTime = (r, t) => (r.every || 0) > 0 || !r.startsOn || Math.abs(monthDiff(r.startsOn, t.date)) <= 1;
  for (const t of tx) {
    if (t.notFixed) continue;
    if (t.fixedOf) { out.set(t.id, t.fixedOf); continue; }
    const key = plainKey(t.merchant), key2 = keyOf ? keyOf(t.merchant || '') || '' : '';
    const hit = bills.filter((r) => inTime(r, t) && near(r, t) && ((r.match && (key.includes(r.match) || key2.includes(r.match))) || t.note === r.name || t.merchant === r.name))
      .sort((a, b) => Math.abs((a.amount || 0) - t.amount) - Math.abs((b.amount || 0) - t.amount))[0];
    if (hit) out.set(t.id, hit.id);
  }
  const taken = new Set(out.values());
  for (const r of bills) {
    if (!r.categoryId || (taken.has(r.id) && !r.approx)) continue;
    const c = tx.filter((t) => !t.notFixed && !out.has(t.id) && t.categoryId === r.categoryId && inTime(r, t) && near(r, t)).sort((a, b) => Math.abs(a.amount - r.amount) - Math.abs(b.amount - r.amount));
    (r.approx ? c : c.slice(0, 1)).forEach((t) => out.set(t.id, r.id));
  }
  return out;
}

const GENERIC = new Set(['sklep', 'blik', 'payu', 'paypal', 'przelew', 'zakup', 'zakupy', 'platnosc', 'google', 'apple', 'restauracja', 'apteka']);
const MARKET = new Set(['vinted', 'olx', 'steam', 'csfloat', 'skinport', 'allegro']); // tu się też sprzedaje, więc łączymy tylko równe kwoty
const brand = (s) => plainKey(s).replace(/^(https? )?(www )?/, '');
const sameShop = (a, b) => { if (!a || !b) return false; const x = a.split(' ')[0], y = b.split(' ')[0]; return a === b || (x === y && x.length >= 4 && !GENERIC.has(x)); };
/**
 * Zwroty: { back: Map(id wydatku → ile wróciło), of: Map(id wpływu → { id, amount }) }.
 * W tym samym miesiącu wystarczy ten sam sklep i kwota nie większa od zakupu; starszy zakup (do 60 dni) musi mieć równą kwotę.
 */
export function matchRefunds(tx, cats) {
  const back = new Map(), of = new Map(), byId = new Map(cats.map((c) => [c.id, c])), exp = tx.filter((t) => t.type === 'expense' && t.date), ids = new Map(exp.map((t) => [t.id, t]));
  const free = (t) => (t.amount || 0) - (back.get(t.id) || 0), link = (r, t) => { const amount = Math.min(free(t), r.amount || 0); if (amount > 0) { back.set(t.id, (back.get(t.id) || 0) + amount); of.set(r.id, { id: t.id, amount }); } };
  const inc = tx.filter((t) => t.type === 'income' && t.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (b.amount || 0) - (a.amount || 0)));
  inc.forEach((r) => { if (r.refundOf && ids.has(r.refundOf)) link(r, ids.get(r.refundOf)); });
  for (const r of inc) {
    if (r.refundOf || !(r.amount > 0) || !/^zwrot/i.test(byId.get(r.categoryId)?.name || '')) continue;
    const k = brand(r.merchant || r.note), from = new Date(Date.parse(r.date) - 60 * 864e5).toISOString().slice(0, 10), m = r.date.slice(0, 7);
    const c = exp.filter((t) => t.date <= r.date && t.date >= from && free(t) >= r.amount && sameShop(k, brand(t.merchant || t.note))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.amount || 0) - (a.amount || 0)));
    const now = c.filter((t) => t.date.slice(0, 7) === m), hit = now.find((t) => free(t) === r.amount) || (MARKET.has(k.split(' ')[0]) ? null : now[0]) || c.find((t) => free(t) === r.amount);
    if (hit) link(r, hit);
  }
  return { back, of };
}
/** Te same operacje po odjęciu zwrotów: zakup zwrócony w całości i sam zwrot znikają. */
export function netTx(tx, cats) {
  const R = matchRefunds(tx, cats); if (!R.of.size) return tx;
  return tx.map((t) => { const x = R.back.get(t.id) || R.of.get(t.id)?.amount; return x ? { ...t, amount: t.amount - x, gross: t.amount } : t; }).filter((t) => !(t.gross && t.amount <= 0));
}

/**
 * Kategorie o tej samej nazwie (duplikaty w bazie) to dla budżetu jedna kategoria: Map(id → id głównej). Główna jest ta z limitem,
 * potem widoczna, potem pierwsza. Dzięki temu płatność zapisana na drugiej kopii nie wypada z limitu.
 */
export function twinMap(cats, targets = {}) {
  const out = new Map(), key = (c) => `${c.type || 'expense'}|${plainKey(c.name)}`, group = (l, k) => { const m = new Map(); l.forEach((c) => { const x = k(c); m.set(x, [...(m.get(x) || []), c]); }); return m; };
  const ids = new Set(cats.map((c) => c.id)), roots = cats.filter((c) => !c.parentId || !ids.has(c.parentId));
  for (const l of group(roots, key).values()) { const main = l.find((c) => (targets?.[c.id] || 0) > 0) || l.find((c) => !c.hidden) || l[0]; l.forEach((c) => out.set(c.id, main.id)); }
  for (const l of group(cats.filter((c) => c.parentId && ids.has(c.parentId)), (c) => `${out.get(c.parentId)}|${key(c)}`).values()) { const main = l.find((c) => out.get(c.parentId) === c.parentId) || l[0]; l.forEach((c) => out.set(c.id, main.id)); }
  return out;
}

/** Czy kategoria (albo jej nadrzędna) jest poza limitami. */
export function isPlannedCat(cat, root) {
  if (!cat) return false;
  if (root?.fixed) return true;
  if (cat.noLimit != null) return !!cat.noLimit;
  if (root && root !== cat && root.noLimit) return true;
  return PLANNED_DEFAULT.includes(cat.name);
}

/** Plan obowiązujący w danym miesiącu. Limity ustawione z wyprzedzeniem (plan.next = { month, targets }) wchodzą dopiero od swojego miesiąca. */
export const planFor = (plan, month) => (plan?.next?.month && month >= plan.next.month ? { ...plan, targets: plan.next.targets || {}, off: [] } : plan || {});
/** Gdy nadejdzie miesiąc z plan.next: plan po przejściu na nowe limity (stare klucze = null, bo zapis scala mapy). Inaczej null. */
export const promotePlan = (plan, month) => (plan?.next?.month && month >= plan.next.month ? { ...plan, targets: { ...Object.fromEntries(Object.keys(plan.targets || {}).map((k) => [k, null])), ...plan.next.targets }, off: [], next: null, prev: { month: prevMonth(plan.next.month), targets: plan.targets || {} } } : null);

/**
 * Zmiana jednego limitu jako lista [ścieżka, wartość | null = usuń]. ids – kopie tej samej kategorii, main – ta, która trzyma limit.
 * from = miesiąc bieżący: od zaraz. Późniejszy: cały zestaw obecnych limitów z tą zmianą czeka w plan.next.
 */
export function limitPatch(plan, { main, ids = [main], amount, from, today }) {
  const cur = today.slice(0, 7), nx = plan?.next?.month ? plan.next : null, live = nx && cur >= nx.month, active = planFor(plan, cur).targets || {};
  if (!from || from <= cur) { const p = live ? ['plan', 'next', 'targets'] : ['plan', 'targets']; return [[[...p, main], amount || null], ...ids.filter((x) => x !== main && active[x] != null).map((x) => [[...p, x], null])]; }
  const base = nx && !live ? nx.targets || {} : active, set = Object.fromEntries(Object.entries({ ...base, ...Object.fromEntries(ids.map((x) => [x, null])), [main]: amount || null }).filter(([, v]) => v > 0));
  return [[['plan', 'next', 'month'], from], ...[...new Set([...Object.keys(nx?.targets || {}), ...Object.keys(set)])].map((k) => [['plan', 'next', 'targets', k], set[k] || null])];
}

/** Limity z tego miesiąca dla kategorii głównych: [[kategoria, kwota]] (kopie tej samej kategorii liczą się raz). */
const limitsOf = (plan, cats, twins) => { const off = new Set(plan.off || []); return cats.filter((c) => twins.get(c.id) === c.id && !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP && !off.has(c.id) && (plan.targets?.[c.id] || 0) > 0).map((c) => [c, plan.targets[c.id]]); };
export const prevMonth = (m) => (m.slice(5) === '01' ? `${+m.slice(0, 4) - 1}-12` : `${m.slice(0, 5)}${String(+m.slice(5) - 1).padStart(2, '0')}`);
/** Czy do policzenia miesiąca potrzebne są też płatności z poprzedniego (przenoszenie reszty): od którego dnia pobrać dane. */
export const budgetFrom = (plan, month) => `${Object.values(plan?.roll || {}).some((m) => m && m <= prevMonth(month)) ? prevMonth(month) : month}-01`;
/**
 * plan.subs  { idPodkategorii: grosze } – limit wewnątrz limitu (np. jedzenie na mieście w Jedzeniu). Nic nie zabiera z całości, tylko pilnuje.
 * plan.roll  { idKategorii: 'RRRR-MM' } – od tego miesiąca niewydana część limitu przechodzi na następny miesiąc (raz, najwyżej cały limit).
 *
 * tx – wydatki (dowolny zakres, silnik sam bierze miesiąc), cats – kategorie, recs – stałe opłaty, plan – meta/settings.plan (kwoty w groszach).
 * avg – opcjonalne średnie { idKategorii: grosze }, używane tylko wtedy, gdy nie ma ani jednego limitu.
 */
export function makeBudget({ tx, cats, recs = [], plan: rawPlan = {}, today, month = today.slice(0, 7), avg = null, keyOf = null, carry = true }) {
  const plan = planFor(rawPlan, month);
  const raw = new Map(cats.map((c) => [c.id, c])), twins = twinMap(cats, plan.targets), byId = new Map(cats.map((c) => [c.id, raw.get(twins.get(c.id))])), root = (id) => { const c = byId.get(id); return c?.parentId ? byId.get(c.parentId) || c : c; };
  const cur = today.slice(0, 7) === month, past = month < today.slice(0, 7);
  const dim = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(), day = cur ? +today.slice(8, 10) : past ? dim : 0, daysLeft = cur ? dim - day + 1 : past ? 0 : dim;
  const list = tx.filter((t) => t.type === 'expense' && t.date?.slice(0, 7) === month && (!cur || t.date <= today));
  const bills = matchBills(list, recs, keyOf), R = matchRefunds(tx, cats), cost = (t) => (t.amount || 0) - (R.back.get(t.id) || 0);
  const bucketOf = (t) => {
    const c = byId.get(t.categoryId), r = root(t.categoryId);
    if (r?.name === TRIP) return 'trip';
    if (t.noLimit === true || r?.fixed || (t.noLimit == null && (bills.has(t.id) || isPlannedCat(c, r)))) return 'planned';
    return cost(t) >= LARGE ? 'large' : 'daily';
  };
  const buckets = { daily: { sum: 0, n: 0, ids: [] }, large: { sum: 0, n: 0, ids: [] }, planned: { sum: 0, n: 0, ids: [] }, trip: { sum: 0, n: 0, ids: [] } };
  const kinds = new Map();
  for (const t of list) { const k = bucketOf(t), b = buckets[k]; kinds.set(t.id, k); if (cost(t) <= 0) continue; b.sum += cost(t); b.n++; b.ids.push(t.id); }

  // koperty
  const off = new Set(plan.off || []), roots = cats.filter((c) => twins.get(c.id) === c.id && !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP);
  let lim = limitsOf(plan, cats, twins);
  // reszta z poprzedniego miesiąca: tylko dla włączonych kategorii i tylko raz (nie rośnie w nieskończoność)
  const pm = prevMonth(month), rolls = lim.filter(([c]) => { const m = plan.roll?.[c.id]; return m && m <= pm; }), rest0 = new Map();
  if (carry && rolls.length && month <= today.slice(0, 7)) { const was = makeBudget({ tx, cats, recs, plan: rawPlan.prev?.month === pm && !rawPlan.next?.month ? { ...rawPlan, targets: rawPlan.prev.targets, off: [] } : rawPlan, today, month: pm, keyOf, carry: false }); rolls.forEach(([c, l]) => { const e = was.env.find((x) => x.id === c.id); if (e) rest0.set(c.id, Math.min(l, e.left)); }); }
  const suggested = !lim.length && !!avg;
  if (suggested) lim = roots.filter((c) => (avg[c.id] || 0) >= 500 && !off.has(c.id)).map((c) => [c, avg[c.id]]);
  const own = new Set(lim.map(([c]) => c.id)), other = lim.find(([c]) => c.name === OTHER)?.[0].id || null, envOf = new Map();
  for (const t of list) { const k = kinds.get(t.id), r = root(t.categoryId); if (k !== 'daily' && k !== 'large') continue; const e = own.has(r?.id) ? r.id : NOT_OTHER.includes(r?.name) ? null : other; if (e) envOf.set(t.id, e); }
  const subOf = (t) => { const id = twins.get(t.categoryId); return byId.get(id)?.parentId ? id : null; };
  const env = lim.map(([c, base]) => {
    const roll = rest0.get(c.id) || 0, limit = base + roll;
    const mine = list.filter((t) => envOf.get(t.id) === c.id), add = (f) => mine.reduce((s, t) => s + (f(t) ? cost(t) : 0), 0);
    const spent = add(() => true), todayS = cur ? add((t) => t.date === today) : 0, before = spent - todayS;
    const perDay = daysLeft ? Math.max(0, limit - before) / daysLeft : 0, ratio = spent / limit, pace = day / dim;
    return { id: c.id, name: c.name, limit, spent, before, today: todayS, large: add((t) => kinds.get(t.id) === 'large'), n: mine.filter((t) => cost(t) > 0).length, left: Math.max(0, limit - spent), over: Math.max(0, spent - limit), perDay: Math.round(perDay), ratio, pace, base, roll,
      subs: Object.entries(plan.subs || {}).filter(([k, v]) => v > 0 && twins.get(k) === k && twins.get(byId.get(k)?.parentId) === c.id).map(([k, v]) => { const l = mine.filter((t) => subOf(t) === k && cost(t) > 0), spent = l.reduce((s, t) => s + cost(t), 0); return { id: k, name: byId.get(k).name, limit: v, spent, n: l.length, left: Math.max(0, v - spent), over: Math.max(0, spent - v), ratio: spent / v }; }).sort((a, b) => b.ratio - a.ratio),
      status: spent > limit ? 'over' : cur && ratio > pace + 0.1 && ratio > 0.4 ? 'fast' : 'ok' };
  }).sort((a, b) => { const o = (x) => { const i = ORDER.indexOf(x.name); return i < 0 ? 9 : i; }; return o(a) - o(b) || b.limit - a.limit; });
  const S = (k) => env.reduce((s, e) => s + e[k], 0);
  const perDay = Math.round(env.reduce((s, e) => s + (daysLeft ? Math.max(0, e.limit - e.before) / daysLeft : 0), 0)), todaySpent = S('today');
  // reszta: kategorie bez limitu
  const rest = new Map();
  for (const t of list) { const k = kinds.get(t.id), r = root(t.categoryId); if (cost(t) > 0 && (k === 'daily' || k === 'large') && !envOf.has(t.id)) { const x = rest.get(r?.id || '') || { id: r?.id || null, spent: 0, n: 0 }; x.spent += cost(t); x.n++; rest.set(r?.id || '', x); } }
  // narastająco dzień po dniu (tylko to, co liczy się w limitach)
  const byDay = Array(dim).fill(0);
  for (const t of list) if (envOf.has(t.id)) byDay[+t.date.slice(8, 10) - 1] += cost(t);
  let run = 0; const cum = byDay.map((v, i) => { run += v; return i < day ? run : null; });
  return {
    month, today, dim, day, daysLeft, cur, suggested, kinds, bills, buckets, env, envOf, other, twins, rest: [...rest.values()].sort((a, b) => b.spent - a.spent), byDay, cum,
    total: list.reduce((s, t) => s + cost(t), 0), refunded: list.reduce((s, t) => s + (R.back.get(t.id) || 0), 0), limit: S('limit'), spent: S('spent'), left: S('left'), over: S('over'),
    perDay, todaySpent, leftToday: perDay - todaySpent, tomorrow: daysLeft > 1 ? Math.round(S('left') / (daysLeft - 1)) : null,
  };
}

/**
 * Czy kupować? price, env – koperta z makeBudget (albo null), cash – gotówka po rachunkach tego miesiąca, low – najniższy stan gotówki w ciągu roku
 * według planu, monthly – ile zostaje miesięcznie. Zwraca { v: 'yes' | 'wait' | 'no', why, months }.
 */
export function judge({ price, env, cash, low = cash, monthly }) {
  if (price > cash) return { v: 'no', why: 'cash' };
  if (low - price < 0 && price >= 10000) return { v: 'no', why: 'low' }; // poniżej 100 zł nie straszymy prognozą
  if (env) {
    if (price <= env.left) return { v: 'yes', why: 'fits' };
    if (price <= env.limit) return { v: 'wait', why: 'next' };
    const months = Math.ceil(price / env.limit);
    return months <= 3 ? { v: 'wait', why: 'save', months } : { v: 'no', why: 'big', months };
  }
  if (monthly > 0 && price <= monthly * 0.1) return { v: 'yes', why: 'small' };
  return monthly > 0 && price <= monthly ? { v: 'wait', why: 'part' } : { v: 'no', why: 'much' };
}
