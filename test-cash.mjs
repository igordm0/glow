// Testy wspólnej prognozy gotówki (dane zmyślone): node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashForecast, cashPlan, everydayFilter, firstBelow, fixedMonth, isSub, hoursModel, isSalary, limitedSpend, lowPoint, lowWith, pickCut, proposeLimits, usualBills, usualSpend, ymAdd } from './cash.js';

const cats = [{ id: 'j', name: 'Jedzenie' }, { id: 'z', name: 'Zdrowie' }, { id: 'zz', name: 'Zęby', parentId: 'z' }, { id: 'd', name: 'Dom i rachunki' }, { id: 's', name: 'Subskrypcje', fixed: true }, { id: 'w', name: 'Wyjazd' }];
const recs = [{ id: 'pay', name: 'Wypłata', type: 'income', every: 1, amount: 500000 }, { id: 'ren', name: 'Stypendium', type: 'income', every: 1, amount: 90000, startsOn: '2027-01' }, { id: 'net', name: 'Netflix', every: 1, amount: 5000, match: 'netflix' }, { id: 'rok', name: 'Domena', every: 12, amount: 12000 },
  { id: 'rata', name: 'Rata', every: 1, amount: 20000, endsOn: '2027-02' }, { id: 'duzy', name: 'Laptop', every: 0, amount: 400000, startsOn: '2027-01' }];

test('codzienne wydatki nie zawierają tego, co plan ma osobno', () => {
  const f = everydayFilter(cats, recs), e = (id, amount, categoryId, date, x = {}) => ({ id, type: 'expense', amount, categoryId, date, merchant: '', ...x });
  const tx = [e('a', 60000, 'j', '2026-11-05'), e('b', 100000, 'd', '2026-11-20', { merchant: 'Przelew do domu' }), e('c', 70000, 'zz', '2026-11-10'), e('n', 5000, 's', '2026-11-11'), e('x', 5000, 'j', '2026-11-12', { merchant: 'NETFLIX.COM' }), e('big', 250000, 'j', '2026-11-13'), e('w', 9000, 'w', '2026-11-14'), e('a2', 30000, 'j', '2026-10-05'), e('teraz', 99900, 'j', '2026-12-05')];
  assert.deepEqual(tx.filter(f).map((t) => t.id), ['a', 'a2', 'teraz']);
  assert.equal(usualSpend(tx, f, '2026-12').total, 45000); // dwa miesiące z danymi, bieżący się nie liczy
  assert.equal(usualSpend([], f, '2026-12').total, 0);
  assert.equal(limitedSpend(new Map([['j', 60000], ['z', 20000]]), { env: [{ id: 'j', limit: 40000 }], other: null }), 60000);
  assert.equal(limitedSpend(new Map([['j', 60000], ['z', 20000]]), { env: [{ id: 'j', limit: 40000 }, { id: 'i', limit: 10000 }], other: 'i' }), 50000);
});

test('godziny: grafik co do godziny, reszta z typowego tygodnia, własny plan ma pierwszeństwo nad szacunkiem', () => {
  const shifts = [0, 1, 2, 3, 4].flatMap((w) => [0, 1, 2].map((i) => { const d = new Date(Date.UTC(2026, 10, 30 + w * 7 + i)); return { date: d.toISOString().slice(0, 10), hours: 8 }; }));
  const h = hoursModel({ shifts, salaries: [400000, 400000, 400000], payRate: 3150 });
  assert.equal(h('2026-12').sched, 112); assert.equal(h('2026-12').est, 0); // 14 zmian w grudniu
  assert.ok(Math.abs(h('2027-02').h - h.typical * (24 / 26.1)) < 0.2); assert.equal(h.typical, 127);
  assert.equal(hoursModel({ shifts, salaries: [400000], payRate: 3150, plan: { '2027-02': 150 } })('2027-02').h, 150);
  assert.equal(isSalary({ type: 'income', merchant: 'DCS COMMUNICATION CENTER' }), true); assert.equal(isSalary({ type: 'income', merchant: 'Jan' }), false);
});

test('prognoza: wypłata miesiąc później, opłaty tylko w swoim czasie, sumy się zgadzają', () => {
  const hours = (m) => ({ h: m === '2026-12' ? 100 : 120, est: m === '2026-12' ? 0 : 120 });
  const r = cashForecast({ today: '2026-12-23', cash: 300000, recs, daily: 200000, hours, payRate: 3000, months: 3, paid: new Set(['net']), gotPay: true });
  assert.deepEqual(r.map((x) => x.m), ['2026-12', '2027-01', '2027-02', '2027-03']);
  assert.equal(r[0].inc, 0); assert.equal(r[0].daily, Math.round(200000 * 9 / 31)); assert.equal(r[0].bills, 20000 + Math.round(1000 * 9 / 31)); // Netflix już zapłacony
  assert.equal(r[1].inc, 300000 + 90000); assert.equal(r[1].once, 400000); assert.equal(r[1].bills, 5000 + 1000 + 20000); assert.equal(r[3].bills, 6000); // rata się skończyła
  for (const x of r) assert.equal(x.end, x.start + x.inc - x.bills - x.once - x.daily);
  assert.equal(r[2].start, r[1].end); assert.equal(lowPoint(r).m, firstBelow(r).m); assert.equal(firstBelow(r).m, '2027-01'); assert.equal(firstBelow(r, -1e9), null);
});

test('przesunięcie i raty: ta sama suma, inny najgorszy moment', () => {
  const run = (moves) => cashForecast({ today: '2026-12-23', cash: 300000, recs, daily: 100000, hours: () => ({ h: 120, est: 0 }), payRate: 3000, months: 6, gotPay: true, moves });
  const a = run({}), b = run({ duzy: { to: '2027-04' } }), c = run({ duzy: { to: '2027-01', parts: 3 } }), once = (r) => r.reduce((s, x) => s + x.once, 0);
  assert.equal(once(b), 400000); assert.equal(once(c), 400000); assert.deepEqual(c.slice(1, 4).map((x) => x.once), [133333, 133333, 133334]);
  assert.ok(lowPoint(b).v > lowPoint(a).v && lowPoint(c).v > lowPoint(a).v); assert.equal(a.at(-1).end, b.at(-1).end); assert.equal(a.at(-1).end, c.at(-1).end);
  assert.equal(ymAdd('2026-11', 3), '2027-02');
});

test('stały przelew do domu spoza planu: podpowiadany tylko w tym miesiącu i tylko, gdy jeszcze go nie było', () => {
  const e = (date, amount, merchant = 'MAMA') => ({ id: date + merchant, type: 'expense', amount, categoryId: 'd', date, merchant }), tx = [e('2026-09-24', 180000), e('2026-10-22', 40000), e('2026-11-24', 100000), e('2026-11-18', 10000, 'Urząd')];
  assert.deepEqual(usualBills({ tx, cats, recs, today: '2026-12-23' }), [{ key: 'mama', name: 'MAMA', amount: 100000, day: 24, type: 'expense' }]);
  assert.equal(usualBills({ tx: [...tx, e('2026-12-20', 100000)], cats, recs, today: '2026-12-23' }).length, 0);
  assert.equal(usualBills({ tx, cats, recs: [...recs, { id: 'm', name: 'Rachunki dla mamy', every: 1, amount: 23000 }], today: '2026-12-23' }).length, 0);
  assert.equal(usualBills({ tx, cats, recs, today: '2026-12-31' }).length, 0); // za późno, w tym miesiącu już nie przyjdzie
  assert.equal(usualBills({ tx, cats, recs, today: '2026-12-31', seen: '2026-12-15' }).length, 1); assert.equal(usualBills({ tx, cats, recs, today: '2026-12-31', seen: '2026-12-26' }).length, 0); // wyciąg z 15. nie mógł pokazać przelewu z 24.
  assert.equal(usualBills({ tx, cats, recs: [...recs, { id: 'sp', name: 'Spotify (plan z mamą)', every: 1, amount: 1500 }], today: '2026-12-23' }).length, 1); // podobna nazwa, ale to nie ten przelew
  const zus = ['2026-09-24', '2026-10-22', '2026-11-24'].map((date) => ({ id: 'z' + date, type: 'income', amount: 180043, categoryId: 'x', date, merchant: 'ZUS' }));
  assert.deepEqual(usualBills({ tx: zus, cats, recs, today: '2026-12-23' }).map((x) => [x.key, x.amount, x.type]), [['zus', 180043, 'income']]);
  assert.equal(usualBills({ tx: [...zus, { ...zus[0], id: 'n', date: '2026-12-22' }], cats, recs, today: '2027-01-20' }).length, 0); // od stycznia świadczenie jest już w planie
});

test('cashPlan: zwykłe tempo i limity z tych samych danych, suma zwykłego przelewu w bieżącym miesiącu', () => {
  const e = (date, amount, categoryId, merchant) => ({ id: date + merchant, type: 'expense', amount, categoryId, date, merchant }), tx = [];
  for (const m of ['2026-09', '2026-10', '2026-11']) tx.push(e(`${m}-05`, 90000, 'j', 'Lidl'), e(`${m}-24`, 100000, 'd', 'MAMA'), { id: 'p' + m, type: 'income', amount: 400000, date: `${m}-10`, merchant: 'DSC', categoryId: 'inc' });
  tx.push({ id: 'pg', type: 'income', amount: 300000, date: '2026-12-10', merchant: 'DSC', categoryId: 'inc' });
  const P = (x = {}) => cashPlan({ today: '2026-12-23', cash: 200000, tx, cats, recs, payRate: 3150, months: 4, budget: { env: [{ id: 'j', limit: 50000 }], left: 1000, other: null }, ...x }), p = P();
  assert.equal(p.daily.usual, 90000); assert.equal(p.daily.limits, 50000); assert.equal(p.limits[0].daily, 1000);
  assert.ok(p.usual[0].items.some((x) => x.usual && x.amount === 100000)); assert.ok(!P({ skipUsual: ['2026-12:mama'] }).usual[0].items.some((x) => x.usual));
  assert.ok(!p.usual[1].items.some((x) => x.usual));
  const L = (seen, x = {}) => P({ today: '2027-01-02', seen, ...x }).usual[0].items.filter((q) => q.usual).map((q) => [q.name, q.amount]); assert.deepEqual(L('2026-12-15'), [['MAMA', 100000]]); assert.deepEqual(L('2026-12-28'), []); assert.deepEqual(L(null), []); assert.deepEqual(L('2026-12-15', { skipUsual: ['2026-12:mama'] }), []); // stary wyciąg na początku nowego miesiąca
  const dom = P({ tx: [...tx, e('2026-02-08', 12000, 's', 'Domena')], months: 5 }).usual; assert.deepEqual(dom.filter((r) => r.items.some((x) => x.id === 'rok')).map((r) => [r.m, r.items.find((x) => x.id === 'rok').amount]), [['2027-02', 12000]]); // opłata roczna w swoim miesiącu assert.equal(p.usual[0].inc, 0); assert.ok(p.limits.at(-1).end > p.usual.at(-1).end);
});

test('propozycja limitów: potrzebne jak zwykle, reszta mniej, drobne do „Inne”, duplikaty kategorii razem', () => {
  const C = [{ id: 'j', name: 'Jedzenie' }, { id: 'f', name: 'Przyjemności' }, { id: 'f2', name: 'Przyjemności' }, { id: 't', name: 'Transport' }, { id: 'i', name: 'Inne' }];
  const by = new Map([['j', 66300], ['f', 100000], ['f2', 20000], ['t', 2100], ['', 1500]]), r = proposeLimits({ by, cats: C, targets: { f: 50000 }, cut: 'mid' });
  assert.deepEqual(r.map((x) => [x.name, x.usual, x.limit, x.now]), [['Jedzenie', 66300, 67000, 0], ['Przyjemności', 120000, 90000, 50000], ['Inne', 3600, 5000, 0]]);
  assert.equal(proposeLimits({ by, cats: C, cut: 'hard' })[1].limit, 72000);
  const rows = [{ m: '2026-12', end: 50000 }, { m: '2027-01', end: -30000 }, { m: '2027-02', end: 20000 }], q = { rows, usual: 190000, from: '2027-01', by, cats: C };
  assert.deepEqual(lowWith(rows, 190000, 150000, '2027-01'), { v: 10000, m: '2027-01' }); assert.equal(pickCut(q), 'hard'); assert.equal(pickCut({ ...q, usual: 250000 }), 'easy');
});

test('stałe opłaty: podział na trzeba / można zrezygnować, zapłacone i prawie wydane', () => {
  const R = [{ id: 'f', name: 'Fryzjer', every: 1, amount: 10000 }, { id: 'n', name: 'Netflix', every: 1, amount: 5500, match: 'netflix' }, { id: 'g', name: 'Siłownia', every: 1, amount: 13000, kind: 'sub' }, { id: 'rt', name: 'Rata za telefon', every: 1, amount: 28800, day: 27, endsOn: '2027-08' },
    { id: 'dz', name: 'Disney+', every: 12, amount: 34990, match: 'disney' }, { id: 'ap', name: 'Aparat dolny', every: 0, amount: 400000, startsOn: '2027-01' }, { id: 'st', name: 'Wypłata', type: 'income', every: 1, amount: 1 }];
  assert.deepEqual(R.slice(0, 5).map(isSub), [false, true, true, false, true]);
  const e = (date, amount, merchant, categoryId = 's') => ({ id: date + merchant, type: 'expense', amount, date, merchant, categoryId });
  const tx = [e('2026-12-14', 5700, 'NETFLIX.COM'), e('2026-11-28', 5500, 'NETFLIX.COM'), e('2026-11-03', 34990, 'Disney Plus'), ...['2026-09-24', '2026-10-22', '2026-11-24'].map((d) => e(d, 100000, 'MAMA', 'd'))];
  const x = fixedMonth({ today: '2026-12-23', tx, cats, recs: R });
  assert.deepEqual(x.items.map((i) => [i.id, i.kind, i.paid, i.amount, i.day]), [['u:mama', 'usual', false, 100000, 24], ['rt', 'must', false, 28800, 27], ['g', 'sub', false, 13000, null], ['f', 'must', false, 10000, null], ['n', 'sub', true, 5700, 14]]);
  assert.equal(x.due, 151800); assert.equal(x.paid, 5700); assert.deepEqual(x.by.sub, { paid: 5700, due: 13000, total: 18700, n: 2, done: 1 });
  assert.equal(fixedMonth({ today: '2026-12-23', tx, cats, recs: R, skipUsual: ['2026-12:mama'] }).due, 51800);
  assert.ok(fixedMonth({ today: '2026-12-23', month: '2027-01', tx, cats, recs: R }).items.some((i) => i.id === 'ap' && i.kind === 'once'));
  assert.ok(fixedMonth({ today: '2027-11-02', tx, cats, recs: R }).items.some((i) => i.id === 'dz' && !i.paid)); // opłata roczna wraca po roku
});
