// ===== Glow – Tydzień: plan tygodnia, zadania, grafik pracy w DSC =====
import {
  S, $, esc, todayISO, addDays, dayDiff, pad, fmt, moneyNum, pageHead, registerView, render, renderNow, userCol, userDoc, toast, handleDbError,
  showSheet, hideSheets, haptic, ICON, MONTH_NOM, MONTH_GEN, WD_SHORT, plural, norm, workShifts, shiftOn, isOffDay, shiftEnded, hrs, hFmt, rateZl, score, toMin,
} from './core.js';
import { addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from './fs.js';
import { segmented } from './money.js';

// ---------- Daty tygodnia ----------
export const mondayOf = (iso) => addDays(iso, -((new Date(iso + 'T12:00:00').getDay() + 6) % 7));
export function isoWeek(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);
  const year = d.getUTCFullYear();
  return { year, week: Math.ceil(((d - Date.UTC(year, 0, 1)) / 864e5 + 1) / 7) };
}
export function isoWeekMonday(year, week) {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mon1 = new Date(jan4); mon1.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
  mon1.setUTCDate(mon1.getUTCDate() + (week - 1) * 7);
  return mon1.toISOString().slice(0, 10);
}
const rangeLabel = (mon) => {
  const a = new Date(mon + 'T12:00:00'), b = new Date(addDays(mon, 6) + 'T12:00:00');
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MONTH_GEN[b.getMonth()]}` : `${a.getDate()} ${MONTH_GEN[a.getMonth()]} – ${b.getDate()} ${MONTH_GEN[b.getMonth()]}`;
};

// ---------- Zadania ----------
const PRIO = { wysoki: 0, średni: 1, niski: 2 };
export const openTasks = () => S.tasks.filter((t) => t.status === 'open').sort((a, b) => {
  const ka = (a.due || '9999') + (a.time || '99'), kb = (b.due || '9999') + (b.time || '99');
  return ka < kb ? -1 : ka > kb ? 1 : (PRIO[a.priority] ?? 1) - (PRIO[b.priority] ?? 1);
});
export const tasksForDay = (date) => openTasks().filter((t) => t.due === date || (date === todayISO() && t.due && t.due < date));
export function taskRow(t, { compact = false } = {}) {
  const today = todayISO();
  const late = t.status === 'open' && t.due && t.due < today;
  const steps = t.steps || [];
  const sd = steps.filter((s) => s.done).length;
  const when = t.due ? (t.due === today ? 'dziś' : t.due === addDays(today, 1) ? 'jutro' : late ? `${dayDiff(t.due, today)} ${plural(dayDiff(t.due, today), 'dzień', 'dni', 'dni')} po terminie` : new Date(t.due + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' })) : '';
  const meta = [when + (t.time ? ` ${t.time}` : ''), steps.length ? `${sd}/${steps.length} kroków` : '', t.postponed ? `przekładane ${t.postponed}×` : '', !compact && t.area && t.area !== 'inne' ? t.area : ''].filter(Boolean).join(' · ');
  return `<div class="task ${t.status === 'done' ? 'is-done' : ''} ${late ? 'is-late' : ''} prio-${(t.priority || 'średni').replace('ś', 's')}">
    <button class="task-check" data-tdone="${t.id}" aria-label="${t.status === 'done' ? 'Przywróć' : 'Zrobione'}">${ICON.check}</button>
    <button class="task-body" data-topen="${t.id}"><b>${esc(t.title)}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</button>
    ${t.priority === 'wysoki' && t.status === 'open' ? '<span class="task-flag" title="Wysoki priorytet">!</span>' : ''}
  </div>`;
}
export async function toggleTask(id) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  haptic();
  const done = t.status !== 'done';
  Object.assign(t, { status: done ? 'done' : 'open', doneDate: done ? todayISO() : null });
  render();
  try { await updateDoc(userDoc('glowup_tasks', id), { status: t.status, doneDate: t.doneDate }); if (done) toast('Zrobione ✓'); } catch (e) { handleDbError(e); }
}
export function bindTasks(v) {
  v.querySelectorAll('[data-tdone]').forEach((b) => b.addEventListener('click', () => toggleTask(b.dataset.tdone)));
  v.querySelectorAll('[data-topen]').forEach((b) => b.addEventListener('click', () => openTaskSheet(S.tasks.find((x) => x.id === b.dataset.topen))));
  v.querySelectorAll('[data-newtask]').forEach((b) => b.addEventListener('click', () => openTaskSheet(null, { due: b.dataset.newtask || '' })));
}

// --- Arkusz zadania ---
const TK = { editing: null, prio: 'średni', steps: [] };
function setPrio(p) { TK.prio = p; document.querySelectorAll('#tk-prio button').forEach((b) => b.classList.toggle('active', b.dataset.p === p)); }
document.querySelectorAll('#tk-prio button').forEach((b) => b.addEventListener('click', () => setPrio(b.dataset.p)));
function renderSteps() {
  $('#tk-steps').innerHTML = TK.steps.map((s, i) => `<div class="step ${s.done ? 'done' : ''}"><button class="step-check" data-si="${i}">${ICON.check}</button><span>${esc(s.text)}</span><button class="step-del" data-sdel="${i}" aria-label="Usuń krok">×</button></div>`).join('');
  $('#tk-steps').querySelectorAll('[data-si]').forEach((b) => b.addEventListener('click', () => { TK.steps[+b.dataset.si].done = !TK.steps[+b.dataset.si].done; renderSteps(); }));
  $('#tk-steps').querySelectorAll('[data-sdel]').forEach((b) => b.addEventListener('click', () => { TK.steps.splice(+b.dataset.sdel, 1); renderSteps(); }));
}
$('#tk-step-add').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.value.trim()) return;
  e.preventDefault(); TK.steps.push({ text: e.target.value.trim(), done: false }); e.target.value = ''; renderSteps();
});
export function openTaskSheet(t, pre = {}) {
  TK.editing = t || null;
  TK.steps = JSON.parse(JSON.stringify(t?.steps || []));
  $('#tk-title-h').textContent = t ? 'Zadanie' : 'Nowe zadanie';
  $('#tk-title').value = t?.title || '';
  $('#tk-due').value = t?.due || pre.due || '';
  $('#tk-time').value = t?.time || '';
  $('#tk-area').value = t?.area && t.area !== 'inne' ? t.area : '';
  setPrio(t?.priority || 'średni');
  renderSteps();
  $('#tk-delete').classList.toggle('hidden', !t);
  $('#tk-tomorrow').classList.toggle('hidden', !t || t.status !== 'open');
  $('#tk-info').textContent = t ? [t.createdDate ? `dodane ${new Date(t.createdDate + 'T12:00:00').toLocaleDateString('pl-PL')}` : '', t.postponed ? `przekładane ${t.postponed}×` : '', t.status === 'done' && t.doneDate ? `zrobione ${new Date(t.doneDate + 'T12:00:00').toLocaleDateString('pl-PL')}` : ''].filter(Boolean).join(' · ') : 'Bot przypomni Ci o zadaniu, jeśli ustawisz godzinę.';
  showSheet($('#task-sheet'));
  if (!t) setTimeout(() => $('#tk-title').focus(), 60);
}
$('#tk-cancel').addEventListener('click', hideSheets);
$('#tk-save').addEventListener('click', async () => {
  const title = $('#tk-title').value.trim();
  if (!title) { toast('Wpisz, co jest do zrobienia'); return; }
  const due = $('#tk-due').value || null, time = $('#tk-time').value || null;
  const data = { title, priority: TK.prio, area: $('#tk-area').value.trim() || 'inne', due, time, steps: TK.steps };
  hideSheets();
  try {
    if (TK.editing) {
      if (TK.editing.due && due && due > TK.editing.due) data.postponed = (TK.editing.postponed || 0) + 1;
      if (time !== TK.editing.time || due !== TK.editing.due) data.reminded = false;
      await updateDoc(userDoc('glowup_tasks', TK.editing.id), data);
      toast('Zapisano');
    } else {
      await addDoc(userCol('glowup_tasks'), { ...data, status: 'open', postponed: 0, createdAt: serverTimestamp(), createdDate: todayISO(), source: 'web' });
      toast('Dodano zadanie ✓');
    }
  } catch (e) { handleDbError(e); }
});
$('#tk-tomorrow').addEventListener('click', async () => {
  const t = TK.editing; if (!t) return;
  const due = addDays(todayISO(), 1);
  hideSheets();
  try { await updateDoc(userDoc('glowup_tasks', t.id), { due, reminded: false, postponed: (t.postponed || 0) + (t.due && due > t.due ? 1 : 0) }); toast('Przełożone na jutro'); } catch (e) { handleDbError(e); }
});
$('#tk-delete').addEventListener('click', async () => {
  const t = TK.editing; if (!t || !confirm(`Usunąć zadanie „${t.title}”?`)) return;
  hideSheets();
  try { await deleteDoc(userDoc('glowup_tasks', t.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
});

// ---------- Plan tygodnia ----------
const PSTAT = ['do zrobienia', 'w trakcie', 'zrobione'];
export function weekPlanHTML(compact = false) {
  const p = S.profile.week_plan;
  const mon = mondayOf(todayISO());
  if (!p || p.end < mon) {
    return compact ? '' : `<section class="card"><div class="card-head"><h2>Plan tygodnia</h2></div><p class="quiet">W niedzielę wieczorem bot zapyta Cię o 3–5 priorytetów na tydzień. Możesz też napisać mu: „zaplanujmy tydzień”.</p></section>`;
  }
  const done = p.priorities.filter((x) => x.status === 'zrobione').length;
  return `<section class="card week-plan">
    <div class="card-head"><h2>Plan tygodnia</h2><span class="quiet">${done} / ${p.priorities.length}</span></div>
    ${p.note && !compact ? `<p class="quiet small">${esc(p.note)}</p>` : ''}
    <div class="prios">${p.priorities.map((x, i) => `<button class="prio st-${PSTAT.indexOf(x.status) >= 0 ? PSTAT.indexOf(x.status) : 3}" data-prio="${i}">
      <span class="prio-n">${i + 1}</span><span class="prio-t">${esc(x.text)}${x.note && !compact ? `<small>${esc(x.note)}</small>` : ''}</span><span class="prio-s">${esc(x.status)}</span></button>`).join('')}</div>
    ${compact ? '' : '<p class="quiet small">Kliknij priorytet, żeby zmienić stan: do zrobienia → w trakcie → zrobione.</p>'}
  </section>`;
}
export function bindWeekPlan(v) {
  v.querySelectorAll('[data-prio]').forEach((b) => b.addEventListener('click', async () => {
    haptic();
    const p = JSON.parse(JSON.stringify(S.profile.week_plan));
    const x = p.priorities[+b.dataset.prio];
    x.status = PSTAT[(PSTAT.indexOf(x.status) + 1) % PSTAT.length];
    S.profile.week_plan = p; render();
    try { await setDoc(userDoc('glowup_meta', 'profile'), { week_plan: p }, { merge: true }); } catch (e) { handleDbError(e); }
  }));
}

// ---------- Praca ----------
export function shiftStatus(s, n = new Date()) {
  const t = n.getHours() * 60 + n.getMinutes(), st = toMin(s.start), en = toMin(s.end) <= st ? toMin(s.end) + 1440 : toMin(s.end);
  const fm = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
  if (s.date !== todayISO()) return '';
  if (t < st) return `za ${fm(st - t)}`;
  if (t < en) return `trwa · jeszcze ${fm(en - t)}`;
  return 'zakończona';
}
function calendarHTML() {
  const { y, m } = S.calMonth;
  const first = `${y}-${pad(m + 1)}-01`;
  const start = mondayOf(first);
  const shifts = workShifts(`${y}-${pad(m + 1)}`);
  const H = hrs(shifts), done = hrs(shifts.filter((s) => shiftEnded(s)));
  const today = todayISO();
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.slice(5, 7) !== first.slice(5, 7)) break;
    const inM = d.slice(5, 7) === first.slice(5, 7);
    const s = shiftOn(d), off = isOffDay(d);
    cells += `<div class="cal-cell ${inM ? '' : 'out'} ${d === today ? 'today' : ''} ${s ? 'has-shift' : ''} ${off ? 'off' : ''}">
      <span class="cal-d">${+d.slice(8)}</span>${s ? `<span class="cal-shift">${s.start.replace(':00', '')}–${s.end.replace(':00', '')}</span>` : off ? '<span class="cal-off">wolne</span>' : ''}</div>`;
  }
  return `<section class="card work-cal">
    <div class="card-head"><h2>💼 Praca w DSC</h2><button class="text-btn" data-paste>Wklej grafik</button></div>
    <div class="cal-nav"><button class="ms-btn" data-cal="-1" aria-label="Poprzedni miesiąc">${ICON.chevL}</button><b>${MONTH_NOM[m]} ${y}</b><button class="ms-btn" data-cal="1" aria-label="Następny miesiąc">${ICON.chevR}</button></div>
    <div class="cal-grid"><div class="cal-wd">pn</div><div class="cal-wd">wt</div><div class="cal-wd">śr</div><div class="cal-wd">cz</div><div class="cal-wd">pt</div><div class="cal-wd">sb</div><div class="cal-wd">nd</div>${cells}</div>
    ${shifts.length ? `<div class="work-stats">
      <div><small>Godziny</small><b>${hFmt(H)}</b></div>
      <div><small>Przepracowane</small><b>${hFmt(done)}</b></div>
      <div><small>Wypłata (szac.)</small><b class="green">${moneyNum(Math.round(H * rateZl() * 100))} zł</b></div>
    </div>` : '<p class="quiet small">Brak grafiku w tym miesiącu. Wklej go tutaj albo wyślij botowi (format „KW 51 / Mo 10-20 / … / Sat off”).</p>'}
    <p class="quiet small">Stawka ${fmt(rateZl(), 2)} zł/h, wspólna z aplikacją finansową i botem.</p>
  </section>`;
}

// --- Wklejanie grafiku (ten sam format co w bocie) ---
const DAYMAP = { mo: 0, mon: 0, pn: 0, pon: 0, tu: 1, tue: 1, tues: 1, wt: 1, wto: 1, we: 2, wed: 2, sr: 2, 'śr': 2, sro: 2, 'śro': 2, th: 3, thu: 3, thur: 3, thurs: 3, cz: 3, czw: 3, fr: 4, fri: 4, pt: 4, pia: 4, 'pią': 4, sa: 5, sat: 5, so: 5, sob: 5, su: 6, sun: 6, nd: 6, nie: 6, ndz: 6 };
export function parseSchedule(text, today = todayISO()) {
  const kw = text.match(/\b(?:KW|CW|tydz(?:ie[nń])?|week|w)\s*\.?\s*(\d{1,2})\b/i);
  const cur = isoWeek(today);
  let week = kw ? +kw[1] : null, year = cur.year;
  if (!week) { const nx = isoWeek(addDays(today, 7)); week = nx.week; year = nx.year; }
  else if (week < cur.week - 20) year = cur.year + 1;
  else if (week > cur.week + 30) year = cur.year - 1;
  const monday = isoWeekMonday(year, week);
  const shifts = [], off = [];
  const toM = (s) => { const [h, mm = '0'] = s.split(/[:.]/); return +h * 60 + +mm; };
  const f = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  for (const raw of text.split(/\r?\n|;|,/)) {
    const line = raw.trim().toLowerCase();
    const mm = line.match(/^([a-ząćęłńóśźż]{2,6})\.?\s*[:\-–]?\s*(.*)$/i);
    if (!mm || !(mm[1] in DAYMAP)) continue;
    const date = addDays(monday, DAYMAP[mm[1]]);
    const rest = mm[2].trim();
    if (!rest || (/off|wolne|free|x|-$|urlop|l4/.test(rest) && !/\d/.test(rest))) { off.push(date); continue; }
    const r = rest.match(/(\d{1,2}(?:[:.]\d{2})?)\s*[-–]\s*(\d{1,2}(?:[:.]\d{2})?)/);
    if (!r) continue;
    let s = toM(r[1]), e = toM(r[2]);
    if (e <= s) e += 1440;
    shifts.push({ date, day: mm[1], start: f(s), end: f(e % 1440), hours: Math.round((e - s) / 6) / 10 });
  }
  if (!shifts.length && !off.length) return { error: 'Nie rozpoznałem żadnego dnia' };
  return { year, week, monday, shifts, off };
}
function previewSchedule() {
  const p = parseSchedule($('#ws-text').value);
  const box = $('#ws-preview');
  if (!$('#ws-text').value.trim()) { box.innerHTML = ''; $('#ws-save').disabled = true; return; }
  if (p.error) { box.innerHTML = `<p class="quiet">${p.error}. Format: „KW 51”, potem dni, np. „Mo 10-20”, „Fri off”.</p>`; $('#ws-save').disabled = true; return; }
  const total = hrs(p.shifts);
  box.innerHTML = `<p><b>KW ${p.week}</b> · ${rangeLabel(p.monday)}</p>
    <div class="list">${p.shifts.map((s) => `<div class="row"><div class="row-main"><b>${WD_SHORT[new Date(s.date + 'T12:00:00').getDay()]} ${+s.date.slice(8)}.${s.date.slice(5, 7)}</b></div><div class="row-end"><b>${s.start}–${s.end}</b><small>${hFmt(s.hours)}</small></div></div>`).join('')}</div>
    <p class="quiet small">Razem ${hFmt(total)}, ok. ${moneyNum(Math.round(total * rateZl() * 100))} zł${p.off.length ? ` · wolne: ${p.off.map((d) => WD_SHORT[new Date(d + 'T12:00:00').getDay()]).join(', ')}` : ''}</p>`;
  $('#ws-save').disabled = false;
}
$('#ws-text').addEventListener('input', previewSchedule);
$('#ws-cancel').addEventListener('click', hideSheets);
$('#ws-save').addEventListener('click', async () => {
  const text = $('#ws-text').value;
  const p = parseSchedule(text);
  if (p.error) return;
  const id = `${p.year}-W${pad(p.week)}`;
  hideSheets();
  try {
    await setDoc(userDoc('glowup_work', id), { year: p.year, week: p.week, monday: p.monday, shifts: p.shifts, off: p.off, totalHours: hrs(p.shifts), raw: text, savedAt: new Date().toISOString(), source: 'web' });
    toast(`Zapisano grafik KW ${p.week} ✓`);
  } catch (e) { handleDbError(e); }
});
export function openPasteSheet() { $('#ws-text').value = ''; previewSchedule(); showSheet($('#work-sheet')); setTimeout(() => $('#ws-text').focus(), 60); }

// ---------- Widok ----------
registerView('week', {
  title: () => 'Tydzień',
  render() {
    const today = todayISO();
    const mon = addDays(mondayOf(today), S.weekOffset * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    if (!S.weekDay || S.weekDay < mon || S.weekDay > days[6]) S.weekDay = days.includes(today) ? today : mon;
    const wk = isoWeek(mon);
    const shifts = days.map(shiftOn).filter(Boolean);
    const H = hrs(shifts);
    const done = S.tasks.filter((t) => t.status === 'done' && t.doneDate >= mon && t.doneDate <= days[6]).length;
    const due = S.tasks.filter((t) => t.due >= mon && t.due <= days[6]).length;
    const trains = days.filter((d) => S.days[d]?.workouts?.length || S.days[d]?.gymVisits?.length).length;
    const scored = days.filter((d) => d <= today && S.days[d]).map((d) => score(S.days[d]).total);
    const avgScore = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;

    const sel = S.weekDay, selShift = shiftOn(sel);
    const selTasks = S.tasks.filter((t) => t.due === sel).sort((a, b) => (a.status === b.status ? 0 : a.status === 'open' ? -1 : 1));
    const sd = S.days[sel];

    const open = openTasks();
    const groups = [
      ['Po terminie', open.filter((t) => t.due && t.due < today)],
      ['Dziś', open.filter((t) => t.due === today)],
      ['Jutro', open.filter((t) => t.due === addDays(today, 1))],
      ['W tym tygodniu', open.filter((t) => t.due > addDays(today, 1) && t.due <= addDays(mondayOf(today), 6))],
      ['Później', open.filter((t) => t.due > addDays(mondayOf(today), 6))],
      ['Bez terminu', open.filter((t) => !t.due)],
    ].filter(([, l]) => l.length);
    const doneList = S.tasks.filter((t) => t.status === 'done').sort((a, b) => ((a.doneDate || '') < (b.doneDate || '') ? 1 : -1)).slice(0, 30);

    return `<div class="page page-week">
      ${pageHead('Tydzień', { sub: `KW ${wk.week} · ${rangeLabel(mon)}` })}
      <div class="week-nav">
        <button class="ms-btn" data-wk="-1" aria-label="Poprzedni tydzień">${ICON.chevL}</button>
        <button class="ms-label" data-wk="0">${S.weekOffset === 0 ? 'Ten tydzień' : S.weekOffset === 1 ? 'Następny tydzień' : S.weekOffset === -1 ? 'Poprzedni tydzień' : `KW ${wk.week}`}</button>
        <button class="ms-btn" data-wk="1" aria-label="Następny tydzień">${ICON.chevR}</button>
      </div>
      <div class="week-strip">${days.map((d) => {
        const s = shiftOn(d), n = S.tasks.filter((t) => t.due === d && t.status === 'open').length, tr = S.days[d]?.workouts?.length || S.days[d]?.gymVisits?.length;
        return `<button class="wday ${d === today ? 'is-today' : ''} ${d === sel ? 'is-sel' : ''} ${isOffDay(d) ? 'is-off' : ''}" data-wday="${d}">
          <span class="wday-n">${WD_SHORT[new Date(d + 'T12:00:00').getDay()]}</span><span class="wday-d">${+d.slice(8)}</span>
          <span class="wday-shift">${s ? `${s.start.replace(':00', '')}–${s.end.replace(':00', '')}` : isOffDay(d) ? 'wolne' : ''}</span>
          <span class="wday-dots">${n ? '<i class="dot-task"></i>' : ''}${tr ? '<i class="dot-train"></i>' : ''}</span></button>`;
      }).join('')}</div>

      <section class="card day-detail">
        <div class="card-head"><h2>${sel === today ? 'Dziś' : new Date(sel + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button class="text-btn" data-newtask="${sel}">Dodaj zadanie</button></div>
        ${selShift ? `<div class="shift-line"><span class="shift-ic">💼</span><div><b>Praca ${selShift.start}–${selShift.end}</b><small>${hFmt(selShift.hours)} · ok. ${moneyNum(Math.round(selShift.hours * rateZl() * 100))} zł${shiftStatus(selShift) ? ' · ' + shiftStatus(selShift) : ''}</small></div></div>` : isOffDay(sel) ? '<div class="shift-line"><span class="shift-ic">🌿</span><div><b>Wolne od pracy</b><small>dobry dzień na dłuższy trening</small></div></div>' : ''}
        ${sd && (sd.workouts?.length || sd.gymVisits?.length) ? `<div class="shift-line"><span class="shift-ic">🏋️</span><div><b>${esc(sd.workouts?.[0]?.title || 'Siłownia')}</b><small>${sd.workoutMin ? sd.workoutMin + ' min' : (sd.gymVisits || []).map((v) => `${v.start}–${v.end}`).join(', ')}</small></div></div>` : ''}
        ${selTasks.length ? `<div class="tasks">${selTasks.map((t) => taskRow(t, { compact: true })).join('')}</div>` : `<p class="quiet small">${selShift || isOffDay(sel) ? '' : 'Nic zaplanowanego. '}Brak zadań na ten dzień.</p>`}
      </section>

      <div class="stat-tiles">
        <div class="stile t-indigo"><small>Praca</small><b>${hFmt(H)}</b><span>${moneyNum(Math.round(H * rateZl() * 100))} zł</span></div>
        <div class="stile t-blue"><small>Zadania</small><b>${done}<i>/${Math.max(due, done)}</i></b><span>zrobione</span></div>
        <div class="stile t-orange"><small>Treningi</small><b>${trains}</b><span>w tygodniu</span></div>
        <div class="stile t-pink"><small>Wynik dnia</small><b>${avgScore ?? '—'}</b><span>średnio</span></div>
      </div>

      <div class="grid-2">
        ${weekPlanHTML()}
        <section class="card">
          <div class="card-head"><h2>Zadania</h2><button class="text-btn" data-newtask="">Dodaj</button></div>
          ${segmented([['open', `Otwarte · ${open.length}`], ['done', 'Zrobione']], S.taskFilter, 'data-tf')}
          ${S.taskFilter === 'open'
            ? (groups.length ? groups.map(([name, list]) => `<p class="group-h ${name === 'Po terminie' ? 'red' : ''}">${name}</p><div class="tasks">${list.map((t) => taskRow(t)).join('')}</div>`).join('') : '<p class="quiet empty-big">Wszystko zrobione. Nowe zadania dodasz tutaj albo pisząc do bota („przypomnij mi w piątek…”).</p>')
            : (doneList.length ? `<div class="tasks">${doneList.map((t) => taskRow(t)).join('')}</div>` : '<p class="quiet">Jeszcze nic nie odhaczyłeś.</p>')}
        </section>
      </div>
      ${calendarHTML()}
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-wk]').forEach((b) => b.addEventListener('click', () => { S.weekOffset = +b.dataset.wk === 0 ? 0 : S.weekOffset + +b.dataset.wk; S.weekDay = null; renderNow(); }));
    v.querySelectorAll('[data-wday]').forEach((b) => b.addEventListener('click', () => { haptic(); S.weekDay = b.dataset.wday; renderNow(); }));
    v.querySelectorAll('[data-tf]').forEach((b) => b.addEventListener('click', () => { S.taskFilter = b.dataset.tf; const y = scrollY; renderNow(); scrollTo({ top: y }); }));
    v.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => { const d = new Date(S.calMonth.y, S.calMonth.m + +b.dataset.cal, 1); S.calMonth = { y: d.getFullYear(), m: d.getMonth() }; const y = scrollY; renderNow(); scrollTo({ top: y }); }));
    v.querySelectorAll('[data-paste]').forEach((b) => b.addEventListener('click', openPasteSheet));
    bindTasks(v); bindWeekPlan(v);
  },
});
export { norm };
