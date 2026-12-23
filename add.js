// ===== Glow – szybkie dodawanie (przycisk +) =====
import { S, $, $$, todayISO, parseAmount, toast, handleDbError, showSheet, hideSheets, onAction, haptic, fmt1, longDay, topPage, userDoc, okWeight } from './core.js';
import { setDoc } from './fs.js';
import { openTxSheet } from './money.js';
import { openBuy } from './budget-ui.js';
import { mutateDay, newId, dayOf } from './body.js';
import { openTaskSheet, openPasteSheet, openEventSheet } from './week.js';

/** Na kalendarzu i ekranie dnia nowe rzeczy dostają oglądaną datę. */
const day = () => { const t = topPage(); return t?.name === 'day' ? t.params.date : !t && S.tab === 'week' && S.calDay >= todayISO() ? S.calDay : todayISO(); };
const ACTIONS = {
  expense: () => openTxSheet({ prefill: { type: 'expense' } }),
  income: () => openTxSheet({ prefill: { type: 'income' } }),
  workout: () => openWorkout(),
  weight: () => openWeight(),
  task: () => openTaskSheet(null, { due: day() }),
  event: () => openEventSheet(null, day()),
  work: () => openPasteSheet(),
  buy: () => openBuy(),
};
export function quick(kind) { haptic(); hideSheets(); setTimeout(() => ACTIONS[kind]?.(), 120); }

$('#fab').addEventListener('click', () => { haptic(); showSheet($('#add-sheet')); });
$('#side-add')?.addEventListener('click', () => { haptic(); showSheet($('#add-sheet')); });
$$('#add-sheet [data-act]').forEach((b) => b.addEventListener('click', () => quick(b.dataset.act)));
onAction('quick', ({ k }) => quick(k));

// ---------- Trening ----------
const WO = { type: 'siłownia' };
function setWoType(t) { WO.type = t; $$('#wo-type button').forEach((b) => b.classList.toggle('active', b.dataset.t === t)); }
$$('#wo-type button').forEach((b) => b.addEventListener('click', () => setWoType(b.dataset.t)));
function openWorkout() {
  setWoType('siłownia');
  $('#wo-title').value = '';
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
  const title = $('#wo-title').value.trim() || ({ siłownia: 'Gym', bieganie: 'Running', cardio: 'Cardio', inne: 'Workout' }[WO.type]);
  const w = { id: newId(), type: WO.type, title, at: new Date().toISOString(), source: 'web' };
  const min = parseInt($('#wo-min').value, 10);
  if (min > 0) w.durationMin = min;
  const ex = parseExercises($('#wo-ex').value);
  if (ex.length) w.exercises = ex;
  hideSheets();
  try { await mutateDay(todayISO(), (d) => { d.workouts.push(w); }); toast('Workout saved'); } catch (e) { handleDbError(e); }
});

// ---------- Waga ----------
function openWeight() {
  const last = Object.values(S.days).filter(okWeight).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  $('#weight-val').value = '';
  $('#weight-val').placeholder = last ? fmt1(last.weightKg) : '80,0';
  $('#weight-hint').textContent = last ? `Last time ${fmt1(last.weightKg)} kg, ${longDay(last.date)}` : 'Best in the morning, before breakfast.';
  showSheet($('#weight-sheet'));
  setTimeout(() => $('#weight-val').focus(), 60);
}
$('#weight-cancel').addEventListener('click', hideSheets);
$('#weight-save').addEventListener('click', async () => {
  const kg = parseAmount($('#weight-val').value) / 100;
  if (!kg || kg < 30 || kg > 250) { toast('Enter your weight in kg'); return; }
  hideSheets();
  const date = todayISO();
  try {
    S.days[date] = { ...dayOf(date), weightKg: kg };
    await setDoc(userDoc('glowup_days', date), { date, weightKg: kg, updatedAt: new Date().toISOString() }, { merge: true });
    toast(`Saved ${fmt1(kg)} kg`);
  } catch (e) { handleDbError(e); }
});
