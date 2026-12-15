// ===== Glow – Dziś: jeden ekran na cały dzień =====
import {
  S, esc, todayISO, addDays, daysInMonth, moneyNum, moneyShort, fmt, fmt1, pageHead, registerView, ICON, plural, WD_LONG, MONTH_GEN, WD_SHORT,
  bodyGoals, score, shiftOn, isOffDay, hrs, hFmt, rateZl, workShifts, toMin, catById, tripOn, toast, handleDbError,
} from './core.js';
import { ring, rings3, addWater, toggleHabit, phaseBadge, habitStreak, dayOf, streak, mutateDay } from './body.js';
import { taskRow, tasksForDay, openTasks, bindTasks, weekPlanHTML, bindWeekPlan, shiftStatus, mondayOf } from './week.js';
import { txRow, variableAverages, isFixedTx, upcomingList, prettyName } from './money.js';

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
  return { perDay, todaySpent, left: perDay - todaySpent, limit, monthLeft: limit - before - todaySpent, daysLeft };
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

    const ringRows = [
      ['r-pink', 'Forma', `${sc.total}`, '/100', sc.total / 100],
      ['r-green', 'Zadania', `${doneToday}`, `/${taskTotal || 0}`, taskTotal ? doneToday / taskTotal : 0],
    ];
    const trip = tripOn(today);
    const review = S.txCur.filter((x) => x.needsReview && !x.importId).length;

    return `<div class="page page-today">
      ${pageHead(greeting(), { sub: `${WD_LONG[n.getDay()][0].toUpperCase() + WD_LONG[n.getDay()].slice(1)}, ${n.getDate()} ${MONTH_GEN[n.getMonth()]} ${phaseBadge()}` })}

      <div class="today-top">
      <section class="card rings-card">
        <div class="rings-wrap">${rings3(ringRows.map(([cls, , , , p]) => [p, `var(--${cls.slice(2)})`, `var(--${cls.slice(2)}-track)`]), 132)}</div>
        <div class="rings-legend">
          ${ringRows.map(([cls, name, val, of]) => `<div class="rl ${cls}"><small>${name}</small><b>${val}<i>${of}</i></b></div>`).join('')}
          <button class="water-line" data-water="250" aria-label="Dodaj 250 ml wody"><span>💧 ${fmt1((d.waterMl || 0) / 1000)} / ${fmt1(g.water / 1000)} l</span><i style="--p:${Math.min(100, ((d.waterMl || 0) / g.water) * 100)}%"></i><b>+250</b></button>
        </div>
        ${st ? `<p class="rings-streak">🔥 ${st} ${plural(st, 'dzień', 'dni', 'dni')} z rzędu z wynikiem 60+</p>` : ''}
      </section>

      ${trip ? `<button class="trip-banner" data-go="money"><span class="trip-ic">✈️</span><div><b>Tryb wyjazdu: ${esc(trip.name || 'Wyjazd')}</b><small>do ${trip.to ? new Date(trip.to + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }) : 'odwołania'} · wydatki idą do kategorii Wyjazd</small></div></button>` : ''}
      ${review ? `<button class="review-banner" data-go="money"><span>❓</span><div><b>${review} ${plural(review, 'płatność', 'płatności', 'płatności')} do potwierdzenia</b><small>wyglądają jak duplikat wpisu z banku</small></div></button>` : ''}
      ${(() => {
        // wieczorem (od 18) albo gdy już jest wpis: jedno zdanie do dziennika
        if (n.getHours() < 18 && !d.journal) return '';
        return `<section class="card journal-card"><div class="card-head"><h2>✍️ Jedno zdanie o dziś</h2>${d.journal ? '<span class="quiet small">zapisane ✓</span>' : ''}</div>
          <textarea id="today-journal" rows="2" maxlength="300" placeholder="Jak minął dzień?">${esc(d.journal || '')}</textarea>
          <button class="btn btn-small" data-todayjournal>Zapisz w dzienniku</button></section>`;
      })()}
      ${tips.length ? `<section class="card insights"><div class="card-head"><h2>Na teraz</h2></div>${tips.map(([e, t, a]) => `<div class="insight"><span class="insight-e">${e}</span><p>${t}</p>${a || ''}</div>`).join('')}</section>` : ''}
      </div>

      <div class="widgets">
        <button class="widget w-green" data-go="money">
          <span class="w-label">Na dziś możesz wydać</span>
          ${b && b.monthLeft < 0 && b.perDay === 0 ? `<span class="w-big red">−${moneyShort(-b.monthLeft)}<small> zł</small></span>
            <span class="bar thin"><i style="width:100%;background:var(--red)"></i></span>
            <span class="w-sub">tyle ponad miesięczny limit codziennych wydatków${b.todaySpent ? ` · dziś ${moneyShort(b.todaySpent)} zł` : ''}</span>`
          : b ? `<span class="w-big ${b.left < 0 ? 'red' : ''}">${b.left < 0 ? '−' : ''}${moneyShort(Math.abs(b.left))}<small> zł</small></span>
            <span class="bar thin"><i style="width:${Math.min(100, (b.todaySpent / (b.perDay || 1)) * 100)}%"></i></span>
            <span class="w-sub">wydane dziś ${moneyShort(b.todaySpent)} z ${moneyShort(b.perDay)} zł</span>`
            : `<span class="w-big">—</span><span class="w-sub">${S.all ? 'Ustaw limity w Planie' : 'Liczę…'}</span>`}
        </button>
        <button class="widget w-indigo" data-go="week">
          <span class="w-label">Praca w DSC</span>
          ${shift ? `<span class="w-big">${shift.start.replace(':00', '')}–${shift.end.replace(':00', '')}</span><span class="w-sub">${shiftStatus(shift) || hFmt(shift.hours)} · ${moneyShort(Math.round(shift.hours * rateZl() * 100))} zł</span>`
            : `<span class="w-big">${isOffDay(today) ? 'Wolne' : 'Brak zmiany'}</span><span class="w-sub">${nextShift ? `następna: ${WD_SHORT[new Date(nextShift.date + 'T12:00:00').getDay()]} ${nextShift.start.replace(':00', '')}–${nextShift.end.replace(':00', '')}` : 'wklej grafik w Tygodniu'}</span>`}
        </button>
        <button class="widget w-purple" data-go="body">
          <span class="w-label">Sen</span>
          ${lastSleep ? `<span class="w-big">${fmt1(d.sleepH)}<small> h</small></span><span class="w-sub">${d.sleepStart ? `${d.sleepStart}–${d.sleepEnd}` : 'zapisane przez bota'}</span>` : '<span class="w-big">—</span><span class="w-sub">ładowarka zapisze sen rano</span>'}
        </button>
        <button class="widget w-orange" data-go="body">
          <span class="w-label">Treningi w tygodniu</span>
          <span class="w-big">${weekTrain}<small> / ${g.perWeek}</small></span>
          <span class="w-sub">${d.workouts?.length ? esc(d.workouts[0].title) + ' dziś' : d.steps ? `${fmt(d.steps)} kroków dziś` : `białko ${fmt(d.protein)}${g.protein ? `/${g.protein}` : ''} g`}</span>
        </button>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>Zadania na dziś</h2><button class="text-btn" data-newtask="${today}">Dodaj</button></div>
          ${dueToday.length ? `<div class="tasks">${dueToday.map((t) => taskRow(t, { compact: true })).join('')}</div>` : `<p class="quiet">${doneToday ? `Zrobione ${doneToday} ${plural(doneToday, 'zadanie', 'zadania', 'zadań')}. Na dziś nic więcej.` : 'Nic na dziś. Dopisz zadanie albo napisz botowi.'}</p>`}
          ${openTasks().filter((t) => !t.due).length ? `<button class="link-row" data-go="week">Bez terminu: ${openTasks().filter((t) => !t.due).length} ${ICON.chevR}</button>` : ''}
        </section>

        ${habits.length ? `<section class="card">
          <div class="card-head"><h2>Nawyki</h2><span class="quiet">${habits.filter((h) => d.habits?.[h.id]).length} / ${habits.length}</span></div>
          <div class="habits">${habits.map((h) => { const on = !!d.habits?.[h.id]; const s = habitStreak(h.id, today); return `<button class="habit ${on ? 'on' : ''}" data-habit="${esc(h.id)}"><span class="habit-check">${on ? ICON.check : ''}</span><span class="habit-name">${esc(h.emoji || '')} ${esc(h.name)}</span>${s ? `<span class="habit-st">🔥 ${s}</span>` : ''}</button>`; }).join('')}</div>
        </section>` : weekPlanHTML(true) || ''}
      </div>

      <div class="grid-2">
        ${habits.length ? weekPlanHTML(true) : ''}
        ${(() => {
          const due = upcoming.filter((x) => !x.paid), paid = upcoming.filter((x) => x.paid);
          if (!upcoming.length) return '';
          const left = due.reduce((a, x) => a + x.amount, 0), paidSum = paid.reduce((a, x) => a + (x.paidTx?.amount || x.amount), 0);
          const next = due.find((x) => x.day && x.day >= n.getDate()) || due[0];
          const when = (x) => (x.day ? (x.day < n.getDate() ? 'zwykle już po terminie' : x.day === n.getDate() ? 'zwykle dziś' : `ok. ${x.day}.`) : 'termin nieznany');
          return `<section class="card pay-card"><details>
            <summary>
              <span class="pay-main"><b>Stałe płatności</b><small>${due.length ? `${due.length} do zapłaty${next ? ` · najbliższa ${esc(next.r.name)} ${when(next)}` : ''}` : 'wszystko zapłacone ✓'}${paid.length ? ` · zapłacone ${moneyNum(paidSum)} zł` : ''}</small></span>
              <span class="pay-sum"><b>${moneyNum(left)}</b><small>do zapłaty</small></span>
              <span class="pay-chev">${ICON.chevR}</span>
            </summary>
            <div class="list">${[...due, ...paid].map((x) => `<div class="row ${x.paid ? 'is-paid' : ''}"><div class="row-main"><b>${x.r.emoji || '📌'} ${esc(x.r.name)}</b><small>${x.paid ? `zapłacone ${+x.paidTx.date.slice(8, 10)}.${x.paidTx.date.slice(5, 7)}` : when(x)}</small></div><div class="row-end"><b>${moneyNum(x.paid ? x.paidTx.amount : x.amount)}</b>${x.paid ? '<small class="is-in">✓</small>' : ''}</div></div>`).join('')}</div>
            <button class="link-row" data-go="money">Zarządzaj stałymi opłatami ${ICON.chevR}</button>
          </details></section>`;
        })()}
      </div>

      <section class="card">
        <div class="card-head"><h2>Dzisiejsze wydatki</h2><button class="text-btn" data-quick="expense">Dodaj</button></div>
        ${spentToday.length ? `<div class="tx-list">${spentToday.slice(0, 6).map(txRow).join('')}</div>` : '<p class="quiet">Dziś jeszcze nic. Płatności Apple Pay dopisze bot, resztę dodasz przyciskiem +.</p>'}
      </section>
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-water]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); addWater(+b.dataset.water); }));
    v.querySelectorAll('[data-habit]').forEach((b) => b.addEventListener('click', () => toggleHabit(todayISO(), b.dataset.habit)));
    bindTasks(v); bindWeekPlan(v);
    v.querySelector('[data-todayjournal]')?.addEventListener('click', async () => {
      const text = v.querySelector('#today-journal').value.trim().slice(0, 300);
      try { await mutateDay(todayISO(), (x) => { x.journal = text || null; x.journalAt = new Date().toISOString(); }); toast(text ? 'Zapisane w dzienniku ✓' : 'Wpis usunięty'); } catch (e) { handleDbError(e); }
    });
  },
});
