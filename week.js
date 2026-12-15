// ===== Glow – Tydzień: plan tygodnia, zadania, grafik pracy w DSC =====
import {
  S, $, $$, esc, todayISO, addDays, dayDiff, pad, fmt, moneyNum, pageHead, registerView, render, renderNow, userCol, userDoc, toast, handleDbError,
  showSheet, hideSheets, haptic, ICON, MONTH_NOM, MONTH_GEN, WD_SHORT, WD_LONG, plural, norm, workShifts, shiftOn, isOffDay, shiftEnded, hrs, hFmt, rateZl, score, toMin,
  bodyGoals, freshAll, fmt1, catById,
} from './core.js';
import { addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from './fs.js';
import { segmented, txRow, openTxSheet, dailyBudget, isFixedTx, isFixedCatM } from './money.js';
import { mutateDay } from './body.js';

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
const dayTx = (d) => (S.all || S.txCur || []).filter((t) => t.date === d && t.type !== 'transfer');
const daySpent = (d) => dayTx(d).filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
// codzienne (bez stałych opłat i wyjazdów) – to porównujemy z dziennym budżetem
const dayDaily = (d) => dayTx(d).filter((t) => t.type === 'expense' && !isFixedTx(t) && !isFixedCatM(t.categoryId)).reduce((a, t) => a + t.amount, 0);

// ---------- Co pokazuje kalendarz (dziennik dnia) ----------
const METRICS = [['spent', 'Wydatki'], ['weight', 'Waga'], ['sleep', 'Sen'], ['food', 'Jedzenie'], ['data', 'Dane']];
const loadMetric = () => { try { return localStorage.getItem('glow.calMetric') || 'spent'; } catch { return 'spent'; } };
S.calMetric = S.calMetric || loadMetric();
/** Pola, które składają się na „pełny dzień” w dzienniku. */
const DAY_FIELDS = [['💸', 'wydatki', (d, dd) => dayTx(d).length > 0], ['🍽️', 'jedzenie', (d, dd) => (dd.meals || []).length > 0], ['😴', 'sen', (d, dd) => !!dd.sleepH], ['⚖️', 'waga', (d, dd) => !!dd.weightKg], ['✍️', 'dziennik', (d, dd) => !!dd.journal]];
function metricCell(d, today, budget) {
  const dd = S.days[d] || {}, g = bodyGoals();
  if (d > today) return ['', ''];
  switch (S.calMetric) {
    case 'weight': return dd.weightKg ? [fmt1(dd.weightKg), 'm-plain'] : ['', ''];
    case 'sleep': if (!dd.sleepH) return ['', '']; return [`${fmt1(dd.sleepH)}h`, dd.sleepH >= (g.sleep || 7.5) - 0.25 ? 'm-good' : dd.sleepH >= (g.sleep || 7.5) - 1.25 ? 'm-mid' : 'm-bad'];
    case 'food': if (!dd.kcal) return ['', '']; { const r = g.kcal ? Math.abs(dd.kcal - g.kcal) / g.kcal : 0; return [kz(dd.kcal * 100).replace(',0k', 'k'), r <= 0.12 ? 'm-good' : r <= 0.25 ? 'm-mid' : 'm-bad']; }
    case 'data': { const n = DAY_FIELDS.filter(([, , f]) => f(d, dd)).length; return n ? [`${n}/5`, n >= 4 ? 'm-good' : n >= 2 ? 'm-mid' : 'm-bad'] : ['', '']; }
    default: { const v = daySpent(d); if (!v) return ['', '']; const dv = dayDaily(d); return [`${kz(v)} zł`, !budget ? 'm-plain' : dv <= budget ? 'm-good' : dv <= budget * 1.6 ? 'm-mid' : 'm-bad']; }
  }
}
function metricSummary(first, today) {
  const dim = new Date(+first.slice(0, 4), +first.slice(5, 7), 0).getDate();
  const days = Array.from({ length: dim }, (_, i) => addDays(first, i)).filter((d) => d <= today);
  const val = (f) => days.map((d) => f(d, S.days[d] || {})).filter((x) => x);
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  switch (S.calMetric) {
    case 'weight': { const w = days.map((d) => [d, S.days[d]?.weightKg]).filter(([, x]) => x); return w.length ? `Waga: ${fmt1(w[0][1])} → <b>${fmt1(w[w.length - 1][1])} kg</b> (${w[w.length - 1][1] - w[0][1] <= 0 ? '' : '+'}${fmt1(w[w.length - 1][1] - w[0][1])}) · ${w.length} pomiarów` : 'Brak pomiarów wagi w tym miesiącu – waga z iPhone\'a albo „waga 72,4” do bota.'; }
    case 'sleep': { const a = val((d, x) => x.sleepH); return a.length ? `Sen średnio <b>${fmt1(avg(a))} h</b> · ${a.length} z ${days.length} nocy zapisanych` : 'Brak danych o śnie.'; }
    case 'food': { const a = val((d, x) => x.kcal), p = val((d, x) => x.protein); return a.length ? `Średnio <b>${fmt(Math.round(avg(a)))} kcal</b> i ${fmt(Math.round(avg(p)))} g białka · ${a.length} dni zapisanych` : 'Brak zapisanych posiłków.'; }
    case 'data': { const full = days.filter((d) => DAY_FIELDS.filter(([, , f]) => f(d, S.days[d] || {})).length >= 4).length; return `Pełne dni (4–5 z 5: wydatki, jedzenie, sen, waga, dziennik): <b>${full} z ${days.length}</b>`; }
    default: { const sum = days.reduce((s, d) => s + daySpent(d), 0); return `Wydane <b>${moneyNum(sum)} zł</b> · średnio ${moneyNum(Math.round(sum / Math.max(1, days.length)))} zł dziennie · zielony = w dziennym budżecie`; }
  }
}
const kz = (g) => (g >= 100000 ? `${(g / 100000).toFixed(1).replace('.', ',')}k` : `${Math.round(g / 100)}`);

function calendarHTML() {
  const { y, m } = S.calMonth;
  const first = `${y}-${pad(m + 1)}-01`;
  const start = mondayOf(first);
  const shifts = workShifts(`${y}-${pad(m + 1)}`);
  const H = hrs(shifts), done = hrs(shifts.filter((s) => shiftEnded(s)));
  const today = todayISO();
  const budget = dailyBudget(y, m);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.slice(5, 7) !== first.slice(5, 7)) break;
    const inM = d.slice(5, 7) === first.slice(5, 7);
    const s = shiftOn(d), off = isOffDay(d), dd = S.days[d];
    const [mv, mc] = inM ? metricCell(d, today, budget) : ['', ''];
    const tr = dd?.workouts?.length || dd?.gymVisits?.length;
    const tasks = S.tasks.filter((t) => t.due === d && t.status === 'open').length;
    const evs = S.events.filter((e) => e.date === d);
    cells += `<button class="cal2-cell ${inM ? '' : 'out'} ${d === today ? 'today' : ''} ${s ? 'has-shift' : ''} ${off ? 'off' : ''} ${d > today ? 'future' : ''}" data-day="${d}" aria-label="${d}">
      <span class="cal2-d">${+d.slice(8)}</span>
      <span class="cal2-shift">${s ? `${s.start.replace(':00', '')}–${s.end.replace(':00', '')}` : off ? 'wolne' : ''}</span>
      <span class="cal2-spent ${mc}">${mv}</span>
      ${evs.length ? `<span class="cal2-ev">${esc(evs[0].emoji ? evs[0].emoji + ' ' : '')}${esc(evs[0].title)}${evs.length > 1 ? ` +${evs.length - 1}` : ''}</span>` : ''}
      <span class="cal2-dots">${evs.length ? '<i class="dot-ev"></i>' : ''}${tr ? '<i class="dot-train"></i>' : ''}${tasks ? '<i class="dot-task"></i>' : ''}</span>
    </button>`;
  }
  return `<section class="card cal2">
    <div class="cal-nav"><button class="ms-btn" data-cal="-1" aria-label="Poprzedni miesiąc">${ICON.chevL}</button><b>${MONTH_NOM[m]} ${y}</b><button class="ms-btn" data-cal="1" aria-label="Następny miesiąc">${ICON.chevR}</button></div>
    <div class="seg cal2-metric">${METRICS.map(([k, l]) => `<button data-metric="${k}" class="${S.calMetric === k ? 'active' : ''}">${l}</button>`).join('')}</div>
    <div class="cal2-grid"><div class="cal-wd">pn</div><div class="cal-wd">wt</div><div class="cal-wd">śr</div><div class="cal-wd">cz</div><div class="cal-wd">pt</div><div class="cal-wd">sb</div><div class="cal-wd">nd</div>${cells}</div>
    <p class="cal2-sum">${metricSummary(first, today)}</p>
    <p class="cal2-legend"><span><i class="lg-shift"></i>praca</span><span><i class="dot-ev"></i>wydarzenia</span><span><i class="dot-train"></i>trening</span><span><i class="dot-task"></i>zadania</span><span class="quiet">Kliknij dzień, żeby zobaczyć wszystko</span></p>
    <div class="work-row">
      <div><small>Godziny</small><b>${shifts.length ? hFmt(H) : '—'}</b></div>
      <div><small>Przepracowane</small><b>${shifts.length ? hFmt(done) : '—'}</b></div>
      <div><small>Wypłata (szac.)</small><b class="green">${shifts.length ? moneyNum(Math.round(H * rateZl() * 100)) + ' zł' : '—'}</b></div>
      <button class="btn btn-small" data-paste>Wklej grafik</button>
    </div>
  </section>`;
}
const MONTH_LOC_W = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];

// ---------- Pełny widok dnia (klik w kalendarzu) ----------
function dayDetailHTML(d) {
  const today = todayISO();
  const dd = S.days[d] || {}, g = bodyGoals(), sc = score(S.days[d]);
  const s = shiftOn(d), off = isOffDay(d);
  const tx = dayTx(d).sort((a, b) => b.amount - a.amount);
  const exp = tx.filter((t) => t.type === 'expense'), inc = tx.filter((t) => t.type === 'income');
  const spent = exp.reduce((a, t) => a + t.amount, 0);
  const tasks = S.tasks.filter((t) => t.due === d || (t.status === 'done' && t.doneDate === d)).filter((t, i, arr) => arr.indexOf(t) === i);
  const habits = S.profile.habits || [];
  const meals = dd.meals || [], works = dd.workouts || [], gym = dd.gymVisits || [];
  const past = d <= today;
  const sec = (ic, title, body, right = '') => `<section class="ds-sec"><div class="ds-h"><h4>${ic} ${title}</h4>${right}</div>${body}</section>`;
  const tile = (label, val, sub = '', cls = '') => `<div class="ds-tile ${cls}"><small>${label}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const out = [];
  if (past) out.push(`<section class="ds-sec ds-journal"><div class="ds-h"><h4>✍️ Jedno zdanie o tym dniu</h4>${dd.journal ? '<span class="quiet small">zapisane</span>' : ''}</div>
    <textarea id="ds-journal" rows="2" maxlength="300" placeholder="Jak minął dzień? Jedno zdanie wystarczy.">${esc(dd.journal || '')}</textarea>
    <button class="btn btn-small" data-savejournal="${d}">Zapisz</button></section>`);
  out.push(`<div class="ds-tiles">
    ${tile('Wydatki', past ? `${moneyNum(spent)}<i> zł</i>` : '—', exp.length ? `${exp.length} ${plural(exp.length, 'płatność', 'płatności', 'płatności')}` : '', 't-green')}
    ${tile('Waga', dd.weightKg ? `${fmt1(dd.weightKg)}<i> kg</i>` : '—', '', 't-teal')}
    ${tile('Sen', dd.sleepH ? `${fmt1(dd.sleepH)}<i> h</i>` : '—', dd.sleepStart ? `${dd.sleepStart}–${dd.sleepEnd}` : '', 't-indigo')}
    ${tile('Kalorie', dd.kcal ? fmt(dd.kcal) : '—', dd.protein ? `białko ${fmt(dd.protein)}${g.protein ? `/${g.protein}` : ''} g` : '', 't-orange')}
  </div>
  ${past ? `<p class="ds-fields">${DAY_FIELDS.map(([ic, name, f]) => `<span class="${f(d, dd) ? 'on' : ''}">${f(d, dd) ? '✓' : '○'} ${name}</span>`).join('')}${S.days[d] ? `<span class="ds-score">wynik ${sc.total}/100</span>` : ''}</p>` : ''}`);
  const evs = S.events.filter((e) => e.date === d);
  out.push(sec('📅', 'Wydarzenia', evs.length ? `<div class="ev-list">${evs.map((e) => `<button class="ev-row" data-ev="${e.id}"><span class="ev-time">${e.allDay || !e.start ? 'cały dzień' : `${e.start}${e.end ? `<br>${e.end}` : ''}`}</span><span class="ev-bar"></span><span class="ev-body"><b>${esc(e.emoji ? e.emoji + ' ' : '')}${esc(e.title)}</b>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span></button>`).join('')}</div>` : '<p class="quiet small">Nic nie zaplanowane.</p>', `<button class="text-btn" data-newev="${d}">Dodaj</button>`));
  if (s) out.push(sec('💼', 'Praca w DSC', `<p class="ds-p"><b>${s.start}–${s.end}</b> · ${hFmt(s.hours)} · ok. ${moneyNum(Math.round(s.hours * rateZl() * 100))} zł${shiftStatus(s) ? ` · ${shiftStatus(s)}` : ''}</p>`));
  if (past || tx.length) out.push(sec('💸', 'Pieniądze', tx.length ? `<div class="tx-list">${tx.map(txRow).join('')}</div>${inc.length ? `<p class="ds-p is-in">Wpływy: +${moneyNum(inc.reduce((a, t) => a + t.amount, 0))} zł</p>` : ''}` : '<p class="quiet small">Brak wydatków tego dnia.</p>', `<b class="ds-r">${moneyNum(spent)} zł</b>`));
  if (meals.length || dd.kcal) out.push(sec('🍽️', 'Jedzenie', `<div class="ds-macros">
      <span><small>kcal</small><b>${fmt(dd.kcal || 0)}${g.kcal ? `<i>/${fmt(g.kcal)}</i>` : ''}</b></span><span><small>białko</small><b>${fmt(dd.protein || 0)}<i> g</i></b></span><span><small>węgle</small><b>${fmt(dd.carbs || 0)}<i> g</i></b></span><span><small>tłuszcz</small><b>${fmt(dd.fat || 0)}<i> g</i></b></span></div>
    ${meals.length ? `<div class="list">${meals.map((x) => `<div class="row"><div class="row-main"><b>${esc(x.name)}</b><small>${esc(x.type || '')}</small></div><div class="row-end"><b>${fmt(x.kcal)}</b><small>${fmt(x.protein)} g B</small></div></div>`).join('')}</div>` : ''}`));
  if (works.length || gym.length || dd.steps) out.push(sec('🏋️', 'Ruch', `${works.map((w) => `<p class="ds-p"><b>${esc(w.title)}</b>${w.durationMin ? ` · ${w.durationMin} min` : ''}${w.exercises?.length ? `<br><small class="quiet">${w.exercises.map((e) => `${esc(e.name)}${e.sets ? ` ${e.sets}×${e.reps ?? '?'}` : ''}${e.weightKg ? ` ${fmt1(e.weightKg)} kg` : ''}`).join(' · ')}</small>` : ''}</p>`).join('')}
    ${!works.length && gym.length ? `<p class="ds-p">Siłownia ${gym.map((v) => `${v.start}–${v.end}`).join(', ')}</p>` : ''}${dd.steps ? `<p class="ds-p">👟 ${fmt(dd.steps)} kroków</p>` : ''}`));
  const body = [dd.sleepH ? `😴 Sen <b>${fmt1(dd.sleepH)} h</b>${dd.sleepStart ? ` (${dd.sleepStart}–${dd.sleepEnd})` : ''}` : '', dd.weightKg ? `⚖️ Waga <b>${fmt1(dd.weightKg)} kg</b>` : '', dd.mood != null ? `🙂 Nastrój <b>${dd.mood}/5</b>` : '', dd.energy != null ? `⚡ Energia <b>${dd.energy}/5</b>` : ''].filter(Boolean);
  if (body.length) out.push(sec('🌙', 'Sen i samopoczucie', `<p class="ds-p ds-inline">${body.join('<span class="sep">·</span>')}</p>`));
  out.push(sec('✅', 'Zadania', tasks.length ? `<div class="tasks">${tasks.map((t) => taskRow(t, { compact: true })).join('')}</div>` : '<p class="quiet small">Brak zadań na ten dzień.</p>', `<button class="text-btn" data-newtask="${d}">Dodaj</button>`));
  if (habits.length && past) out.push(sec('🔁', 'Nawyki', `<div class="ds-habits">${habits.map((h) => `<span class="${dd.habits?.[h.id] ? 'on' : ''}">${dd.habits?.[h.id] ? '✓' : '○'} ${esc(h.emoji || '')} ${esc(h.name)}</span>`).join('')}</div>`));
  if ((dd.notes || []).length) out.push(sec('📝', 'Notatki', dd.notes.map((n) => `<p class="ds-p">${esc(n.text)}</p>`).join('')));
  return out.join('');
}
export function openDaySheet(d) {
  freshAll();
  const dt = new Date(d + 'T12:00:00');
  $('#ds-title').textContent = `${WD_LONG[dt.getDay()]}, ${dt.getDate()} ${MONTH_GEN[dt.getMonth()]}`;
  const box = $('#ds-body');
  box.dataset.day = d;
  box.innerHTML = dayDetailHTML(d);
  box.querySelectorAll('[data-tx]').forEach((b) => b.addEventListener('click', () => openTxSheet({ tx: dayTx(d).find((t) => t.id === b.dataset.tx) })));
  bindTasks(box);
  box.querySelector('[data-savejournal]')?.addEventListener('click', async (e) => {
    const day = e.currentTarget.dataset.savejournal, text = $('#ds-journal').value.trim().slice(0, 300);
    try { await mutateDay(day, (x) => { x.journal = text || null; x.journalAt = new Date().toISOString(); }); toast(text ? 'Zapisane w dzienniku ✓' : 'Wpis usunięty'); haptic(); } catch (err) { handleDbError(err); }
  });
  box.querySelectorAll('[data-ev]').forEach((b) => b.addEventListener('click', () => openEventSheet(S.events.find((e) => e.id === b.dataset.ev))));
  box.querySelector('[data-newev]')?.addEventListener('click', () => openEventSheet(null, d));
  showSheet($('#day-sheet'));
}
$('#ds-close').addEventListener('click', hideSheets);

// ---------- Wydarzenia (glowup_events: date, title, emoji, allDay, start, end, note) ----------
const EV = { editing: null };
const syncAllDay = () => $$('.ev-time').forEach((r) => r.classList.toggle('hidden', $('#ev-allday').checked));
$('#ev-allday').addEventListener('change', syncAllDay);
export function openEventSheet(ev, date) {
  EV.editing = ev || null;
  $('#ev-title-h').textContent = ev ? 'Wydarzenie' : 'Nowe wydarzenie';
  $('#ev-save').textContent = ev ? 'Gotowe' : 'Dodaj';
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
  if (!title) { toast('Wpisz tytuł'); return; }
  const allDay = $('#ev-allday').checked || !$('#ev-start').value;
  const data = { title, emoji: $('#ev-emoji').value.trim() || null, date: $('#ev-date').value || todayISO(), allDay,
    start: allDay ? null : $('#ev-start').value, end: allDay ? null : ($('#ev-end').value || null), note: $('#ev-note').value.trim() || null, updatedAt: serverTimestamp() };
  hideSheets();
  try {
    if (EV.editing) await updateDoc(userDoc('glowup_events', EV.editing.id), data);
    else await addDoc(userCol('glowup_events'), { ...data, source: 'web', createdAt: serverTimestamp() });
    toast(EV.editing ? 'Zapisano' : `Dodano: ${title}`);
  } catch (e) { handleDbError(e); }
});
$('#ev-delete').addEventListener('click', async () => {
  if (!EV.editing || !confirm(`Usunąć „${EV.editing.title}”?`)) return;
  hideSheets();
  try { await deleteDoc(userDoc('glowup_events', EV.editing.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
});
$('#ds-prev').addEventListener('click', () => openDaySheet(addDays($('#ds-body').dataset.day, -1)));
$('#ds-next').addEventListener('click', () => openDaySheet(addDays($('#ds-body').dataset.day, 1)));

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
  title: () => 'Kalendarz',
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
      ${pageHead('Kalendarz', { sub: `KW ${wk.week} · ${rangeLabel(mon)}` })}
      ${calendarHTML()}

      <p class="group-h">Ten tydzień · ${rangeLabel(mon)}</p>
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
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { haptic(); openDaySheet(b.dataset.day); }));
    v.querySelectorAll('[data-metric]').forEach((b) => b.addEventListener('click', () => { S.calMetric = b.dataset.metric; try { localStorage.setItem('glow.calMetric', S.calMetric); } catch { /* prywatny tryb */ } haptic(); renderNow(); }));
    v.querySelectorAll('[data-tf]').forEach((b) => b.addEventListener('click', () => { S.taskFilter = b.dataset.tf; const y = scrollY; renderNow(); scrollTo({ top: y }); }));
    v.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => { const d = new Date(S.calMonth.y, S.calMonth.m + +b.dataset.cal, 1); S.calMonth = { y: d.getFullYear(), m: d.getMonth() }; const y = scrollY; renderNow(); scrollTo({ top: y }); }));
    v.querySelectorAll('[data-paste]').forEach((b) => b.addEventListener('click', openPasteSheet));
    bindTasks(v); bindWeekPlan(v);
  },
});
export { norm };
