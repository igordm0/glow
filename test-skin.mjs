// Testy silnika pielęgnacji (node --test). Plan wymyślony, taki sam kształt jak w bazie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNo, done, left, nextStage, patch, photoPlan, plusDays, rate, runsOut, stageAt, stages, todo } from './skin.js';

const P = {
  start: '2027-01-02', photos: [1, 29, 57, 85],
  products: [{ id: 'woda', name: 'Woda', step: true }, { id: 'zel', name: 'Żel', main: true }, { id: 'kwas', name: 'Kwas', slow: true, uses: 20 }, { id: 'krem', name: 'Krem', calm: true, optAm: true }, { id: 'spf', name: 'SPF', optAm: true, uses: 40 }],
  stages: [{ week: 1, am: ['woda', 'krem', 'spf'], pm: ['zel', 'krem'] }, { week: 2, am: ['zel', 'krem', 'spf'], pm: ['zel', 'krem'] }, { week: 3, am: ['zel', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'], every: { kwas: 2 } }, { week: 5, am: ['zel', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'] }, { week: 7, ask: true, am: ['zel', 'kwas', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'] }],
};
const on = (n) => plusDays(P.start, n - 1), ids = (p, n, w, d = {}) => todo(p, on(n), w, d).map((x) => x.id).join(' ');

test('dzień 1 to pierwszy wieczór, etapy zmieniają się co do dnia', () => {
  assert.equal(dayNo(P, '2027-01-01'), 0); assert.equal(dayNo(P, '2027-01-02'), 1); assert.equal(dayNo({ ...P, start: null }, '2027-01-02'), 0); assert.equal(dayNo(P, '2027-03-28'), 86); // zmiana czasu nic nie przesuwa
  assert.equal(ids(P, 1, 'am'), ''); assert.equal(ids(P, 1, 'pm'), 'zel krem'); assert.equal(ids(P, 2, 'am'), 'woda krem spf'); assert.equal(ids(P, 7, 'am'), 'woda krem spf'); assert.equal(ids(P, 8, 'am'), 'zel krem spf');
  assert.equal(ids(P, 14, 'pm'), 'zel krem'); assert.equal(ids(P, 15, 'pm'), 'zel kwas krem'); assert.deepEqual(stages(P).map((s) => [s.from, s.to]), [[1, 7], [8, 14], [15, 28], [29, 42], [43, null]]);
  assert.deepEqual([nextStage(P, on(1)).date, nextStage(P, on(1)).days], ['2027-01-09', 7]); assert.equal(nextStage(P, on(50)), null); assert.deepEqual(todo({ ...P, start: null }, on(1), 'pm'), []);
});
test('co drugi wieczór liczy się od ostatniego użycia, a nie z kalendarza', () => {
  const d = { [on(15)]: { skin: { pm: ['zel', 'kwas', 'krem'] } } };
  assert.equal(ids(P, 16, 'pm', d), 'zel krem'); assert.equal(ids(P, 17, 'pm', d), 'zel kwas krem'); assert.equal(ids(P, 15, 'pm', d), 'zel kwas krem');
  assert.equal(ids(P, 16, 'pm', {}), 'zel kwas krem'); // wczoraj pominięte, więc dziś
  assert.equal(ids(P, 30, 'pm', { [on(29)]: { skin: { pm: ['kwas'] } } }), 'zel kwas krem'); // od 5. tygodnia codziennie
});
test('od 7. tygodnia rano dopiero po potwierdzeniu', () => {
  assert.equal(ids(P, 43, 'am'), 'zel krem spf'); assert.equal(ids({ ...P, twice: true }, 43, 'am'), 'zel kwas krem spf'); assert.equal(ids({ ...P, twice: true }, 42, 'am'), 'zel krem spf');
  assert.equal(ids({ ...P, twice: true }, 43, 'pm', { [on(43)]: { skin: { am: ['zel', 'kwas'] } } }), 'zel kwas krem');
});
test('przedłużony etap przesuwa tylko następne', () => {
  const p = { ...P, ...patch(P, 'longer', on(20)) }; assert.deepEqual(p.extra, { 3: 7 }); assert.deepEqual(stages(p).map((s) => s.from), [1, 8, 15, 36, 50]); assert.equal(stageAt(p, on(20)).week, 3); assert.equal(stageAt(p, on(35)).week, 3); assert.equal(stageAt(p, on(36)).week, 5);
  assert.deepEqual({ ...p, ...patch(p, 'longer', on(30)) }.extra, { 3: 14 });
});
test('sucha i podrażniona skóra', () => {
  const dry = { ...P, ...patch(P, 'dry', on(30)) }, y = { [on(31)]: { skin: { pm: ['zel', 'kwas', 'krem'] } } };
  assert.equal(ids(dry, 30, 'am'), 'woda krem spf'); assert.equal(ids(dry, 32, 'pm', y), 'zel krem'); assert.equal(ids(dry, 33, 'pm', y), 'zel kwas krem'); assert.equal(ids(dry, 29, 'am'), 'zel krem spf'); // wcześniejsze dni bez zmian
  const d3 = { ...P, ...patch(P, 'dry', on(15)) }, z = { [on(16)]: { skin: { pm: ['kwas'] } } }; assert.equal(ids(d3, 18, 'pm', z), 'zel krem'); assert.equal(ids(d3, 19, 'pm', z), 'zel kwas krem'); // z co drugi robi się co trzeci
  assert.equal(ids({ ...dry, twice: true }, 50, 'am'), 'woda krem spf'); assert.deepEqual(patch(dry, 'fine', on(40)), { mode: null, modeFrom: null });
  const burn = { ...P, ...patch(P, 'burn', on(20)) }; assert.equal(ids(burn, 20, 'am'), 'woda krem'); assert.equal(ids(burn, 20, 'pm'), 'woda krem'); assert.deepEqual(todo(burn, on(20), 'am', {}).map((x) => x.opt), [false, false]);
  const back = { ...burn, ...patch(burn, 'fine', on(25)) }; assert.equal(back.start, on(25)); assert.equal(back.mode, null); assert.equal(todo(back, on(25), 'pm').map((x) => x.id).join(' '), 'zel krem'); assert.equal(stageAt(back, on(39)).week, 3);
});
test('gotowe bez kroków, które wolno pominąć; tydzień; porcje; zdjęcia', () => {
  const D = { [on(2)]: { skin: { am: ['woda'], pm: ['zel'] } }, [on(1)]: { skin: { pm: ['zel', 'krem'] } } };
  assert.equal(done(P, on(2), 'am', D), true); assert.equal(done(P, on(2), 'pm', D), false); assert.equal(done(P, on(1), 'am', D), false); assert.equal(done(P, on(1), 'pm', D), true);
  assert.deepEqual(rate(P, on(2), D), { done: 2, of: 2 }); assert.deepEqual(rate(P, on(3), D), { done: 2, of: 3 }); // dzisiejsze nieodhaczone jeszcze się nie liczą
  const U = { [on(15)]: { skin: { pm: ['kwas'] } }, [on(17)]: { skin: { pm: ['kwas'], am: ['spf'] } } }; assert.equal(left(P, 'kwas', U), 18); assert.equal(left({ ...P, packs: { kwas: on(16) } }, 'kwas', U), 19); assert.equal(left(P, 'krem', U), null); assert.equal(left(P, 'spf', U), 39);
  assert.deepEqual(photoPlan(P, on(29)).map((x) => [x.day, x.date, x.due]), [[1, '2027-01-02', false], [29, '2027-01-30', true], [57, '2027-02-27', false], [85, '2027-03-27', false]]); assert.deepEqual(photoPlan({ ...P, start: null }, on(1)), []);
});
test('plan z poradnika zużywa 20 porcji kremu do końca 6. tygodnia', () => {
  const D = {}; for (let n = 1; n <= 42; n++) for (const w of ['am', 'pm']) { const l = todo(P, on(n), w, D).map((x) => x.id); if (l.length) D[on(n)] = { skin: { ...(D[on(n)]?.skin || {}), [w]: l } }; }
  assert.equal(Object.values(D).filter((d) => d.skin.pm?.includes('kwas')).length, 21); assert.equal(left(P, 'kwas', D), 0); assert.equal(runsOut(P, 'kwas', {}, '2026-12-30'), on(42)); assert.equal(runsOut(P, 'spf', {}, on(1)), on(42)); assert.equal(runsOut(P, 'krem', {}, on(1)), null); assert.equal(runsOut({ ...P, start: null }, 'kwas', {}, on(1)), null); assert.equal(rate(P, on(42), D).done, 14);
});
