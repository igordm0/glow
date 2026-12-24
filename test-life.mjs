// Testy silnika życia (node --test). Dane wymyślone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bedtime, datesAhead, datesToday, goalIn, longState, nextDate, nextDue, plus, plusMonths, readiness, repeatTask, sleepDebt, turns, usualWake, weightTrend } from './life.js';

test('powtarzane zadania trzymają rytm i nigdy nie wracają z terminem w przeszłości', () => {
  assert.equal(nextDue('week', '2026-12-21', '2026-12-24'), '2026-12-28'); assert.equal(nextDue('week', '2026-12-01', '2026-12-24'), '2026-12-29'); assert.equal(nextDue('week', '2026-12-30', '2026-12-24'), '2027-01-06');
  assert.equal(nextDue('day', '2026-12-20', '2026-12-31'), '2027-01-01'); assert.equal(nextDue('work', '2026-12-25', '2026-12-25'), '2026-12-28'); assert.equal(nextDue('week2', '2026-12-21', '2026-12-21'), '2027-01-04');
  assert.equal(nextDue('month', '2027-01-31', '2027-01-31'), '2027-02-28'); assert.equal(nextDue('month', '2027-02-28', '2027-02-28', 31), '2027-03-31'); assert.equal(nextDue('year', '2028-02-29', '2028-03-01'), '2029-02-28');
  assert.equal(nextDue('month', '2026-06-10', '2026-12-24'), '2027-01-10'); assert.equal(nextDue(undefined, '2026-12-21', '2026-12-24'), null); assert.equal(nextDue('week', null, '2026-12-24'), '2026-12-31');
  const t = repeatTask({ id: 'x', title: 'Opłacić OC', repeat: 'month', due: '2027-01-31', postponed: 3, reminded: true, steps: [{ text: 'a', done: true }] }, '2027-01-31');
  assert.deepEqual(t, { title: 'Opłacić OC', priority: 'średni', area: 'inne', due: '2027-02-28', time: null, steps: [{ text: 'a', done: false }], repeat: 'month', repeatDay: 31, status: 'open', postponed: 0 });
  assert.equal(repeatTask(t, '2027-02-28').due, '2027-03-31'); assert.equal(repeatTask({ title: 'x' }, '2027-01-01'), null);
  assert.equal(plusMonths('2026-12-31', 2), '2027-02-28'); assert.equal(plus('2027-03-27', 2), '2027-03-29'); // zmiana czasu nie gubi dnia
});
test('ważne daty: coroczne, wiek, przypomnienia', () => {
  const m = { id: 'm', name: 'Mama', kind: 'birthday', date: '1970-01-23', yearly: true }, w = { id: 'w', name: 'Laptop', kind: 'warranty', date: '2027-01-23' }, old = { id: 'o', name: 'Buty', kind: 'return', date: '2026-12-01' };
  assert.equal(nextDate(m, '2026-12-24'), '2027-01-23'); assert.equal(nextDate(m, '2027-01-23'), '2027-01-23'); assert.equal(nextDate(m, '2027-01-24'), '2028-01-23'); assert.equal(turns(m, '2027-01-23'), 57); assert.equal(turns({ ...m, noYear: true }, '2027-01-23'), null);
  assert.equal(nextDate({ date: '2000-02-29', yearly: true }, '2027-01-01'), '2027-02-28');
  assert.deepEqual(datesAhead([w, m, old], '2026-12-24').map((x) => [x.id, x.days]), [['w', 30], ['m', 30]]);
  assert.deepEqual(datesToday([w, m, old], '2026-12-24').map((x) => x.id), ['w']); assert.deepEqual(datesToday([w, m], '2027-01-16').map((x) => x.id).sort(), ['m', 'w']); assert.equal(datesToday([m], '2027-01-23')[0].days, 0);
});
const nights = (h, o = {}) => Object.fromEntries(h.map((x, i) => [plus('2026-12-24', -i), { date: plus('2026-12-24', -i), sleepH: x, sleepEnd: '08:00', ...o }]));
test('dług snu, pora spania i gotowość', () => {
  assert.equal(sleepDebt(nights([7, 7, 7]), '2026-12-24', 8), null); assert.deepEqual(sleepDebt(nights(Array(10).fill(7)), '2026-12-24', 8), { h: 10, nights: 10 }); assert.equal(sleepDebt(nights([9, 9, 9, 9, 7, 7, 7]), '2026-12-24', 8).h, 0);
  assert.deepEqual(bedtime({ shift: { start: '08:00' }, goal: 8, usual: '09:00' }), { wake: '06:30', bed: '22:15', extra: 0, shift: true }); assert.deepEqual(bedtime({ shift: { start: '15:00' }, goal: 8, usual: '09:00', debt: 6 }), { wake: '09:00', bed: '00:00', extra: 45, shift: false });
  assert.equal(bedtime({ goal: 8 }), null); assert.equal(usualWake(nights([7, 7, 7, 7, 7]), '2026-12-24'), '08:00'); assert.equal(usualWake({}, '2026-12-24'), null);
  const g = nights(Array(14).fill(8)); assert.deepEqual([readiness(g, '2026-12-24', 8).v, readiness(g, '2026-12-24', 8).p], ['go', 100]);
  g['2026-12-24'].sleepH = 5; assert.equal(readiness(g, '2026-12-24', 8).v, 'ok'); assert.ok(readiness(g, '2026-12-24', 8).why.includes('sleep')); g['2026-12-24'].sleepH = 4; ['2026-12-23', '2026-12-22', '2026-12-21'].forEach((d) => { g[d].gymVisits = [{ min: 60 }]; }); const r = readiness(g, '2026-12-24', 8); assert.equal(r.v, 'easy'); assert.equal(r.row, 3); assert.equal(readiness({}, '2026-12-24', 8), null);
});
test('trend wagi i dzień dojścia do celu', () => {
  const p = Array.from({ length: 28 }, (_, i) => ({ date: plus('2026-11-27', i), v: 80 - i * 0.1 + (i % 2 ? 0.4 : -0.4) })), t = weightTrend(p, '2026-12-24');
  assert.ok(Math.abs(t.week + 0.7) < 0.1, String(t.week)); assert.ok(t.now > p.at(-1).v - 0.5 && t.now < 80); assert.equal(weightTrend(p.slice(0, 3), '2026-12-24').week, null); assert.equal(weightTrend([], '2026-12-24'), null);
  assert.equal(goalIn(80, 78, -0.5), 28); assert.equal(goalIn(80, 82, -0.5), null); assert.equal(goalIn(80, 78, -0.01), null); assert.equal(goalIn(78, 78, -0.5), 0);
});
test('długie wyzwanie: automatyczne i ręczne zasady', () => {
  const c = { start: '2026-12-20', days: 30, rules: [{ id: 'a', text: 'Sen', auto: 'sleep' }, { id: 'b', text: 'Bez słodyczy' }] }, g = { sleep: 7.5, steps: 8000 }, d = { '2026-12-20': { sleepH: 7, long: { b: true } }, '2026-12-21': { sleepH: 7.3, long: { b: true } }, '2026-12-22': { sleepH: 8, long: { b: true } }, '2026-12-23': { long: { a: true, b: true } } };
  const s = longState(c, d, '2026-12-24', g); assert.deepEqual([s.day, s.full, s.row, s.left, s.doneToday], [5, 3, 3, 26, 0]); assert.equal(s.list[0].s, 'part'); assert.equal(s.list[4].s, 'now'); assert.equal(s.list[5].s, 'next'); assert.equal(s.pct, 0.75);
  assert.equal(longState({ ...c, start: '2027-01-01' }, d, '2026-12-24', g).soon, 8); assert.equal(longState({ ...c, start: '2026-11-01' }, d, '2026-12-24', g).over, true); assert.equal(longState(null, d, '2026-12-24', g), null);
});
