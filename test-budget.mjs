// Testy wspólnego silnika budżetu (node --test). Dane wymyślone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetFrom, judge, limitPatch, makeBudget, matchBills, matchRefunds, netTx, promotePlan, twinMap } from './budget.js';

const cats = [
  { id: 'food', name: 'Jedzenie' }, { id: 'shop', name: 'Zakupy spożywcze', parentId: 'food' }, { id: 'fun', name: 'Przyjemności' }, { id: 'games', name: 'Gry', parentId: 'fun' },
  { id: 'health', name: 'Zdrowie' }, { id: 'teeth', name: 'Zęby', parentId: 'health' }, { id: 'hair', name: 'Higiena i fryzjer', parentId: 'health' }, { id: 'subs', name: 'Subskrypcje', fixed: true }, { id: 'trip', name: 'Wyjazd' }, { id: 'other', name: 'Inne' },
];
const recs = [{ id: 'gym', name: 'Siłownia', amount: 13000, every: 1, match: 'fabryka ciala' }, { id: 'hairR', name: 'Fryzjer', amount: 10000, every: 1, match: 'fryz', categoryId: 'hair' }, { id: 'brace', name: 'Aparat', amount: 400000, every: 0, startsOn: '2027-01', categoryId: 'health' }];
const plan = { targets: { food: 60000, fun: 50000, health: 30000, other: 0 } };
let n = 0;
const t = (date, amount, categoryId, x = {}) => ({ id: 't' + n++, type: 'expense', date, amount, categoryId, merchant: '', ...x });
const B = (tx, o = {}) => makeBudget({ tx, cats, recs, plan, today: '2026-12-22', ...o });

test('przekroczona koperta nie zabiera pieniędzy z innych', () => {
  const b = B([t('2026-12-02', 90000, 'games'), t('2026-12-05', 40000, 'shop')]);
  const fun = b.env.find((e) => e.id === 'fun'), food = b.env.find((e) => e.id === 'food');
  assert.equal(b.daysLeft, 10);
  assert.equal(fun.over, 40000); assert.equal(fun.perDay, 0); assert.equal(fun.status, 'over'); assert.equal(fun.large, 90000);
  assert.equal(food.left, 20000); assert.equal(food.perDay, 2000);
  assert.equal(b.perDay, 2000 + 3000); // jedzenie 200 zł + zdrowie 300 zł na 10 dni
  assert.equal(b.over, 40000); assert.equal(b.left, 50000);
});
test('podkategorie liczą się do limitu kategorii głównej, dzisiejsze wydatki schodzą z dzisiejszej kwoty', () => {
  const b = B([t('2026-12-22', 3500, 'shop')]);
  assert.equal(b.perDay, 14000); assert.equal(b.todaySpent, 3500); assert.equal(b.leftToday, 10500);
  assert.equal(b.tomorrow, Math.round((56500 + 50000 + 30000) / 9));
});
test('zaplanowane i wyjazdy są poza limitami', () => {
  const b = B([t('2026-12-03', 13000, 'health', { merchant: 'FABRYKA CIAŁA' }), t('2026-12-04', 25000, 'teeth'), t('2026-12-05', 5500, 'subs'), t('2026-12-06', 8000, 'trip'), t('2026-12-07', 4000, 'health')]);
  assert.equal(b.env.find((e) => e.id === 'health').spent, 4000);
  assert.deepEqual([b.buckets.planned.sum, b.buckets.trip.sum, b.buckets.daily.sum, b.buckets.large.sum], [43500, 8000, 4000, 0]);
  assert.equal(b.total, 55500);
});
test('grupy sumują się do całości miesiąca', () => {
  const b = B([t('2026-12-01', 1234, 'shop'), t('2026-12-02', 84134, 'games'), t('2026-12-03', 700, 'other'), t('2026-12-04', 999, null), t('2026-11-30', 5000, 'shop'), t('2026-12-25', 5000, 'shop')]);
  assert.equal(Object.values(b.buckets).reduce((s, x) => s + x.sum, 0), b.total);
  assert.equal(b.total, 1234 + 84134 + 700 + 999);
  assert.deepEqual(b.rest.map((r) => r.id), [null, 'other']); // zero w limicie = brak limitu
});
test('przełączniki Igora: wydatek i kategoria poza limitem', () => {
  const x = t('2026-12-02', 90000, 'games', { noLimit: true });
  assert.equal(B([x]).env.find((e) => e.id === 'fun').spent, 0);
  assert.equal(B([x]).buckets.planned.sum, 90000);
  const c2 = cats.map((c) => (c.id === 'teeth' ? { ...c, noLimit: false } : c.id === 'games' ? { ...c, noLimit: true } : c));
  const b = B([t('2026-12-02', 5000, 'teeth'), t('2026-12-02', 6000, 'games')], { cats: c2 });
  assert.equal(b.env.find((e) => e.id === 'health').spent, 5000); assert.equal(b.env.find((e) => e.id === 'fun').spent, 0);
  assert.equal(B([t('2026-12-02', 5000, 'teeth', { noLimit: false })]).env.find((e) => e.id === 'health').spent, 5000);
});
test('sama kategoria pasuje do opłaty tylko raz, a jednorazowa tylko w swoim miesiącu', () => {
  const a = t('2026-12-02', 9000, 'hair'), b = t('2026-12-10', 10000, 'hair'), c = t('2026-10-10', 390000, 'health'), d = t('2027-01-10', 390000, 'health');
  assert.deepEqual([...matchBills([a, b], recs)], [[b.id, 'hairR']]);
  assert.equal(matchBills([c], recs).size, 0); assert.equal(matchBills([d], recs).get(d.id), 'brace');
  assert.equal(matchBills([{ ...b, notFixed: true }], recs).size, 0);
});
test('stary miesiąc, ostatni dzień miesiąca i brak limitów', () => {
  const old = B([t('2026-11-10', 70000, 'shop')], { month: '2026-11' });
  assert.equal(old.daysLeft, 0); assert.equal(old.perDay, 0); assert.equal(old.env.find((e) => e.id === 'food').over, 10000); assert.equal(old.cum.at(-1), 70000);
  const last = B([t('2026-12-31', 1000, 'shop')], { today: '2026-12-31' });
  assert.equal(last.daysLeft, 1); assert.equal(last.perDay, 140000); assert.equal(last.tomorrow, null);
  assert.equal(B([], { plan: {} }).env.length, 0);
  const s = B([], { plan: {}, avg: { food: 60000, other: 100 } });
  assert.equal(s.suggested, true); assert.deepEqual(s.env.map((e) => e.id), ['food']);
});

test('Can I Buy It: mieści się, lepiej poczekać, odpuść', () => {
  const env = { left: 20000, limit: 50000, spent: 30000 };
  assert.equal(judge({ price: 6000, env, cash: 300000, low: 100000, monthly: 200000 }).v, 'yes');
  assert.notEqual(judge({ price: 45000, env, cash: 300000, low: 100000, monthly: 200000 }).v, 'yes');
  assert.equal(judge({ price: 400000, env, cash: 300000, low: 100000, monthly: 200000 }).v, 'no');
  assert.equal(judge({ price: 240000, env, cash: 300000, low: 100000, monthly: 200000 }).v, 'no');
});

test('zwrot pomniejsza zakup w limicie, a nie udaje przychodu', () => {
  const cats = [{ id: 'p', name: 'Przyjemności' }, { id: 'r', name: 'Zwroty i sprzedaż', type: 'income' }, { id: 'i', name: 'Inne wpływy', type: 'income' }];
  const e = (id, amount, date, merchant) => ({ id, type: 'expense', amount, date, merchant, categoryId: 'p' }), w = (id, amount, date, merchant, x = {}) => ({ id, type: 'income', amount, date, merchant, categoryId: 'r', ...x });
  const tx = [e('a', 18000, '2026-12-07', 'amazon.pl'), e('b', 18000, '2026-12-07', 'amazon.pl'), e('c', 4000, '2026-12-07', 'amazon.pl'), e('g', 28000, '2026-12-03', 'prezent'), e('v', 9000, '2026-12-04', 'Vinted'), e('n', 5000, '2026-11-20', 'www.sklepik.pl'),
    w('ra', 18000, '2026-12-07', 'amazon.pl'), w('rb', 8000, '2026-12-08', 'AMAZON.PL'), w('z1', 7000, '2026-12-03', 'Jan', { categoryId: 'i', refundOf: 'g' }), w('z2', 7000, '2026-12-03', 'Ola', { categoryId: 'i', refundOf: 'g' }), w('z3', 7000, '2026-12-04', 'Ewa', { categoryId: 'i' }),
    w('rv', 3000, '2026-12-05', 'Vinted'), w('rn', 5000, '2026-12-02', 'www.sklepik.pl'), w('rx', 4000, '2026-12-09', 'amazon.pl', { refundOf: 'none' })];
  const R = matchRefunds(tx, cats);
  assert.equal((R.back.get('a') || 0) + (R.back.get('b') || 0), 26000); assert.equal(R.back.get('c'), undefined); // równa kwota, potem część drugiego zakupu; 'none' wyłącza
  assert.equal(R.back.get('g'), 14000); assert.equal(R.of.has('z3'), false); assert.equal(R.of.has('rv'), false); assert.equal(R.back.get('n'), 5000);
  const b = makeBudget({ tx, cats, plan: { targets: { p: 50000 } }, today: '2026-12-10' });
  assert.equal(b.spent, 0 + 10000 + 4000 + 14000 + 9000); assert.equal(b.total, b.spent); assert.equal(b.refunded, 40000); assert.equal(b.buckets.large.sum, 0); // 280 zł po zwrotach to 140 zł, więc nie „duże”
  const n = netTx(tx, cats), S = (k) => n.filter((t) => t.type === k && t.date >= '2026-12').reduce((s, t) => s + t.amount, 0);
  assert.equal(S('expense'), b.total); assert.equal(n.some((t) => t.id === 'ra'), false);
  assert.equal(S('income') - S('expense'), tx.filter((t) => t.date >= '2026-12').reduce((s, t) => s + (t.type === 'income' ? 1 : -1) * t.amount, 0) - 5000); // bilans się zgadza, tylko zwrot za listopad wraca do listopada
});

test('limit „Inne” zbiera kategorie bez własnego limitu, ale nie rachunki', () => {
  const cats = [{ id: 'j', name: 'Jedzenie' }, { id: 'i', name: 'Inne' }, { id: 't', name: 'Transport' }, { id: 'tp', name: 'Paliwo', parentId: 't' }, { id: 'd', name: 'Dom i rachunki' }];
  const tx = [['a', 5000, 'j'], ['b', 1000, 'i'], ['c', 700, 'tp'], ['e', 30000, 'd']].map(([id, amount, categoryId]) => ({ id, type: 'expense', amount, categoryId, date: '2026-12-10', merchant: '' }));
  const b = makeBudget({ tx, cats, plan: { targets: { j: 20000, i: 10000 } }, today: '2026-12-22' });
  assert.deepEqual(b.env.map((e) => [e.name, e.spent, e.n]), [['Jedzenie', 5000, 1], ['Inne', 1700, 2]]);
  assert.equal(b.envOf.get('c'), 'i'); assert.deepEqual(b.rest.map((x) => x.id), ['d']); assert.equal(b.cum[9], 6700);
  const own = makeBudget({ tx, cats, plan: { targets: { j: 20000, i: 10000, t: 5000 } }, today: '2026-12-22' });
  assert.equal(own.env.find((e) => e.name === 'Inne').spent, 1000); assert.equal(own.env.find((e) => e.name === 'Transport').spent, 700);
  assert.deepEqual(makeBudget({ tx, cats, plan: { targets: { j: 20000 } }, today: '2026-12-22' }).rest.map((x) => x.id).sort(), ['d', 'i', 't']);
});

test('podwójne kategorie w bazie liczą się jako jedna', () => {
  const cats = [{ id: 'j1', name: 'Jedzenie' }, { id: 'j2', name: 'Jedzenie' }, { id: 's1', name: 'Zakupy', parentId: 'j1' }, { id: 's2', name: 'Zakupy', parentId: 'j2' }, { id: 't1', name: 'Transport' }, { id: 't2', name: 'Transport' }, { id: 'i', name: 'Inne' }, { id: 'z1', name: 'Zdrowie' }, { id: 'zz', name: 'Zęby', parentId: 'z1' }];
  const m = twinMap(cats, { j2: 100 }); assert.equal(m.get('j1'), 'j2'); assert.equal(m.get('s1'), 's2'); assert.equal(m.get('t2'), 't1'); assert.equal(m.get('zz'), 'zz');
  const tx = [['a', 1000, 's1'], ['b', 2000, 's2'], ['c', 400, 't2'], ['d', 500, 'zz']].map(([id, amount, categoryId]) => ({ id, type: 'expense', amount, categoryId, date: '2026-12-10', merchant: '' }));
  const b = makeBudget({ tx, cats, plan: { targets: { j2: 20000, i: 10000 } }, today: '2026-12-22' });
  assert.deepEqual(b.env.map((e) => [e.id, e.spent]), [['j2', 3000], ['i', 400]]); assert.equal(b.buckets.planned.sum, 500);
});

test('limity na następny miesiąc: do końca miesiąca działają stare, od 1. dnia nowe', () => {
  const cats = [{ id: 'j', name: 'Jedzenie' }, { id: 'z', name: 'Zdrowie' }], plan = { targets: { j: 60500, z: 25000 }, off: ['x'], next: { month: '2027-01', targets: { j: 50000 } } };
  const b = (today, month) => makeBudget({ tx: [], cats, plan, today, ...(month ? { month } : {}) }).env.map((e) => [e.id, e.limit]);
  assert.deepEqual(b('2026-12-31'), [['j', 60500], ['z', 25000]]); assert.deepEqual(b('2027-01-01'), [['j', 50000]]); assert.deepEqual(b('2026-12-23', '2027-01'), [['j', 50000]]);
  assert.equal(promotePlan(plan, '2026-12'), null); assert.deepEqual(promotePlan(plan, '2027-01'), { targets: { j: 50000, z: null }, off: [], next: null, prev: { month: '2026-12', targets: { j: 60500, z: 25000 } } });
});

test('zmiana jednego limitu: od zaraz, z wyprzedzeniem i po wejściu nowych', () => {
  const plan = { targets: { j: 50000, z: 20000 } };
  assert.deepEqual(limitPatch(plan, { main: 'j', ids: ['j', 'j2'], amount: 60500, today: '2026-12-23' }), [[['plan', 'targets', 'j'], 60500]]);
  assert.deepEqual(limitPatch(plan, { main: 'j', amount: 45000, from: '2027-01', today: '2026-12-23' }), [[['plan', 'next', 'month'], '2027-01'], [['plan', 'next', 'targets', 'j'], 45000], [['plan', 'next', 'targets', 'z'], 20000]]);
  const two = { ...plan, next: { month: '2027-01', targets: { j: 45000, z: 20000 } } };
  assert.deepEqual(limitPatch(two, { main: 'z', amount: 0, from: '2027-01', today: '2026-12-23' }).slice(1), [[['plan', 'next', 'targets', 'j'], 45000], [['plan', 'next', 'targets', 'z'], null]]);
  assert.deepEqual(limitPatch(two, { main: 'z', amount: 10000, today: '2027-01-05' }), [[['plan', 'next', 'targets', 'z'], 10000]]);
});

test('podlimit pilnuje podkategorii i nic nie zabiera z całego limitu', () => {
  const cats2 = [...cats, { id: 'out', name: 'Jedzenie na mieście', parentId: 'food' }, { id: 'out2', name: 'Jedzenie na mieście', parentId: 'food' }], p = { ...plan, subs: { out: 20000, games: 0, nope: 100 } };
  const b = B([t('2026-12-02', 15000, 'out'), t('2026-12-03', 8000, 'out2'), t('2026-12-05', 10000, 'shop')], { cats: cats2, plan: p }), f = b.env.find((e) => e.id === 'food');
  assert.equal(f.spent, 33000); assert.equal(f.left, 27000); assert.equal(f.subs.length, 1);
  assert.deepEqual([f.subs[0].spent, f.subs[0].over, f.subs[0].n], [23000, 3000, 2]); // obie kopie kategorii razem
  assert.equal(b.env.find((e) => e.id === 'fun').subs.length, 0);
  assert.equal(b.limit, B([]).limit);
});
test('niewydana część limitu przechodzi na następny miesiąc: raz, tylko dla włączonych i nie więcej niż cały limit', () => {
  const p = { ...plan, roll: { fun: '2026-11' } }, tx = [t('2026-11-10', 30000, 'games'), t('2026-11-12', 10000, 'shop'), t('2026-12-02', 10000, 'games')];
  const b = B(tx, { plan: p }), fun = b.env.find((e) => e.id === 'fun');
  assert.deepEqual([fun.base, fun.roll, fun.limit, fun.left], [50000, 20000, 70000, 60000]); assert.equal(b.env.find((e) => e.id === 'food').roll, 0);
  assert.equal(B([], { plan: p }).env.find((e) => e.id === 'fun').roll, 50000); // pusty listopad: najwyżej jeden limit
  assert.equal(B([t('2026-11-10', 90000, 'games')], { plan: p }).env.find((e) => e.id === 'fun').roll, 0); // przekroczenie nie zabiera z następnego
  assert.equal(B(tx, { plan: { ...plan, roll: { fun: '2026-12' } } }).env.find((e) => e.id === 'fun').roll, 0); // włączone dopiero w grudniu
  assert.equal(B(tx, { plan: p, month: '2027-01' }).env.find((e) => e.id === 'fun').roll, 0); // przyszły miesiąc: jeszcze nie wiadomo
  // po wejściu nowych limitów reszta liczy się od starego
  const jan = promotePlan({ ...p, next: { month: '2027-01', targets: { fun: 30000 } } }, '2027-01'), j = makeBudget({ tx: [t('2026-12-05', 20000, 'games')], cats, recs, plan: jan, today: '2027-01-03' }).env.find((e) => e.id === 'fun');
  assert.deepEqual([j.base, j.roll], [30000, 30000]);
  assert.equal(budgetFrom(p, '2026-12'), '2026-11-01'); assert.equal(budgetFrom(plan, '2026-12'), '2026-12-01'); assert.equal(budgetFrom(p, '2026-11'), '2026-11-01');
});
