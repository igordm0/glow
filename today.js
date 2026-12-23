// ===== Glow – Summary: najważniejsze liczby dnia, każda karta otwiera szczegóły =====
import {
  S, esc, todayISO, addDays, daysInMonth, dowOf, WDAYS, WD, MONTHS, fmtDay, n1, fmt1, registerView, registerPage, onAction, initials, bodyGoals, shiftOn, isOffDay, workShifts,
  rootId, isTripCat, tripOn, DEMO, userDoc, dayDiff,
} from './core.js';
import { setDoc } from './fs.js';
import { openTasks, tasksForDay, shiftStatus, shiftShort, mondayOf } from './week.js';
import { variableAverages, isFixedTx, statementDue, cashNow, investNow } from './money.js';
import { payRow, reviewCount, inRange } from './money-ui.js';
import { openSummary, pendingSummary } from './insights.js';
import { weightInfo, gymDays, lastSleep } from './body.js';
import { COL, tile, mr, zr, zl, signedZl, tone, to, act, big, hmBig, row, list, card, sec, note, bar, hcard, head, chart, spark, svg as icon, CHEV as CHEVs } from './ui.js';

const sum = (l) => l.reduce((s, t) => s + t.amount, 0);

/** Codzienny wydatek: kategoria z limitem (też podkategoria), bez stałych opłat i wyjazdów. */
const isDaily = (t, ids) => t.type === 'expense' && ids.has(rootId(t.categoryId)) && !isFixedTx(t) && !isTripCat(t.categoryId);
/** Budżet na dziś: (limit codziennych wydatków − wydane przed dziś) / dni do końca miesiąca. */
export function budgetToday() {
  if (!S.all || !S.ready.cats) return null;
  const v = variableAverages();
  if (!v.rows.length) return null;
  const n = new Date(), today = todayISO();
  const dim = daysInMonth(n.getFullYear(), n.getMonth()), daysLeft = dim - n.getDate() + 1;
  const ids = new Set(v.rows.map((r) => r.id));
  const limit = v.rows.reduce((s, r) => s + (Math.min(S.plan.targets?.[r.id] ?? r.avg, r.avg) || r.avg), 0);
  const varTx = S.txCur.filter((t) => isDaily(t, ids)); // razem z podkategoriami, tak samo jak widżet na serwerze
  const before = sum(varTx.filter((t) => t.date < today)), todaySpent = sum(varTx.filter((t) => t.date === today));
  const perDay = Math.max(0, Math.round((limit - before) / daysLeft));
  syncWidgetPlan(Math.round(limit), [...ids]);
  return { perDay, todaySpent, left: perDay - todaySpent, limit, monthLeft: limit - before - todaySpent, daysLeft, ids, spent: before + todaySpent, empty: perDay === 0 && limit - before - todaySpent < 0 };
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

const todayTx = () => S.txCur.filter((t) => t.date === todayISO() && t.type === 'expense').sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
export const worthPoints = () => (S.networth || []).filter((h) => h.total).map((h) => ({ date: h.date, v: h.total }));

registerView('today', {
  render() {
    const today = todayISO(), n = new Date(), hide = new Set(S.ui.hidden || []), d = S.days[today] || {};
    const b = budgetToday(), spent = todayTx(), shift = shiftOn(today), next = workShifts().find((s) => s.date > today);
    const due = tasksForDay(today), late = openTasks().filter((t) => t.due && t.due < today).length;
    const sl = lastSleep(), w = weightInfo(), g = gymDays(), goal = bodyGoals().perWeek, over = b && (b.left < 0 || b.empty);
    const trip = tripOn(today), soon = !trip && S.trips.find((x) => x.from > today && dayDiff(today, x.from) <= 7 && !x.cancelled), rv = reviewCount(), ps = pendingSummary(), st = statementDue();
    const W = worthPoints(), wl = W[W.length - 1], wk = wl && [...W].reverse().find((x) => x.date <= addDays(wl.date, -7)), wd = wk ? wl.v - wk.v : null, worth = wl ? wl.v : S.assets.length ? cashNow() + investNow() : 0;
    const journal = n.getHours() >= (S.ui.journalFrom ?? 18) || d.journal;
    const C = {
      budzet: () => card(`<button class="hc"${to('budget')}><span class="hc-h" style="--t:var(--t-money)">${icon('card')}<span>Today’s Budget</span>${CHEVs}</span>
        ${b ? `<span class="hc-num">${big(zl(Math.abs(b.empty ? b.monthLeft : b.left)).replace(' zł', '').replace(',00', ''), b.empty ? 'zł over this month' : over ? 'zł over' : 'zł left', `x34 ${over ? 'is-warn' : ''}`)}</span>${bar(b.perDay ? b.todaySpent / b.perDay : over ? 1 : 0, over ? COL.red : COL.green)}` : `<span class="hc-num">${big('—', '', 'x34')}</span><small class="sub">${S.all ? 'Set limits in Money, Plan & Limits' : 'Loading…'}</small>`}</button>
        ${spent.slice(0, 2).map((t) => payRow(t, 'none')).join('')}`, 'list w2'),
      praca: () => hcard({ t: 'Work', ic: 'work', tc: 'work', chev: false, attrs: to('work'), val: big(shift ? shiftShort(shift) : 'Off'), sub: shift ? shiftStatus(shift) : next ? `Next: ${next.date === addDays(today, 1) ? 'tomorrow' : WD[dowOf(next.date)]} ${shiftShort(next)}` : isOffDay(today) ? 'Day off' : 'No schedule yet' }),
      zadania: () => hcard({ t: 'Tasks', ic: 'check', tc: 'task', chev: false, attrs: to('tasks'), val: big(due.length), sub: late ? `${late} overdue` : due.length ? 'For today' : 'All done for today' }),
      sen: () => hcard({ t: 'Sleep', ic: 'moon', tc: 'sleep', chev: false, attrs: to('sleep'), val: sl ? hmBig(sl.h) : big('—'), sub: sl ? (sl.today ? (sl.start ? `${sl.start} – ${sl.end}` : 'Last night') : `Last: ${fmtDay(sl.date)}`) : 'No data yet' }),
      waga: () => hcard({ t: 'Weight', ic: 'scale', tc: 'weight', chev: false, attrs: to('weight'), val: w ? big(fmt1(w.kg), 'kg') : big('—'), sub: w ? (w.week != null ? `${w.week > 0 ? '+' : w.week < 0 ? '−' : ''}${fmt1(Math.abs(w.week))} kg this week` : fmtDay(w.date)) : 'No data yet' }),
      silownia: () => `<button class="card hc hc-row w2"${to('gym')}><span><span class="hc-h" style="--t:var(--t-gym)">${icon('gym')}<span>Gym</span></span>${big(g.done, `of ${goal}`)}</span><span class="wkdots">${g.days.map((x) => `<span class="${x.on ? 'on' : ''} ${x.today ? 'now' : ''}"><i></i>${x.l}</span>`).join('')}</span></button>`,
      majatek: () => (worth ? `<button class="card hc hc-row w2"${to('networth')}><span><span class="hc-h" style="--t:var(--t-worth)">${icon('trend')}<span>Net Worth</span></span>${big(mr(worth), 'zł')}<small class="${wd == null ? '' : tone(wd)}">${wd == null ? (wl ? `Valued ${fmtDay(wl.date)}` : 'Cash and investments') : `${signedZl(wd, true)} this week`}</small></span>${spark(inRange(W, 30).map((x) => x.v), COL.blue, 132, 56)}</button>` : ''),
    };
    // kolejność kart może zmienić bot (meta/ui → cards)
    const all = Object.keys(C), first = (S.ui.cards || []).filter((k) => all.includes(k)), order = [...first, ...all.filter((k) => !first.includes(k))].filter((k) => !hide.has(k));
    return `${head('Summary', { over: `${WDAYS[n.getDay()]}, ${n.getDate()} ${MONTHS[n.getMonth()]}`, right: `<button class="avatar"${act('tab', { tab: 'more' })} aria-label="Settings"><span>${initials()}</span></button>` })}
      ${list([
        ps && row({ t: `Your ${ps.label} Recap`, lead: tile('spark', COL.indigo), attrs: act('recap', { ym: ps.ym }), chev: true }),
        trip && row({ t: esc(trip.name || 'Wyjazd'), sub: 'Payments go to Wyjazd', lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        soon && row({ t: esc(soon.name || 'Wyjazd'), sub: `${fmtDay(soon.from)}${soon.to ? ` – ${fmtDay(soon.to)}` : ''}`, lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        rv && row({ t: `${n1(rv, 'payment')} to review`, lead: tile('alert', COL.orange), attrs: to('review') }),
        st && !st.never && n.getDate() <= 10 && row({ t: `Add the ${MONTHS[st.month]} statement`, lead: tile('down', COL.green), attrs: to('statements') }),
      ])}
      <div class="grid2">${order.map((k) => C[k]()).join('')}</div>
      ${journal && !hide.has('dziennik') ? list([row({ t: 'Journal', sub: d.journal ? esc(d.journal) : 'How was your day?', lead: tile('book', COL.orange), attrs: act('journal', { d: today }), chev: true, cls: 'clip' })]) : ''}`;
  },
});
onAction('recap', ({ ym }) => openSummary(ym));

// ---------- Budżet dnia ----------
registerPage('budget', {
  title: 'Budget',
  render() {
    const b = budgetToday(); if (!b) return `<p class="ch-empty">${S.all ? 'Set limits in Plan first' : 'Loading…'}</p>`;
    const today = todayISO(), n = new Date();
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)), by = new Map(days.map((d) => [d, 0]));
    (S.all || []).forEach((t) => { if (by.has(t.date) && isDaily(t, b.ids)) by.set(t.date, by.get(t.date) + t.amount); });
    const pts = days.map((d) => ({ v: by.get(d), l: String(+d.slice(8)), full: d === today ? 'Today' : `${WDAYS[dowOf(d)]}, ${fmtDay(d)}`, on: d === today }));
    const spent = todayTx(), tomorrow = b.daysLeft > 1 ? Math.max(0, Math.round(b.monthLeft / (b.daysLeft - 1))) : null, avg = Math.round(sum(days.map((d) => ({ amount: by.get(d) }))) / 14);
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${b.empty ? 'Over this month’s limit' : b.left < 0 ? 'Over today’s budget' : 'Left for today'}</span>${big(zl(Math.abs(b.empty ? b.monthLeft : b.left)).replace(' zł', ''), 'zł', `x44 ${b.empty || b.left < 0 ? 'is-warn' : ''}`)}</div>${bar(b.perDay ? b.todaySpent / b.perDay : 1, b.empty || b.left < 0 ? COL.red : COL.green)}<p class="sub">${b.empty ? `${zl(b.todaySpent)} spent today. Only what you really need until the end of the month.` : `${zl(b.todaySpent)} spent of ${zl(b.perDay)}`}</p></div>`)}
      ${card(`<div class="pad">${chart({ pts, color: COL.green, h: 140, goal: b.perDay || null, head: { l: 'Everyday spending, last 14 days', big: big(mr(avg), 'zł a day') }, big: (v) => big(mr(v), 'zł') })}</div>`)}
      ${note(`${b.perDay ? 'The dashed line is today’s budget. ' : ''}Fixed bills and trips don’t count here.`)}
      ${sec(MONTHS[n.getMonth()])}${list([row({ t: 'Limit', v: zr(b.limit), attrs: to('limits') }), row({ t: 'Spent', v: zr(b.spent) }), row({ t: b.monthLeft < 0 ? 'Over the limit' : 'Left', v: zr(Math.abs(b.monthLeft)), vcls: b.monthLeft < 0 ? 'is-warn' : '' }), row({ t: 'Days left', v: `${b.daysLeft}` }), tomorrow != null && row({ t: 'Budget for tomorrow', v: zl(tomorrow) })])}
      ${sec('Paid Today', spent.length ? `<span class="sec-v">${zl(sum(spent))}</span>` : '')}${spent.length ? list(spent.map((t) => payRow(t))) : card('<p class="ch-empty">Nothing yet</p>')}`;
  },
});
