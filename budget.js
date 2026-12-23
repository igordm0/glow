// ===== Glow – wspólny silnik budżetu =====
// Ten sam plik działa na stronie (repo glow) i na serwerze (repo glow-server): strona, widżet i bot pokazują jedną liczbę.
// Zmieniasz tutaj? Skopiuj plik do drugiego repozytorium.
//
// Jak liczymy:
// 1. Każdy wydatek trafia do jednej z grup: codzienne, duże (od 200 zł), zaplanowane (stałe opłaty, zęby, odznaczone przez Igora), wyjazdy.
// 2. Limity to osobne koperty. Liczą się w nich wydatki codzienne i duże, bez zaplanowanych i wyjazdów.
// 3. „Na dziś” = suma tego, co zostało w kopertach, podzielona przez dni do końca miesiąca. Przekroczona koperta daje 0,
//    ale nie zabiera pieniędzy z innych (drogi zakup z Przyjemności nie zabiera budżetu na jedzenie).

export const LARGE = 20000; // grosze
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

/** Czy kategoria (albo jej nadrzędna) jest poza limitami. */
export function isPlannedCat(cat, root) {
  if (!cat) return false;
  if (root?.fixed) return true;
  if (cat.noLimit != null) return !!cat.noLimit;
  if (root && root !== cat && root.noLimit) return true;
  return PLANNED_DEFAULT.includes(cat.name);
}

/**
 * tx – wydatki (dowolny zakres, silnik sam bierze miesiąc), cats – kategorie, recs – stałe opłaty, plan – meta/settings.plan (kwoty w groszach).
 * avg – opcjonalne średnie { idKategorii: grosze }, używane tylko wtedy, gdy nie ma ani jednego limitu.
 */
export function makeBudget({ tx, cats, recs = [], plan = {}, today, month = today.slice(0, 7), avg = null, keyOf = null }) {
  const byId = new Map(cats.map((c) => [c.id, c])), root = (id) => { const c = byId.get(id); return c?.parentId ? byId.get(c.parentId) || c : c; };
  const cur = today.slice(0, 7) === month, past = month < today.slice(0, 7);
  const dim = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(), day = cur ? +today.slice(8, 10) : past ? dim : 0, daysLeft = cur ? dim - day + 1 : past ? 0 : dim;
  const list = tx.filter((t) => t.type === 'expense' && t.date?.slice(0, 7) === month && (!cur || t.date <= today));
  const bills = matchBills(list, recs, keyOf);
  const bucketOf = (t) => {
    const c = byId.get(t.categoryId), r = root(t.categoryId);
    if (r?.name === TRIP) return 'trip';
    if (t.noLimit === true || r?.fixed || (t.noLimit == null && (bills.has(t.id) || isPlannedCat(c, r)))) return 'planned';
    return (t.amount || 0) >= LARGE ? 'large' : 'daily';
  };
  const buckets = { daily: { sum: 0, n: 0, ids: [] }, large: { sum: 0, n: 0, ids: [] }, planned: { sum: 0, n: 0, ids: [] }, trip: { sum: 0, n: 0, ids: [] } };
  const kinds = new Map();
  for (const t of list) { const k = bucketOf(t), b = buckets[k]; kinds.set(t.id, k); b.sum += t.amount || 0; b.n++; b.ids.push(t.id); }

  // koperty
  const off = new Set(plan.off || []), roots = cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP);
  let lim = roots.filter((c) => (plan.targets?.[c.id] || 0) > 0 && !off.has(c.id)).map((c) => [c, plan.targets[c.id]]);
  const suggested = !lim.length && !!avg;
  if (suggested) lim = roots.filter((c) => (avg[c.id] || 0) >= 500 && !off.has(c.id)).map((c) => [c, avg[c.id]]);
  const env = lim.map(([c, limit]) => {
    const mine = list.filter((t) => (kinds.get(t.id) === 'daily' || kinds.get(t.id) === 'large') && root(t.categoryId)?.id === c.id), add = (f) => mine.reduce((s, t) => s + (f(t) ? t.amount || 0 : 0), 0);
    const spent = add(() => true), todayS = cur ? add((t) => t.date === today) : 0, before = spent - todayS;
    const perDay = daysLeft ? Math.max(0, limit - before) / daysLeft : 0, ratio = spent / limit, pace = day / dim;
    return { id: c.id, name: c.name, limit, spent, before, today: todayS, large: add((t) => kinds.get(t.id) === 'large'), n: mine.length, left: Math.max(0, limit - spent), over: Math.max(0, spent - limit), perDay: Math.round(perDay), ratio, pace,
      status: spent > limit ? 'over' : cur && ratio > pace + 0.1 && ratio > 0.4 ? 'fast' : 'ok' };
  }).sort((a, b) => { const o = (x) => { const i = ORDER.indexOf(x.name); return i < 0 ? 9 : i; }; return o(a) - o(b) || b.limit - a.limit; });
  const S = (k) => env.reduce((s, e) => s + e[k], 0), ids = new Set(env.map((e) => e.id));
  const perDay = Math.round(env.reduce((s, e) => s + (daysLeft ? Math.max(0, e.limit - e.before) / daysLeft : 0), 0)), todaySpent = S('today');
  // reszta: kategorie bez limitu
  const rest = new Map();
  for (const t of list) { const k = kinds.get(t.id), r = root(t.categoryId); if ((k === 'daily' || k === 'large') && !ids.has(r?.id)) { const x = rest.get(r?.id || '') || { id: r?.id || null, spent: 0, n: 0 }; x.spent += t.amount || 0; x.n++; rest.set(r?.id || '', x); } }
  // narastająco dzień po dniu (tylko to, co liczy się w limitach)
  const byDay = Array(dim).fill(0);
  for (const t of list) if ((kinds.get(t.id) === 'daily' || kinds.get(t.id) === 'large') && ids.has(root(t.categoryId)?.id)) byDay[+t.date.slice(8, 10) - 1] += t.amount || 0;
  let run = 0; const cum = byDay.map((v, i) => { run += v; return i < day ? run : null; });
  return {
    month, today, dim, day, daysLeft, cur, suggested, kinds, bills, buckets, env, rest: [...rest.values()].sort((a, b) => b.spent - a.spent), byDay, cum,
    total: list.reduce((s, t) => s + (t.amount || 0), 0), limit: S('limit'), spent: S('spent'), left: S('left'), over: S('over'),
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
