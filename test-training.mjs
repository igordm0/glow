// Testy silnika treningu (node --test). Dane wymyślone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIB, MUSCLES, PLANS, e1rm, find, history, nextRoutine, plates, records, setsOf, suggest, toExercise, volume, warmup } from './training.js';

const day = (date, ...ex) => ({ date, workouts: [{ exercises: ex }] });
const D = (l) => Object.fromEntries(l.map((d) => [d.date, d]));
const h = (...l) => l.map((sets, i) => ({ date: `2026-12-${20 - i}`, sets: sets.map(([kg, reps]) => ({ kg, reps })) }));

test('biblioteka i plany są spójne', () => {
  LIB.forEach((e) => { assert.ok(MUSCLES[e.muscle], e.name); e.also.forEach((m) => assert.ok(MUSCLES[m])); assert.ok(e.rest > 0); });
  assert.equal(new Set(LIB.map((e) => e.name)).size, LIB.length);
  Object.values(PLANS).forEach((p) => p.routines.forEach((r) => r.ex.forEach((e) => { assert.ok(LIB.some((x) => x.name === e.name), e.name); assert.ok(e.lo < e.hi); })));
});
test('rozpoznaje ćwiczenia wpisane po swojemu', () => {
  assert.equal(find('wyciskanie sztangi').name, 'Wyciskanie sztangi'); assert.equal(find('Ławka płaska').muscle, 'klata'); assert.equal(find('wyciskanie żołnierskie').muscle, 'barki');
  assert.equal(find('Uginanie nóg leżąc').muscle, 'dwu'); assert.equal(find('RDL').muscle, 'dwu'); assert.equal(find('Farmer walk').muscle, null); assert.equal(find('Farmer walk').name, 'Farmer walk');
});
test('ciężar rośnie dopiero, gdy wszystkie serie mają górną granicę', () => {
  const o = { sets: 3, lo: 8, hi: 12, step: 2.5 };
  assert.deepEqual(suggest([], o), { kg: null, reps: 8, why: 'first' });
  assert.deepEqual(suggest(h([[60, 12], [60, 12], [60, 12]]), o), { kg: 62.5, reps: 8, why: 'up' });
  assert.deepEqual(suggest(h([[60, 12], [60, 11], [60, 9]]), o), { kg: 60, reps: 10, why: 'reps' });
  assert.deepEqual(suggest(h([[60, 8]]), o), { kg: 60, reps: 9, why: 'reps' });
  // rozgrzewka wpisana jako serie nie obniża wyniku
  assert.deepEqual(suggest(h([[20, 8], [40, 5], [60, 12], [60, 12], [60, 12]]), o), { kg: 62.5, reps: 8, why: 'up' });
  // trzy treningi bez postępu → lżej o 10%
  assert.deepEqual(suggest(h([[60, 9]], [[60, 9]], [[60, 9]], [[60, 9]]), o), { kg: 55, reps: 12, why: 'easy' });
  assert.equal(suggest(h([[60, 10]], [[60, 9]], [[60, 9]], [[60, 9]]), o).why, 'reps');
  // z masą ciała: bez kilogramów, więcej powtórzeń
  assert.deepEqual(suggest(h([[0, 12], [0, 12], [0, 12]]), { ...o, step: 0 }), { kg: 0, reps: 13, why: 'reps' });
});
test('historia, serie i zapis w kształcie bota', () => {
  const d = D([day('2026-12-01', { name: 'Przysiad', sets: 4, reps: 6, weightKg: 80 }), day('2026-12-08', { name: 'przysiad', log: [{ kg: 80, reps: 8 }, { kg: 82.5, reps: 5 }, { kg: 82.5, reps: 0 }] })]);
  assert.deepEqual(history(d, 'Przysiad').map((x) => [x.date, x.sets.length]), [['2026-12-08', 2], ['2026-12-01', 4]]); assert.equal(history(d, 'Przysiad', '2026-12-08').length, 1);
  assert.deepEqual(toExercise('Przysiad', [{ kg: 60, reps: 10 }, { kg: 80, reps: 5 }, { kg: 80, reps: 7 }, { kg: 90, reps: 0 }]), { name: 'Przysiad', sets: 3, reps: 7, weightKg: 80, log: [{ kg: 60, reps: 10 }, { kg: 80, reps: 5 }, { kg: 80, reps: 7 }] });
  assert.equal(toExercise('Przysiad', [{ kg: 60, reps: 0 }]), null); assert.equal('weightKg' in toExercise('Plank', [{ reps: 40 }]), false);
  assert.equal(setsOf({ name: 'x' }).length, 0);
});
test('rekordy i serie na partię', () => {
  const d = D([day('2026-12-01', { name: 'Przysiad', sets: 4, reps: 6, weightKg: 80 }), day('2026-12-08', { name: 'Przysiad', sets: 3, reps: 5, weightKg: 85 }, { name: 'Wyciskanie sztangi', sets: 3, reps: 8, weightKg: 60 })]);
  const r = records(d, '2026-12-07'); assert.deepEqual([r[0].name, r[0].kg, r[0].kgDate, r[0].isNew, r[0].n], ['Przysiad', 85, '2026-12-08', true, 2]); assert.equal(r[1].isNew, false); // pierwszy raz to nie rekord
  assert.equal(e1rm(100, 1), 100); assert.equal(e1rm(60, 8), 76); assert.equal(e1rm(60, 30), e1rm(60, 12));
  const v = volume(d, '2026-12-05', '2026-12-31'); assert.deepEqual([v.czworo, v.posladki, v.klata, v.triceps, v.plecy], [3, 1.5, 3, 1.5, 0]);
});
test('talerze i rozgrzewka', () => {
  assert.deepEqual(plates(100), { side: [25, 15], rest: 0 }); assert.deepEqual(plates(62.5), { side: [20, 1.25], rest: 0 }); assert.deepEqual(plates(20), { side: [], rest: 0 }); assert.deepEqual(plates(61), { side: [20], rest: 1 });
  assert.deepEqual(warmup(100), [{ kg: 40, reps: 8 }, { kg: 60, reps: 5 }, { kg: 80, reps: 3 }]); assert.deepEqual(warmup(20), []); assert.deepEqual(warmup(30), [{ kg: 20, reps: 8 }, { kg: 25, reps: 3 }]);
});
test('następny trening to ten, który czeka najdłużej', () => {
  const r = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], w = (date, routine) => ({ date, workouts: [{ routine }] });
  assert.equal(nextRoutine(r, {}).id, 'a'); assert.equal(nextRoutine(r, D([w('2026-12-01', 'a')])).id, 'b'); assert.equal(nextRoutine(r, D([w('2026-12-01', 'a'), w('2026-12-02', 'b'), w('2026-12-03', 'c')])).id, 'a'); assert.equal(nextRoutine([], {}), null);
});
