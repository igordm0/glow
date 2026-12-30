// ===== Glow – wspólna prognoza gotówki =====
// Ten sam plik działa na stronie (repo glow) i na serwerze (repo glow-server). Zmieniasz tutaj? Skopiuj do drugiego repozytorium.
//
// Jak liczymy koniec każdego miesiąca:
//   gotówka + wpływy − stałe opłaty − jednorazowe − codzienne wydatki
// 1. Wypłata przychodzi miesiąc po pracy: godziny z grafiku DSC × stawka. Tygodnie bez grafiku = typowy tydzień z 3 ostatnich wypłat.
// 2. Codzienne wydatki = średnia z 3 pełnych miesięcy, BEZ tego, co plan ma osobno: stałych opłat, rachunków (przelewy do domu),
//    zaplanowanych kategorii (zęby), wyjazdów i pojedynczych zakupów ponad 1000 zł. Inaczej to samo schodziłoby dwa razy.
// 3. Bieżący miesiąc liczy się od dziś: tylko opłaty, które jeszcze nie zeszły, i reszta dni.
import { isPlannedCat, matchBills, plainKey, twinMap } from './budget.js';
import { guessPath } from './cattree.js';

export const ymAdd = (ym, k) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const dimOf = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const monday = (iso) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const BILLS = 'Dom i rachunki', TRIP = 'Wyjazd', BIG = 100000;
const isIncome = (r) => r.type === 'income';
const named = (r, t) => (r.match && plainKey(t.merchant).includes(r.match)) || t.note === r.name || t.merchant === r.name;

/** Wypłata z DSC (na wyciągu „DCS COMMUNICATION…”). */
export const isSalary = (t) => t.type === 'income' && /\b(dcs|dsc)\b/.test(plainKey(t.merchant || t.note));
/** Pozycja planu, która jest wypłatą liczoną z godzin. */
export const salaryRec = (recs) => recs.find((r) => isIncome(r) && (r.every || 0) > 0 && /wyp[lł]ata|pensja|dsc|praca/i.test(r.name || '')) || null;

/** (tx) => czy to codzienny wydatek, który powtórzy się w kolejnych miesiącach i nie jest nigdzie indziej w planie. */
export function everydayFilter(cats, recs) {
  const raw = new Map(cats.map((c) => [c.id, c])), twins = twinMap(cats), get = (id) => raw.get(twins.get(id)), root = (id) => { const c = get(id); return c?.parentId ? get(c.parentId) || c : c; };
  const fixed = recs.filter((r) => !isIncome(r) && (r.every || 0) > 0);
  const f = (t) => {
    if (t.type !== 'expense' || (t.amount || 0) > BIG || t.fixedOf || t.noLimit === true) return false;
    const r = root(t.categoryId);
    if (r?.fixed || r?.name === TRIP || r?.name === BILLS) return false;
    if (t.noLimit == null && isPlannedCat(get(t.categoryId), r)) return false;
    return t.notFixed || !fixed.some((x) => named(x, t));
  };
  f.root = root;
  return f;
}

/** Średnia miesięczna codziennych wydatków z ostatnich pełnych miesięcy z danymi: { total, by: Map(id kategorii głównej → grosze) }. */
export function usualSpend(tx, isDay, ym, n = 3) {
  const months = Array.from({ length: n }, (_, k) => ymAdd(ym, -1 - k)), any = new Set(), by = new Map();
  for (const t of tx) { const m = t.date?.slice(0, 7); if (!months.includes(m)) continue; any.add(m); if (isDay(t)) { const id = isDay.root(t.categoryId)?.id || ''; by.set(id, (by.get(id) || 0) + (t.amount || 0)); } }
  for (const [k, v] of by) by.set(k, Math.round(v / Math.max(1, any.size)));
  return { total: [...by.values()].reduce((s, v) => s + v, 0), by, months: any.size };
}
/** To samo, gdy Igor trzyma się limitów: każda koperta najwyżej do limitu, kategorie bez limitu jak zwykle. */
export function limitedSpend(by, budget) {
  if (!budget?.env?.length) return [...by.values()].reduce((s, v) => s + v, 0);
  const env = new Map(budget.env.map((e) => [e.id, { limit: e.limit, v: 0 }])); let rest = 0;
  for (const [id, v] of by) { const e = env.get(budget.twins?.get(id) || id) || env.get(budget.other); if (e) e.v += v; else rest += v; }
  return [...env.values()].reduce((s, e) => s + Math.min(e.limit, e.v), rest);
}

/**
 * Regularne pozycje spoza planu, których w tym miesiącu jeszcze nie było, a przez ostatnie 3 miesiące były zawsze:
 * przelewy do domu (Dom i rachunki) i stałe wpływy (np. renta). [{ key, name, amount, day, type }]
 * seen – data ostatniego wyciągu konta głównego. Czego wyciąg nie mógł jeszcze pokazać, na to dalej czekamy; bez niego po 5 dniach od zwykłej daty pozycja znika.
 */
export function usualBills({ tx, cats, recs, today, seen = null }) {
  const cur = today.slice(0, 7), day = +today.slice(8, 10), months = [1, 2, 3].map((k) => ymAdd(cur, -k)), root = everydayFilter(cats, recs).root, G = new Map();
  const active = recs.filter((r) => (r.every || 0) > 0 && (!r.startsOn || r.startsOn.slice(0, 7) <= cur) && (!r.endsOn || r.endsOn.slice(0, 7) >= cur)), pay = salaryRec(recs), incPlanned = active.some((r) => isIncome(r) && r !== pay);
  for (const t of tx) {
    const inc = t.type === 'income', c = root(t.categoryId)?.name;
    if (!t.date || (!inc && t.type !== 'expense') || t.fixedOf || (inc ? incPlanned || isSalary(t) || /^zwrot/i.test(c || '') : c !== BILLS)) continue;
    const key = plainKey(t.merchant || t.note), id = `${t.type}|${key}`, m = t.date.slice(0, 7); if (!key || (m !== cur && !months.includes(m))) continue;
    const g = G.get(id) || { key, type: t.type, name: t.merchant || t.note, l: [], now: false }; if (m === cur) g.now = true; else g.l.push(t); G.set(id, g);
  }
  const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)], like = (a, b) => a.length > 3 && b.length > 3 && a.slice(0, 3) === b.slice(0, 3) && Math.abs(a.length - b.length) < 3;
  // jest w planie: ta sama nazwa i kwota choć trochę podobna („Rachunki dla mamy” tak, „Spotify (plan z mamą)” nie)
  const inPlan = (g) => active.some((r) => isIncome(r) === (g.type === 'income') && r.amount >= g.amount * 0.1 && ((r.match && g.key.includes(r.match)) || plainKey(r.name).split(' ').some((a) => g.key.split(' ').some((b) => like(a, b)))));
  return [...G.values()].filter((g) => !g.now && new Set(g.l.map((t) => t.date.slice(0, 7))).size === 3).map((g) => ({ key: g.key, name: g.name, amount: mid(g.l.map((t) => t.amount)), day: mid(g.l.map((t) => +t.date.slice(8, 10))), type: g.type })).filter((g) => g.amount >= 5000 && (g.day + 5 >= day || (seen && seen < `${cur}-${String(Math.min(g.day, dimOf(cur))).padStart(2, '0')}`)) && !inPlan(g));
}
/** Kiedy schodzą opłaty roczne: Map(id → miesiąc 'RRRR-MM' ostatniej płatności). Bez historii kwota rozkłada się na 12 miesięcy. */
const yearlyMonths = (tx, recs) => new Map(recs.filter((r) => !isIncome(r) && r.every === 12).map((r) => [r.id, tx.filter((t) => t.type === 'expense' && (t.fixedOf === r.id || (!t.notFixed && named(r, t)))).map((t) => t.date).sort().pop()?.slice(0, 7)]).filter(([, m]) => m));

/**
 * Godziny w DSC: (miesiąc) => { h, sched, est, plan }. shifts [{date, hours}], offs [daty wolne], salaries – kwoty ostatnich wypłat (gr),
 * payRate w groszach za godzinę, plan { 'RRRR-MM': godziny } – ile Igor sam założył (liczy się, dopóki nie ma całego grafiku).
 */
export function hoursModel({ shifts = [], offs = [], salaries = [], payRate, plan = {}, fallback = 0 }) {
  const by = {}, known = new Set();
  for (const s of shifts) if (s.date) { by[s.date] = (by[s.date] || 0) + (s.hours || 0); known.add(monday(s.date)); }
  for (const d of offs) known.add(monday(d));
  const last = salaries.slice(-3), monthPay = last.length ? last.reduce((a, v) => a + v, 0) / last.length : fallback, perDay = payRate ? monthPay / payRate / 26.1 : 0; // pn–sb: śr. 26,1 dnia
  const f = (m) => {
    let sched = 0, est = 0;
    for (let i = 1, n = dimOf(m); i <= n; i++) { const d = `${m}-${String(i).padStart(2, '0')}`; if (known.has(monday(d))) sched += by[d] || 0; else if (dow(d) !== 0) est += perDay; }
    const own = +plan?.[m] || 0, h = est > 0 && own ? Math.max(sched, own) : sched + est;
    return { h, sched, est: Math.max(0, h - sched), plan: est > 0 && own > 0 };
  };
  f.typical = Math.round(perDay * 26.1 * 10) / 10;
  return f;
}

/**
 * Prognoza: [{ m, inc, bills, once, daily, start, end, items }], pierwszy wiersz to reszta bieżącego miesiąca.
 * paid – zbiór id opłat, które w tym miesiącu już zeszły; gotPay – wypłata już przyszła; skip – id wyłączonych subskrypcji;
 * moves { idWydatku: { to: 'RRRR-MM', parts: n } } – przesunięcie albo rozłożenie jednorazowego wydatku.
 */
export function cashForecast({ today, cash, recs, daily, hours, payRate, months = 12, paid = new Set(), gotPay = false, skip = new Set(), moves = {}, usual = [], dailyNow = null, yearly = new Map() }) {
  const cur = today.slice(0, 7), day = +today.slice(8, 10), rest = (dimOf(cur) - day + 1) / dimOf(cur), pay = salaryRec(recs), rows = [];
  const onceAt = (m) => recs.filter((r) => !isIncome(r) && !(r.every > 0) && r.startsOn).flatMap((r) => {
    const mv = moves[r.id], to = mv?.to || r.startsOn.slice(0, 7), n = Math.max(1, mv?.parts || 1), k = (+m.slice(0, 4) - +to.slice(0, 4)) * 12 + +m.slice(5) - +to.slice(5);
    if (k < 0 || k >= n) return [];
    const part = Math.round(r.amount / n); // ostatnia rata bierze resztę z zaokrągleń
    return [{ id: r.id, name: r.name, amount: k === n - 1 ? r.amount - part * (n - 1) : part, kind: 'once', ...(n > 1 ? { part: k + 1, parts: n } : {}) }];
  });
  let run = cash;
  for (let i = 0; i <= months; i++) {
    const m = ymAdd(cur, i), share = i ? 1 : rest, items = [];
    for (const r of recs) {
      if (!(r.every > 0) || skip.has(r.id) || (r.startsOn && m < r.startsOn.slice(0, 7)) || (r.endsOn && m > r.endsOn.slice(0, 7))) continue;
      if (!i && paid.has(r.id)) continue;
      if (isIncome(r)) { if (r === pay || (!i && day > 20)) continue; items.push({ id: r.id, name: r.name, amount: Math.round((r.amount || 0) / r.every), kind: 'inc' }); }
      else if (yearly.has(r.id)) { if (yearly.get(r.id).slice(5) === m.slice(5) && m > yearly.get(r.id)) items.push({ id: r.id, name: r.name, amount: r.amount || 0, kind: 'bill', every: 12, full: true }); }
      else items.push({ id: r.id, name: r.name, amount: r.every === 1 ? r.amount || 0 : Math.round(((r.amount || 0) / r.every) * share), kind: 'bill', ...(r.every > 1 ? { every: r.every } : {}) });
    }
    for (const r of recs) if (isIncome(r) && !(r.every > 0) && r.startsOn?.slice(0, 7) === m && (i || !paid.has(r.id))) items.push({ id: r.id, name: r.name, amount: r.amount || 0, kind: 'inc' });
    // wypłata za poprzedni miesiąc; przychodzi ok. 10., więc po 20. bieżącego miesiąca już na nią nie czekamy
    if (i || (!gotPay && day <= 20)) { const h = hours ? hours(ymAdd(m, -1)) : { h: 0 }, amount = h.h > 0 ? Math.round(h.h * payRate) : pay?.amount || 0; if (amount) items.push({ id: pay?.id || 'pay', name: pay?.name || 'Wypłata', amount, kind: 'pay', h: Math.round(h.h), est: h.est > 0.5 }); }
    items.push(...onceAt(m).filter((x) => i || !paid.has(x.id)));
    if (!i) for (const u of usual) items.push({ id: `u:${u.key}`, key: u.key, name: u.name, amount: u.amount, kind: u.type === 'income' ? 'inc' : 'bill', usual: true, day: u.day });
    const day$ = Math.round(!i && dailyNow != null ? dailyNow : daily * share); if (day$) items.push({ id: 'daily', amount: day$, kind: 'daily' });
    const sum = (...k) => items.filter((x) => k.includes(x.kind)).reduce((s, x) => s + x.amount, 0), start = run, inc = sum('inc', 'pay'), bills = sum('bill'), once = sum('once');
    run += inc - bills - once - day$;
    rows.push({ m, start, inc, bills, once, daily: day$, net: run - start, end: run, items: items.sort((a, b) => b.amount - a.amount) });
  }
  return rows;
}

/** Najgorszy moment: { v, m, i }. */
export const lowPoint = (rows) => rows.reduce((a, r, i) => (r.end < a.v ? { v: r.end, m: r.m, i } : a), { v: Infinity, m: null, i: -1 });
/** Pierwszy miesiąc na minusie albo null. */
export const firstBelow = (rows, limit = 0) => rows.find((r) => r.end < limit) || null;

/**
 * Całość z surowych danych: strona i bot wołają tylko to. tx – operacje po odjęciu zwrotów (netTx), budget i nextBudget – wynik makeBudget tego i następnego miesiąca (albo null),
 * k – poprawka z rozliczonych prognoz (bot), pass – { hours, extra, recs } dla „co jeśli”. Zwraca { usual, limits, daily, by, hours, typical, home }.
 */
export function cashPlan({ today, cash, tx, cats, recs, shifts = [], offs = [], payRate, hoursPlan = {}, months = 12, moves = {}, cancel = [], budget = null, nextBudget = budget, keyOf = null, fallbackPay = 0, skipUsual = [], k = 1, seen = null }) {
  const cur = today.slice(0, 7), now = tx.filter((t) => t.date?.slice(0, 7) === cur), isDay = everydayFilter(cats, recs), u = usualSpend(tx, isDay, cur), inc = now.filter((t) => t.type === 'income');
  const salaries = tx.filter(isSalary).sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => t.amount), pay = salaryRec(recs);
  const hours = hoursModel({ shifts, offs, salaries, payRate, plan: hoursPlan, fallback: pay?.amount || fallbackPay });
  const paid = new Set(matchBills(now.filter((t) => t.type === 'expense'), recs, keyOf).values());
  for (const r of recs) if (isIncome(r) && r !== pay && inc.some((t) => !isSalary(t) && (named(r, t) || (t.amount >= r.amount * 0.6 && t.amount <= r.amount * 1.5)))) paid.add(r.id);
  const prev = ymAdd(cur, -1), late = seen && seen.slice(0, 7) <= prev ? usualBills({ tx: tx.filter((t) => t.date?.slice(0, 7) <= prev), cats, recs, today: `${prev}-${dimOf(prev)}`, seen }).filter((x) => !skipUsual.includes(`${prev}:${x.key}`)).map((x) => ({ ...x, key: `${prev}:${x.key}`, late: true })) : []; // wyciąg sprzed końca poprzedniego miesiąca: te pozycje pewnie już zeszły, ale saldo ich jeszcze nie zna
  const home = [...late, ...usualBills({ tx, cats, recs, today, seen })], usual = home.filter((x) => !skipUsual.includes(`${cur}:${x.key}`));
  const total = Math.round(u.total * k), kept = Math.min(total, Math.round(limitedSpend(u.by, nextBudget || budget) * k)), day = +today.slice(8, 10), rest = (dimOf(cur) - day + 1) / dimOf(cur);
  const args = { today, cash, recs, hours, payRate, months, paid, gotPay: inc.some(isSalary), moves, usual, yearly: yearlyMonths(tx, recs) }, run = (daily, dailyNow, skip, mv = moves) => cashForecast({ ...args, daily, dailyNow, skip, moves: mv });
  const both = (mv) => ({ usual: run(total, null, new Set(), mv), limits: run(kept, budget?.env?.length ? Math.min(budget.left, total * rest) : null, new Set(cancel), mv) });
  /** Dowolna próba: what('usual' | 'limits', { recs, months, cash }) – np. zakup auta z miesięcznymi kosztami. */
  const what = (mode, over = {}) => cashForecast({ ...args, daily: mode === 'limits' ? kept : total, dailyNow: mode === 'limits' && budget?.env?.length ? Math.min(budget.left, total * rest) : null, skip: new Set(mode === 'limits' ? cancel : []), ...over });
  return { ...both(moves), withMoves: both, what, daily: { usual: total, limits: kept }, by: u.by, hours, typical: hours.typical, home, paid, isDay, args };
}

const NEED = ['Jedzenie', 'Zdrowie', 'Transport', 'Studia i nauka'];
export const CUT = { easy: 0.1, mid: 0.25, hard: 0.4 };
/**
 * Propozycja limitów z tego, co naprawdę schodzi: jedzenie, zdrowie, transport i studia jak zwykle, reszta o wybraną część mniej,
 * kategorie poniżej 50 zł razem w „Inne”. by – z usualSpend, targets – obecne limity. [{ id, name, usual, need, other, now, limit }]
 */
export function proposeLimits({ by, cats, targets = {}, cut = 'mid' }) {
  const twins = twinMap(cats, targets), all = new Map(cats.map((c) => [c.id, c])), sum = new Map(), other = cats.find((c) => c.name === 'Inne' && !c.parentId && (c.type || 'expense') === 'expense' && twins.get(c.id) === c.id); let rest = 0;
  for (const [id, v] of by) { const k = twins.get(id); if (!all.has(k) || k === other?.id) rest += v; else sum.set(k, (sum.get(k) || 0) + v); }
  const rows = []; for (const [id, v] of sum) { if (v < 5000) { rest += v; continue; } rows.push({ id, name: all.get(id).name, usual: v, need: NEED.includes(all.get(id).name) }); }
  rows.sort((a, b) => b.need - a.need || b.usual - a.usual);
  if (other && (rows.length || rest)) rows.push({ id: other.id, name: other.name, usual: rest, need: false, other: true });
  return rows.map((r) => ({ ...r, now: targets?.[r.id] || 0, limit: Math.max(1000, Math.ceil((r.other ? Math.max(r.usual, 5000) : r.usual * (r.need ? 1 : 1 - CUT[cut])) / 1000) * 1000) }));
}
/** Najniższa gotówka, gdy od miesiąca `from` codzienne wydatki spadną do `total` (rows – przebieg w zwykłym tempie, usual – ile teraz schodzi). */
export function lowWith(rows, usual, total, from) {
  let run = 0, out = { v: Infinity, m: null };
  rows.forEach((r, i) => { if (i && r.m >= from) run += Math.max(0, usual - total); if (r.end + run < out.v) out = { v: r.end + run, m: r.m }; });
  return out;
}
/** Najłagodniejsze cięcie, przy którym gotówka nie schodzi poniżej zera; gdy żadne nie wystarcza – najmocniejsze. */
export const pickCut = ({ rows, usual, from, ...p }) => Object.keys(CUT).find((cut) => lowWith(rows, usual, proposeLimits({ ...p, cut }).reduce((s, r) => s + r.limit, 0), from).v >= 0) || 'hard';

// ---------- Stałe opłaty: „prawie wydane” ----------
/** Subskrypcja (można zrezygnować) czy stała opłata (trzeba zapłacić, np. rata, dentysta, fryzjer)? Wybór Igora (pole kind) wygrywa z nazwą. */
export const isSub = (r) => (r.kind ? r.kind === 'sub' : (guessPath(r.name || '', 'expense') || '').startsWith('Subskrypcje'));
/**
 * Stałe opłaty jednego miesiąca. Niezapłacone traktujemy jak prawie wydane pieniądze. tx – operacje po zwrotach.
 * { items: [{ r, id, name, kind: 'must' | 'sub' | 'once' | 'usual', amount, paid, tx, day, fixedDay }], due, paid, total, n, done, by: { must: { due, paid, total, n, done }… } }
 */
export function fixedMonth({ today, month = today.slice(0, 7), tx, cats, recs, keyOf = null, skipUsual = [], seen = null }) {
  const inM = tx.filter((t) => t.type === 'expense' && t.date?.slice(0, 7) === month), bills = matchBills(inM, recs, keyOf), year = yearlyMonths(tx, recs), dim = dimOf(month), of = new Map();
  for (const t of inM) { const id = bills.get(t.id); if (id) of.set(id, [...(of.get(id) || []), t]); }
  const items = [];
  for (const r of recs) {
    if (isIncome(r)) continue;
    const l = of.get(r.id) || [], live = (!r.startsOn || r.startsOn.slice(0, 7) <= month) && (!r.endsOn || r.endsOn.slice(0, 7) >= month);
    if (!(r.every === 1 ? live : r.every > 1 ? l.length || (live && year.get(r.id)?.slice(5) === month.slice(5) && month > year.get(r.id)) : r.startsOn?.slice(0, 7) === month)) continue;
    const t = [...l].sort((a, b) => Math.abs(a.amount - r.amount) - Math.abs(b.amount - r.amount))[0] || null;
    const last = t || r.day ? null : tx.filter((x) => x.type === 'expense' && x.date < `${month}-01` && (x.fixedOf === r.id || (!x.notFixed && (named(r, x) || (keyOf && r.match && (keyOf(x.merchant || '') || '').includes(r.match)))))).map((x) => x.date).sort().pop();
    const day = t ? +t.date.slice(8, 10) : r.day ? Math.min(r.day, dim) : last ? Math.min(+last.slice(8, 10), dim) : null;
    items.push({ r, id: r.id, name: r.name, kind: !(r.every > 0) ? 'once' : isSub(r) ? 'sub' : 'must', amount: t ? t.amount : r.amount || 0, paid: !!t, tx: t, day, fixedDay: !!r.day });
  }
  if (month === today.slice(0, 7)) for (const u of usualBills({ tx, cats, recs, today, seen })) if (u.type === 'expense' && !skipUsual.includes(`${month}:${u.key}`)) items.push({ r: null, id: `u:${u.key}`, key: u.key, name: u.name, kind: 'usual', amount: u.amount, paid: false, tx: null, day: u.day, fixedDay: false });
  items.sort((a, b) => a.paid - b.paid || (a.day ?? 99) - (b.day ?? 99) || b.amount - a.amount);
  const sum = (l) => { const p = l.filter((x) => x.paid), S = (q) => q.reduce((s, x) => s + x.amount, 0); return { paid: S(p), due: S(l) - S(p), total: S(l), n: l.length, done: p.length }; };
  return { items, ...sum(items), by: Object.fromEntries(['must', 'sub', 'once', 'usual'].map((k) => [k, sum(items.filter((x) => x.kind === k))])) };
}

/**
 * Ile można dziś spokojnie odłożyć: najniższy stan gotówki w ciągu najbliższych miesięcy (prognoza z limitami) minus zapas, którego nie ruszamy.
 * rows – miesiące prognozy [{ m, end }], cash – gotówka po stałych opłatach tego miesiąca. Zwraca { v, low, m }: m = miesiąc, który ogranicza.
 */
export function putAside({ rows, cash, keep = 50000, months = 6 }) {
  const l = rows.slice(0, months).reduce((a, r) => (r.end < a.v ? { v: r.end, m: r.m } : a), { v: cash, m: null });
  return { v: Math.max(0, Math.floor((l.v - keep) / 1000) * 1000), low: l.v, m: l.m };
}
