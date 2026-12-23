import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR0, REG, annuity, carCost, carFlow, carWhen, lowAfter, maxPrice, withCar } from './car.js';

const rows = (start, net, n = 49) => Array.from({ length: n }, (_, i) => ({ m: `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, end: start + net * i }));
test('rata: 10 000 zł na 12 miesięcy, 0% i 10%', () => {
  assert.equal(annuity(1000000, 0, 12), 83333); assert.equal(annuity(1000000, 10, 12), 87916); assert.equal(annuity(0, 10, 12), 0);
});
test('koszt auta: paliwo, OC, serwis z badaniem, podatek i rejestracja', () => {
  const c = { ...CAR0, price: 1500000, km: 600, l100: 6.5, fuel: 590, oc: 160000, service: 200000, loan: false }, x = carCost(c);
  assert.equal(x.fuel, 23010); assert.equal(x.oc, 13333); assert.equal(x.service, 17908); assert.equal(x.run, 23010 + 13333 + 17908); assert.equal(x.monthly, x.run);
  assert.equal(x.tax, 30000); assert.equal(x.fees, 30000 + REG); assert.equal(x.start, 1500000 + 46000 + 160000); assert.equal(carCost({ ...c, priv: false }).tax, 0);
});
test('przepływ: OC co 12 miesięcy, raty tylko przez okres kredytu', () => {
  const c = { ...CAR0, loan: true, price: 1500000, down: 500000, rate: 10, months: 12 }, x = carCost(c);
  assert.equal(x.borrowed, 1000000); assert.equal(x.rata, 87916); assert.equal(carFlow(c, 0), 500000 + x.fees + c.oc + x.fuel + x.service);
  assert.equal(carFlow(c, 1), x.fuel + x.service + x.rata); assert.equal(carFlow(c, 12), c.oc + x.fuel + x.service + x.rata); assert.equal(carFlow(c, 13), x.fuel + x.service);
});
test('kiedy stać i za ile: granica zgadza się w obie strony', () => {
  const c = { ...CAR0 }, r = rows(300000, 150000), w = carWhen(r, c);
  assert.ok(w); assert.ok(lowAfter(r, c, w.k) >= c.buffer); assert.ok(lowAfter(r, c, w.k - 1) < c.buffer);
  for (const k of [6, w.k, 24]) { const p = maxPrice(r, c, k); assert.ok(lowAfter(r, { ...c, price: p }, k) >= c.buffer); assert.ok(lowAfter(r, { ...c, price: p + 10000 }, k) < c.buffer); }
  assert.ok(maxPrice(r, c, w.k) >= c.price); assert.ok(maxPrice(r, c, w.k - 1) < c.price);
  assert.equal(carWhen(rows(100000, 10000), c), null); assert.equal(maxPrice(rows(0, 0), c, 3), 0);
});
test('przed zakupem gotówka bez zmian', () => { const r = rows(500000, 100000), x = withCar(r, CAR0, 5); assert.deepEqual(x.slice(0, 5), r.slice(0, 5).map((q) => q.end)); assert.ok(x[5] < r[5].end); });
