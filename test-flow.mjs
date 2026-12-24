// Testy przepływu pieniędzy i kalkulatorów (node --test). Dane wymyślone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, grow, loan, noSpend, putAside, runway, unusual } from './flow.js';

test('odłożyć można najwyżej tyle, ile zostaje w najgorszym miesiącu ponad zapas', () => {
  const rows = [{ m: '2026-12', end: 300000 }, { m: '2027-01', end: 120400 }, { m: '2027-02', end: 200000 }, { m: '2027-08', end: 100 }];
  assert.deepEqual(putAside({ rows, cash: 250000, keep: 50000, months: 3 }), { v: 70000, low: 120400, m: '2027-01' }); assert.equal(putAside({ rows, cash: 250000, months: 4 }).v, 0);
  assert.deepEqual(putAside({ rows: [], cash: 90000 }), { v: 40000, low: 90000, m: null }); assert.equal(runway(900000, 300000), 3); assert.equal(runway(1, 0), null); assert.equal(runway(-5, 100), 0);
});
test('nietypowe wydatki: kategoria do tego samego dnia miesiąca i droga płatność w znanym miejscu', () => {
  let n = 0; const t = (date, amount, cat = 'food', place = '') => ({ id: `t${n++}`, date, amount, cat, place });
  const base = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [t(`${m}-05`, 20000), t(`${m}-28`, 90000)]);
  assert.deepEqual(unusual([...base, t('2026-12-03', 35000)], '2026-12-10').map((x) => [x.kind, x.now, x.usual]), [['cat', 35000, 20000]]); // koniec poprzednich miesięcy się nie liczy
  assert.equal(unusual([...base, t('2026-12-03', 29000)], '2026-12-10').length, 0); assert.equal(unusual([t('2026-11-05', 1000), t('2026-12-03', 90000)], '2026-12-10').length, 0); // za krótka historia
  const z = ['01', '02', '03', '04'].map((d) => t(`2026-11-${d}`, 1500, 'a', 'zabka')); assert.deepEqual(unusual([...z, t('2026-12-09', 9000, 'a', 'zabka')], '2026-12-10').map((x) => [x.kind, x.usual]), [['pay', 1500]]);
  assert.equal(unusual([...z.slice(1), t('2026-12-09', 9000, 'a', 'zabka')], '2026-12-10').length, 0);
});
test('dni bez wydatków', () => {
  const r = noSpend({ '2026-11-30': 500, '2026-12-02': 100, '2026-12-05': 1 }, '2026-11-28', '2026-12-07'); assert.deepEqual([r.month, r.of, r.row, r.best], [5, 7, 2, 2]);
  assert.equal(noSpend({}, '2026-12-01', '2026-12-03').row, 3);
});
test('kalkulator oszczędzania: wpłaty, Belka, IKE i OKI', () => {
  const a = grow({ monthly: 50000, years: 10, rate: 0 }); assert.deepEqual([a.end, a.put, a.tax], [6000000, 6000000, 0]);
  const b = grow({ start: 100000, years: 10, rate: 10 }); assert.ok(Math.abs(b.end - (100000 + 159374 * 0.81)) < 3); // 1,1^10 = 2,59374
  const i = grow({ start: 100000, years: 10, rate: 10, how: 'ike' }); assert.ok(Math.abs(i.end - 259374) < 3); assert.equal(i.tax, 0); assert.equal(i.overIke, false); assert.equal(grow({ monthly: 260000, years: 1, how: 'ike' }).overIke, true);
  assert.equal(grow({ start: 100000, years: 10, rate: 10, how: 'oki' }).end, i.end); // poniżej 100 tys. zł bez podatku
  const o = grow({ start: 20000000, years: 1, rate: 0, how: 'oki' }); assert.equal(o.tax, 85000); assert.equal(grow({ start: 100000, years: 5, rate: -5 }).tax, 0); assert.equal(b.list.length, 11);
});
test('kredyt i mieszkanie', () => {
  const l = loan(30000000, 7, 30); assert.ok(Math.abs(l.pay - 199591) < 5, String(l.pay)); assert.equal(loan(1200, 0, 1).pay, 100);
  const f = flat({ price: 40000000, saved: 2000000, monthly: 200000 }); assert.deepEqual([f.own, f.extra, f.need, f.months], [8000000, 800000, 8800000, 34]); assert.equal(flat({ price: 40000000, saved: 9000000 }).months, 0); assert.equal(flat({ price: 40000000 }).months, null);
});
