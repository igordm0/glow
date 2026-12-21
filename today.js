// ===== Glow – Dziś: jeden ekran na cały dzień =====
import {
  S, esc, todayISO, isoDate, addDays, daysInMonth, moneyNum, moneyShort, fmt, fmt1, pageHead, registerView, ICON, plural, WD_LONG, MONTH_GEN, WD_SHORT,
  bodyGoals, score, shiftOn, isOffDay, hrs, hFmt, rateZl, workShifts, toMin, catById, rootCat, tripOn, toast, handleDbError, DEMO, userDoc,
} from './core.js';
import { setDoc } from './fs.js';
import { ring, rings3, addWater, toggleHabit, phaseBadge, habitStreak, dayOf, streak, mutateDay } from './body.js';
import { taskRow, tasksForDay, openTasks, bindTasks, weekPlanHTML, bindWeekPlan, shiftStatus, mondayOf } from './week.js';
import { txRow, variableAverages, isFixedTx, upcomingList, prettyName } from './money.js';
import { openSummary, pendingSummary } from './insights.js';

const sum = (l) => l.reduce((s, t) => s + t.amount, 0);

/** Budżet na dziś: (limit codziennych wydatków − wydane przed dziś) / dni do końca miesiąca. */
export function budgetToday() {
  if (!S.all || !S.ready.cats) return null;
  const v = variableAverages();
  if (!v.rows.length) return null;
  const n = new Date(), today = todayISO();
  const dim = daysInMonth(n.getFullYear(), n.getMonth()), daysLeft = dim - n.getDate() + 1;
  const ids = new Set(v.rows.map((r) => r.id));
  const limit = v.rows.reduce((s, r) => s + (Math.min(S.plan.targets?.[r.id] ?? r.avg, r.avg) || r.avg), 0);
  const varTx = S.txCur.filter((t) => t.type === 'expense' && ids.has(t.categoryId) && !isFixedTx(t));
  const before = sum(varTx.filter((t) => t.date < today)), todaySpent = sum(varTx.filter((t) => t.date === today));
  const perDay = Math.max(0, Math.round((limit - before) / daysLeft));
  syncWidgetPlan(Math.round(limit), [...ids]);
  return { perDay, todaySpent, left: perDay - todaySpent, limit, monthLeft: limit - before - todaySpent, daysLeft };
}

// Widżet na iPhonie (przez bota) liczy „na dziś” z tego samego limitu – zapis tylko, gdy się zmieni
function syncWidgetPlan(limit, ids) {
  if (DEMO || !S.user) return;
  const key = limit + '|' + ids.sort().join(',');
  let last = null; try { last = localStorage.getItem('glow.widgetPlan'); } catch { /* brak */ }
  if (last === key) return;
  try { localStorage.setItem('glow.widgetPlan', key); } catch { /* brak */ }
  setDoc(userDoc('meta', 'widget'), { limit, ids, at: new Date().toISOString() }).catch(() => { try { localStorage.removeItem('glow.widgetPlan'); } catch { /* brak */ } });
}
function withCurrentMonth(fn) {
  const n = new Date(), keep = { month: S.month, tx: S.tx };
  S.month = { y: n.getFullYear(), m: n.getMonth() };
  S.tx = [...S.txCur].sort((a, b) => (a.date < b.date ? 1 : -1));
  try { return fn(); } finally { S.month = keep.month; S.tx = keep.tx; }
}

function greeting() {
  const h = new Date().getHours();
  const name = (S.ownName || S.user.displayName || '').split(' ')[0] || '';
  return `${h < 5 ? 'Dobranoc' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór'}${name ? ', ' + name : ''}`;
}

function insights({ b, d, g, shift, overdue, upcoming }) {
  const out = [];
  const n = new Date(), h = n.getHours() + n.getMinutes() / 60, today = todayISO();
  if (shift && shift.date === today) {
    const st = toMin(shift.start) / 60;
    if (h < st && st - h <= 3 && (d.kcal || 0) < 700) out.push(['🍽️', `Zmiana o ${shift.start}. Zjedz coś konkretnego przed pracą.`]);
  }
  if (overdue.length) out.push(['⏰', `${overdue.length} ${plural(overdue.length, 'zadanie jest', 'zadania są', 'zadań jest')} po terminie: ${esc(overdue[0].title)}${overdue.length > 1 ? ' i inne' : ''}.`, '<button class="chip-btn" data-go="week">Zobacz</button>']);
  if (b && b.perDay === 0 && b.monthLeft < 0) out.push(['💸', `Limit codziennych wydatków na ten miesiąc jest przekroczony o ${moneyShort(-b.monthLeft)} zł. Do końca miesiąca tylko konieczne zakupy.`, '<button class="chip-btn" data-go="money">Limity</button>']);
  else if (b && b.left < 0) out.push(['💸', `Dziś już ${moneyShort(-b.left)} zł ponad dzienny budżet. Jutro limit spadnie do ok. ${moneyShort(Math.max(0, Math.round(b.monthLeft / Math.max(1, b.daysLeft - 1))))} zł.`]);
  if (d.sleepH && d.sleepH < 6.5) out.push(['😴', `Spałeś ${fmt1(d.sleepH)} h. Dziś bez kawy po 15:00 i do łóżka wcześniej.`]);
  const weekTrain = Array.from({ length: 7 }, (_, i) => S.days[addDays(mondayOf(today), i)]).filter((x) => x?.workouts?.length || x?.gymVisits?.length).length;
  if (isOffDay(today) && !d.workouts?.length && weekTrain < g.perWeek && h < 20) out.push(['🏋️', `Wolne od pracy, a w tym tygodniu ${weekTrain}/${g.perWeek} treningów. Dobry dzień na siłownię.`]);
  const soon = upcoming.filter((x) => !x.paid && x.day && x.day >= n.getDate() && x.day - n.getDate() <= 3);
  if (soon.length) out.push(['📅', `${esc(soon[0].r.name)} (${moneyShort(soon[0].amount)} zł) zwykle schodzi ${soon[0].day === n.getDate() ? 'dziś' : `${soon[0].day}.`}.`]);
  return out.slice(0, 3);
}


// ---------- Oś dnia: wszystko z godziną w jednym miejscu (sen, praca, siłownia, wydatki, wydarzenia, zadania) ----------
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
function timelineHTML(today, d, shift, spentToday) {
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const items = [];
  if (d.sleepStart && d.sleepEnd) {
    const st = toMin(d.sleepStart), en = toMin(d.sleepEnd);
    items.push({ at: st > en ? -1 : st, t: d.sleepStart, ic: '😴', cls: 't-purple', title: `Sen ${fmt1(d.sleepH)} h`, sub: `${st > en ? 'od wczoraj ' : ''}do ${d.sleepEnd}` });
    const w = [d.weightKg ? `waga ${fmt1(d.weightKg)} kg` : '', d.bodyFat ? `tłuszcz ${fmt1(d.bodyFat)}%` : ''].filter(Boolean).join(', ');
    items.push({ at: en, t: d.sleepEnd, ic: '☀️', cls: 't-orange', title: 'Pobudka', sub: w });
  } else if (d.weightKg) items.push({ at: 0, t: '', ic: '⚖️', cls: 't-teal', title: `Waga ${fmt1(d.weightKg)} kg`, sub: d.bodyFat ? `tłuszcz ${fmt1(d.bodyFat)}%` : '' });
  if (shift) {
    const a = toMin(shift.start), e = toMin(shift.end);
    const live = nowM >= a && nowM < e;
    items.push({ at: a, end: e, t: shift.start, ic: '💼', cls: 't-indigo', title: `Praca w DSC do ${shift.end}`, sub: live ? `zostało ${hFmt((e - nowM) / 60)}` : nowM >= e ? `${hFmt(shift.hours ?? (e - a) / 60)} · zrobione` : hFmt(shift.hours ?? (e - a) / 60) });
  }
  for (const v of d.gymVisits || []) if (v.start) items.push({ at: toMin(v.start), end: v.end ? toMin(v.end) : null, t: v.start, ic: '🏋️', cls: 't-pink', title: 'Siłownia', sub: v.end ? `${v.start}–${v.end} · ${Math.max(0, toMin(v.end) - toMin(v.start))} min` : 'w trakcie' });
  for (const w of d.workouts || []) if (w.time) items.push({ at: toMin(w.time), t: w.time, ic: '💪', cls: 't-pink', title: esc(w.title || 'Trening'), sub: w.durationMin ? `${w.durationMin} min` : '' });
  for (const e of (S.events || []).filter((x) => x.date === today)) {
    items.push({ at: e.allDay || !e.start ? -2 : toMin(e.start), end: e.end ? toMin(e.end) : null, t: e.allDay || !e.start ? 'cały dzień' : e.start, ic: e.emoji || '📅', cls: 't-blue', title: esc(e.title || 'Wydarzenie'), sub: [e.end && !e.allDay ? `do ${e.end}` : '', e.note ? esc(e.note) : ''].filter(Boolean).join(' · ') });
  }
  for (const t of (S.tasks || []).filter((x) => x.due === today && x.time && x.status !== 'done')) items.push({ at: toMin(t.time), t: t.time, ic: '✅', cls: 't-green', title: esc(t.title), sub: 'zadanie' });
  // wydatki z godziną: wpisy z bota/Apple Pay (z wyciągu nie ma godziny)
  for (const x of spentToday) {
    if (x.importId || !x.createdAt?.seconds) continue;
    const c = new Date(x.createdAt.seconds * 1000);
    if (isoDate(c) !== today) continue;
    const at = c.getHours() * 60 + c.getMinutes();
    items.push({ at, t: hm(at), ic: (() => { const sc = catById(x.categoryId); return (sc && sc.emoji) || rootCat(x.categoryId)?.emoji || '💳'; })(), cls: '', title: esc(prettyName(x.merchant || x.note || 'Wydatek')), sub: `${x.type === 'income' ? '+' : '−'}${moneyNum(x.amount)} zł` });
  }
  if (!items.length) return '';
  items.sort((a, b) => a.at - b.at);
  let nowPlaced = false;
  const rows = [];
  for (const it of items) {
    const live = it.end != null && nowM >= it.at && nowM < it.end;
    const fut = it.at > nowM;
    if (fut && !nowPlaced) { rows.push(`<li class="tl-now"><span class="tl-t">${hm(nowM)}</span><span class="tl-dot"></span><span>teraz</span></li>`); nowPlaced = true; }
    if (live) nowPlaced = true;
    rows.push(`<li class="${live ? 'is-live' : fut ? 'is-fut' : ''}"><span class="tl-t">${it.t}</span><span class="tl-dot ${it.cls}"></span><div class="tl-b"><b><span class="tl-ic">${it.ic}</span>${it.title}</b>${it.sub ? `<small>${it.sub}</small>` : ''}</div></li>`);
  }
  return `<section class="card tl-card"><div class="card-head"><h2>Oś dnia</h2><span class="quiet small">${items.length} ${plural(items.length, 'wpis', 'wpisy', 'wpisów')}</span></div><ol class="tl">${rows.join('')}</ol></section>`;
}

registerView('today', {
  title: () => 'Dziś',
  render() {
    const today = todayISO(), n = new Date();
    const d = dayOf(today), g = bodyGoals(), sc = score(S.days[today]);
    const shift = shiftOn(today);
    const nextShift = workShifts().find((s) => s.date > today);
    const b = budgetToday();
    const dueToday = tasksForDay(today);
    const overdue = openTasks().filter((t) => t.due && t.due < today);
    const doneToday = S.tasks.filter((t) => t.status === 'done' && t.doneDate === today).length;
    const taskTotal = dueToday.length + doneToday;
    const habits = S.profile.habits || [];
    const upcoming = S.all ? withCurrentMonth(upcomingList) : [];
    const spentToday = S.txCur.filter((t) => t.date === today && t.type !== 'transfer').sort((a, b2) => (b2.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    const weekTrain = Array.from({ length: 7 }, (_, i) => S.days[addDays(mondayOf(today), i)]).filter((x) => x?.workouts?.length || x?.gymVisits?.length).length;
    const lastSleep = d.sleepH != null ? d : null;
    const tips = insights({ b, d, g, shift, overdue, upcoming });
    const st = streak();

    const trip = tripOn(today);
    const review = S.txCur.filter((x) => x.needsReview && !x.importId).length;
    // ostatnia waga (automatycznie z iPhone'a) i zmiana względem pomiaru sprzed ~tygodnia
    const wDays = Object.keys(S.days).filter((k) => k <= today && S.days[k]?.weightKg).sort();
    const wLast = wDays.length ? wDays[wDays.length - 1] : null;
    const wPrev = wLast ? [...wDays].reverse().find((k) => k <= addDays(wLast, -6)) : null;
    const wDiff = wLast && wPrev ? S.days[wLast].weightKg - S.days[wPrev].weightKg : null;
    const pay = (() => {
      if (!upcoming.length) return '';
      const due = upcoming.filter((x) => !x.paid), paid = upcoming.filter((x) => x.paid);
      const left = due.reduce((a, x) => a + x.amount, 0), all = upcoming.reduce((a, x) => a + (x.paid ? x.paidTx?.amount || x.amount : x.amount), 0);
      const when = (x) => (x.day ? (x.day < n.getDate() ? 'po terminie?' : x.day === n.getDate() ? 'dziś' : `ok. ${x.day}.`) : '');
      return `<section class="card pay-card"><details>
        <summary>
          <span class="pay-main"><b>Subskrypcje i stałe</b><small>${moneyNum(all)} zł w tym miesiącu · ${due.length ? `${due.length} do zapłaty` : 'wszystko zapłacone ✓'}</small></span>
          <span class="pay-sum"><b>${moneyNum(left)}</b><small>do zapłaty</small></span>
          <span class="pay-chev">${ICON.chevR}</span>
        </summary>
        <div class="list">${[...due, ...paid].map((x) => `<div class="row ${x.paid ? 'is-paid' : ''}"><div class="row-main"><b>${x.r.emoji || '📌'} ${esc(x.r.name)}</b><small>${x.paid ? `zapłacone ${+x.paidTx.date.slice(8, 10)}.${x.paidTx.date.slice(5, 7)}` : when(x)}</small></div><div class="row-end"><b>${moneyNum(x.paid ? x.paidTx.amount : x.amount)}</b>${x.paid ? '<small class="is-in">✓</small>' : ''}</div></div>`).join('')}</div>
      </details></section>`;
    })();
    const tasksNow = [...overdue, ...dueToday.filter((t) => !overdue.includes(t))];

    return `<div class="page page-today">
      ${pageHead(greeting(), { sub: `${WD_LONG[n.getDay()][0].toUpperCase() + WD_LONG[n.getDay()].slice(1)}, ${n.getDate()} ${MONTH_GEN[n.getMonth()]}` })}

      ${trip ? `<button class="trip-banner" data-go="money"><span class="trip-ic">✈️</span><div><b>Tryb wyjazdu: ${esc(trip.name || 'Wyjazd')}</b><small>wydatki idą do kategorii Wyjazd</small></div></button>` : ''}
      ${(() => { const ps = pendingSummary(); return ps ? `<button class="wr-banner" data-summary="${ps.ym}"><span>✨</span><div><b>Twój ${ps.label} w liczbach</b><small>podsumowanie miesiąca – przesuń karty</small></div></button>` : ''; })()}
      ${review ? `<button class="review-banner" data-go="money"><span>❓</span><div><b>${review} ${plural(review, 'płatność', 'płatności', 'płatności')} do potwierdzenia</b><small>wyglądają jak duplikat wpisu z banku</small></div></button>` : ''}

      ${(() => {
        const W = {
          budzet: () => `<button class="widget w-green" data-go="money">
          <span class="w-label">Na dziś możesz wydać</span>
          ${b && b.monthLeft < 0 && b.perDay === 0 ? `<span class="w-big red">−${moneyShort(-b.monthLeft)}<small> zł</small></span><span class="w-sub">ponad limit miesiąca</span>`
          : b ? `<span class="w-big ${b.left < 0 ? 'red' : ''}">${b.left < 0 ? '−' : ''}${moneyShort(Math.abs(b.left))}<small> zł</small></span>
            <span class="bar thin"><i style="width:${Math.min(100, (b.todaySpent / (b.perDay || 1)) * 100)}%"></i></span>
            <span class="w-sub">wydane ${moneyShort(b.todaySpent)} z ${moneyShort(b.perDay)} zł</span>`
            : `<span class="w-big">—</span><span class="w-sub">${S.all ? 'ustaw limity w Planie' : 'liczę…'}</span>`}
        </button>`,
          praca: () => `<button class="widget w-indigo" data-go="week">
          <span class="w-label">Praca</span>
          ${shift ? `<span class="w-big">${shift.start.replace(':00', '')}–${shift.end.replace(':00', '')}</span><span class="w-sub">${shiftStatus(shift) || hFmt(shift.hours)}</span>`
            : `<span class="w-big">${isOffDay(today) ? 'Wolne' : '—'}</span><span class="w-sub">${nextShift ? `dalej: ${WD_SHORT[new Date(nextShift.date + 'T12:00:00').getDay()]} ${nextShift.start.replace(':00', '')}–${nextShift.end.replace(':00', '')}` : 'brak grafiku'}</span>`}
        </button>`,
          sen: () => `<button class="widget w-purple" data-go="week">
          <span class="w-label">Sen</span>
          ${lastSleep ? `<span class="w-big">${fmt1(d.sleepH)}<small> h</small></span><span class="w-sub">${d.sleepStart ? `${d.sleepStart}–${d.sleepEnd}` : 'z iPhone\'a'}</span>` : '<span class="w-big">—</span><span class="w-sub">iPhone zapisze rano</span>'}
        </button>`,
          waga: () => `<button class="widget w-teal" data-go="body">
          <span class="w-label">Waga</span>
          ${wLast ? `<span class="w-big">${fmt1(S.days[wLast].weightKg)}<small> kg</small></span><span class="w-sub">${wLast === today ? 'dziś' : new Date(wLast + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}${wDiff != null ? ` · ${wDiff > 0 ? '+' : wDiff < 0 ? '−' : ''}${fmt1(Math.abs(wDiff))} w tydzień` : ''}${S.days[wLast].bodyFat ? ` · tłuszcz ${fmt1(S.days[wLast].bodyFat)}%` : ''}</span>` : '<span class="w-big">—</span><span class="w-sub">przyjdzie z wagi</span>'}
        </button>`,
        };
        const B = {
          os: () => timelineHTML(today, d, shift, spentToday),
          dziennik: () => `${(() => {
        if (n.getHours() < (S.ui.journalFrom ?? 18) && !d.journal) return '';
        return `<section class="card journal-card"><div class="card-head"><h2>✍️ Jedno zdanie o dziś</h2>${d.journal ? '<span class="quiet small">zapisane ✓</span>' : ''}</div>
          <textarea id="today-journal" rows="2" maxlength="300" placeholder="Jak minął dzień?">${esc(d.journal || '')}</textarea>
          <button class="btn btn-small" data-todayjournal>Zapisz w dzienniku</button></section>`;
      })()}`,
          wydane: () => `<section class="card">
          <div class="card-head"><h2>Dziś wydane</h2><b class="num">${moneyNum(spentToday.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0))} zł</b></div>
          ${spentToday.length ? `<div class="tx-list">${spentToday.slice(0, 4).map(txRow).join('')}</div>${spentToday.length > 4 ? `<button class="link-row" data-go="money">Wszystkie (${spentToday.length}) ${ICON.chevR}</button>` : ''}` : '<p class="quiet small">Nic jeszcze. Płatności Apple Pay dopisze bot.</p>'}
        </section>`,
          subskrypcje: () => pay,
          zadania: () => `${tasksNow.length ? `<section class="card"><div class="card-head"><h2>Zadania</h2><span class="quiet small">${tasksNow.length}</span></div><div class="tasks">${tasksNow.slice(0, 4).map((t) => taskRow(t, { compact: true })).join('')}</div>${tasksNow.length > 4 ? `<button class="link-row" data-go="week">Więcej ${ICON.chevR}</button>` : ''}</section>` : ''}`,
        };
        const hide = new Set(S.ui.hidden || []);
        const wl = uiOrder(S.ui.widgets, Object.keys(W)).filter((k) => !hide.has(k));
        let sl = uiOrder(S.ui.sections, Object.keys(B)).filter((k) => !hide.has(k));
        if (!(S.ui.sections || []).includes('os')) sl = ['os', ...sl.filter((k) => k !== 'os')].filter((k) => !hide.has(k));
        return `${wl.length ? `<div class="widgets ${wl.length % 2 ? 'odd' : ''}">${wl.map((k) => W[k]()).join('')}</div>` : ''}
          <div class="today-sections">${sl.map((k) => B[k]()).join('')}</div>`;
      })()}
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-summary]').forEach((b) => b.addEventListener('click', () => { openSummary(b.dataset.summary); b.remove(); }));
    v.querySelectorAll('[data-water]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); addWater(+b.dataset.water); }));
    v.querySelectorAll('[data-habit]').forEach((b) => b.addEventListener('click', () => toggleHabit(todayISO(), b.dataset.habit)));
    bindTasks(v); bindWeekPlan(v);
    v.querySelector('[data-todayjournal]')?.addEventListener('click', async () => {
      const text = v.querySelector('#today-journal').value.trim().slice(0, 300);
      try { await mutateDay(todayISO(), (x) => { x.journal = text || null; x.journalAt = new Date().toISOString(); }); toast(text ? 'Zapisane w dzienniku ✓' : 'Wpis usunięty'); } catch (e) { handleDbError(e); }
    });
  },
});

/** Kolejność z ustawień wyglądu (meta/ui, zmieniane też przez bota) + nowe bloki na końcu. */
function uiOrder(pref, all) {
  const p = (Array.isArray(pref) ? pref : []).filter((k) => all.includes(k));
  return [...p, ...all.filter((k) => !p.includes(k))];
}
