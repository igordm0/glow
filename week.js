// ===== Glow – Calendar: kalendarz, dzień, zadania, praca w DSC =====
import {
  S, $, $$, esc, pad, todayISO, addDays, dayDiff, dowOf, MONTHS, WDAYS, WD, fmtDay, longDay, dayName, n1, fmt, fmt1, registerView, registerPage, onAction, setParams, render, renderNow, userCol, userDoc, toast, handleDbError,
  showSheet, hideSheets, haptic, ask, workShifts, shiftOn, isOffDay, shiftEnded, hrs, hFmt, rateZl, toMin, parseAmount, cost, topPage, openPage, back,
} from './core.js';
import { addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from './fs.js';
import { mutateDay } from './body.js';
import { payRow } from './money-ui.js';
import { dueOn, removeDoc } from './money.js';
import { examOn, studyRows } from './study-ui.js';
import { REPEAT, repeatTask } from './life.js';
import { dateOn, dateRows } from './dates-ui.js';
import { hourOf, hoursOf, weekOf, withShift } from './shift.js';
import { COL, tile, recTile, svg, zl, zr, hm, to, act, big, row, list, card, sec, note, pill, wide, link, empty, seg, stats, head, chart, onChange } from './ui.js';

// ---------- Daty tygodnia ----------
export const mondayOf = (iso) => addDays(iso, -((new Date(iso + 'T12:00:00').getDay() + 6) % 7));
export const isoWeek = weekOf;
export function isoWeekMonday(year, week) {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mon1 = new Date(jan4); mon1.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
  mon1.setUTCDate(mon1.getUTCDate() + (week - 1) * 7);
  return mon1.toISOString().slice(0, 10);
}
// ---------- Zadania ----------
const PRIO = { wysoki: 0, średni: 1, niski: 2 };
export const openTasks = () => S.tasks.filter((t) => t.status === 'open').sort((a, b) => {
  const ka = (a.due || '9999') + (a.time || '99'), kb = (b.due || '9999') + (b.time || '99');
  return ka < kb ? -1 : ka > kb ? 1 : (PRIO[a.priority] ?? 1) - (PRIO[b.priority] ?? 1);
});
export const tasksForDay = (date) => openTasks().filter((t) => t.due === date || (date === todayISO() && t.due && t.due < date));
const TICK = svg('tick', 18, 3);
export const RPT = { day: 'Every day', work: 'Work days', week: 'Every week', week2: 'Every 2 weeks', month: 'Every month', year: 'Every year' };
/** Zadanie: kółko odhacza, reszta wiersza otwiera edycję. */
export function taskRow(t, showDue = true) {
  const today = todayISO(), done = t.status === 'done', late = !done && t.due && t.due < today, steps = t.steps || [], sd = steps.filter((s) => s.done).length;
  const when = !t.due || !showDue ? '' : late ? `${n1(dayDiff(t.due, today), 'day')} overdue` : dayName(t.due).replace(/, .*/, (m) => (dayDiff(today, t.due) < 7 ? '' : m));
  const meta = [when ? `<span class="${late ? 'is-warn' : ''}">${when}</span>` : '', steps.length ? `${sd} of ${steps.length} steps` : '', RPT[t.repeat] || '', t.area && t.area !== 'inne' ? esc(t.area) : ''].filter(Boolean).join(', ');
  return `<div class="row task ${done ? 'is-done' : ''}"><button class="tk" aria-label="${done ? 'Mark as not done' : 'Mark as done'}"${act('taskDone', { id: t.id })}><i>${TICK}</i></button><button class="row-in"${act('editTask', { id: t.id })}><span class="row-t"><span class="row-n">${esc(t.title)}</span>${meta ? `<small>${meta}</small>` : ''}</span>${t.priority === 'wysoki' && !done ? '<span class="prio" aria-label="Important">!</span>' : ''}${t.time ? `<span class="row-v">${t.time}</span>` : ''}</button></div>`;
}
export async function toggleTask(id) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  haptic();
  const done = t.status !== 'done';
  const nx = done ? repeatTask(t, todayISO()) : null, back1 = !done && t.nextId ? S.tasks.find((x) => x.id === t.nextId && x.status === 'open') : null; // powtarzane: od razu powstaje następne, a cofnięcie je zabiera
  Object.assign(t, { status: done ? 'done' : 'open', doneDate: done ? todayISO() : null });
  render();
  try {
    let nextId = null; if (nx) { nextId = (await addDoc(userCol('glowup_tasks'), { ...nx, createdAt: serverTimestamp(), createdDate: todayISO(), source: 'web' })).id; toast(`Next: ${longDay(nx.due)}`); }
    await updateDoc(userDoc('glowup_tasks', id), { status: t.status, doneDate: t.doneDate, ...(t.repeat ? { nextId } : {}) });
    if (back1) await deleteDoc(userDoc('glowup_tasks', back1.id));
  } catch (e) { handleDbError(e); }
}
onAction('taskDone', ({ id }) => toggleTask(id));
onAction('editTask', ({ id }) => openTaskSheet(S.tasks.find((x) => x.id === id)));
onAction('newTask', ({ due }) => openTaskSheet(null, { due: due || '' }));

// --- Arkusz zadania ---
const TK = { editing: null, prio: 'średni', steps: [] };
function setPrio(p) { TK.prio = p; document.querySelectorAll('#tk-prio button').forEach((b) => b.classList.toggle('active', b.dataset.p === p)); }
document.querySelectorAll('#tk-prio button').forEach((b) => b.addEventListener('click', () => setPrio(b.dataset.p)));
function renderSteps() {
  $('#tk-steps').innerHTML = TK.steps.map((s, i) => `<div class="step ${s.done ? 'done' : ''}"><button class="step-check" data-si="${i}">${svg('tick', 14, 3)}</button><span>${esc(s.text)}</span><button class="step-del" data-sdel="${i}" aria-label="Delete step">×</button></div>`).join('');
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
  $('#tk-title-h').textContent = t ? 'Task' : 'New Task';
  $('#tk-title').value = t?.title || pre.title || '';
  $('#tk-due').value = t?.due || pre.due || '';
  $('#tk-time').value = t?.time || pre.time || '';
  $('#tk-area').value = t?.area && t.area !== 'inne' ? t.area : '';
  $('#tk-repeat').value = REPEAT[t?.repeat] ? t.repeat : '';
  setPrio(t?.priority || 'średni');
  renderSteps();
  $('#tk-delete').classList.toggle('hidden', !t);
  $('#tk-tomorrow').classList.toggle('hidden', !t || t.status !== 'open');
  $('#tk-info').textContent = t ? [t.createdDate ? `Added ${longDay(t.createdDate)}` : '', t.postponed ? `moved ${n1(t.postponed, 'time')}` : '', t.status === 'done' && t.doneDate ? `done ${longDay(t.doneDate)}` : ''].filter(Boolean).join(', ') : 'Set a time and the bot will remind you.';
  showSheet($('#task-sheet'));
  if (!t && !pre.title) setTimeout(() => $('#tk-title').focus(), 60);
}
$('#tk-cancel').addEventListener('click', hideSheets);
$('#tk-save').addEventListener('click', async () => {
  const title = $('#tk-title').value.trim();
  if (!title) { toast('Enter a title'); return; }
  const repeat = $('#tk-repeat').value || null, due = $('#tk-due').value || (repeat ? todayISO() : null), time = $('#tk-time').value || null;
  const data = { title, priority: TK.prio, area: $('#tk-area').value.trim() || 'inne', due, time, steps: TK.steps, repeat, ...(repeat === 'month' || repeat === 'year' ? { repeatDay: +due.slice(8) } : {}) };
  hideSheets();
  try {
    if (TK.editing) {
      if (TK.editing.due && due && due > TK.editing.due) data.postponed = (TK.editing.postponed || 0) + 1;
      if (time !== TK.editing.time || due !== TK.editing.due) data.reminded = false;
      await updateDoc(userDoc('glowup_tasks', TK.editing.id), data);
      toast('Saved');
    } else {
      await addDoc(userCol('glowup_tasks'), { ...data, status: 'open', postponed: 0, createdAt: serverTimestamp(), createdDate: todayISO(), source: 'web' });
      toast('Added');
    }
  } catch (e) { handleDbError(e); }
});
$('#tk-tomorrow').addEventListener('click', async () => {
  const t = TK.editing; if (!t) return;
  const due = addDays(todayISO(), 1);
  hideSheets();
  try { await updateDoc(userDoc('glowup_tasks', t.id), { due, reminded: false, postponed: (t.postponed || 0) + (t.due && due > t.due ? 1 : 0) }); toast('Moved to tomorrow'); } catch (e) { handleDbError(e); }
});
$('#tk-delete').addEventListener('click', async () => {
  const t = TK.editing; if (!t || !await ask('Delete this task?', 'Delete Task', t.title)) return;
  hideSheets();
  removeDoc('glowup_tasks', t);
});

// ---------- Plan tygodnia (układa go bot; statusy zapisane po polsku) ----------
const PSTAT = ['do zrobienia', 'w trakcie', 'zrobione'], PLABEL = { 'do zrobienia': 'To do', 'w trakcie': 'In progress', zrobione: 'Done' };
function weekPlanHTML() {
  const p = S.profile.week_plan;
  if (!p?.priorities?.length || p.end < mondayOf(todayISO())) return '';
  return sec('Week Plan') + list(p.priorities.map((x, i) => row({ t: esc(x.text), sub: x.note ? esc(x.note) : '', v: PLABEL[x.status] || esc(x.status), vcls: x.status === 'zrobione' ? 'is-in' : '', attrs: act('prio', { i }) })));
}
onAction('prio', async ({ i }) => {
  const p = JSON.parse(JSON.stringify(S.profile.week_plan)), x = p.priorities[i];
  x.status = PSTAT[(PSTAT.indexOf(x.status) + 1) % PSTAT.length];
  S.profile.week_plan = p; renderNow();
  try { await setDoc(userDoc('glowup_meta', 'profile'), { week_plan: p }, { merge: true }); } catch (e) { handleDbError(e); }
});

registerPage('tasks', {
  title: 'Tasks',
  right: () => pill('Add', act('newTask', { due: todayISO() })),
  render() {
    const today = todayISO(), sun = addDays(mondayOf(today), 6), open = openTasks();
    const groups = [['Overdue', open.filter((t) => t.due && t.due < today)], ['Today', open.filter((t) => t.due === today)], ['Tomorrow', open.filter((t) => t.due === addDays(today, 1))], ['This Week', open.filter((t) => t.due > addDays(today, 1) && t.due <= sun)], ['Later', open.filter((t) => t.due > sun && t.due > addDays(today, 1))], ['No Date', open.filter((t) => !t.due)]].filter(([, l]) => l.length);
    const done = S.tasks.filter((t) => t.status === 'done').sort((a, b) => ((a.doneDate || '') < (b.doneDate || '') ? 1 : -1)).slice(0, 40);
    const isOpen = S.taskFilter !== 'done';
    return `${seg([['open', `Open (${open.length})`], ['done', 'Done']], isOpen ? 'open' : 'done', 'taskFilter')}
      ${isOpen ? (groups.length ? groups.map(([n, l]) => sec(n) + list(l.map((t) => taskRow(t, n !== 'Today' && n !== 'Tomorrow')))).join('') : empty('check', 'All Done', 'Add a task here or write to the bot.')) + weekPlanHTML()
        : done.length ? list(done.map((t) => taskRow(t))) : empty('check', 'Nothing Yet', 'Finished tasks show up here.')}`;
  },
});
onAction('taskFilter', ({ k }) => { S.taskFilter = k; renderNow(); });

// ---------- Praca ----------
export const shiftShort = (s) => `${s.start.replace(':00', '').replace(/^0/, '')}–${s.end.replace(':00', '').replace(/^0/, '')}`;
export function shiftStatus(s, n = new Date()) {
  const t = n.getHours() * 60 + n.getMinutes(), st = toMin(s.start), en = toMin(s.end) <= st ? toMin(s.end) + 1440 : toMin(s.end);
  if (s.date !== todayISO()) return '';
  return t < st ? `Starts in ${hm((st - t) / 60).replace(/^0 h /, '')}` : t < en ? `${hm((en - t) / 60).replace(/^0 h /, '')} left` : `Finished, ${hFmt(s.hours)}`;
}
const pay = (h) => Math.round(h * rateZl() * 100);
const calKey = () => `${S.calMonth.y}-${pad(S.calMonth.m + 1)}`;
const calLabel = () => `${MONTHS[S.calMonth.m]}${S.calMonth.y === new Date().getFullYear() ? '' : ` ${S.calMonth.y}`}`;
const ARROW = { l: '<svg width="11" height="19" viewBox="0 0 11 19" aria-hidden="true"><path d="M9.5 1.500l-8 8 8 8"/></svg>', r: '<svg width="11" height="19" viewBox="0 0 11 19" aria-hidden="true"><path d="M1.500 1.500l8 8-8 8"/></svg>' };
const arrows = (action, extra = {}) => `<span class="arrows"><button aria-label="Previous"${act(action, { ...extra, n: -1 })}>${ARROW.l}</button><button aria-label="Next"${act(action, { ...extra, n: 1 })}>${ARROW.r}</button></span>`;
onAction('calMove', ({ n }) => { const d = new Date(S.calMonth.y, S.calMonth.m + n, 1), t = todayISO(); S.calMonth = { y: d.getFullYear(), m: d.getMonth() }; S.calDay = t.startsWith(calKey()) ? t : `${calKey()}-01`; if (topPage()?.name === 'work') setParams({ w: undefined }); else renderNow(); });
registerPage('work', {
  title: 'Work',
  right: () => arrows('calMove'),
  render({ w: wk }) {
    const key = calKey(), today = todayISO(), sh = workShifts(key), H = hrs(sh), done = hrs(sh.filter((s) => shiftEnded(s))), cur = shiftOn(today);
    const weeks = []; for (let d = mondayOf(`${key}-01`); d.slice(0, 7) <= key; d = addDays(d, 7)) { const e = addDays(d, 6), l = sh.filter((s) => s.date >= d && s.date <= e); weeks.push({ v: hrs(l), l: `${+(d < `${key}-01` ? '1' : d.slice(8))}–${e.startsWith(key) ? +e.slice(8) : new Date(S.calMonth.y, S.calMonth.m + 1, 0).getDate()}`, full: `${fmtDay(d)} – ${fmtDay(e)}`, s: zr(pay(hrs(l))), on: wk ? wk === d : today >= d && today <= e, go: { d: 'workWeek', p: { w: d } } }); }
    const inW = (s) => !wk || (s.date >= wk && s.date <= addDays(wk, 6)), week = wk && sh.filter(inW);
    const line = (s) => row({ t: `${WDAYS[dowOf(s.date)]}, ${fmtDay(s.date)}`, sub: s.date === today ? shiftStatus(s) : hFmt(s.hours), v: `${s.start} – ${s.end}`, attrs: to('shift', { date: s.date }) });
    const next = sh.filter((s) => s.date >= today), past = sh.filter((s) => s.date < today).reverse();
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${calLabel()}</span>${big(fmt1(H), 'hours', 'x34')}<span class="ro-s">${H ? `${hFmt(done)} worked, ${hFmt(Math.round((H - done) * 10) / 10)} to go` : 'No schedule for this month yet'}</span></div>${H ? stats([['Expected pay', zl(pay(H))], ['Earned so far', zl(pay(done))], ['Shifts', String(sh.length)], ['Average shift', hFmt(H / sh.length)]]) : ''}</div>`)}
      ${H ? card(`<div class="pad">${chart({ pts: weeks, color: COL.indigo, h: 120, tick: (v) => fmt1(v), head: { l: 'Hours by week', big: big(fmt1(H / weeks.filter((w) => w.v).length), 'h a week') }, big: (v) => big(fmt1(v), 'h') })}</div>`) : ''}
      ${week ? sec(`${fmtDay(wk)} – ${fmtDay(addDays(wk, 6))}`, link('Show All', act('workWeek', { w: null }))) + (week.length ? list(week.map(line)) : card('<p class="ch-empty">No shifts this week</p>')) : `${next.length ? sec(cur && next[0].date === today ? 'Today and Next' : 'Next Shifts') + list(next.map(line)) : ''}${past.length ? sec('Worked') + list(past.map(line)) : ''}`}
      ${wide('Paste Schedule', act('paste'))}
      ${wide('Change One Day', act('shiftNew'))}
      ${list([`<label class="row"><span class="row-in"><span class="row-t">Pay per hour</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${fmt(rateZl(), 2)}" data-change="payRate" aria-label="Pay per hour"><i>zł</i></span></span></label>`])}
      ${note('Hours come from the schedule you send to the bot.')}`;
  },
});
onChange('payRate', async (val) => { const g = parseAmount(val); if (!g || g < 1000 || g > 30000) { toast('Enter an hourly rate in złoty'); renderNow(); return; } S.payRate = g; renderNow(); try { await setDoc(userDoc('meta', 'settings'), { payRate: g }, { merge: true }); } catch (e) { handleDbError(e); } });
onAction('workWeek', ({ w }) => setParams({ w: w || undefined }));
onAction('paste', () => openPasteSheet());

// ---------- Jeden dzień pracy: poprawka bez wklejania całego tygodnia ----------
const weekDoc = (id) => { const l = (S.work || []).filter((w) => w.monday && weekOf(w.monday).id === id); return l.at(-1) || null; };
/** Zapis zmiany jednego dnia, od razu z „Undo”. a: { date, start?, end?, off? }. */
export function saveShift(a) {
  const { id } = weekOf(a.date), doc = weekDoc(id), r = withShift(doc, a); if (r.error) { toast('Enter the start and the end'); return false; }
  const put = (d) => setDoc(userDoc('glowup_work', id), { ...d, savedAt: new Date().toISOString(), source: 'web' }, { merge: true }).catch(handleDbError);
  put(r.data); const day = a.date === todayISO() ? 'today' : fmtDay(a.date);
  toast(r.now ? `Work ${day}: ${r.now.start} – ${r.now.end}` : `Day off: ${day}`, 6000, () => put(doc ? { shifts: doc.shifts || [], off: doc.off || [], totalHours: doc.totalHours ?? hrs(doc.shifts || []) } : { shifts: [], off: [], totalHours: 0 }));
  return true;
}
onAction('shiftNew', () => { const t = todayISO(); openPage('shift', { date: shiftOn(t) ? t : workShifts().find((x) => x.date > t)?.date || t }); });
onAction('shiftDay', ({ date, n }) => setParams({ date: addDays(date, n) }));
const shiftForm = () => ({ start: hourOf($('#sh-start')?.value || ''), end: hourOf($('#sh-end')?.value || '') });
onAction('shiftSave', ({ date }) => { if (saveShift({ date, ...shiftForm() })) back(); });
onAction('shiftOff', ({ date }) => { saveShift({ date, off: true }); back(); });
registerPage('shift', {
  title: 'Work Hours',
  right: ({ date }) => arrows('shiftDay', { date }),
  render({ date }) {
    const s = shiftOn(date);
    return `<p class="under-date">${dayName(date)}</p>
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">${isOffDay(date) ? 'Day off now' : s ? 'Planned' : 'Nothing planned yet'}</span><span id="sh-sum">${s ? big(fmt1(s.hours), 'hours', 'x44') : big('0', 'hours', 'x44')}</span><span class="ro-s" id="sh-pay">${s ? zl(pay(s.hours)) : '&nbsp;'}</span></div></div>`)}
      ${list([['start', 'From', s?.start], ['end', 'Until', s?.end]].map(([k, l, v]) => `<label class="row"><span class="row-in"><span class="row-t">${l}</span><input id="sh-${k}" type="time" step="900" class="date-in" value="${v || ''}"></span></label>`))}
      ${wide('Save', act('shiftSave', { date }), 'is-fill')}
      ${isOffDay(date) ? '' : wide('Day Off', act('shiftOff', { date }))}
      ${note('Only this day changes. In search you can also type praca 9-20 or jutro praca 12-20.')}`;
  },
  bind(v) { v.querySelectorAll('#sh-start, #sh-end').forEach((i) => i.addEventListener('input', () => { const { start, end } = shiftForm(); if (!start || !end || start === end) return; const h = hoursOf(start, end); v.querySelector('#sh-sum').innerHTML = big(fmt1(h), 'hours', 'x44'); v.querySelector('#sh-pay').textContent = zl(pay(h)); })); },
});

// ---------- Kalendarz ----------
const dayTx = (d) => (S.all || S.txCur || []).filter((t) => t.date === d && t.type !== 'transfer');
const daySpent = (d) => dayTx(d).filter((t) => t.type === 'expense').reduce((a, t) => a + cost(t), 0);
const trained = (d) => !!(d?.workouts?.length || d?.gymVisits?.length);
const eventsOn = (d) => S.events.filter((e) => e.date === d);
const tasksOn = (d) => S.tasks.filter((t) => (t.status === 'open' ? t.due === d || (d === todayISO() && t.due && t.due < d) : t.doneDate === d && t.due)).sort((a, b) => (a.status === b.status ? (a.time || '99').localeCompare(b.time || '99') : a.status === 'open' ? -1 : 1));
const shiftRow = (s) => row({ t: 'Work', sub: s.date === todayISO() ? `DSC, ${shiftStatus(s).toLowerCase()}` : `DSC, ${hFmt(s.hours)}`, v: `${s.start} – ${s.end}`, lead: tile('work', COL.indigo), attrs: to('shift', { date: s.date }) });
const eventRow = (e) => row({ t: esc(e.title), sub: e.note ? esc(e.note) : 'Event', v: e.allDay || !e.start ? 'All day' : `${e.start}${e.end ? ` – ${e.end}` : ''}`, lead: tile('cal', COL.green), attrs: act('editEvent', { id: e.id }), chev: true });
const billRow = (b) => row({ t: esc(b.r.name), sub: 'Bill due', v: zl(b.r.amount), lead: recTile(b.r), attrs: to('recurring', { id: b.r.id }) });
const tripOnDay = (d) => S.trips.find((t) => t.from <= d && d <= (t.to || '9999') && !t.cancelled);
onAction('editEvent', ({ id }) => openEventSheet(S.events.find((e) => e.id === id)));
onAction('newEvent', ({ date }) => openEventSheet(null, date));
onAction('calDay', ({ d }) => { S.calDay = d; if (!d.startsWith(calKey())) S.calMonth = { y: +d.slice(0, 4), m: +d.slice(5, 7) - 1 }; renderNow(); });

registerView('week', {
  render() {
    const key = calKey(), today = todayISO(), first = `${key}-01`, start = mondayOf(first);
    if (!S.calDay || !S.calDay.startsWith(key)) S.calDay = today.startsWith(key) ? today : first;
    const sel = S.calDay, cells = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i), inM = d.startsWith(key);
      if (i >= 35 && !inM) break;
      const s = inM && shiftOn(d), g = inM && trained(S.days[d]), t = inM && S.tasks.some((x) => x.due === d && x.status === 'open'), e = inM && (eventsOn(d).length || tripOnDay(d) || examOn(d) || dateOn(d));
      const what = [s && 'work', g && 'gym', t && 'tasks', e && 'event'].filter(Boolean);
      cells.push(`<button class="cd ${inM ? '' : 'out'} ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}" aria-label="${longDay(d)}${what.length ? `, ${what.join(', ')}` : ''}"${act('calDay', { d })}><b>${+d.slice(8)}</b><span>${s ? `<i style="--c:${COL.indigo}"></i>` : ''}${g ? `<i style="--c:${COL.pink}"></i>` : ''}${t ? `<i style="--c:${COL.orange}"></i>` : ''}${e ? `<i style="--c:${COL.green}"></i>` : ''}</span></button>`);
    }
    const s = shiftOn(sel), sp = sel <= today ? daySpent(sel) : 0, dd = S.days[sel], tr = tripOnDay(sel), sh = workShifts(key), H = hrs(sh);
    const rows = [tr && row({ t: esc(tr.name || 'Wyjazd'), sub: 'Trip', lead: tile('plane', '#32ADE6'), attrs: to('trips') }), ...dateRows(sel), s && shiftRow(s), ...studyRows(sel).map((x) => x[1]), ...eventsOn(sel).map(eventRow), trained(dd) && row({ t: 'Gym', sub: dd.workouts?.length ? esc(dd.workouts[0].title) : '', v: dd.gymVisits?.[0]?.start ? `${dd.gymVisits[0].start}${dd.gymVisits[0].end ? ` – ${dd.gymVisits[0].end}` : ''}` : '', lead: tile('gym', COL.pink), attrs: to('workout', { date: sel }) }), ...dueOn(sel).map(billRow), ...tasksOn(sel).map((t) => taskRow(t, t.due < sel))].filter(Boolean);
    return `${head(MONTHS[S.calMonth.m], { over: String(S.calMonth.y), right: arrows('calMove') })}
      ${card(`<div class="cal"><div class="cal-w">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<span>${WD[i]}</span>`).join('')}</div><div class="cal-g">${cells.join('')}</div></div>`)}
      ${sec(dayName(sel), sp ? `<span class="sec-v">${zl(sp)} spent</span>` : '')}
      ${list([...rows, !rows.length && row({ t: `<span class="dim">${isOffDay(sel) ? 'Day off, nothing planned' : 'Nothing planned'}</span>` }), row({ t: 'Day Details', attrs: to('day', { date: sel }), cls: 'is-link' })])}
      ${list([row({ t: 'Hours this month', v: H ? hFmt(H) : 'No schedule', lead: tile('work', COL.indigo), attrs: to('work') }), H && row({ t: 'Expected pay', v: zl(pay(H)), lead: tile('in', COL.green), attrs: to('work') })])}
      ${list([row({ t: 'All tasks', v: `${openTasks().length}`, lead: tile('check', COL.orange), attrs: to('tasks') }), row({ t: 'Exams and deadlines', v: S.study.filter((x) => !x.done && x.date >= today).length || '', lead: tile('cap', COL.purple), attrs: to('study') }), row({ t: 'Dates', v: (S.dates || []).length || '', lead: tile('gift', '#AF52DE'), attrs: to('dates') }), row({ t: 'Focus', lead: tile('clock', COL.purple), attrs: to('focus') })])}
      ${list([row({ t: 'Week Review', lead: tile('cal', COL.indigo), attrs: to('review') }), row({ t: 'Journal', lead: tile('book', COL.orange), attrs: to('journal') }), row({ t: 'Year, Day by Day', lead: tile('chart', COL.teal), attrs: to('yearmap', { y: Math.min(S.calMonth.y, +today.slice(0, 4)) }) }), key <= today.slice(0, 7) && row({ t: 'Month Recap', lead: tile('spark', COL.indigo), attrs: act('recap', { ym: key }), chev: true })])}`;
  },
});

// ---------- Dzień ----------
onAction('dayMove', ({ date, n }) => setParams({ date: addDays(date, n) }));
registerPage('day', {
  title: ({ date }) => dayName(date).split(',')[0],
  right: ({ date }) => arrows('dayMove', { date }),
  render({ date }) {
    const today = todayISO(), dd = S.days[date] || {}, s = shiftOn(date), past = date <= today, tx = dayTx(date).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)), exp = tx.filter((t) => t.type === 'expense'), sp = exp.reduce((a, t) => a + cost(t), 0);
    // oś dnia: wszystko, co ma godzinę
    const T = [];
    if (dd.sleepEnd) T.push([toMin(dd.sleepEnd), row({ t: 'Woke up', sub: `Slept ${hm(dd.sleepH)}`, v: dd.sleepEnd, lead: tile('moon', COL.teal), attrs: to('sleep') })]);
    if (s) T.push([toMin(s.start), shiftRow(s)]);
    (dd.gymVisits || []).forEach((v) => v.start && T.push([toMin(v.start), row({ t: 'Gym', sub: v.end ? `${Math.max(0, toMin(v.end) - toMin(v.start))} min` : 'Now', v: `${v.start}${v.end ? ` – ${v.end}` : ''}`, lead: tile('gym', COL.pink), attrs: to('workout', { date }) })]));
    (dd.workouts || []).filter(() => !(dd.gymVisits || []).length).forEach((w) => T.push([w.time ? toMin(w.time) : 1439, row({ t: esc(w.title), sub: w.durationMin ? `${w.durationMin} min` : 'Workout', v: w.time || '', lead: tile('gym', COL.pink), attrs: to('workout', { date }) })]));
    T.push(...dateRows(date).map((x) => [-2, x]), ...studyRows(date));
    eventsOn(date).forEach((e) => T.push([e.start && !e.allDay ? toMin(e.start) : -1, eventRow(e)]));
    T.sort((a, b) => a[0] - b[0]);
    const tasks = tasksOn(date), body = [dd.sleepH && !dd.sleepEnd && row({ t: 'Sleep', v: hm(dd.sleepH), attrs: to('sleep') }), dd.weightKg && row({ t: 'Weight', v: `${fmt1(dd.weightKg)} kg`, attrs: to('weight') }), dd.bodyFat && row({ t: 'Body fat', v: `${fmt1(dd.bodyFat)}%`, attrs: to('fat') }), dd.steps && row({ t: 'Steps', v: fmt(dd.steps), attrs: to('steps') }), dd.mood != null && row({ t: 'Mood', v: `${dd.mood} of 5` }), dd.energy != null && row({ t: 'Energy', v: `${dd.energy} of 5` })].filter(Boolean);
    const meals = dd.meals || [];
    return `<p class="under-date">${WDAYS[dowOf(date)]}, ${longDay(date)}</p>
      ${past ? list([row({ t: 'Journal', sub: dd.journal ? esc(dd.journal) : date === today ? 'How was your day?' : 'Add a sentence about this day', lead: tile('book', COL.orange), attrs: act('journal', { d: date }), chev: true, cls: 'long' })]) : ''}
      ${T.length ? sec('Schedule', link('Add', act('newEvent', { date }))) + list(T.map((x) => x[1])) : sec('Schedule', link('Add', act('newEvent', { date }))) + card('<p class="ch-empty">Nothing planned</p>')}
      ${s ? '' : list([row({ t: 'Add Work Hours', attrs: to('shift', { date }), cls: 'is-link', chev: false })])}
      ${sec('Tasks', link('Add', act('newTask', { due: date })))}${tasks.length ? list(tasks.map((t) => taskRow(t, t.due < date))) : card('<p class="ch-empty">No tasks</p>')}
      ${dueOn(date).length ? sec('Bills') + list(dueOn(date).map(billRow)) : ''}
      ${past || tx.length ? sec('Payments', sp ? `<span class="sec-v">${zl(sp)}</span>` : '') + (tx.length ? list(tx.map((t) => payRow(t))) : card('<p class="ch-empty">Nothing spent</p>')) : ''}
      ${body.length ? sec('Body') + list(body) : ''}
      ${meals.length ? sec('Food', dd.kcal ? `<span class="sec-v">${fmt(dd.kcal)} kcal</span>` : '') + list(meals.map((m) => row({ t: esc(m.name), v: m.kcal ? `${fmt(m.kcal)} kcal` : '', attrs: to('food', { date }) }))) : ''}
      ${(dd.notes || []).length ? sec('Notes') + list(dd.notes.map((n) => row({ t: esc(n.text), cls: 'long' }))) : ''}`;
  },
});

// --- Dziennik dnia (jedno zdanie) ---
let JD = null;
onAction('journal', ({ d }) => { JD = d; $('#jr-title').textContent = d === todayISO() ? 'Journal' : longDay(d); $('#jr-text').value = S.days[d]?.journal || ''; showSheet($('#jr-sheet')); setTimeout(() => $('#jr-text').focus(), 60); });
$('#jr-cancel').addEventListener('click', hideSheets);
$('#jr-save').addEventListener('click', async () => {
  const text = $('#jr-text').value.trim().slice(0, 300);
  hideSheets();
  try { await mutateDay(JD, (x) => { x.journal = text || null; x.journalAt = new Date().toISOString(); }); toast(text ? 'Saved' : 'Deleted'); } catch (e) { handleDbError(e); }
});

// ---------- Wydarzenia (glowup_events: date, title, emoji, allDay, start, end, note) ----------
const EV = { editing: null };
const syncAllDay = () => $$('.ev-time').forEach((r) => r.classList.toggle('hidden', $('#ev-allday').checked));
$('#ev-allday').addEventListener('change', syncAllDay);
export function openEventSheet(ev, date) {
  EV.editing = ev || null;
  $('#ev-title-h').textContent = ev ? 'Event' : 'New Event';
  $('#ev-save').textContent = ev ? 'Save' : 'Add';
  $('#ev-title').value = ev?.title || '';
  $('#ev-emoji').value = ev?.emoji || '';
  $('#ev-date').value = ev?.date || date || todayISO();
  $('#ev-allday').checked = ev ? !!ev.allDay || !ev.start : false;
  $('#ev-start').value = ev?.start || '';
  $('#ev-end').value = ev?.end || '';
  $('#ev-note').value = ev?.note || '';
  $('#ev-delete').classList.toggle('hidden', !ev);
  syncAllDay();
  showSheet($('#ev-sheet'));
  if (!ev) setTimeout(() => $('#ev-title').focus(), 60);
}
$('#ev-cancel').addEventListener('click', hideSheets);
$('#ev-start').addEventListener('change', () => {
  const st = $('#ev-start').value;
  if (st && (!$('#ev-end').value || $('#ev-end').value <= st)) { const m = toMin(st) + 60; $('#ev-end').value = `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; }
});
$('#ev-save').addEventListener('click', async () => {
  const title = $('#ev-title').value.trim();
  if (!title) { toast('Enter a title'); return; }
  const allDay = $('#ev-allday').checked || !$('#ev-start').value;
  const data = { title, emoji: $('#ev-emoji').value.trim() || null, date: $('#ev-date').value || todayISO(), allDay,
    start: allDay ? null : $('#ev-start').value, end: allDay ? null : ($('#ev-end').value || null), note: $('#ev-note').value.trim() || null, updatedAt: serverTimestamp() };
  hideSheets();
  try {
    if (EV.editing) await updateDoc(userDoc('glowup_events', EV.editing.id), data);
    else await addDoc(userCol('glowup_events'), { ...data, source: 'web', createdAt: serverTimestamp() });
    toast(EV.editing ? 'Saved' : 'Added');
  } catch (e) { handleDbError(e); }
});
$('#ev-delete').addEventListener('click', async () => {
  if (!EV.editing || !await ask('Delete this event?', 'Delete Event', EV.editing.title)) return;
  hideSheets();
  removeDoc('glowup_events', EV.editing);
});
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
  if (!shifts.length && !off.length) return { error: 'No days recognised' };
  return { year, week, monday, shifts, off };
}
function previewSchedule() {
  const p = parseSchedule($('#ws-text').value);
  const box = $('#ws-preview');
  if (!$('#ws-text').value.trim()) { box.innerHTML = ''; $('#ws-save').disabled = true; return; }
  if (p.error) { box.innerHTML = `<p class="form-hint">${p.error}. Format: KW 51, then days like Mo 10-20 or Fri off.</p>`; $('#ws-save').disabled = true; return; }
  const total = hrs(p.shifts);
  box.innerHTML = `<p class="form-hint">Week ${p.week}, ${fmtDay(p.monday)} – ${fmtDay(addDays(p.monday, 6))}</p>${list(p.shifts.map((s) => row({ t: `${WDAYS[dowOf(s.date)]}, ${fmtDay(s.date)}`, sub: hFmt(s.hours), v: `${s.start} – ${s.end}` })))}
    <p class="form-hint">${hFmt(total)}, about ${zr(pay(total))}${p.off.length ? `. Off: ${p.off.map((d) => WD[dowOf(d)]).join(', ')}` : ''}</p>`;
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
    toast(`Week ${p.week} saved`);
  } catch (e) { handleDbError(e); }
});
export function openPasteSheet() { $('#ws-text').value = ''; previewSchedule(); showSheet($('#work-sheet')); setTimeout(() => $('#ws-text').focus(), 60); }

