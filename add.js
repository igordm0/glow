// ===== Glow – szybkie dodawanie (przycisk +) =====
import { S, $, $$, todayISO, parseAmount, toast, handleDbError, showSheet, hideSheets, onCommon, haptic, fmt1, userDoc } from './core.js';
import { setDoc } from './fs.js';
import { openTxSheet } from './money.js';
import { addWater, mutateDay, newId, dayOf } from './body.js';
import { openTaskSheet, openPasteSheet, openEventSheet } from './week.js';

const ACTIONS = {
  expense: () => openTxSheet({ prefill: { type: 'expense' } }),
  income: () => openTxSheet({ prefill: { type: 'income' } }),
  meal: () => openMeal(),
  workout: () => openWorkout(),
  weight: () => openWeight(),
  task: () => openTaskSheet(null, { due: todayISO() }),
  note: () => openNote(),
  event: () => openEventSheet(null, todayISO()),
  work: () => openPasteSheet(),
};
export function quick(kind) { haptic(); hideSheets(); setTimeout(() => ACTIONS[kind]?.(), 120); }

$('#fab').addEventListener('click', () => { haptic(); showSheet($('#add-sheet')); });
$('#side-add')?.addEventListener('click', () => { haptic(); showSheet($('#add-sheet')); });
$$('#add-sheet [data-act]').forEach((b) => b.addEventListener('click', () => quick(b.dataset.act)));
$$('#add-sheet [data-addwater]').forEach((b) => b.addEventListener('click', () => { hideSheets(); addWater(+b.dataset.addwater); }));
onCommon((v) => v.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => quick(b.dataset.quick))));

// ---------- Posiłek ----------
const MEAL = { type: 'obiad' };
function setMealType(t) { MEAL.type = t; $$('#meal-type button').forEach((b) => b.classList.toggle('active', b.dataset.t === t)); }
$$('#meal-type button').forEach((b) => b.addEventListener('click', () => setMealType(b.dataset.t)));
function openMeal() {
  const h = new Date().getHours();
  setMealType(h < 11 ? 'śniadanie' : h < 16 ? 'obiad' : h < 21 ? 'kolacja' : 'przekąska');
  ['#meal-name', '#meal-kcal', '#meal-protein'].forEach((s) => { $(s).value = ''; });
  showSheet($('#meal-sheet'));
  setTimeout(() => $('#meal-name').focus(), 60);
}
$('#meal-cancel').addEventListener('click', hideSheets);
$('#meal-save').addEventListener('click', async () => {
  const name = $('#meal-name').value.trim();
  if (!name) { toast('Wpisz, co zjadłeś'); return; }
  const meal = { id: newId(), name, type: MEAL.type, at: new Date().toISOString(), source: 'web' };
  const kcal = parseFloat($('#meal-kcal').value.replace(',', '.')), protein = parseFloat($('#meal-protein').value.replace(',', '.'));
  if (Number.isFinite(kcal)) meal.kcal = Math.round(kcal);
  if (Number.isFinite(protein)) meal.protein = Math.round(protein);
  hideSheets();
  try { await mutateDay(todayISO(), (d) => { d.meals.push(meal); }); toast(meal.kcal ? `Zapisano ${name} · ${meal.kcal} kcal` : 'Zapisano. Bot może dopisać kalorie, jeśli go poprosisz.'); } catch (e) { handleDbError(e); }
});

// ---------- Trening ----------
const WO = { type: 'siłownia' };
function setWoType(t) { WO.type = t; $$('#wo-type button').forEach((b) => b.classList.toggle('active', b.dataset.t === t)); }
$$('#wo-type button').forEach((b) => b.addEventListener('click', () => setWoType(b.dataset.t)));
function openWorkout() {
  setWoType('siłownia');
  $('#wo-title').value = S.profile.training_plan ? '' : '';
  $('#wo-min').value = '';
  $('#wo-ex').value = '';
  showSheet($('#workout-sheet'));
  setTimeout(() => $('#wo-title').focus(), 60);
}
/** „wyciskanie 4x8 70” → { name, sets, reps, weightKg } */
function parseExercises(text) {
  return text.split(/\n|;/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.*?)(?:\s+(\d+)\s*[x×]\s*(\d+))?(?:\s*@?\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?)?$/i);
    const e = { name: (m?.[1] || l).trim() };
    if (m?.[2]) { e.sets = +m[2]; e.reps = +m[3]; }
    if (m?.[4]) e.weightKg = parseFloat(m[4].replace(',', '.'));
    return e;
  });
}
$('#wo-cancel').addEventListener('click', hideSheets);
$('#wo-save').addEventListener('click', async () => {
  const title = $('#wo-title').value.trim() || (WO.type === 'siłownia' ? 'Siłownia' : WO.type[0].toUpperCase() + WO.type.slice(1));
  const w = { id: newId(), type: WO.type, title, at: new Date().toISOString(), source: 'web' };
  const min = parseInt($('#wo-min').value, 10);
  if (min > 0) w.durationMin = min;
  const ex = parseExercises($('#wo-ex').value);
  if (ex.length) w.exercises = ex;
  hideSheets();
  try { await mutateDay(todayISO(), (d) => { d.workouts.push(w); }); toast('Trening zapisany 💪'); } catch (e) { handleDbError(e); }
});

// ---------- Waga ----------
function openWeight() {
  const last = Object.values(S.days).filter((d) => d.weightKg).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  $('#weight-val').value = '';
  $('#weight-val').placeholder = last ? fmt1(last.weightKg) : '80,0';
  $('#weight-hint').textContent = last ? `Ostatnio ${fmt1(last.weightKg)} kg (${new Date(last.date + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}).` : 'Najlepiej rano, po toalecie, przed jedzeniem.';
  showSheet($('#weight-sheet'));
  setTimeout(() => $('#weight-val').focus(), 60);
}
$('#weight-cancel').addEventListener('click', hideSheets);
$('#weight-save').addEventListener('click', async () => {
  const kg = parseAmount($('#weight-val').value) / 100;
  if (!kg || kg < 30 || kg > 250) { toast('Wpisz wagę w kg'); return; }
  hideSheets();
  const date = todayISO();
  try {
    S.days[date] = { ...dayOf(date), weightKg: kg };
    await setDoc(userDoc('glowup_days', date), { date, weightKg: kg, updatedAt: new Date().toISOString() }, { merge: true });
    toast(`Zapisano ${fmt1(kg)} kg`);
  } catch (e) { handleDbError(e); }
});

// ---------- Notatka ----------
function openNote() { $('#note-text').value = ''; showSheet($('#note-sheet')); setTimeout(() => $('#note-text').focus(), 60); }
$('#note-cancel').addEventListener('click', hideSheets);
$('#note-save').addEventListener('click', async () => {
  const text = $('#note-text').value.trim();
  if (!text) { toast('Napisz coś'); return; }
  hideSheets();
  try { await mutateDay(todayISO(), (d) => { d.notes.push({ id: newId(), text, at: new Date().toISOString() }); }); toast('Zapisano notatkę'); } catch (e) { handleDbError(e); }
});
