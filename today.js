// ===== Glow – Summary: najważniejsze liczby dnia, każda karta otwiera szczegóły =====
import {
  S, esc, todayISO, addDays, dowOf, WDAYS, WD, MONTHS, fmtDay, n1, fmt1, registerView, onAction, initials, bodyGoals, shiftOn, isOffDay, workShifts,
  tripOn, dayDiff, cost, longDay, dayMonth, renderNow, startDate, catById,
} from './core.js';
import { openTasks, tasksForDay, shiftStatus, shiftShort } from './week.js';
import * as M from './money.js';
import { envRing, fixRing, budgetToday, wishesReady, yearData } from './budget-ui.js';
import { cashAlert, limitsDue, owedMatch, owedOpen, priceChanges, staleBanks } from './cash-ui.js';
import { dayClosed, dayStreak, closeDate, habits, habitRow } from './daily.js';
import { newsUnseen, NEWS } from './search.js';
import { studyAlert } from './study-ui.js';
import { dateAlert } from './dates-ui.js';
import { skinAlert, skinRow } from './skin-ui.js';
import { focusNow, readyList, reviewDue } from './life-ui.js';
import { asideNow, oddNow, paidLately } from './flow-ui.js';
import { clock, training } from './train-ui.js';
import { reviewCount, inRange, worthNow } from './money-ui.js';
import { openSummary, pendingSummary, pendingYear } from './insights.js';
import { weightInfo, gymDays, lastSleep } from './body.js';
import { COL, tile, mr, zr, zl, signedZl, tone, to, act, big, hmBig, row, list, card, sec, bar, hcard, head, spark, svg as icon, CHEV as CHEVs } from './ui.js';

const sum = (l) => l.reduce((s, t) => s + cost(t), 0);
export const worthPoints = () => (S.networth || []).filter((h) => h.total).map((h) => ({ date: h.date, v: h.total }));

/** Najwyżej cztery sprawy naraz, najważniejsze pierwsze; reszta po stuknięciu. */
let allAlerts = false;
const alerts = (l) => { const r = l.filter(Boolean), n = r.length; return !n ? '' : sec('Reminders') + list(allAlerts || n <= 4 ? r : [...r.slice(0, 3), `<button class="row is-link"${act('moreAlerts')}><span class="row-in"><span class="row-t">Show ${n - 3} More</span></span></button>`]); };
onAction('moreAlerts', () => { allAlerts = true; renderNow(); });
registerView('today', {
  render() {
    const today = todayISO(), n = new Date(), hide = new Set(S.ui.hidden || []), d = S.days[today] || {};
    const b = budgetToday(), shift = shiftOn(today), next = workShifts().find((s) => s.date > today);
    const due = tasksForDay(today), late = openTasks().filter((t) => t.due && t.due < today).length;
    const sl = lastSleep(), w = weightInfo(), g = gymDays(), goal = bodyGoals().perWeek;
    const trip = tripOn(today), soon = !trip && S.trips.find((x) => x.from > today && dayDiff(today, x.from) <= 7 && !x.cancelled), rv = reviewCount(), ps = pendingSummary(), py = pendingYear(), ca = cashAlert(), lm = limitsDue(), sb = staleBanks(), hb = habits(), paidBack = owedOpen().find(owedMatch), pc = priceChanges(), st = studyAlert(), dt = dateAlert(), tr0 = training(), fo = focusNow(), rl = readyList(), rlN = rl ? rl.filter((x) => !x[0]).length : 0, pay = paidLately(), asd = pay ? asideNow() : null, odd = oddNow(), sk = skinRow(), ska = skinAlert(), skOn = sk.includes('is-on');
    const W = worthPoints(), wl = W[W.length - 1], wk = wl && [...W].reverse().find((x) => x.date <= addDays(wl.date, -7)), wd = wk ? worthNow() - wk.v : null, worth = S.assets.length ? worthNow() : 0;
    const f = S.all ? M.fixedNow() : { n: 0 }, cash = S.all && S.assets.some((a) => a.kind === 'account' && a.value != null) ? M.liveAccounts(false) : null;
    const free = cash ? M.freeCash(cash.total - f.due) : null;
    const mainL = (b?.env || []).filter((e) => e.name !== 'Inne'), lims = f.n ? [...mainL, ...(b?.env || []).filter((e) => e.name === 'Inne')].slice(0, 3) : (b?.env || []).slice(0, 4); // „Inne” jest na ekranie Money
    const evening = n.getHours() >= (S.ui.journalFrom ?? 18) || n.getHours() < 4, cd = closeDate(), closed = dayClosed(cd);
    const C = {
budzet: () => card(`<button class="hc"${to('budget')}><span class="hc-h" style="--t:var(--t-money)">${icon('card')}<span>Limits</span>${CHEVs}</span>
        ${b ? `<span class="hc-num">${big(mr(b.left), 'zł left', 'x34')}</span><small class="hc-s">of ${mr(b.limit)} zł, until ${dayMonth(b.dim, n.getMonth())}</small>` : `<span class="hc-num">${big('—', '', 'x34')}</span><small class="hc-s">${S.all ? 'Set your limits to see what is left' : 'Loading…'}</small>`}</button>
        ${b || f.n ? `<div class="envs">${lims.map((e) => `<button${to('category', { id: e.id })}>${envRing(e, b, 50, 6)}<b class="${e.over ? 'is-warn' : ''}">${e.over ? '−' : ''}${mr(e.over || e.left)} zł</b><small>${esc(e.name)}</small></button>`).join('')}${f.n ? `<button${to('subscriptions')}>${fixRing(f, 50, 6)}<b>${f.due ? `${mr(f.due)} zł` : 'Paid'}</b><small>Stałe opłaty</small></button>` : ''}</div>` : ''}
        ${f.n ? `<button class="two almost"${to('subscriptions')}><span>${f.due ? 'Almost spent' : 'Fixed payments'}<b>${f.due ? `${mr(f.due)} zł` : 'All paid'}</b></span>${cash ? `<span>${free.t}<b class="${free.v < 0 ? 'is-warn' : ''}">${mr(free.v)} zł</b></span>` : ''}</button>` : ''}`, 'list w2'),
      praca: () => hcard({ t: 'Work', ic: 'work', tc: 'work', chev: false, attrs: to('work'), val: big(shift ? shiftShort(shift) : 'Off'), sub: shift ? shiftStatus(shift) : next ? `Next: ${next.date === addDays(today, 1) ? 'tomorrow' : WD[dowOf(next.date)]} ${shiftShort(next)}` : isOffDay(today) ? 'Day off' : 'No schedule yet' }),
      zadania: () => hcard({ t: 'Tasks', ic: 'check', tc: 'task', chev: false, attrs: to('tasks'), val: big(due.length), sub: late ? `${late} overdue` : due.length ? 'For today' : 'All done for today' }),
      sen: () => hcard({ t: 'Sleep', ic: 'moon', tc: 'sleep', chev: false, attrs: to('sleep'), val: sl ? hmBig(sl.h) : big('—'), sub: sl ? (sl.today ? (sl.start ? `${sl.start} – ${sl.end}` : 'Last night') : `Last: ${fmtDay(sl.date)}`) : 'No data yet' }),
      waga: () => hcard({ t: 'Weight', ic: 'scale', tc: 'weight', chev: false, attrs: to('weight'), val: w ? big(fmt1(w.kg), 'kg') : big('—'), sub: w ? (w.week != null ? `${w.week > 0 ? '+' : w.week < 0 ? '−' : ''}${fmt1(Math.abs(w.week))} kg this week` : fmtDay(w.date)) : 'No data yet' }),
      silownia: () => `<button class="card hc hc-row w2"${to('gym')}><span><span class="hc-h" style="--t:var(--t-gym)">${icon('gym')}<span>Gym</span></span>${big(g.done, `of ${goal}`)}</span><span class="wkdots">${g.days.map((x) => `<span class="${x.on ? 'on' : ''} ${x.today ? 'now' : ''}"><i></i>${x.l}</span>`).join('')}</span></button>`,
      rok: () => { const y = yearData(new Date().getFullYear()); return `<button class="card hc w2"${to('year', { y: y.y })}><span class="hc-h" style="--t:var(--t-money)">${icon('target')}<span>${y.y}</span>${CHEVs}</span><span class="hc-num">${big(mr(y.saved), `zł of ${mr(y.target)}`)}</span>${bar(y.target ? y.saved / y.target : 0, COL.green)}</button>`; },
      majatek: () => (worth ? `<button class="card hc hc-row w2"${to('networth')}><span><span class="hc-h" style="--t:var(--t-worth)">${icon('trend')}<span>Net Worth</span></span>${big(mr(worth), 'zł')}<small class="${wd == null ? '' : tone(wd)}">${wd == null ? 'Cash and investments' : `${signedZl(wd, true)} this week`}</small></span>${spark(inRange(W, 30).map((x) => x.v), COL.blue, 132, 56)}</button>` : ''),
    };
    // kolejność kart może zmienić bot (meta/ui → cards)
    const all = Object.keys(C), first = (S.ui.cards || []).filter((k) => all.includes(k)), order = [...first, ...all.filter((k) => !first.includes(k))].filter((k) => !hide.has(k) && (k !== 'rok' || (S.all && today >= '2027-01-01')));
    return `${head('Summary', { over: `${WDAYS[n.getDay()]}, ${longDay(today)}`, right: `<span class="lh-r"><button class="icon-btn"${act('find')} aria-label="Search">${icon('search', 22, 2.2)}</button><button class="avatar"${act('tab', { tab: 'more' })} aria-label="Settings"><span>${initials()}</span></button></span>` })}
      <div class="grid2">${order.map((k) => C[k]()).join('')}</div>
      ${(hb.length || sk) && !hide.has('nawyki') ? sec('Habits', `<span class="sec-v">${hb.filter((h) => d.habits?.[h.id]).length + (skOn ? 1 : 0)} of ${hb.length + (sk ? 1 : 0)}</span>`) + list([sk, ...hb.map((h) => habitRow(h))]) : ''}
      ${alerts([
        tr0 && row({ t: `Workout: ${esc(tr0.title)}`, sub: 'In progress', v: 'Continue', lead: tile('gym', COL.pink), attrs: to('train') }),
        fo && row({ t: `Focus: ${esc(fo.what)}`, sub: `${clock(fo.left)} left`, lead: tile('clock', COL.purple), attrs: to('focus') }),
        evening && !hide.has('dziennik') && row({ t: closed ? 'Day Closed' : 'Close the Day', sub: closed ? (dayStreak() > 1 ? `${dayStreak()} days in a row` : 'See you tomorrow') : 'Mood, journal and a look at tomorrow', lead: tile(closed ? 'tick' : 'moon', closed ? COL.green : COL.indigo), attrs: to('close') }),
        st && row({ ...st, lead: tile('cap', COL.purple), attrs: to('study') }),
        dt && row({ t: esc(dt.name), sub: `${dt.kind === 'birthday' ? (dt.age ? `Turns ${dt.age}, ` : 'Birthday, ') : ''}${dt.days === 0 ? 'today' : dt.days === 1 ? 'tomorrow' : `in ${dt.days} days`}`, lead: tile('gift', '#AF52DE'), attrs: to('date', { id: dt.id }) }),
        ska && row({ t: ska.t, sub: ska.sub, lead: tile('drop', '#32ADE6'), attrs: to(ska.page, ska.args) }),
        asd?.v > 0 && row({ t: 'Your pay is in', sub: `You can put aside ${zr(asd.v)}`, lead: tile('in', COL.green), attrs: to('aside') }),
        rlN && row({ t: `Ready for ${startDate().slice(0, 4)}?`, sub: `${rl.length - rlN} of ${rl.length} done`, lead: tile('flag', COL.blue), attrs: to('ready') }),
        ca && row({ t: `Cash below zero: ${MONTHS[+ca.first.m.slice(5) - 1].toLowerCase()}`, sub: `Down to ${zr(ca.usual.v)}. See what helps`, lead: tile('trend', COL.red), attrs: to('forecast') }),
        py && row({ t: `Your ${py} Recap`, sub: 'The whole year in a few cards', lead: tile('spark', COL.indigo), attrs: act('recap', { ym: py }), chev: true }),
        ps && row({ t: `Recap: ${ps.label}`, lead: tile('spark', COL.indigo), attrs: act('recap', { ym: ps.ym }), chev: true }),
        reviewDue() && row({ t: 'Week Review', sub: 'Five minutes: money, body, next week', lead: tile('cal', COL.indigo), attrs: to('review') }),
        !rlN && lm && row({ t: `New limits: ${MONTHS[+lm.slice(5) - 1].toLowerCase()}`, sub: 'A proposal is ready', lead: tile('plan', COL.indigo), attrs: to('newlimits', { m: lm }) }),
        rv && row({ t: `${n1(rv, 'payment')} to review`, lead: tile('alert', COL.orange), attrs: to('review') }),
        !rlN && sb.length && row({ t: sb.length === 1 ? `${esc(sb[0].name)}: add a statement` : `${sb.length} bank statements are old`, sub: `The oldest is from ${longDay(sb[0].asOf)}`, lead: tile('down', COL.green), attrs: to('sources') }),
        odd[0] && odd[0].kind === 'cat' && row({ t: `${esc(catById(odd[0].id).name)}: more than usual`, sub: `${zr(odd[0].now)}, usually ${zr(odd[0].usual)} by now`, lead: tile('alert', '#F08C00'), attrs: to('odd') }),
        trip && row({ t: esc(trip.name || 'Wyjazd'), sub: 'Payments go to Wyjazd', lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        soon && row({ t: esc(soon.name || 'Wyjazd'), sub: `${fmtDay(soon.from)}${soon.to ? ` – ${fmtDay(soon.to)}` : ''}`, lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        paidBack && row({ t: `${esc(paidBack.who)} may have paid you back`, sub: zr(paidBack.amount), lead: tile('people', COL.green), attrs: to('owed') }),
        pc.length && row({ t: pc.length === 1 ? `${esc(pc[0].r.name)} has a new price` : `${pc.length} bills have a new price`, sub: pc.length === 1 ? `${zl(pc[0].now)} instead of ${zl(pc[0].was)}` : '', lead: tile('loop', COL.purple), attrs: to('subscriptions') }),
        ...wishesReady().slice(0, 2).map((w) => row({ t: `Still want it? ${esc(w.name)}`, sub: `${zr(w.price)}, waited 7 days`, lead: tile('clock', '#F08C00'), attrs: to('wishes') })),
        newsUnseen() && row({ t: `What’s New in ${NEWS.v}`, lead: tile('spark', COL.blue), attrs: to('news') }),
      ])}`;
  },
});
onAction('recap', ({ ym }) => openSummary(ym));
