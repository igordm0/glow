// ===== Glow – silnik treningu (ten sam plik na stronie i w bocie) =====
// Dzień trzyma trening w tym samym kształcie co bot: workouts[].exercises[] = { name, sets, reps, weightKg }, a zapis z aplikacji
// dokłada log: [{ kg, reps }] z każdą serią. Dzięki temu rekordy, siła i porównania działają dla obu sposobów zapisu.

const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const half = (x) => Math.round(x * 2) / 2;

export const MUSCLES = { klata: 'Chest', plecy: 'Back', barki: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', czworo: 'Quads', dwu: 'Hamstrings', posladki: 'Glutes', lydki: 'Calves', brzuch: 'Abs' };
/** [nazwa, partia główna, partie pomocnicze, sprzęt: s = sztanga, h = hantle, m = maszyna lub wyciąg, c = ciało, przeskok kg, przerwa s] */
const L = [
  ['Wyciskanie sztangi', 'klata', ['triceps', 'barki'], 's', 2.5, 150], ['Wyciskanie hantli', 'klata', ['triceps', 'barki'], 'h', 2, 120], ['Wyciskanie skos', 'klata', ['barki', 'triceps'], 'h', 2, 120], ['Rozpiętki', 'klata', [], 'm', 2.5, 75], ['Pompki na poręczach', 'klata', ['triceps'], 'c', 2.5, 120],
  ['Martwy ciąg', 'plecy', ['dwu', 'posladki'], 's', 5, 180], ['Wiosłowanie sztangą', 'plecy', ['biceps'], 's', 2.5, 120], ['Wiosłowanie hantlem', 'plecy', ['biceps'], 'h', 2, 90], ['Podciąganie', 'plecy', ['biceps'], 'c', 2.5, 120], ['Ściąganie drążka', 'plecy', ['biceps'], 'm', 5, 90], ['Wiosłowanie na wyciągu', 'plecy', ['biceps'], 'm', 5, 90],
  ['OHP', 'barki', ['triceps'], 's', 2.5, 150], ['Wyciskanie hantli nad głowę', 'barki', ['triceps'], 'h', 2, 120], ['Unoszenie bokiem', 'barki', [], 'h', 1, 60], ['Face pull', 'barki', ['plecy'], 'm', 2.5, 60],
  ['Uginanie ramion', 'biceps', [], 'h', 2, 60], ['Uginanie młotkowe', 'biceps', [], 'h', 2, 60], ['Prostowanie na wyciągu', 'triceps', [], 'm', 2.5, 60], ['Francuskie wyciskanie', 'triceps', [], 's', 2.5, 75],
  ['Przysiad', 'czworo', ['posladki', 'dwu'], 's', 2.5, 180], ['Suwnica', 'czworo', ['posladki'], 'm', 10, 120], ['Wykroki', 'czworo', ['posladki'], 'h', 2, 90], ['Prostowanie nóg', 'czworo', [], 'm', 5, 60],
  ['Rumuński martwy ciąg', 'dwu', ['posladki', 'plecy'], 's', 5, 150], ['Uginanie nóg', 'dwu', [], 'm', 5, 60], ['Hip thrust', 'posladki', ['dwu'], 's', 5, 120], ['Wspięcia na palce', 'lydki', [], 'm', 5, 45],
  ['Allahy', 'brzuch', [], 'm', 2.5, 60], ['Unoszenie nóg', 'brzuch', [], 'c', 0, 60], ['Plank', 'brzuch', [], 'c', 0, 60],
];
export const LIB = L.map(([name, muscle, also, kind, step, rest]) => ({ name, muscle, also, kind, step, rest }));
const WORDS = [[/wycisk.*(glow|stoj)|ohp|zolniersk/, 'OHP'], [/wycisk.*skos|skos.*wycisk/, 'Wyciskanie skos'], [/francusk/, 'Francuskie wyciskanie'], [/wycisk.*hantl/, 'Wyciskanie hantli'], [/lawk|wycisk|bench/, 'Wyciskanie sztangi'], [/rumun|rdl/, 'Rumuński martwy ciąg'], [/martwy|deadlift/, 'Martwy ciąg'], [/wiosl/, 'Wiosłowanie sztangą'], [/podciag/, 'Podciąganie'], [/sciag/, 'Ściąganie drążka'], [/przysiad|squat/, 'Przysiad'], [/suwnic|leg press/, 'Suwnica'], [/wykrok|bulgar/, 'Wykroki'], [/uginan.*nog/, 'Uginanie nóg'], [/prostowan.*nog/, 'Prostowanie nóg'], [/uginan|biceps/, 'Uginanie ramion'], [/prostowan|triceps/, 'Prostowanie na wyciągu'], [/bok/, 'Unoszenie bokiem'], [/hip thrust|biodr/, 'Hip thrust'], [/lydk|wspiec/, 'Wspięcia na palce'], [/brzuch|allah/, 'Allahy'], [/rozpietk|butterfly/, 'Rozpiętki'], [/porecz|dip/, 'Pompki na poręczach']];
/** Ćwiczenie z listy po nazwie (dokładnie albo po słowie kluczowym). Własne nazwy dostają ogólne ustawienia i muscle: null. */
export function find(name) {
  const n = plain(name), exact = LIB.find((e) => plain(e.name) === n); if (exact) return exact;
  const w = WORDS.find(([re]) => re.test(n)), x = w && LIB.find((e) => e.name === w[1]);
  return { ...(x || { muscle: null, also: [], kind: 'm', step: 2.5, rest: 90 }), name: String(name || '').trim() };
}
const same = (a, b) => plain(a) === plain(b);

/** Szacowany ciężar maksymalny (Epley, najwyżej 12 powtórzeń) – ten sam wzór co w bocie. */
export const e1rm = (kg, reps) => (kg && reps ? Math.round(kg * (reps === 1 ? 1 : 1 + Math.min(reps, 12) / 30) * 10) / 10 : kg || 0);

/** Serie ćwiczenia: z zapisu serii albo odtworzone z „4 × 8, 70 kg”. */
export const setsOf = (e) => (e.log?.length ? e.log.filter((s) => s.reps > 0).map((s) => ({ kg: +s.kg || 0, reps: +s.reps })) : Array.from({ length: Math.max(1, Math.min(12, +e.sets || 1)) }, () => ({ kg: +e.weightKg || 0, reps: +e.reps || 0 })).filter((s) => s.reps || s.kg));

/** Poprzednie treningi z tym ćwiczeniem, najnowszy pierwszy: [{ date, sets }]. */
export function history(days, name, before = '9999') {
  return Object.values(days || {}).filter((d) => d?.date && d.date < before).sort((a, b) => (a.date < b.date ? 1 : -1)).flatMap((d) => { const sets = (d.workouts || []).flatMap((w) => (w.exercises || []).filter((e) => same(e.name, name)).flatMap(setsOf)); return sets.length ? [{ date: d.date, sets }] : []; });
}
const best = (sets) => Math.max(0, ...sets.map((s) => e1rm(s.kg, s.reps)));
const top = (sets) => Math.max(0, ...sets.map((s) => s.kg));

/**
 * Co dziś zrobić. Podwójna progresja: najpierw powtórzenia do górnej granicy we wszystkich seriach, potem większy ciężar.
 * Trzy treningi bez żadnego postępu → jeden lżejszy o 10%. Zwraca { kg, reps, why: 'first' | 'up' | 'reps' | 'easy' }.
 */
export function suggest(hist, { sets = 3, lo = 8, hi = 12, step = 2.5 } = {}) {
  const h = hist.filter((x) => x.sets.some((s) => s.reps)); if (!h.length) return { kg: null, reps: lo, why: 'first' };
  const kg = top(h[0].sets), work = h[0].sets.filter((s) => s.kg === kg), min = Math.min(...work.map((s) => s.reps));
  if (work.length >= Math.min(sets, h[0].sets.length) && min >= hi) return step && kg ? { kg: half(kg + step), reps: lo, why: 'up' } : { kg, reps: min + 1, why: 'reps' };
  const e = h.slice(0, 4).map((x) => best(x.sets));
  if (kg && h.length >= 4 && e[0] <= e[3] && e[1] <= e[3] && e[2] <= e[3]) return { kg: Math.max(step || 2.5, Math.round((kg * 0.9) / (step || 2.5)) * (step || 2.5)), reps: hi, why: 'easy' };
  return { kg, reps: Math.min(hi, Math.max(lo, min + 1)), why: 'reps' };
}

/** Talerze na jedną stronę sztangi: { side: [20, 5], rest } – rest to kilogramy, których nie da się dołożyć. */
export function plates(total, bar = 20, have = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  let r = Math.round(((total - bar) / 2) * 100) / 100; const side = []; if (r <= 0) return { side, rest: 0 };
  for (const p of have) while (r >= p - 1e-9) { side.push(p); r = Math.round((r - p) * 100) / 100; }
  return { side, rest: Math.round(r * 200) / 100 };
}
/** Rozgrzewka do serii roboczej: 40%, 60%, 80%, nigdy lżej niż sama sztanga. */
export function warmup(kg, bar = 20, step = 2.5) {
  if (!(kg > bar)) return [];
  return [[0.4, 8], [0.6, 5], [0.8, 3]].map(([p, reps]) => ({ kg: Math.max(bar, Math.round((kg * p) / step) * step), reps })).filter((s, i, l) => s.kg < kg && (!i || s.kg > l[i - 1].kg));
}

/** Serie na partię w okresie: główna partia = 1, pomocnicza = pół. */
export function volume(days, from, to) {
  const out = Object.fromEntries(Object.keys(MUSCLES).map((k) => [k, 0]));
  Object.values(days || {}).filter((d) => d?.date >= from && d.date <= to).forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => { const x = find(e.name), n = setsOf(e).length; if (!x.muscle) return; out[x.muscle] += n; x.also.forEach((m) => { out[m] += n / 2; }); })));
  return out;
}

/** Rekordy każdego ćwiczenia: [{ name, kg, kgDate, reps, e1rm, e1rmDate, n, isNew }] od najczęstszego. since – od kiedy rekord jest „nowy”. */
export function records(days, since = '9999') {
  const m = new Map();
  Object.values(days || {}).filter((d) => d?.date).sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => {
    const s = setsOf(e), k = plain(e.name); if (!s.length || !k) return;
    const r = m.get(k) || { name: e.name, kg: 0, reps: 0, e1rm: 0, n: 0, first: d.date }; r.n++;
    s.forEach((x) => { if (x.kg > r.kg || (x.kg === r.kg && x.reps > r.reps)) Object.assign(r, { kg: x.kg, reps: x.reps, kgDate: d.date }); const v = e1rm(x.kg, x.reps); if (v > r.e1rm) Object.assign(r, { e1rm: v, e1rmDate: d.date }); });
    m.set(k, r);
  })));
  return [...m.values()].map((r) => ({ ...r, isNew: r.first < r.kgDate && r.kgDate >= since })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
}

/** Zapis serii → ćwiczenie w kształcie bota. */
export function toExercise(name, log) {
  const s = log.filter((x) => x.reps > 0).map((x) => ({ kg: +x.kg || 0, reps: +x.reps })); if (!s.length) return null;
  const kg = top(s), reps = Math.max(...s.filter((x) => x.kg === kg).map((x) => x.reps));
  return { name, sets: s.length, reps, ...(kg ? { weightKg: kg } : {}), log: s };
}

const R = (name, ex) => ({ name, ex: ex.map(([n, sets, lo, hi]) => ({ name: n, sets, lo, hi })) });
/** Gotowe plany. Krótkie, na podstawowych ćwiczeniach. */
export const PLANS = {
  fbw: { t: 'Full Body', s: '3 days a week', routines: [R('Całe ciało A', [['Przysiad', 3, 5, 8], ['Wyciskanie sztangi', 3, 6, 10], ['Wiosłowanie sztangą', 3, 8, 12], ['Unoszenie bokiem', 3, 12, 15], ['Allahy', 3, 10, 15]]), R('Całe ciało B', [['Martwy ciąg', 3, 5, 8], ['OHP', 3, 6, 10], ['Ściąganie drążka', 3, 8, 12], ['Suwnica', 3, 10, 12], ['Uginanie ramion', 3, 10, 12]])] },
  ul: { t: 'Upper and Lower', s: '4 days a week', routines: [R('Góra', [['Wyciskanie sztangi', 4, 6, 10], ['Wiosłowanie sztangą', 4, 8, 12], ['OHP', 3, 8, 12], ['Ściąganie drążka', 3, 8, 12], ['Uginanie ramion', 3, 10, 12], ['Prostowanie na wyciągu', 3, 10, 12]]), R('Dół', [['Przysiad', 4, 5, 8], ['Rumuński martwy ciąg', 3, 8, 12], ['Suwnica', 3, 10, 12], ['Uginanie nóg', 3, 10, 12], ['Wspięcia na palce', 4, 10, 15], ['Allahy', 3, 10, 15]])] },
  ppl: { t: 'Push, Pull, Legs', s: '3 or 6 days a week', routines: [R('Push', [['Wyciskanie sztangi', 4, 6, 10], ['Wyciskanie skos', 3, 8, 12], ['OHP', 3, 8, 12], ['Unoszenie bokiem', 4, 12, 15], ['Prostowanie na wyciągu', 3, 10, 12]]), R('Pull', [['Martwy ciąg', 3, 5, 8], ['Podciąganie', 3, 5, 10], ['Wiosłowanie na wyciągu', 3, 8, 12], ['Face pull', 3, 12, 15], ['Uginanie ramion', 3, 8, 12]]), R('Legs', [['Przysiad', 4, 5, 8], ['Rumuński martwy ciąg', 3, 8, 12], ['Suwnica', 3, 10, 12], ['Uginanie nóg', 3, 10, 12], ['Wspięcia na palce', 4, 10, 15]])] },
};
/** Który trening teraz: ten, który najdłużej czeka (nigdy nierobiony jest pierwszy w kolejności planu). */
export function nextRoutine(routines, days) {
  if (!routines?.length) return null; const last = {};
  Object.values(days || {}).forEach((d) => (d?.workouts || []).forEach((w) => { if (w.routine && (last[w.routine] || '') < d.date) last[w.routine] = d.date; }));
  return [...routines].map((r, i) => ({ r, i, at: last[r.id] || '' })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i))[0].r;
}
