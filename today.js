// ===== Glow – Summary: najważniejsze liczby dnia, każda karta otwiera szczegóły =====
import {
  S, esc, todayISO, addDays, dowOf, WDAYS, WD, MONTHS, fmtDay, n1, fmt1, registerView, onAction, initials, bodyGoals, shiftOn, isOffDay, workShifts,
  tripOn, dayDiff, cost,
} from './core.js';
import { openTasks, tasksForDay, shiftStatus, shiftShort, mondayOf } from './week.js';
import { statementDue, cashNow, investNow } from './money.js';
import { envRing, budgetToday, wishesReady, yearData } from './budget-ui.js';
import { payRow, reviewCount, inRange } from './money-ui.js';
import { openSummary, pendingSummary } from './insights.js';
import { weightInfo, gymDays, lastSleep } from './body.js';
import { COL, tile, mr, zr, zl, signedZl, tone, to, act, big, hmBig, row, list, card, bar, hcard, head, spark, svg as icon, CHEV as CHEVs } from './ui.js';

const sum = (l) => l.reduce((s, t) => s + cost(t), 0);
const todayTx = () => S.txCur.filter((t) => t.date === todayISO() && t.type === 'expense').sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
export const worthPoints = () => (S.networth || []).filter((h) => h.total).map((h) => ({ date: h.date, v: h.total }));

registerView('today', {
  render() {
    const today = todayISO(), n = new Date(), hide = new Set(S.ui.hidden || []), d = S.days[today] || {};
    const b = budgetToday(), spent = todayTx(), shift = shiftOn(today), next = workShifts().find((s) => s.date > today);
    const due = tasksForDay(today), late = openTasks().filter((t) => t.due && t.due < today).length;
    const sl = lastSleep(), w = weightInfo(), g = gymDays(), goal = bodyGoals().perWeek;
    const trip = tripOn(today), soon = !trip && S.trips.find((x) => x.from > today && dayDiff(today, x.from) <= 7 && !x.cancelled), rv = reviewCount(), ps = pendingSummary(), st = statementDue();
    const W = worthPoints(), wl = W[W.length - 1], wk = wl && [...W].reverse().find((x) => x.date <= addDays(wl.date, -7)), wd = wk ? wl.v - wk.v : null, worth = wl ? wl.v : S.assets.length ? cashNow() + investNow() : 0;
    const journal = n.getHours() >= (S.ui.journalFrom ?? 18) || d.journal;
    const C = {
budzet: () => card(`<button class="hc"${to('budget')}><span class="hc-h" style="--t:var(--t-money)">${icon('card')}<span>${MONTHS[n.getMonth()]} Limits</span>${CHEVs}</span>
        ${b ? `<span class="hc-num">${big(mr(b.left), 'zł left', 'x34')}</span><small class="hc-s">of ${mr(b.limit)} zł, until ${b.dim} ${MONTHS[n.getMonth()]}</small>` : `<span class="hc-num">${big('—', '', 'x34')}</span><small class="hc-s">${S.all ? 'Set your limits to see what is left' : 'Loading…'}</small>`}</button>
        ${b ? `<div class="envs">${b.env.slice(0, 4).map((e) => `<button${to('category', { id: e.id })}>${envRing(e, b, 50, 6)}<b class="${e.over ? 'is-warn' : ''}">${e.over ? '−' : ''}${mr(e.over || e.left)} zł</b><small>${esc(e.name)}</small></button>`).join('')}</div>` : ''}
        ${spent.slice(0, 2).map((t) => payRow(t, 'none')).join('')}`, 'list w2'),
      praca: () => hcard({ t: 'Work', ic: 'work', tc: 'work', chev: false, attrs: to('work'), val: big(shift ? shiftShort(shift) : 'Off'), sub: shift ? shiftStatus(shift) : next ? `Next: ${next.date === addDays(today, 1) ? 'tomorrow' : WD[dowOf(next.date)]} ${shiftShort(next)}` : isOffDay(today) ? 'Day off' : 'No schedule yet' }),
      zadania: () => hcard({ t: 'Tasks', ic: 'check', tc: 'task', chev: false, attrs: to('tasks'), val: big(due.length), sub: late ? `${late} overdue` : due.length ? 'For today' : 'All done for today' }),
      sen: () => hcard({ t: 'Sleep', ic: 'moon', tc: 'sleep', chev: false, attrs: to('sleep'), val: sl ? hmBig(sl.h) : big('—'), sub: sl ? (sl.today ? (sl.start ? `${sl.start} – ${sl.end}` : 'Last night') : `Last: ${fmtDay(sl.date)}`) : 'No data yet' }),
      waga: () => hcard({ t: 'Weight', ic: 'scale', tc: 'weight', chev: false, attrs: to('weight'), val: w ? big(fmt1(w.kg), 'kg') : big('—'), sub: w ? (w.week != null ? `${w.week > 0 ? '+' : w.week < 0 ? '−' : ''}${fmt1(Math.abs(w.week))} kg this week` : fmtDay(w.date)) : 'No data yet' }),
      silownia: () => `<button class="card hc hc-row w2"${to('gym')}><span><span class="hc-h" style="--t:var(--t-gym)">${icon('gym')}<span>Gym</span></span>${big(g.done, `of ${goal}`)}</span><span class="wkdots">${g.days.map((x) => `<span class="${x.on ? 'on' : ''} ${x.today ? 'now' : ''}"><i></i>${x.l}</span>`).join('')}</span></button>`,
      rok: () => { const y = yearData(new Date().getFullYear()); return `<button class="card hc w2"${to('year', { y: y.y })}><span class="hc-h" style="--t:var(--t-money)">${icon('target')}<span>${y.y}</span>${CHEVs}</span><span class="hc-num">${big(mr(y.saved), `zł of ${mr(y.target)}`)}</span>${bar(y.target ? y.saved / y.target : 0, COL.green)}</button>`; },
      majatek: () => (worth ? `<button class="card hc hc-row w2"${to('networth')}><span><span class="hc-h" style="--t:var(--t-worth)">${icon('trend')}<span>Net Worth</span></span>${big(mr(worth), 'zł')}<small class="${wd == null ? '' : tone(wd)}">${wd == null ? (wl ? `Valued ${fmtDay(wl.date)}` : 'Cash and investments') : `${signedZl(wd, true)} this week`}</small></span>${spark(inRange(W, 30).map((x) => x.v), COL.blue, 132, 56)}</button>` : ''),
    };
    // kolejność kart może zmienić bot (meta/ui → cards)
    const all = Object.keys(C), first = (S.ui.cards || []).filter((k) => all.includes(k)), order = [...first, ...all.filter((k) => !first.includes(k))].filter((k) => !hide.has(k) && (k !== 'rok' || (S.all && today >= '2027-01-01')));
    return `${head('Summary', { over: `${WDAYS[n.getDay()]}, ${n.getDate()} ${MONTHS[n.getMonth()]}`, right: `<button class="avatar"${act('tab', { tab: 'more' })} aria-label="Settings"><span>${initials()}</span></button>` })}
      ${list([
        ps && row({ t: `Your ${ps.label} Recap`, lead: tile('spark', COL.indigo), attrs: act('recap', { ym: ps.ym }), chev: true }),
        trip && row({ t: esc(trip.name || 'Wyjazd'), sub: 'Payments go to Wyjazd', lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        soon && row({ t: esc(soon.name || 'Wyjazd'), sub: `${fmtDay(soon.from)}${soon.to ? ` – ${fmtDay(soon.to)}` : ''}`, lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        ...wishesReady().slice(0, 2).map((w) => row({ t: `Still want it? ${esc(w.name)}`, sub: `${zr(w.price)}, waited 7 days`, lead: tile('clock', '#F08C00'), attrs: to('wishes') })),
        rv && row({ t: `${n1(rv, 'payment')} to review`, lead: tile('alert', COL.orange), attrs: to('review') }),
        st && !st.never && n.getDate() <= 10 && row({ t: `Add the ${MONTHS[st.month]} statement`, lead: tile('down', COL.green), attrs: to('statements') }),
      ])}
      <div class="grid2">${order.map((k) => C[k]()).join('')}</div>
      ${journal && !hide.has('dziennik') ? list([row({ t: 'Journal', sub: d.journal ? esc(d.journal) : 'How was your day?', lead: tile('book', COL.orange), attrs: act('journal', { d: today }), chev: true, cls: 'clip' })]) : ''}`;
  },
});
onAction('recap', ({ ym }) => openSummary(ym));
