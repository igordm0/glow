import test from 'node:test';
import assert from 'node:assert/strict';
import { hourOf, hoursOf, parseShift, weekOf, withShift } from './shift.js';

const doc = { year: 2026, week: 52, monday: '2026-12-21', shifts: [{ date: '2026-12-21', day: 'mo', start: '12:00', end: '20:00', hours: 8 }, { date: '2026-12-23', day: 'wed', start: '10:00', end: '20:00', hours: 10 }], off: ['2026-12-26', '2026-12-27'], raw: 'KW 52' };
test('tydzień ISO, także na przełomie roku', () => { assert.deepEqual(weekOf('2026-12-23'), { id: '2026-W52', year: 2026, week: 52, monday: '2026-12-21' }); assert.equal(weekOf('2027-01-01').id, '2026-W53'); assert.equal(weekOf('2027-01-04').id, '2027-W01'); });
test('godziny', () => { assert.deepEqual(['9', '09.30', '9:05', '24', '25', '9:70', 'x', ''].map(hourOf), ['09:00', '09:30', '09:05', '00:00', null, null, null, null]); assert.equal(hoursOf('09:00', '20:00'), 11); assert.equal(hoursOf('20:00', '02:30'), 6.5); });
test('10–20 na 9–20: zmienia się tylko ten dzień', () => {
  const r = withShift(doc, { date: '2026-12-23', start: '9', end: '20' }); assert.equal(r.was.start, '10:00'); assert.deepEqual(r.now, { day: 'wed', date: '2026-12-23', start: '09:00', end: '20:00', hours: 11 });
  assert.equal(r.data.shifts.length, 2); assert.deepEqual(r.data.shifts[0], doc.shifts[0]); assert.deepEqual(r.data.off, doc.off); assert.equal(r.data.totalHours, 19); assert.equal(doc.shifts[1].start, '10:00');
  assert.equal(withShift(doc, { date: '2026-12-23', start: '9' }).now.hours, 11); // „zaczynam o 9”
});
test('nowy dzień, dzień wolny i tydzień bez grafiku', () => {
  const a = withShift(doc, { date: '2026-12-26', start: '8', end: '14' }); assert.deepEqual(a.data.off, ['2026-12-27']); assert.equal(a.wasOff, true); assert.equal(a.data.shifts.at(-1).hours, 6);
  const b = withShift(doc, { date: '2026-12-23', off: true }); assert.deepEqual(b.data.off, ['2026-12-23', '2026-12-26', '2026-12-27']); assert.equal(b.data.totalHours, 8); assert.equal(b.now, null);
  const c = withShift(null, { date: '2027-01-05', start: '10', end: '18' }); assert.equal(c.data.monday, '2027-01-04'); assert.equal(c.data.totalHours, 8);
  assert.ok(withShift(null, { date: '2027-01-05', start: '10' }).error); assert.ok(withShift(doc, { date: '2026-12-23', start: '31', end: '20' }).error); assert.ok(withShift(doc, { date: '2026-12-23', start: '9', end: '9' }).error);
});
test('szybki wpis', () => {
  assert.deepEqual(parseShift('praca 9-20'), { start: '09:00', end: '20:00', rest: '' }); assert.deepEqual(parseShift('jutro praca 12:30–20'), { start: '12:30', end: '20:00', rest: 'jutro' }); assert.deepEqual(parseShift('zmieniam pracę z 10-20 na 9-20'), { start: '09:00', end: '20:00', rest: 'zmieniam' });
  assert.deepEqual(parseShift('pracuję od 9 do 17 w piątek'), { start: '09:00', end: '17:00', rest: 'w piątek' }); assert.deepEqual(parseShift('28.12 praca wolne'), { off: true, rest: '28.12' }); for (const x of ['35 żabka', 'jutro oddać projekt', 'praca domowa z sieci', 'wolne 9-20']) assert.equal(parseShift(x), null);
});
