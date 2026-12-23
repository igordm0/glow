import test from 'node:test';
import assert from 'node:assert/strict';
import { ahead, dayCap, hoursLeft, studyPlan, studyStart } from './study.js';

const T = '2027-01-10', it = (id, date, hours, more = {}) => ({ id, name: id, kind: 'exam', date, hours, ...more });
test('ile mieści dzień', () => { assert.deepEqual([0, 3, 5.5, 6, 10].map((b) => dayCap(b, 4)), [4, 2, 2, 1, 1]); assert.equal(dayCap(10, 0.5), 0.5); });
test('godziny rozchodzą się równo i nigdy na dzień egzaminu ani po nim', () => {
  const p = studyPlan({ items: [it('a', '2027-01-20', 20)], today: T }); assert.equal(p.days.length, 10); assert.ok(p.ok); assert.ok(p.days.every((d) => d.load === 2)); assert.equal(p.days.at(-1).date, '2027-01-19');
});
test('dni z długą zmianą dostają mniej', () => {
  const work = new Set(['2027-01-11', '2027-01-12']), p = studyPlan({ items: [it('a', '2027-01-14', 9)], today: T, busy: (d) => (work.has(d) ? 10 : 0) }), at = (d) => p.days.find((x) => x.date === d).load;
  assert.ok(p.ok); assert.ok(at('2027-01-11') <= 1); assert.ok(at('2027-01-10') >= 3); assert.equal(p.days.reduce((s, d) => s + d.load, 0), 9);
});
test('dwa terminy: bliższy ma pierwszeństwo, suma się zgadza, a brak miejsca widać', () => {
  const items = [it('b', '2027-01-16', 10), it('a', '2027-01-12', 8)], p = studyPlan({ items, today: T }), sum = (id) => p.days.flatMap((d) => d.blocks).filter((x) => x.id === id).reduce((s, x) => s + x.h, 0);
  assert.deepEqual(ahead(items, T).map((x) => x.id), ['a', 'b']); assert.equal(sum('a'), 8); assert.equal(sum('b'), 10); assert.ok(p.ok); assert.ok(p.days.every((d) => d.load <= d.cap));
  const q = studyPlan({ items: [it('a', '2027-01-12', 11)], today: T }); assert.deepEqual(q.short, { a: 3 }); assert.equal(q.ok, false);
});
test('zapisane godziny odejmują się, także od dzisiejszego miejsca; dni bez nauki są puste', () => {
  const a = it('a', '2027-01-12', 6, { log: { '2027-01-09': 1.5, [T]: 2 } }); assert.equal(hoursLeft(a), 2.5);
  const p = studyPlan({ items: [a], today: T, skip: ['2027-01-11'] }); assert.equal(p.days[0].cap, 2); assert.equal(p.days[1].load, 0); assert.deepEqual(p.short, { a: 0.5 });
  assert.equal(studyPlan({ items: [it('a', '2027-01-12', 8)], today: T, nowHour: 22 }).days[0].cap, 0);
});
test('zaliczone i minione terminy nie zajmują dni', () => { const p = studyPlan({ items: [it('x', '2027-01-20', 9, { done: true }), it('y', '2027-01-01', 5)], today: T }); assert.deepEqual([p.days.length, p.need, p.ok], [0, 0, true]); });
test('pora nauki omija zmianę', () => {
  assert.equal(studyStart(null, 2), '10:00'); assert.equal(studyStart({ start: '14:00', end: '22:00' }, 2), '10:00'); assert.equal(studyStart({ start: '12:00', end: '20:00' }, 2), '09:00');
  assert.equal(studyStart({ start: '08:00', end: '16:00' }, 2), '17:00'); assert.equal(studyStart({ start: '10:00', end: '20:00' }, 1), '08:00'); assert.equal(studyStart({ start: '09:00', end: '21:30' }, 2), null);
});
