// ===== Glow – Pieniądze: ekrany (zakładka Money i wszystko, co się z niej otwiera) =====
import { S, esc, pad, todayISO, isoDate, addDays, daysInMonth, moneyNum, parseAmount, MONTHS, MON, WDAYS, fmtDay, longDay, dayName, dayDiff, n1, fmt1, hFmt, hrs, workShifts, catById, rootId, rootCat, subsOf, isFixedCat, isTripCat, totals, registerView, registerPage, render, renderNow, setParams, openPage, back, onAction, setMonth, toast, handleDbError, userDoc, userCol, choose, ask, norm, cost, dayMonth, topPage } from './core.js';
import { setDoc, updateDoc, addDoc } from './fs.js';
import { isPlannedCat } from './budget.js';
import { isSalary, isSub } from './cash.js';
import * as M from './money.js';
import { COL, tile, catTile, catColor, recTile, goalTile, mr, zl, zr, signedZl, pct1, tone, to, act, big, row, card, list, sec, link, note, pill, wide, empty, seg, bar, stats, head, monthPick, chart, onChange, svg, CHEV } from './ui.js';

import { cashAlert, nextLimitsRow, owedOpen, priceRows, staleBanks } from './cash-ui.js';
import { asideNow, oddNow, splitCard } from './flow-ui.js';
import { FIX_C, FIX_H, GROUPS, splitBar, limitTile, envRing, NEC, toRate, worthCard, mainYear, yearData, recYear } from './budget-ui.js';

const { merchantKey, prettyName, recMonthly, isIncome, assetValue } = M;
const sum = (l) => l.reduce((a, t) => a + cost(t), 0);
const mKey = (y = S.month.y, m = S.month.m) => `${y}-${pad(m + 1)}`;
export const monthName = (key, short) => { const [y, m] = key.split('-').map(Number); return `${(short ? MON : MONTHS)[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}`; };
export const monthYear = (key) => `${MONTHS[+key.slice(5) - 1]} ${key.slice(0, 4)}`;
const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); return M.ym(new Date(y, m - 1 + n, 1)); };
const exps = () => (S.all || []).filter((t) => t.type === 'expense');
const bySum = (map) => [...map.values()].sort((a, b) => b.sum - a.sum);
const lastMonths = (n, end = mKey()) => Array.from({ length: n }, (_, i) => shiftMonth(end, i - n + 1));
/** Okno wykresu: ostatnie n miesięcy, a gdy oglądasz starszy miesiąc, okno kończące się na nim. Dzięki temu słupki stoją w miejscu po dotknięciu. */
export const monthWindow = (n, key = mKey()) => { const w = lastMonths(n, M.ym(new Date())); return w.includes(key) || key > w[n - 1] ? w : lastMonths(n, key); };
export const goMonth = (m) => ({ d: 'pickMonth', p: { m } });
/** Dotknięty słupek: cały ekran przechodzi na ten miesiąc. */
onAction('pickMonth', ({ m }) => { if (topPage()?.params.per) setParams({ per: undefined }); setMonth(+m.slice(0, 4), +m.slice(5) - 1); renderNow(); });
/** Wspólny klucz miejsca, żeby Reports, kategoria i ekran sklepu liczyły te same płatności. */
const placeName = (t) => prettyName((t.merchant || t.note || catById(t.categoryId).name || '').replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\s+[A-Z]?\d[\w.]*$/, '').replace(/\*.*$/, '').trim());
const placeKey = (t) => { const raw = placeName(t), k = merchantKey(t.merchant || raw) || raw; return k === 'csgofloat' ? 'csfloat' : k; };
/** Okres wybrany w Reports, używany też na ekranach otwartych stamtąd. */
const periodNow = () => { const ps = M.summaryPeriods(); return ps.find((p) => p.key === S.sumPeriod) || ps.find((p) => p.key === 'last12') || ps[0]; };
const periodPick = (per) => `<button class="menu-btn"${act('period')}>${per.label}<svg class="chev-dn" width="12" height="8" viewBox="0 0 12 8"><path d="M1.5 1.500L6 6l4.500-4.500"/></svg></button>`;
/** Funkcje liczone zawsze dla bieżącego miesiąca, nawet gdy oglądasz inny. */
export function withCurrentMonth(fn) {
  const n = new Date(), keep = { month: S.month, tx: S.tx };
  S.month = { y: n.getFullYear(), m: n.getMonth() };
  S.tx = [...S.txCur].sort((a, b) => (a.date < b.date ? 1 : -1));
  try { return fn(); } finally { S.month = keep.month; S.tx = keep.tx; }
}
const monthControl = () => { const n = new Date(); return monthPick(mKey(), monthName(mKey()), 'month', M.ym(n)); };
onChange('month', (v) => { if (/^\d{4}-\d{2}$/.test(v)) setMonth(+v.slice(0, 4), +v.slice(5) - 1); });
const missing = () => empty('search', 'Not here anymore', 'It may have been deleted.');

// ---------- Wiersze płatności ----------
const isXfer = (t) => t.type === 'transfer';
export const txName = (t) => (isXfer(t) ? (t.kind === 'cash' ? esc(t.merchant || 'Gotówka') : 'Own Transfer') : esc(prettyName(t.merchant || t.note || catById(t.categoryId).name)));
const xferTile = (t, cls) => tile(t.kind === 'cash' ? 'cash' : 'swap', COL.gray, cls);
export function payRow(t, sub = 'cat') {
  const inc = t.type === 'income' || (isXfer(t) && t.amountSign === '+'), back = S.refunds.back.get(t.id) || 0, ref = S.refunds.of.get(t.id), left = cost(t);
  const s = sub === 'date' ? (dayDiff(t.date, todayISO()) < 2 ? dayName(t.date) : longDay(t.date)) : sub === 'none' ? '' : isXfer(t) ? esc(t.account || t.merchant || '') : esc(catById(t.categoryId).name);
  const extra = back ? (left > 0 ? `${zl(back)} back` : 'Refunded') : ref ? 'Refund' : '';
  return row({ t: txName(t), sub: [s, extra].filter(Boolean).join(', '), v: back ? (left > 0 ? zl(left) : `<s>${zl(t.amount)}</s>`) : `${inc ? '+' : ''}${zl(t.amount)}`, vcls: t.type === 'income' && !ref ? 'is-in' : '', lead: isXfer(t) ? xferTile(t) : catTile(t.categoryId), attrs: to('payment', { id: t.id }) });
}
const reviewList = () => { const seen = new Set(); return [...S.txCur, ...S.tx].filter((t) => t.needsReview && !t.importId && !seen.has(t.id) && seen.add(t.id)); };
export const reviewCount = () => reviewList().length;

// ---------- Zakładka Money ----------
/** Wydatki spoza limitów, pogrupowane: zaplanowane po podkategoriach (Zęby, subskrypcje), reszta po kategoriach głównych. */
function outside(b) {
  const m = new Map();
  S.tx.forEach((t) => {
    if (t.type !== 'expense') return;
    const k = b.kinds.get(t.id), r = rootId(t.categoryId); if (!k || b.envOf.has(t.id)) return;
    const c = catById(t.categoryId), id = k === 'planned' && !rootCat(t.categoryId).fixed ? t.categoryId : r, key = `${id}|${k === 'planned' ? 'p' : ''}`;
    const x = m.get(key) || { id: id || t.categoryId, name: catById(id).name || c.name, sum: 0, n: 0, planned: k === 'planned', trip: k === 'trip' }; x.sum += cost(t); x.n++; m.set(key, x);
  });
  return bySum(m);
}
registerView('money', {
  render() {
    const b = M.budgetFor(mKey());
    if (!b) return `${head('Money', { right: monthControl() })}<div class="skel"></div><div class="skel"></div>`;
    const cur = b.cur, { exp, inc, bal } = totals(S.tx), G = GROUPS.map(([k, t, c]) => ({ k, t, c, v: b.buckets[k].sum })).filter((g) => g.v > 0);
    const out = outside(b), recent = S.tx.filter((t) => !isXfer(t)).slice(0, 4), live = withCurrentMonth(M.liveAccounts), iv = M.investNow(), fx = M.fixedNow(mKey());
    const rv = reviewList().length, sb = staleBanks(), ca = cashAlert(), goals = S.goals.filter((g) => g.target), y = mainYear(), yd = yearData(y), nr = toRate().length, asd = cur ? asideNow() : null, odd = cur ? oddNow() : [], owe = owedOpen().reduce((a, o) => a + (o.dir === 'in' ? o.amount : -o.amount), 0);
    return `${head('Money', { right: monthControl() })}
      ${card(`<button class="hero-btn"${to('month')}><span>${big(mr(exp), 'zł', 'x34')}<small>Spent${cur ? ' this month' : `, ${monthName(mKey())}`}${cur && fx.due ? `, ${zr(fx.due)} more almost spent` : ''}</small></span>${CHEV}</button>
        ${G.length ? `<div class="pad-x">${splitBar(cur && fx.due ? [...G, { v: fx.due, c: FIX_H }] : G, 'fat')}</div><div class="groups">${G.map((g) => `<button${to('group', { k: g.k })}><span><i style="--c:${g.c}"></i>${g.t}</span><b>${mr(g.v)} zł</b></button>`).join('')}${cur && fx.due ? `<button${to('subscriptions')}><span><i style="--c:${FIX_H}"></i>Almost spent</span><b>${mr(fx.due)} zł</b></button>` : ''}</div>` : '<p class="ch-empty">No payments yet</p>'}
        <button class="two"${to('month')}><span>Income<b class="is-in">${inc ? '+' : ''}${mr(inc)} zł</b></span><span>${bal >= 0 ? 'Left over' : 'Over income'}<b class="${bal < 0 ? 'is-warn' : ''}">${mr(Math.abs(bal))} zł</b></span></button>`)}
      ${list([
        rv && row({ t: `${n1(rv, 'payment')} to review`, lead: tile('alert', COL.orange), attrs: to('review') }),
        cur && !S.assets.some((a) => a.kind === 'account') && row({ t: 'Import your first statement', lead: tile('down', COL.green), attrs: to('statements') }),
        cur && sb.length && row({ t: `Statement needed: ${sb.map((a) => esc(a.name)).join(', ')}`, sub: `The oldest is from ${longDay(sb[0].asOf)}`, lead: tile('down', COL.green), attrs: to('sources') }),
      ])}
      ${sec('Limits', link('Edit', to('limits')))}
      ${b.env.length ? `<button class="card left"${to(cur ? 'budget' : 'limits')}><span><small>${cur ? `Left until ${dayMonth(b.dim, S.month.m)}` : `Limits, ${monthName(mKey())}`}</small>${big(mr(cur ? b.left : b.spent), cur ? 'zł' : `of ${mr(b.limit)} zł`)}</span>${cur ? `<span class="left-d"><small>${b.leftToday < 0 ? 'Over today' : 'For today'}</small><b class="${b.leftToday < 0 ? 'is-warn' : ''}">${mr(Math.abs(b.leftToday))} zł</b></span>` : ''}${CHEV}</button><div class="grid2">${b.env.map((e) => limitTile(e, b)).join('')}</div>`
        : list([row({ t: 'Set your first limit', sub: 'And see how much you can spend each day', lead: tile('plan', COL.indigo), attrs: to('limits') })])}
      ${b.env.length && cur ? note('The small mark on each ring shows how much of the month has passed.') : ''}
      ${fx.n && cur ? sec('Fixed Payments', link('Show All', to('subscriptions'))) + list(FIXK.filter(([k]) => fx.by[k].n).map(([k, t, , ic, c]) => { const g = fx.by[k]; return row({ t, sub: g.done === g.n ? 'All paid' : `${g.done} of ${g.n} paid`, v: g.due ? zr(g.due) : zr(g.paid), vsub: g.due ? 'to pay' : '', vcls: g.due ? 'ink' : '', lead: tile(ic, c), attrs: to('subscriptions') }); })) : ''}
      ${out.length ? sec('Outside Limits') + list(out.map((x) => row({ t: esc(x.name), sub: x.planned ? 'Fixed' : x.trip ? 'Trip' : 'No limit', v: zr(x.sum), lead: catTile(x.id), attrs: to('category', { id: x.id }) }))) : ''}
      ${recent.length ? sec('Latest Payments', link('Show All', to('payments'))) + list(recent.map((t) => payRow(t))) : ''}
      ${sec('Decide')}
      ${list([
        row({ t: 'Cash Ahead', v: ca ? `<span class="is-warn">${zr(ca.usual.v)}</span>` : 'Above zero', vsub: ca ? `in ${MONTHS[+ca.usual.m.slice(5) - 1].toLowerCase()}` : 'all year', lead: tile('trend', COL.blue), attrs: to('forecast') }),
        row({ t: 'Can I Buy It?', lead: tile('bag', COL.pink), attrs: act('buyNew'), chev: true }),
        row({ t: 'Put Aside', v: asd ? zr(asd.v) : '', vsub: asd ? 'safe today' : '', lead: tile('in', COL.green), attrs: to('aside') }),
        cur && odd.length && row({ t: 'Worth a Look', v: String(odd.length), lead: tile('alert', '#F08C00'), attrs: to('odd') }),
        row({ t: 'Car', sub: 'What it costs and when you can afford it', lead: tile('car', COL.blue), attrs: to('car') }),
        S.wishes.length && row({ t: 'Waiting List', v: `${S.wishes.filter((w) => w.status === 'wait').length || ''}`, lead: tile('clock', '#F08C00'), attrs: to('wishes') }),
        row({ t: 'Rate Payments', v: nr ? `${nr}` : 'All done', lead: tile('star', '#F0AD00'), attrs: to('rateall') }),
        row({ t: String(y), v: yd.started ? `${zr(yd.saved)} saved` : `Goal ${zr(yd.target)}`, lead: tile('target', COL.green), attrs: to('year') }),
        row({ t: 'Calculators', sub: 'Investing, flat', lead: tile('chart', COL.indigo), attrs: to('calc', { k: 'grow' }) }),
      ])}
      ${sec('More')}
      ${list([
        row({ t: 'Accounts', v: zr(live.total), lead: tile('bank', COL.gray), attrs: to('accounts') }),
        row({ t: 'Investments', v: iv ? zr(iv) : '', lead: tile('trend', COL.blue), attrs: to('investments') }),
        row({ t: 'Goals', v: goals.length ? `${goals.length}` : '', lead: tile('flag', COL.orange), attrs: to('goals') }),
        row({ t: 'Money Owed', v: owe ? zr(owe) : '', lead: tile('people', '#F08C00'), attrs: to('owed') }),
        row({ t: 'Plan', lead: tile('plan', COL.indigo), attrs: to('plan') }),
        row({ t: 'Cash Flow', lead: tile('swap', COL.green), attrs: to('flow') }),
        row({ t: 'No-Spend Days', lead: tile('cal', COL.green), attrs: to('quiet') }),
        row({ t: 'Reports', lead: tile('chart', COL.green), attrs: to('reports') }),
      ])}`;
  },
});

// ---------- Miesiąc ----------
/** Tygodnie miesiąca od poniedziałku. */
function weekPts() {
  const key = mKey(), dim = daysInMonth(S.month.y, S.month.m), weeks = [], cur = M.isCurrentMonth(), td = new Date().getDate();
  for (let d = 1; d <= dim; d++) { if (d === 1 || new Date(`${key}-${pad(d)}T12:00:00`).getDay() === 1) weeks.push({ a: d, b: d, v: 0 }); weeks[weeks.length - 1].b = d; }
  S.tx.forEach((t) => { if (t.type === 'expense') { const d = +t.date.slice(8), w = weeks.find((x) => d >= x.a && d <= x.b); if (w) w.v += cost(t); } });
  return weeks.map((w) => { const l = w.a === w.b ? `${w.a}` : `${w.a}–${w.b}`; return { v: w.v, l, full: dayMonth(l, S.month.m), on: cur ? td >= w.a && td <= w.b : true, go: { o: 'payments', p: { d1: `${key}-${pad(w.a)}`, d2: `${key}-${pad(w.b)}`, type: 'expense' } } }; });
}
registerPage('month', {
  title: 'Overview',
  right: () => monthControl(),
  render() {
    const cur = M.isCurrentMonth(), n = new Date(), { exp, inc, bal } = totals(S.tx);
    const days = cur ? n.getDate() : daysInMonth(S.month.y, S.month.m);
    const prev = totals(cur ? S.prevTx.filter((t) => +t.date.slice(8, 10) <= n.getDate()) : S.prevTx).exp;
    const tr = (S.trend || []), pts = tr.map((d) => ({ v: d.exp, l: MON[d.m][0], full: `${MONTHS[d.m]} ${d.y}`, s: d.inc ? `Income ${zr(d.inc)}` : '', on: d.key === mKey(), go: goMonth(d.key) }));
    const withExp = tr.filter((d) => d.exp && d.key !== M.ym(n)), avg = withExp.length ? withExp.reduce((a, d) => a + d.exp, 0) / withExp.length : 0;
    const incs = S.tx.filter((t) => t.type === 'income');
    const top = S.tx.filter((t) => t.type === 'expense').sort((a, b) => cost(b) - cost(a)).slice(0, 3);
    return `${card(`<div class="pad">${chart({ pts, color: COL.green, h: 150, head: { l: `Spent, ${monthName(mKey())}`, big: big(mr(exp), 'zł', 'x34'), s: prev ? `${Math.abs(Math.round(((exp - prev) / prev) * 100))}% ${exp >= prev ? 'more' : 'less'} than the month before${cur ? ' by this day' : ''}` : '' }, big: (v) => big(mr(v), 'zł', 'x34'), goal: avg || null })}</div>`)}
      ${note(avg ? `The dashed line is your monthly average, ${zr(avg)}.` : '')}
      ${list([
        row({ t: 'Income', v: `+${zl(inc)}`, vcls: 'is-in', attrs: to('payments', { type: 'income' }) }), row({ t: 'Spent', v: zl(exp), attrs: to('payments', { type: 'expense' }) }), row({ t: bal >= 0 ? 'Left over' : 'Over income', v: signedZl(bal), vcls: tone(bal) }), row({ t: 'Average per day', v: zl(Math.round(exp / days)) }),
      ])}
      ${exp ? sec('Week by Week') + card(`<div class="pad">${chart({ pts: weekPts(), color: COL.green, axis: false, h: 110, values: mr, big: (v) => big(mr(v), 'zł') })}</div>`) : ''}
      ${worthCard(S.tx.filter((t) => t.type === 'expense' && M.kindOf(t) !== 'planned'), 'Was it worth it?')}
      ${incs.length ? sec('Income') + list(incs.map((t) => payRow(t, 'date'))) : ''}
      ${top.length ? sec('Largest Payments') + list(top.map((t) => payRow(t, 'date'))) : ''}
      ${list([row({ t: 'Month Recap', lead: tile('spark', COL.indigo), attrs: act('recap', { ym: mKey() }), chev: true })])}`;
  },
});

// ---------- Kategoria ----------
/** „210 z 200 zł” przy podkategorii z własnym podlimitem. */
const subNote = (e, g) => { const s = e?.subs?.find((x) => x.id === g.k); return s ? `<span class="${s.over ? 'is-warn' : ''}">${mr(s.spent)} of ${mr(s.limit)} zł</span>` : ''; };
onChange('subLimit', (v, el) => { const g = v.trim() ? parseAmount(v) || 0 : 0, id = el.dataset.id; S.plan = { ...S.plan, subs: { ...(S.plan.subs || {}), [id]: g || null } }; renderNow(); M.savePlan(); toast(g ? `${catById(id).name}: up to ${zr(g)}` : 'Removed'); });
onChange('catRoll', (on, el) => { S.plan = { ...S.plan, roll: { ...(S.plan.roll || {}), [el.dataset.id]: on ? M.ym(new Date()) : null } }; renderNow(); M.savePlan(); toast(on ? 'From this month on, what is left moves on' : 'Off'); });
registerPage('category', {
  title: (p) => esc(catById(p.id).name),
  right: (p) => (catById(p.id).none ? '' : pill('Edit', act('editCat', { id: p.id }))),
  render({ id, per: byPer }) {
    const per0 = !!byPer, per = byPer ? periodNow() : null, cat = catById(id), root = !cat.parentId, ids = new Set([id, ...(root ? subsOf(id).map((c) => c.id) : [])]), inc = cat.type === 'income', key = mKey(), col = catColor(id);
    const limited = !inc && !per0 && root && !!M.budgetFor(key)?.env.find((x) => x.id === id), collects = limited && M.budgetFor(key).other === id; // „Inne” z limitem pokazuje też to, co zbiera z innych kategorii
    const mine = (S.all || []).filter((t) => t.type === (inc ? 'income' : 'expense') && (ids.has(t.categoryId) || (cat.none && !t.categoryId) || (limited && M.envIdOf(t) === id)));
    const now = per ? mine.filter((t) => t.date >= per.from && t.date <= per.to).sort((x, y) => (x.date < y.date ? 1 : -1)) : S.tx.filter((t) => mine.includes(t)), b = inc || per ? null : M.budgetFor(key), P = byPer ? { per: 1 } : {}, e = root ? b?.env.find((x) => x.id === id) : null;
    // z limitem: wykres i kwoty pokazują to, co się w nim liczy; zaplanowane są osobnym wierszem
    const counts = (t) => M.envIdOf(t) === id, main = e ? mine.filter(counts) : mine, extra = e ? now.filter((t) => !counts(t)) : [], spent = e ? e.spent : sum(now);
    const months = monthWindow(6), pts = months.map((k) => ({ v: sum(main.filter((t) => t.date.startsWith(k))), l: MON[+k.slice(5) - 1], full: monthYear(k), on: !per && k === key, go: goMonth(k) })), nowM = M.ym(new Date());
    const full = pts.filter((p, i) => p.v && months[i] !== nowM), avg = full.length ? full.reduce((a, p) => a + p.v, 0) / full.length : 0;
    const group = (l, keyOf, nameOf) => { const m = new Map(); l.forEach((t) => { if (cost(t) <= 0) return; const k = keyOf(t); const g = m.get(k) || { k, name: nameOf(t), sum: 0, n: 0 }; g.sum += cost(t); g.n++; m.set(k, g); }); return bySum(m); };
    const inLim = e ? now.filter(counts) : now, own = (t) => (ids.has(t.categoryId) ? t.categoryId : rootId(t.categoryId)), subs = root && (ids.size > 1 || collects) ? group(inLim, own, (t) => (own(t) === id ? 'Ogólnie' : catById(own(t)).name)) : [];
    const places = group(inLim.filter((t) => t.merchant || t.note), placeKey, placeName).slice(0, 5);
    const LIST = 8, noLim = !inc && !cat.none && !rootCat(id).fixed && !isTripCat(id), offNow = isPlannedCat(cat, rootCat(id));
    const heroLim = e && `<div class="lim-hero">${envRing(e, b, 132, 13)}<div><span class="ro-l">${e.over ? 'Over the limit' : b.cur ? 'Left' : 'Under the limit'}</span>${big(mr(e.over || e.left), 'zł', `x34 ${e.over ? 'is-warn' : ''}`)}<p>${mr(e.spent)} of ${mr(e.limit)} zł</p>${b.cur && !e.over ? `<p><b>${zr(e.left / b.daysLeft)}</b> a day for ${n1(b.daysLeft, 'day')}</p>` : ''}</div></div>`;
    return `<div class="under-title">${per ? periodPick(per) : monthControl()}</div>
      ${e ? card(`<div class="pad">${heroLim}</div>${e.large || extra.length || e.today ? `<div class="sub-rows">${[e.today && ['Today', zl(e.today)], e.large && ['Large payments', zl(e.large)]].filter(Boolean).map(([k, v]) => `<p><span>${k}</span><b>${v}</b></p>`).join('')}${extra.length ? `<p><span>Planned, not in the limit</span><b>${zl(sum(extra))}</b></p>` : ''}</div>` : ''}`)
        : card(`<div class="pad"><div class="ro"><span class="ro-l">${inc ? 'Received' : 'Spent'}</span>${big(mr(spent), 'zł', 'x34')}</div></div>`)}
      ${card(`<div class="pad">${chart({ pts, color: col, h: 140, head: { l: 'Average per month', big: big(mr(avg), 'zł'), s: 'Tap a month to open it' }, big: (v) => big(mr(v), 'zł'), goal: e ? e.limit : null })}</div>`)}
      ${e ? note(`The dashed line is your limit.${collects ? ' It covers everything without a limit of its own, except bills.' : ''}`) : ''}
      ${subs.length ? sec(collects ? 'What Counts Here' : 'Subcategories') + list(subs.map((g) => row({ t: esc(g.name), sub: subNote(e, g) || n1(g.n, 'payment'), v: zl(g.sum), lead: catTile(g.k), attrs: g.k === id ? to('payments', { cat: id, only: 1, ...P }) : to('category', { id: g.k, ...P }) }))) : ''}
      ${extra.length ? sec('Planned') + list(group(extra, (t) => t.categoryId, (t) => catById(t.categoryId).name).map((g) => row({ t: esc(g.name), sub: n1(g.n, 'payment'), v: zl(g.sum), lead: catTile(g.k), attrs: g.k === id ? '' : to('category', { id: g.k }) }))) : ''}
      ${places.length > 1 ? sec('Top Places') + list(places.map((g) => row({ t: esc(g.name), sub: g.n > 1 ? `${g.n} payments, about ${zr(g.sum / g.n)} each` : '1 payment', v: zl(g.sum), attrs: to('merchant', { key: g.k, ...(collects ? {} : { cat: id }), ...(per ? P : { m: key }), ...(inc ? { type: 'income' } : {}) }) }))) : ''}
      ${now.length ? sec('Payments', now.length > LIST ? link('Show All', to('payments', { cat: id, ...(collects ? { env: 1 } : {}), ...P })) : '') + list(now.slice(0, LIST).map((t) => payRow(t, 'date'))) : card(`<p class="ch-empty">${per ? 'Nothing in this period' : `No payments, ${monthName(key)}`}</p>`)}
      ${e?.roll ? note(`This month’s limit is ${zr(e.base)} plus ${zr(e.roll)} left from the month before.`) : ''}
      ${noLim ? list([root && row({ t: 'Limit per month', v: e ? zr(e.base) : 'No limit', attrs: to('limits') }), root && S.plan.targets?.[id] > 0 && `<label class="row"><span class="row-in"><span class="row-t">Move what is left<small>Unspent money goes to next month, once</small></span><input type="checkbox" class="switch" data-change="catRoll" data-id="${id}" ${S.plan.roll?.[id] ? 'checked' : ''}></span></label>`, !root && M.budgetFor(key)?.env.some((x) => x.id === rootId(id)) && `<label class="row"><span class="row-in"><span class="row-t">Limit inside ${esc(rootCat(id).name)}<small>Only a warning, nothing is taken from the rest</small></span><span class="num-wrap"><input class="num-in" inputmode="decimal" placeholder="None" value="${S.plan.subs?.[id] ? mr(S.plan.subs[id]) : ''}" data-change="subLimit" data-id="${id}" aria-label="Limit for ${esc(cat.name)}"><i>zł</i></span></span></label>`, `<label class="row"><span class="row-in"><span class="row-t">Count in limits<small>${offNow ? 'Now it counts as planned' : root ? 'Off: everything here is planned' : `As part of ${esc(rootCat(id).name)}`}</small></span><input type="checkbox" class="switch" data-change="catLimit" data-id="${id}" ${offNow ? '' : 'checked'}></span></label>`]) : ''}`;
  },
});

// ---------- Płatność ----------
const dots5 = (n) => `<span class="dots5" role="img" aria-label="${n} out of 5" style="--c:${NEC[n][1]}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const SRC = { applepay: 'Apple Pay', bot: 'Apple Pay or Discord', manual: 'Added by hand', import: 'Bank statement' };
registerPage('payment', {
  title: '',
  right: (p) => (M.findTx(p.id) ? pill('Edit', act('editTx', { id: p.id })) : ''),
  render({ id }) {
    const t = M.findTx(id);
    if (!t) return missing();
    const c = catById(t.categoryId), root = rootCat(t.categoryId), inc = t.type === 'income', x = isXfer(t), k = merchantKey(t.merchant || '');
    const at = !t.importId && t.createdAt?.seconds ? new Date(t.createdAt.seconds * 1000) : null;
    const time = at && isoDate(at) === t.date ? `, ${pad(at.getHours())}:${pad(at.getMinutes())}` : '';
    const rec = t.type === 'expense' ? M.recOf(t) : null, noteT = t.note && t.note !== t.merchant ? t.note : '';
    const pk = k && !x ? placeKey(t) : '', same = pk ? (S.all || []).filter((q) => q.type === t.type && placeKey(q) === pk) : [];
    const key = t.date.slice(0, 7), months = monthWindow(6, key), pts = months.map((m) => ({ v: sum(same.filter((q) => q.date.startsWith(m))), l: MON[+m.slice(5) - 1], full: monthYear(m), on: m === key, go: { o: 'merchant', p: { key: pk, m, type: t.type } } }));
    const inM = same.filter((q) => q.date.startsWith(key)), older = same.filter((q) => q.id !== t.id && q.date <= t.date).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
    const pair = t.needsReview && (S.all || []).find((q) => q.id === t.reviewWith);
    const back = S.refunds.back.get(id) || 0, ref = S.refunds.of.get(id), refTx = ref && M.findTx(ref.id), froms = back ? (S.all || []).filter((q) => S.refunds.of.get(q.id)?.id === id) : [];
    return `<div class="pay-hero">${x ? xferTile(t, 'xl') : catTile(t.categoryId, 'xl')}<h2>${txName(t)}</h2>${big(`${inc ? '+' : ''}${moneyNum(t.amount)}`, 'zł', `x44 ${inc ? 'is-in' : ''}`)}<p>${dayName(t.date)}${time}</p></div>
      ${t.needsReview ? card(`<div class="pad rv"><b>Is this the same payment?</b><p>${pair ? `${esc(prettyName(pair.merchant || pair.note || ''))}, ${zl(pair.amount)}, ${longDay(pair.date)}${pair.importId ? ', from the bank' : ''}` : 'It looks like one from your bank statement.'}</p><div class="btns"><button class="btn-fill"${act('review', { id: t.importId && pair ? pair.id : t.id, same: true })}>Same</button><button class="btn-soft"${act('review', { id: t.importId && pair ? pair.id : t.id, same: false })}>Separate</button></div></div>`) : ''}
      ${list([
        !x && row({ t: 'Category', v: esc(root.name), attrs: to('category', { id: rootId(t.categoryId) }) }),
        !x && c.parentId && row({ t: 'Subcategory', v: esc(c.name), attrs: to('category', { id: t.categoryId }) }),
        rec && row({ t: 'Subscription', v: esc(rec.name), attrs: to('recurring', { id: rec.id }) }),
        t.account && row({ t: 'Account', v: esc(t.account) }),
        row({ t: 'Source', v: t.importId && t.source !== 'import' ? 'Bank and Apple Pay' : SRC[t.source] || 'Bank statement' }),
        !x && row({ t: 'Status', v: t.needsReview ? 'Needs review' : t.importId || t.source === 'import' ? 'Confirmed by bank' : 'Waiting for bank' }),
      ])}
      ${back ? list([...froms.map((q) => row({ t: `Money back, ${esc(prettyName(q.merchant || q.note || ''))}`, sub: longDay(q.date), v: `+${zl(S.refunds.of.get(q.id).amount)}`, vcls: 'is-in', lead: tile('swap', COL.green), attrs: to('payment', { id: q.id }) })), row({ t: '<b>Real cost</b>', v: `<b>${zl(cost(t))}</b>`, vcls: 'ink' })]) : ''}
      ${inc ? list([row({ t: 'Money back for', v: refTx ? txName(refTx) : 'Nothing', attrs: act('refundPick', { id }), chev: true })]) + note(refTx ? `${zl(ref.amount)} is taken off that payment, so it no longer counts as spent or as income.` : 'A refund, or friends paying you back? Pick the payment and your limits will count only your share.') : ''}
      ${x ? list([row({ t: 'Count as an expense or income', attrs: act('editTx', { id }), cls: 'is-link', chev: false })]) + note('Transfers between your own accounts and cash don’t count as spending.')
        : inc ? (noteT ? list([row({ t: 'Note', v: esc(noteT) })]) : '')
          : list([
            row({ t: 'Rating', v: NEC[t.necessity] ? `<span class="rate">${NEC[t.necessity][0]}${dots5(t.necessity)}</span>` : 'Not rated', attrs: act('rate', { id }), chev: true }),
            t.necessityNote && row({ t: 'Why', v: esc(t.necessityNote), cls: 'long' }), noteT && row({ t: 'Note', v: esc(prettyName(noteT)), cls: 'long' }),
          ])}
      ${!x && !inc && !isTripCat(t.categoryId) && !root.fixed ? list([`<label class="row"><span class="row-in"><span class="row-t">Count in limits<small>${M.kindOf(t) === 'planned' ? (rec ? `Planned: ${esc(rec.name)}` : 'Planned, outside your limits') : M.kindOf(t) === 'large' ? 'Large payment' : 'Everyday payment'}</small></span><input type="checkbox" class="switch" data-change="txLimit" data-id="${id}" ${M.kindOf(t) === 'planned' ? '' : 'checked'}></span></label>`]) : ''}
      ${same.length > 1 ? sec(txName(t), link('Show All', to('merchant', { key: pk, type: t.type }))) + card(`<div class="pad">${chart({ pts, color: catColor(t.categoryId), h: 110, axis: false, head: { l: `${monthName(key)}, ${n1(inM.length, 'payment')}`, big: big(moneyNum(sum(inM)), 'zł') }, big: (v) => big(moneyNum(v), 'zł') })}</div>${older.map((q) => row({ t: longDay(q.date), v: zl(q.amount), attrs: to('payment', { id: q.id }) })).join('')}`, 'list') : ''}
      ${t.type === 'expense' ? list([row({ t: 'Someone owes me for this', lead: tile('people', '#F08C00'), attrs: act('splitTx', { id }), chev: true })]) : ''}
      ${splitCard(t)}${t.type === 'expense' && !t.splitOf && !t.splitTotal ? list([row({ t: 'Split into categories', lead: tile('swap', COL.blue), attrs: to('split', { id }) }), row({ t: 'Warranty or last day to return', lead: tile('shield', COL.green), attrs: act('dateNew', { kind: t.amount >= 20000 ? 'warranty' : 'return', name: prettyName(t.merchant || t.note || ''), tx: id }), chev: true })]) : ''}
      ${t.splitOf || t.splitTotal ? '' : wide('Delete Payment', act('delTx', { id }), 'is-danger')}`;
  },
});

registerPage('merchant', {
  title: ({ key }) => { const t = (S.all || []).find((x) => placeKey(x) === key); return t ? esc(NICE[key] || placeName(t)) : ''; },
  render({ key, m, per: byPer, cat, type = 'expense' }) {
    // cat: weszliśmy z kategorii, więc liczymy tylko płatności z niej (jeden sklep bywa w kilku kategoriach)
    const any = (S.all || []).filter((t) => t.type === type && placeKey(t) === key).sort((a, b) => (a.date < b.date ? 1 : -1)), inCat = (t) => t.categoryId === cat || rootId(t.categoryId) === cat;
    if (!any.length) return missing();
    const all = cat ? any.filter(inCat) : any, per = byPer ? periodNow() : null, now = M.ym(new Date()), months = monthWindow(12, m || now), inc = type === 'income';
    const pts = months.map((x) => ({ v: sum(all.filter((t) => t.date.startsWith(x))), l: MON[+x.slice(5) - 1][0], full: monthYear(x), on: m ? x === m : !per && x === now, go: { d: 'placeMonth', p: { m: x } } }));
    const y = all.filter((t) => t.date >= `${months[0]}-01` && t.date.slice(0, 7) <= months[11]), sel = m ? all.filter((t) => t.date.startsWith(m)) : per ? all.filter((t) => t.date >= per.from && t.date <= per.to) : all, top = m || per ? sel : y, paid = sel.filter((t) => cost(t) > 0);
    return `${card(`<div class="pad">${chart({ pts, color: catColor((all[0] || any[0]).categoryId), h: 140, head: { l: m ? monthYear(m) : per ? per.label : 'Last 12 months', big: big(mr(sum(top)), 'zł', 'x34'), s: n1(top.filter((t) => cost(t) > 0).length, 'payment') }, big: (v) => big(moneyNum(v), 'zł', 'x34') })}</div>`)}
      ${list([paid.length > 1 && row({ t: 'Average payment', v: zl(Math.round(sum(paid) / paid.length)) }), paid.length > 1 && row({ t: 'Largest', v: zl(Math.max(...paid.map(cost))) }), row({ t: 'Average per month', v: zl(Math.round(sum(y) / 12)) }), row({ t: 'Category', v: esc(catById((all[0] || any[0]).categoryId).name), attrs: to('category', { id: (all[0] || any[0]).categoryId }) })])}
      ${sec('Payments', m || per || cat ? link('Show All', act('placeMonth', {})) : '')}${sel.length ? list(sel.slice(0, 100).map((t) => payRow(t, 'date'))) : card(`<p class="ch-empty">No ${inc ? 'income' : 'payments'}, ${m ? monthYear(m) : 'this period'}</p>`)}`;
  },
});
onAction('placeMonth', ({ m }) => setParams({ m, per: undefined, ...(m ? {} : { cat: undefined }) }));

// ---------- Wszystkie płatności ----------
const F = { type: 'all', q: '' };
function paymentsList({ cat, only, env, d1, d2, per: byPer, k }) {
  const q = merchantKey(F.q), per = byPer ? periodNow() : null, from = d1 || per?.from, till = d2 || per?.to, desc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  const pool = q ? [...(S.all || [])].sort(desc) : from ? (S.all || []).filter((t) => t.date >= from && t.date <= till).sort(desc) : S.tx;
  const amt = /^\d+([.,]\d{1,2})?$/.test(F.q.trim()) ? parseAmount(F.q) : null;
  let l = pool.filter((t) => (F.type === 'all' ? true : t.type === F.type) && (!cat || t.categoryId === cat || (!only && rootId(t.categoryId) === cat) || (env && M.envIdOf(t) === cat)) && (!k || M.kindOf(t) === k)
    && (!q || merchantKey(`${t.note || ''} ${t.merchant || ''} ${catById(t.categoryId).name} ${rootCat(t.categoryId).name}`).includes(q) || (amt && t.amount === amt)));
  const n = l.length, { exp, inc } = totals(l); l = l.slice(0, 300);
  if (!l.length) return empty('search', q ? 'No Results' : 'No Payments', q ? `Nothing for “${esc(F.q)}”.` : from ? 'Nothing in this period.' : `Nothing here, ${monthName(mKey())}.`);
  const out = [], byDay = new Map();
  l.forEach((t) => { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); });
  out.push(`<p class="count">${n1(n, 'payment')}${exp ? ` · ${zl(exp)} spent` : ''}${inc ? ` · ${zl(inc)} in` : ''}</p>`);
  for (const [d, a] of byDay) { const e = sum(a.filter((t) => t.type === 'expense')); out.push(`<button class="day-h"${to('day', { date: d })}><span>${dayName(d)}</span>${e ? `<span>${zl(e)}</span>` : ''}</button>${list(a.map((t) => payRow(t)))}`); }
  return out.join('');
}
registerPage('payments', {
  // świeże wejście: bez filtra i wyszukiwania z poprzedniego razu
  enter: (p) => { F.q = ''; F.type = p.type || 'all'; },
  title: (p) => (p.cat ? esc(catById(p.cat).name) : 'Payments'),
  right: (p) => (p.d1 || p.per ? '' : monthControl()),
  render: (p) => `${p.per ? `<div class="under-title">${periodPick(periodNow())}</div>` : p.d1 ? `<p class="under-date">${p.d1 === p.d2 ? longDay(p.d1) : `${fmtDay(p.d1)} – ${fmtDay(p.d2)}`}</p>` : ''}<label class="search">${svg('search', 17, 2.4)}<input id="pay-q" type="search" placeholder="Search all payments" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></label>
    ${seg([['all', 'All'], ['expense', 'Expenses'], ['income', 'Income'], ['transfer', 'Transfers']], F.type, 'payType')}<div id="pay-list">${paymentsList(p)}</div>`,
  bind(v, p) { const i = v.querySelector('#pay-q'); i.addEventListener('input', () => { F.q = i.value; v.querySelector('#pay-list').innerHTML = paymentsList(p); }); },
});
onAction('payType', ({ k }) => { F.type = k; renderNow(); });

registerPage('review', {
  title: 'Review',
  render() {
    const l = reviewList();
    if (!l.length) return empty('check', 'All Done', 'Nothing left to review.');
    return `${note('These look like payments you already have from the bank. Same keeps one, Separate keeps both.')}${l.map((q) => {
      const b = (S.all || []).find((x) => x.id === q.reviewWith);
      return card(`${row({ t: txName(q), sub: `Your entry, ${longDay(q.date)}`, v: zl(q.amount), lead: catTile(q.categoryId), attrs: to('payment', { id: q.id }) })}
        ${b ? row({ t: txName(b), sub: `Bank, ${longDay(b.date)}`, v: zl(b.amount), lead: tile('bank', COL.gray), attrs: to('payment', { id: b.id }) }) : ''}
        <div class="pad btns"><button class="btn-fill"${act('review', { id: q.id, same: true })}>Same</button><button class="btn-soft"${act('review', { id: q.id, same: false })}>Separate</button></div>`, 'list');
    }).join('')}`;
  },
});

// ---------- Konta ----------
registerPage('accounts', {
  title: 'Accounts',
  right: () => pill('Add', act('newAsset', { kind: 'account' })),
  render() {
    const live = withCurrentMonth(M.liveAccounts), of = new Map(live.list.map((p) => [p.a.id, p]));
    const accs = S.assets.filter((a) => a.kind === 'account').sort(M.assetSort), free = M.freeCash(live.total - live.due);
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Total</span>${big(moneyNum(live.total), 'zł', 'x34')}<span class="ro-s">${live.due ? '&nbsp;' : 'All fixed payments are paid'}</span></div>${live.due ? `${splitBar([{ v: Math.max(0, live.total - live.due), c: COL.green }, { v: live.due, c: FIX_H }], 'fat')}<div class="stats top0 gap"><div><span>${free.t}</span><b class="${free.v < 0 ? 'is-warn' : ''}">${zr(free.v)}</b></div><div><span>Almost spent</span><b>${zr(live.due)}</b></div></div>` : ''}</div>`)}
      ${list(accs.map((a) => { const p = of.get(a.id); return row({ t: esc(a.name), sub: p?.due && p.after < 0 ? `<span class="is-warn">${zr(-p.after)} short for fixed payments</span>` : a.role ? M.ROLE_LABEL[a.role] : p ? fmtDay(p.asOf) : 'Tap to add the balance', v: p ? zl(p.now) : '', lead: tile(/revolut/i.test(a.name) ? 'card' : 'bank', /revolut/i.test(a.name) ? COL.dark : /credit/i.test(a.name) ? '#00857C' : '#1B3A6B'), attrs: to('account', { id: a.id }) }); })) || card('<p class="ch-empty">Import a statement or add an account.</p>')}
      ${note(`Balance from the last statement plus everything added since.${free.pay ? ` This month’s fixed payments are bigger than your cash now, so ${zr(free.pay)} of pay that is still to come is added.` : ''}`)}
      ${list([row({ t: 'Net Worth', v: zr(live.total + M.investNow()), lead: tile('trend', COL.blue), attrs: to('networth') }), row({ t: 'Import Statements', lead: tile('down', COL.green), attrs: to('statements') })])}`;
  },
});
registerPage('account', {
  title: ({ id }) => esc(S.assets.find((a) => a.id === id)?.name || ''),
  right: ({ id }) => pill('Edit', act('editAsset', { id })),
  render({ id }) {
    const a = S.assets.find((x) => x.id === id); if (!a) return missing();
    return withCurrentMonth(() => {
      const live = M.liveAccounts(), p = live.list.find((x) => x.a.id === id);
      const due = p?.dueList || [];
      const own = new Set((p?.txs || []).map((t) => t.id)), tx = (S.all || []).filter((t) => t.account === a.name || own.has(t.id)).sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 8);
      return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Balance</span>${big(p ? moneyNum(p.now) : '—', 'zł', 'x34')}<span class="ro-s">${p?.due ? (p.after < 0 ? `<b class="is-warn">${zr(-p.after)} short for fixed payments</b>` : `${zr(p.after)} really yours, ${zr(p.due)} almost spent`) : '&nbsp;'}</span></div></div>`)}
      ${list([p && row({ t: a.auto ? 'Last statement' : 'Entered', sub: longDay(p.asOf), v: zl(p.start) }), p?.n && row({ t: 'Since then', sub: n1(p.n, 'payment'), v: signedZl(p.delta) }), row({ t: 'Used for', v: a.role ? M.ROLE_LABEL[a.role] : 'Other', attrs: act('editAsset', { id }), chev: true })])}
      ${due.length ? sec('Still to Pay') + list(due.map(recRow)) : ''}
      ${tx.length ? sec('Latest Payments') + list(tx.map((t) => payRow(t, 'date'))) : ''}`;
    });
  },
});

// ---------- Inwestycje ----------
const R = { inv: 30, nw: 30, hold: 30 };
const RANGES = [[7, '1W'], [30, '1M'], [365, '1Y'], [9999, 'All']];
export const inRange = (pts, days) => { if (!pts.length) return []; const from = addDays(pts[pts.length - 1].date, -days); return pts.filter((p) => p.date >= from); };
export const lineChart = (pts, { l, color, tick, cls = 'x34', value = (v) => big(moneyNum(v), 'zł', cls), sub }) => {
  const last = pts[pts.length - 1], first = pts[0];
  const chg = (a, b) => (a && b ? `<span class="${tone(b - a)}">${signedZl(b - a)} (${pct1((b - a) / a)})</span>` : '&nbsp;');
  return chart({ type: 'line', color, h: 170, tick, pts: pts.map((p, i) => ({ v: p.v, l: fmtDay(p.date), full: longDay(p.date), s: i ? chg(pts[i - 1].v, p.v) : '&nbsp;' })), head: { l, big: value(last.v), s: sub ?? (pts.length > 1 ? chg(first.v, last.v) : '&nbsp;') }, big: value });
};
onAction('range', ({ w, k }) => { R[w] = k; renderNow(); });
const FEEDS = ['xtb', 'steam'];
const feedAsset = (f) => S.assets.find((a) => a.feed === f);
const inv = (a) => { const st = (M.INV[a.feed] ||= { key: '', state: 'idle', days: null, items: null }); M.loadInv(a); return st; };
const wearShort = { 'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS' };
const splitSkin = (name) => { const m = name.replace(/^★\s*/, '').match(/^(.*?)(?:\s*\(([^)]*)\))?$/) || [null, name]; return { base: m[1], wear: m[2] || '' }; };
const chgOf = (x, days) => { const p = inRange(x.pts, days); return p.length > 1 && p[0].unit ? (p[p.length - 1].unit - p[0].unit) / p[0].unit : null; };
function skinTile(a, name, cls = '') {
  const d = (a.detail || []).find((x) => x.k === name);
  return `<span class="skin ${cls}"${d?.col ? ` style="--rar:#${esc(d.col)}"` : ''}>${d?.ic ? `<img src="${M.ICON_URL(d.ic)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${svg('game', 18)}</span>`;
}
const STOCK = ['#1B3A6B', '#0B6B3A', '#7A1F3D', '#4A3A8C', '#8A4B08', '#0F5E73'];
const stockTile = (name, cls = '') => `<span class="tile let ${cls}" style="--c:${STOCK[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % STOCK.length]}">${esc(name.slice(0, 1).toUpperCase())}</span>`;
function holdRow(a, x) {
  const steam = a.feed === 'steam', c = chgOf(x, R.inv), n = x.last.n, k = steam ? splitSkin(x.name) : null;
  return row({ t: esc(steam ? k.base : x.name), sub: steam ? [k.wear, n > 1 ? `${n} pcs` : ''].filter(Boolean).join(', ') : `${String(+n.toFixed(2)).replace('.', ',')} shares`, v: zr(x.last.value), vsub: c == null ? '' : `<span class="${tone(c)}">${pct1(c)}</span>`, vcls: 'ink', lead: steam ? skinTile(a, x.name) : stockTile(x.name), attrs: to('holding', { feed: a.feed, k: x.name }) });
}
registerPage('investments', {
  title: 'Investments',
  right: () => pill('Add', act('newAsset', { kind: 'investment' })),
  render() {
    M.loadPrices();
    const l = S.assets.filter((a) => a.kind !== 'account').sort(M.assetSort), total = l.reduce((a, x) => a + (assetValue(x) || 0), 0);
    if (!l.length) return empty('trend', 'No Investments', 'Add XTB, skins or anything else you own.');
    const auto = l.filter((a) => FEEDS.includes(a.feed)).map((a) => ({ a, st: inv(a) })), manual = l.filter((a) => !FEEDS.includes(a.feed));
    // suma dzień po dniu – dopiero od dnia, w którym każda część ma wycenę (bez sztucznych skoków)
    const ready = auto.length && auto.every(({ st }) => st.days?.length), start = ready ? auto.map(({ st }) => st.days[0].date).sort().pop() : null;
    const man = manual.reduce((s, a) => s + (assetValue(a) || 0), 0), dates = ready ? [...new Set(auto.flatMap(({ st }) => st.days.map((d) => d.date)))].filter((d) => d >= start).sort() : [];
    const at = (days, d) => { let v = 0; for (const x of days) { if (x.date > d) break; v = x.v; } return v; };
    const all = dates.map((d) => ({ date: d, v: man + auto.reduce((s, { st }) => s + at(st.days, d), 0) })), pts = inRange(all, R.inv);
    const block = ({ a, st }) => {
      const steam = a.feed === 'steam', items = st.items || [], show = steam ? items.slice(0, 4) : items;
      return `${sec(steam ? 'Skins' : esc(a.name), `<span class="sec-v">${zr(assetValue(a) || 0)}</span>`)}${st.state === 'error' ? card('<p class="ch-empty">Could not load the history</p>') : !items.length ? card(`<p class="ch-empty">${st.state === 'ok' ? 'Items appear after the next valuation' : 'Loading…'}</p>`)
        : list([...show.map((x) => holdRow(a, x)), row({ t: steam && items.length > show.length ? `Show All ${items.length}` : 'Details', attrs: to('feed', { feed: a.feed }), cls: 'is-link', chev: true })])}`;
    };
    return `${card(`<div class="pad">${pts.length > 1 ? lineChart(pts, { l: 'Total', color: COL.blue }) : `<div class="ro"><span class="ro-l">Total</span>${big(moneyNum(total), 'zł', 'x34')}</div><p class="ch-empty">${auto.some(({ st }) => st.state === 'loading') ? 'Loading…' : 'The chart starts after the next daily valuation, around 9:50'}</p>`}</div>`)}
      ${seg(RANGES, R.inv, 'range', { w: 'inv' })}
      ${auto.sort((x) => (x.a.feed === 'xtb' ? -1 : 1)).map(block).join('')}
      ${manual.length ? sec('Other') + list(manual.map((a) => row({ t: esc(a.name), sub: a.asOf ? `Updated ${fmtDay(a.asOf)}` : '', v: assetValue(a) == null ? '' : zr(assetValue(a)), lead: tile('trend', COL.blue), attrs: to('asset', { id: a.id }) }))) : ''}`;
  },
});
registerPage('feed', {
  title: ({ feed }) => (feed === 'steam' ? 'Skins' : esc(feedAsset(feed)?.name || '')),
  right: ({ feed }) => { const a = feedAsset(feed); return a ? pill('Edit', act('editAsset', { id: a.id })) : ''; },
  render({ feed }) {
    const a = feedAsset(feed); if (!a) return missing();
    const st = inv(a), pts = inRange((st.days || []).map((d) => ({ date: d.date, v: d.v })), R.inv);
    return `${card(`<div class="pad">${pts.length > 1 ? lineChart(pts, { l: 'Value', color: feed === 'steam' ? COL.purple : COL.blue }) : `<div class="ro"><span class="ro-l">Value</span>${big(moneyNum(assetValue(a) || 0), 'zł', 'x34')}</div><p class="ch-empty">${st.state === 'ok' ? 'The chart starts after the next daily valuation' : 'Loading…'}</p>`}</div>`)}
      ${seg(RANGES, R.inv, 'range', { w: 'inv' })}
      ${list((st.items || []).map((x) => holdRow(a, x)))}
      ${note(feed === 'steam' ? `Your ${M.TOP_SKINS} most valuable items. Price is the cheapest CSFloat listing minus the 2% fee.` : 'Market price converted to złoty.')}`;
  },
});
registerPage('holding', {
  title: '',
  render({ feed, k }) {
    const a = feedAsset(feed); if (!a) return missing();
    const st = inv(a), x = (st.items || []).find((i) => i.name === k);
    if (!x) return st.state === 'ok' ? missing() : '<p class="ch-empty">Loading…</p>';
    const steam = feed === 'steam', s = splitSkin(k), pts = inRange(x.pts.map((p) => ({ date: p.date, v: p.unit })), R.inv), n = x.last.n, f = x.pts[0];
    const url = steam ? `https://csfloat.com/search?market_hash_name=${encodeURIComponent(k)}&sort_by=lowest_price` : '';
    return `<div class="pay-hero">${steam ? skinTile(a, k, 'xl') : stockTile(k, 'xl')}<h2>${esc(steam ? s.base : k)}</h2><p>${steam ? s.wear : `${String(+n.toFixed(4)).replace('.', ',')} shares`}</p></div>
      ${card(`<div class="pad">${pts.length > 1 ? lineChart(pts, { l: 'Price', color: steam ? COL.purple : COL.blue }) : `<div class="ro"><span class="ro-l">Price</span>${big(moneyNum(x.last.unit), 'zł', 'x34')}</div><p class="ch-empty">The chart starts after the next daily valuation</p>`}</div>`)}
      ${seg(RANGES, R.inv, 'range', { w: 'inv' })}
      ${list([row({ t: 'Value', v: zl(x.last.value) }), row({ t: steam ? 'Quantity' : 'Shares', v: String(+n.toFixed(4)).replace('.', ',') }), x.pts.length > 1 && row({ t: `Since ${longDay(f.date)}`, v: `<span class="${tone(x.last.unit - f.unit)}">${signedZl(x.last.unit - f.unit)} (${pct1((x.last.unit - f.unit) / f.unit)})</span>` }), row({ t: 'Price from', v: steam ? esc({ csfloat: 'CSFloat', skinport: 'Skinport', steam: 'Steam' }[x.last.src] || x.last.src || 'CSFloat') : 'Stock exchange' })])}
      ${steam ? list([row({ t: 'Open on CSFloat', attrs: act('link', { u: url }), cls: 'is-link', chev: false })]) : ''}`;
  },
});
registerPage('asset', {
  title: ({ id }) => esc(S.assets.find((a) => a.id === id)?.name || ''),
  right: ({ id }) => pill('Edit', act('editAsset', { id })),
  render({ id }) {
    const a = S.assets.find((x) => x.id === id); if (!a) return missing();
    const v = assetValue(a), d = a.baseValue != null && v != null ? v - a.baseValue : null;
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Value</span>${big(v == null ? '—' : moneyNum(v), 'zł', 'x34')}<span class="ro-s">${d != null ? `<span class="${tone(d)}">${signedZl(d)}${a.baseValue ? ` (${pct1(d / a.baseValue)})` : ''}</span>` : '&nbsp;'}</span></div></div>`)}
      ${list([a.baseDate && row({ t: 'First value', sub: longDay(a.baseDate), v: zl(a.baseValue) }), a.asOf && row({ t: 'Updated', v: longDay(a.asOf) })])}${wide('Update Value', act('editAsset', { id }))}`;
  },
});
/** Majątek teraz: ta sama liczba w Summary, na kontach i u góry wykresu. */
export const worthNow = () => withCurrentMonth(M.liveAccounts).total + M.investNow();
registerPage('networth', {
  title: 'Net Worth',
  render() {
    const H = (S.networth || []).filter((h) => h.total), pts = inRange(H.map((h) => ({ date: h.date, v: h.total })), R.nw);
    const parts = [['Cash', withCurrentMonth(M.liveAccounts).total, 'bank', COL.gray, to('accounts')], ...S.assets.filter((a) => a.kind !== 'account' && assetValue(a)).sort((a, b) => assetValue(b) - assetValue(a)).map((a) => [a.feed === 'steam' ? 'Skins' : esc(a.name), assetValue(a), a.feed === 'steam' ? 'game' : 'trend', a.feed === 'steam' ? COL.purple : COL.blue, FEEDS.includes(a.feed) ? to('feed', { feed: a.feed }) : to('asset', { id: a.id })])];
    const total = worthNow(), td = todayISO(); if (pts.length) { const z = pts[pts.length - 1]; if (z.date === td) z.v = total; else pts.push({ date: td, v: total }); }
    return `${card(`<div class="pad">${pts.length > 1 ? lineChart(pts, { l: 'Net worth now', color: COL.blue }) : `<div class="ro"><span class="ro-l">Net worth</span>${big(moneyNum(total), 'zł', 'x34')}</div><p class="ch-empty">The chart grows with every daily valuation</p>`}</div>`)}
      ${seg(RANGES, R.nw, 'range', { w: 'nw' })}
      ${sec('What It’s Made Of')}${list(parts.map(([t, v, ic, c, attrs]) => row({ t, sub: total > 0 ? `${Math.round((v / total) * 100)}%` : '', v: zr(v), lead: tile(ic, c), attrs })))}
      ${note('Valued once a day on the server.')}`;
  },
});

// ---------- Subskrypcje i stałe opłaty ----------
/** Rodzaje: [klucz, nazwa, opis, ikona, kolor]. Podział robi isSub (cash.js), Igor może go zmienić przy każdej opłacie. */
const FIXK = [
  ['must', 'Stałe opłaty', 'These have to be paid, so there is nothing to save here. Glow treats this money as gone from the first day of the month.', 'lock', COL.gray],
  ['sub', 'Subskrypcje', 'These you could cancel.', 'loop', COL.purple],
  ['once', 'Jednorazowe', 'Big costs planned for this month.', 'bolt', '#F08C00'],
  ['usual', 'Zwykle co miesiąc', 'Not in your plan, but you sent it in each of the last 3 months. Tap to leave it out this month.', 'house', COL.teal],
];
/** Kiedy opłata: ustalony dzień płatności jest pewny, dzień zgadnięty z poprzedniego miesiąca jest „około”. */
const recWhen = (x) => { const n = new Date(), d = n.getDate(), on = x.day && dayMonth(x.day, n.getMonth()), tx = x.tx || x.paidTx; return x.paid ? `Paid ${longDay(tx.date)}` : !x.day ? 'Not paid yet' : x.day < d ? `Expected ${on}, check it` : x.day === d ? 'Today' : x.fixedDay || x.r?.day ? `Due ${on}` : `Around ${on}`; };
const recRow = (x) => row({ t: esc(x.name || x.r.name), sub: recWhen(x), v: zl(x.amount), vcls: x.paid ? '' : 'ink', lead: x.r ? recTile(x.r) : tile('house', COL.teal), attrs: x.r ? to('recurring', { id: x.r.id }) : act('skipUsual', { key: x.key, name: x.name }), chev: true, after: x.paid ? `<span class="paid-i">${svg('tick', 18, 2.8)}</span>` : '' });
registerPage('subscriptions', {
  title: 'Fixed Payments',
  right: () => pill('Add', act('newRec')),
  render() {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const f = M.fixedNow(), now = M.ym(new Date()), seen = new Set(f.items.map((x) => x.id)), active = S.recurring.filter((r) => !isIncome(r) && M.recActive(r, now)), per = (l) => l.reduce((a, r) => a + recMonthly(r), 0), subs = active.filter(isSub);
    const later = S.recurring.filter((r) => !isIncome(r) && !seen.has(r.id) && (r.every ? !r.endsOn || r.endsOn >= now : (r.startsOn || '') >= now)).sort((a, b) => (a.startsOn || '').localeCompare(b.startsOn || '')), det = M.detectSubs();
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${f.due ? 'Almost spent this month' : MONTHS[+now.slice(5) - 1]}</span>${big(mr(f.due || f.paid), 'zł', 'x44')}<span class="ro-s">${f.due ? `${zr(f.paid)} of ${zr(f.total)} already paid` : 'Everything is paid'}</span></div>${splitBar([{ v: f.paid, c: FIX_C }, { v: f.due, c: FIX_H }], 'fat')}
        ${stats([['Stałe / month', zr(per(active.filter((r) => !isSub(r))))], ['Subskrypcje / month', zr(per(subs))]])}</div>`)}
      ${f.due ? note('The striped part has not left your account yet, but it will. That is why Glow takes it off what is really yours.') : ''}
      ${priceRows()}
      ${FIXK.map(([k, t, d]) => { const l = f.items.filter((x) => x.kind === k), g = f.by[k]; return l.length ? `${sec(t, `<span class="sec-v">${zr(g.total)}</span>`)}${list(l.map(recRow))}${note(k === 'sub' ? `${d} Together they cost ${zr(per(subs) * 12)} a year.` : d)}` : ''; }).join('')}
      ${later.length ? sec('Later') + list(later.map((r) => row({ t: esc(r.name), sub: [r.every ? (isSub(r) ? 'Subskrypcja' : 'Stała opłata') : 'Jednorazowo', r.startsOn && r.startsOn > now ? `${r.every ? 'from ' : ''}${monthYear(r.startsOn).toLowerCase()}` : r.every === 12 ? 'once a year' : ''].filter(Boolean).join(', '), v: zl(r.amount), lead: recTile(r), attrs: to('recurring', { id: r.id }) }))) : ''}
      ${det.length ? sec('Found in Your Payments') + det.map((s) => card(`${row({ t: esc(prettyName(s.name)), sub: s.months > 1 ? `In ${s.months} of the last months` : `Last paid ${fmtDay(s.last)}`, v: `about ${zr(s.amount)}`, lead: recTile({ name: s.name }) })}<div class="pad btns"><button class="btn-fill"${act('subAdd', { key: s.key, name: prettyName(s.name), amount: s.amount })}>Add</button><button class="btn-soft"${act('subSkip', { key: s.key })}>Not a Subscription</button></div>`, 'list')).join('') : ''}`;
  },
});
onAction('recKind', async ({ id }) => {
  const r = S.recurring.find((x) => x.id === id); if (!r) return; const cur = isSub(r) ? 'sub' : 'must';
  const kind = await choose({ title: r.name, text: 'What kind of payment is it?', items: [{ label: 'Stała opłata: it has to be paid', value: 'must', on: cur === 'must' }, { label: 'Subskrypcja: I could cancel it', value: 'sub', on: cur === 'sub' }] });
  if (!kind || kind === cur) return; r.kind = kind; M.budgetDirty(); renderNow(); updateDoc(userDoc('recurring', id), { kind }).catch(handleDbError);
});
registerPage('recurring', {
  title: '',
  right: ({ id }) => pill('Edit', act('editRec', { id })),
  render({ id }) {
    const r = S.recurring.find((x) => x.id === id); if (!r) return missing();
    const x = withCurrentMonth(M.upcomingList).find((u) => u.r.id === id), left = r.every ? M.monthsLeft(r.endsOn) : null, acc = S.assets.find((a) => a.id === r.accountId), inc = isIncome(r);
    const hist = exps().filter((t) => M.recMatches(r, t)).sort((a, b) => (a.date < b.date ? 1 : -1)), off = (S.plan.cancel || []).includes(id);
    const every = r.every === 12 ? 'Every year' : r.every ? 'Every month' : 'One time';
    const payLeft = left != null ? left + (x && !x.paid ? 1 : 0) : null;
    return `<div class="pay-hero">${recTile(r, 'xl')}<h2>${esc(r.name)}</h2>${big(`${inc ? '+' : ''}${moneyNum(r.amount)}`, 'zł', 'x44')}<p>${every}${x && !x.paid && x.day ? `, ${recWhen(x).replace(/^[A-Z]/, (c) => c.toLowerCase())}` : ''}</p></div>
      ${list([
        x && row({ t: 'This month', v: x.paid ? `Paid ${fmtDay(x.paidTx.date)}` : 'Not paid yet', vcls: x.paid ? 'is-in' : '', attrs: x.paid ? to('payment', { id: x.paidTx.id }) : '' }),
        !inc && r.every && row({ t: 'Type', v: isSub(r) ? 'Subskrypcja' : 'Stała opłata', attrs: act('recKind', { id }), chev: true }),
        !inc && row({ t: 'Account', v: acc ? esc(acc.name) : 'Default', attrs: act('editRec', { id }), chev: true }),
        r.startsOn && row({ t: r.every ? 'From' : 'When', v: monthYear(r.startsOn) }),
        r.endsOn && row({ t: 'Until', v: monthYear(r.endsOn) }),
        r.endsOn && payLeft != null && row({ t: 'Left to pay', sub: n1(payLeft, 'payment'), v: zl(payLeft * r.amount) }),
        r.every === 1 && !r.debt && row({ t: 'Per year', v: zl(r.amount * 12) }),
        r.every === 12 && row({ t: 'Per month', v: zl(recMonthly(r)) }),
        r.note && row({ t: 'Note', v: esc(r.note), cls: 'long' }),
      ])}
      ${!r.every && !inc && r.startsOn ? list([`<label class="row"><span class="row-in"><span class="row-t">Count as a ${+r.startsOn.slice(0, 4) - 1} cost<small>Then it doesn’t touch your ${r.startsOn.slice(0, 4)} savings</small></span><input type="checkbox" class="switch" data-change="recYear" data-id="${id}" ${recYear(r) === +r.startsOn.slice(0, 4) - 1 ? 'checked' : ''}></span></label>`]) : ''}
      ${!r.every && !inc && (r.startsOn || '') >= M.ym(new Date()) ? list([row({ t: 'Move or pay in parts', sub: 'See what it does to your cash', lead: tile('trend', COL.blue), attrs: to('move', { id }) })]) : ''}
      ${x && !x.paid ? wide('Mark as Paid', act('payNow', { id })) : ''}
      ${!inc && r.every && isSub(r) ? list([`<label class="row"><span class="row-in"><span class="row-t">Plan without it<small>${off ? `Adds ${zr(recMonthly(r) * 12)} a year to your plan` : 'See your plan if you cancel'}</small></span><input type="checkbox" class="switch" data-change="planOff" data-id="${id}" ${off ? 'checked' : ''}></span></label>`]) : ''}
      ${hist.length ? sec('Payments') + list(hist.slice(0, 12).map((t) => row({ t: longDay(t.date), v: zl(t.amount), attrs: to('payment', { id: t.id }) }))) : ''}`;
  },
});
onChange('planOff', (on, el) => { const set = new Set(S.plan.cancel || []); on ? set.add(el.dataset.id) : set.delete(el.dataset.id); S.plan.cancel = [...set]; renderNow(); M.savePlan(); });

// ---------- Cele ----------
export function goalInfo(g, sim, monthlyPlan) {
  const n = new Date(), saved = g.kind === 'cash' ? M.goalBase() : (g.saved || 0), target = g.target || 0, left = Math.max(0, target - saved);
  let eta = '', faster = '', need = null;
  if (target && !left) eta = 'Reached';
  else if (target && g.kind === 'cash') { const iv = S.goalsInvest ? M.investNow() : 0, hit = sim.rows.find((r) => r.cashP + iv >= target); eta = hit ? monthYear(hit.m) : 'Not within 2 years'; }
  else if (target && monthlyPlan > 0) eta = monthYear(M.ym(new Date(n.getFullYear(), n.getMonth() + Math.ceil(left / monthlyPlan), 1)));
  const fun = M.funMonthly();
  if (left && monthlyPlan > 0 && fun > 0) { const extra = Math.round(fun * 0.2), k = Math.ceil(left / monthlyPlan) - Math.ceil(left / (monthlyPlan + extra)); if (k >= 1) faster = `Spending 20% less on Przyjemności (about ${zr(extra)} a month) gets you there ${n1(k, 'month')} sooner.`; }
  if (left && g.deadline) { const [dy, dm] = g.deadline.split('-').map(Number); need = Math.ceil(left / Math.max(1, (dy - n.getFullYear()) * 12 + (dm - 1 - n.getMonth()))); }
  return { saved, target, left, pct: target ? Math.min(1, saved / target) : 0, eta, faster, need };
}
export function planNumbers() {
  const v = M.variableAverages(), sim = M.simulate(), y = sim.rows.slice(0, 12), r1 = y[0], mid = (f) => Math.round(y.reduce((a, r) => a + f(r), 0) / y.length);
  // „Zostaje co miesiąc”: średnia z najbliższych 12 miesięcy, bez wydatków jednorazowych (wypłata zmienia się co miesiąc razem z grafikiem)
  return { v, sim, base: mid((r) => r.inc - r.fixedB) - sim.dailyBase, plan: mid((r) => r.inc - r.fixedP) - sim.dailyPlan, r1 };
}
registerPage('goals', {
  title: 'Goals',
  right: () => pill('Add', act('newGoal')),
  render() {
    if (!S.all) return '';
    const { sim, plan } = planNumbers(), goals = [...S.goals].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), pre = M.goalPresets(), iv = M.investNow();
    return `${goals.length ? goals.map((g) => { const i = goalInfo(g, sim, plan); return `<button class="card goal"${to('goal', { id: g.id })}><span class="goal-h">${goalTile(g)}<b>${esc(g.name)}</b>${CHEV}</span><span class="goal-n">${big(mr(i.saved), i.target ? `of ${mr(i.target)} zł` : 'zł')}</span>${i.target ? bar(i.pct) : ''}<small>${i.target ? (i.eta === 'Reached' ? 'Reached' : i.eta ? `Expected: ${i.eta}` : 'Set aside money to see when') : 'Set a target amount'}</small></button>`; }).join('') : empty('flag', 'No Goals Yet', 'Add a car, a flat or a safety cushion.')}
      ${iv && goals.some((g) => g.kind === 'cash') ? list([`<label class="row"><span class="row-in"><span class="row-t">Count investments<small>${zr(iv)} on top of cash</small></span><input type="checkbox" class="switch" data-change="goalsInvest" ${S.goalsInvest ? 'checked' : ''}></span></label>`]) : ''}
      ${pre.length ? sec('Suggestions') + list(pre.map(([e, n]) => row({ t: esc(n), lead: goalTile({ name: n }), attrs: act('newGoal', { e, n }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>` }))) : ''}`;
  },
});
onChange('goalsInvest', (on) => { S.goalsInvest = on; renderNow(); setDoc(userDoc('meta', 'settings'), { goalsInvest: on }, { merge: true }).catch(handleDbError); });
registerPage('goal', {
  title: '',
  right: ({ id }) => pill('Edit', act('editGoal', { id })),
  render({ id }) {
    const g = S.goals.find((x) => x.id === id); if (!g) return missing();
    const { sim, plan } = planNumbers(), i = goalInfo(g, sim, plan);
    return `<div class="pay-hero">${goalTile(g, 'xl')}<h2>${esc(g.name)}</h2>${big(mr(i.saved), 'zł', 'x44')}<p>${i.target ? `of ${zr(i.target)}, ${Math.round(i.pct * 100)}%` : 'No target yet'}</p></div>
      ${i.target ? card(`<div class="pad">${bar(i.pct, i.pct >= 1 ? COL.green : COL.blue, 'fat')}</div>`) : ''}
      ${list([i.left && row({ t: 'Still to save', v: zr(i.left) }), i.eta && row({ t: 'Expected', v: i.eta }), g.deadline && row({ t: 'Deadline', v: monthYear(g.deadline) }), i.need && row({ t: 'Needed per month', v: zr(i.need), vcls: i.need > plan ? 'is-warn' : '' }), row({ t: 'Counted from', v: g.kind === 'cash' ? (S.goalsInvest ? 'Cash and investments' : 'Cash on accounts') : 'What you enter' })])}
      ${note(i.faster || (g.kind === 'manual' && i.eta && i.eta !== 'Reached' ? 'If everything left over each month goes here.' : ''))}
      ${/\bauto\b|samoch/.test(norm(g.name || '')) ? list([row({ t: 'Count the Car', sub: 'Monthly cost, loan and when you can afford it', lead: tile('car', COL.blue), attrs: to('car') })]) : ''}
      ${g.kind === 'manual' ? wide('Update Saved Amount', act('editGoal', { id })) : ''}`;
  },
});

// ---------- Plan ----------
registerPage('plan', {
  title: 'Plan',
  render() {
    if (!S.all) return '';
    const { v, sim, base, plan, r1 } = planNumbers(), at = (k) => sim.rows[k - 1], gain = plan - base, now = M.cashNow();
    const pts = [{ v: now, l: 'Today', full: 'Today' }, ...sim.rows.map((r) => ({ v: r.cashP, l: `${MON[+r.m.slice(5) - 1]} ${r.m.slice(0, 4)}`, full: monthYear(r.m), s: gain > 0 ? `As before: ${zr(r.cashB)}` : '' }))];
    const limited = v.rows.filter((r) => !M.limitOff().has(r.id)), tot = limited.reduce((s, r) => s + (S.plan.targets?.[r.id] || r.avg), 0);
    const once = S.recurring.filter((r) => !r.every && !isIncome(r) && (r.startsOn || '') >= M.ym(new Date()));
    const cancel = (S.plan.cancel || []).filter((id) => S.recurring.some((r) => r.id === id)).length;
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Left over each month</span>${big(mr(plan), 'zł', `x34 ${plan < 0 ? 'is-warn' : ''}`)}<span class="ro-s">${gain > 0 ? `If you keep to your limits, ${zr(gain)} more than now` : 'With your current spending'}</span></div>
        ${stats([6, 12, 24].map((k) => [`In ${k} months`, `${mr(at(k).cashP)} zł`, at(k).cashP < 0 ? 'is-warn' : '']))}</div>`)}
      ${card(`<div class="pad">${chart({ type: 'line', color: COL.blue, h: 160, pts, tick: (v) => (Math.abs(v) >= 100000 ? `${fmt1(v / 100000)}k` : mr(v)), second: gain > 0 ? { pts: [now, ...sim.rows.map((r) => r.cashB)] } : null, head: { l: 'Cash in 2 years', big: big(mr(at(24).cashP), 'zł'), s: gain > 0 ? '<span class="lgd"><i></i>Your plan</span><span class="lgd is-2"><i></i>As before</span>' : '' }, big: (x) => big(mr(x), 'zł') })}</div>`)}
      ${list([
        row({ t: 'Limits', v: `${zr(tot)} / month`, lead: tile('plan', COL.indigo), attrs: to('limits') }),
        row({ t: 'Fixed Payments', v: cancel ? `${cancel} switched off` : '', lead: tile('lock', COL.gray), attrs: to('subscriptions') }),
        row({ t: 'Goals', lead: tile('flag', COL.orange), attrs: to('goals') }),
        row({ t: 'Income', v: `${zr(r1.inc)} in ${MONTHS[+r1.m.slice(5) - 1].toLowerCase()}`, lead: tile('in', COL.green), attrs: to('income') }),
        row({ t: 'One-Time Expenses', v: once.length ? zr(once.reduce((s, r) => s + r.amount, 0)) : '', lead: tile('bolt', COL.red), attrs: to('oneoffs') }),
        row({ t: 'Cash Ahead', lead: tile('trend', COL.blue), attrs: to('forecast') }),
      ])}`;
  },
});
const MAIN3 = ['Jedzenie', 'Przyjemności', 'Zdrowie'];
registerPage('limits', {
  title: 'Limits',
  right: () => pill('Options', act('limitMenu')),
  render() {
    const v = M.variableAverages(), off = M.limitOff(), ord3 = (r) => { const i = MAIN3.indexOf(r.cat.name); return i < 0 ? 9 : i; };
    const on = v.rows.filter((r) => !off.has(r.id)).sort((a, b) => ord3(a) - ord3(b)), tot = on.reduce((s, r) => s + (S.plan.targets?.[r.id] || r.avg), 0), avg = on.reduce((s, r) => s + r.avg, 0);
    const free = S.cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && !isTripCat(c.id) && !on.some((r) => r.id === c.id));
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">All limits together</span>${big(mr(tot), 'zł', 'x34')}<span class="ro-s">${tot < avg ? `<span class="is-in">${zr(avg - tot)} less</span> than you usually spend` : 'About what you usually spend'}</span></div></div>`)}
      ${list(on.map((r) => { const own = S.plan.targets?.[r.id] || null; return `<label class="row">${catTile(r.id)}<span class="row-in"><span class="row-t">${esc(r.cat.name)}<small>Average ${zr(r.avg)}</small></span><span class="num-wrap ${own == null ? 'is-avg' : ''}"><input class="num-in" inputmode="decimal" value="${mr(own ?? r.avg)}" data-change="limit" data-id="${r.id}" aria-label="Limit for ${esc(r.cat.name)}"><i>zł</i></span></span></label>`; }))}
      ${nextLimitsRow()}
      ${S.plan.next?.month > M.ym(new Date()) ? '' : wide('Propose New Limits', to('newlimits'))}
      ${note('Clear the field to remove a limit. Gray amounts are your 6-month average. “Inne” also covers categories without a limit of their own.')}
      ${free.length ? sec('No Limit') + list(free.map((c) => row({ t: esc(c.name), lead: catTile(c.id), attrs: act('limitOn', { id: c.id }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>` }))) : ''}`;
  },
});
const setLimit = (id, val) => { S.plan.targets = { ...(S.plan.targets || {}), [id]: val }; renderNow(); M.savePlan(); };
onChange('limit', (val, el) => {
  const id = el.dataset.id;
  if (!val.trim()) { S.plan.off = [...new Set([...(S.plan.off || []), id])]; setLimit(id, null); toast(`${catById(id).name}: no limit`); return; }
  setLimit(id, parseAmount(val));
});
onAction('limitOn', ({ id }) => { S.plan.off = (S.plan.off || []).filter((x) => x !== id); setLimit(id, M.variableAverages().rows.find((r) => r.id === id)?.avg || 20000); });
onAction('limitMenu', async () => {
  const x = await choose({ items: [{ label: 'Propose New Limits', value: 's' }, { label: 'New Category', value: 'n' }, { label: 'Clear the Whole Plan', value: 'r', danger: true }] });
  if (x === 'n') M.openCatSheet(null, 'expense');
  if (x === 's') openPage('newlimits', {});
  if (x === 'r') { S.plan = { targets: Object.fromEntries(Object.keys(S.plan.targets || {}).map((k) => [k, null])), cancel: [], off: [], next: null }; renderNow(); M.savePlan(); }
});
/** Wypłata z godzin: co przyszło i czego się spodziewać. Godziny w miesiącu bez całego grafiku można wpisać samemu (widzi je też bot). */
registerPage('income', {
  title: 'Income',
  right: () => pill('Add', act('newRec', { type: 'income' })),
  render() {
    if (!S.all) return '';
    const c = M.cashNowPlan(), w = M.mainIncome(), rate = S.payRate || 3150, now = M.ym(new Date()), others = S.recurring.filter((r) => isIncome(r) && r.every && r.id !== w?.id);
    const got = new Map(); S.all.filter(isSalary).forEach((t) => got.set(t.date.slice(0, 7), (got.get(t.date.slice(0, 7)) || 0) + t.amount));
    const payOf = new Map(c.usual.map((r) => [r.m, r.items.find((x) => x.kind === 'pay')?.amount || 0])), months = Array.from({ length: 12 }, (_, i) => shiftMonth(now, i - 5)), next = c.usual.find((r) => payOf.get(r.m));
    const pts = months.map((m) => ({ v: got.get(m) || payOf.get(m) || null, l: MON[+m.slice(5) - 1][0], full: monthYear(m), s: got.has(m) ? 'Paid' : payOf.get(m) ? 'Expected' : '', on: got.has(m) }));
    const hoursRow = (m) => { const h = c.hours(m), own = S.hoursPlan[m], sub = h.est < 0.5 ? 'From your schedule' : own && h.plan ? 'Your number' : h.sched ? `${fmt1(h.sched)} h in the schedule, the rest is a guess` : 'A usual month'; return h.est < 0.5 ? row({ t: MONTHS[+m.slice(5) - 1], sub, v: `${fmt1(h.h)} h`, vsub: zr(h.h * rate), vcls: 'ink' }) : `<label class="row"><span class="row-in"><span class="row-t">${MONTHS[+m.slice(5) - 1]}<small>${sub}, ${zr(h.h * rate)}</small></span><span class="num-wrap ${own ? '' : 'is-avg'}"><input class="num-in" inputmode="decimal" value="${Math.round(h.h)}" data-change="planHours" data-m="${m}" aria-label="Hours in ${monthYear(m)}"><i>h</i></span></span></label>`; };
    return `${card(`<div class="pad">${chart({ pts, color: COL.green, h: 130, head: { l: next ? `Next pay, ${monthYear(next.m)}` : 'Pay', big: big(mr(next ? payOf.get(next.m) : 0), 'zł', 'x34'), s: 'Solid bars were paid, light ones are expected' }, big: (v) => big(mr(v), 'zł', 'x34') })}</div>`)}
      ${sec('Hours at DSC')}${list(Array.from({ length: 6 }, (_, i) => hoursRow(shiftMonth(now, i))))}
      ${note('Pay comes around the 10th of the next month. Working more in the holidays? Type the hours and every forecast follows, in the bot too. Clear the field to go back to the guess.')}
      ${list([`<label class="row"><span class="row-in"><span class="row-t">Pay per hour</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${moneyNum(rate)}" data-change="payRate" aria-label="Pay per hour"><i>zł</i></span></span></label>`])}
      ${others.length ? sec('Other Income') + list(others.map((r) => row({ t: esc(r.name), sub: r.startsOn && r.startsOn > now ? `From ${monthYear(r.startsOn).toLowerCase()}` : r.endsOn ? `Until ${monthYear(r.endsOn).toLowerCase()}` : 'Every month', v: zl(recMonthly(r)), lead: recTile(r), attrs: to('recurring', { id: r.id }) }))) : ''}`;
  },
});
onChange('planHours', (v, el) => { const m = el.dataset.m, h = Math.round((parseFloat(String(v).replace(',', '.')) || 0) * 10) / 10; if (h > 320) { toast('That is more than a month has'); renderNow(); return; } S.hoursPlan = { ...S.hoursPlan, [m]: h || null }; renderNow(); setDoc(userDoc('meta', 'settings'), { hoursPlan: { [m]: h || null } }, { merge: true }).catch(handleDbError); });
registerPage('oneoffs', {
  title: 'One-Time Expenses',
  right: () => pill('Add', act('newRec', { every: 0 })),
  render() {
    const l = S.recurring.filter((r) => !r.every && !isIncome(r)).sort((a, b) => (a.startsOn || '').localeCompare(b.startsOn || ''));
    return l.length ? list(l.map((r) => row({ t: esc(r.name), sub: r.startsOn ? monthYear(r.startsOn) : '', v: zl(r.amount), lead: recTile(r), attrs: (r.startsOn || '') >= M.ym(new Date()) ? to('move', { id: r.id }) : to('recurring', { id: r.id }) }))) + note('Tap one to move it or pay in parts.') : empty('bolt', 'Nothing Planned', 'Add big expenses you know are coming.');
  },
});
// ---------- Raporty ----------
onAction('period', async () => {
  const ps = M.summaryPeriods(), k = await choose({ title: 'Period', items: ps.map((p) => ({ label: p.label, value: p.key, on: p.key === (S.sumPeriod || 'last12') })) });
  if (k) { S.sumPeriod = k; renderNow(); }
});
onChange('sumFrom', (v) => { S.sumRange = { ...(S.sumRange || {}), from: v }; render(); });
onChange('sumTo', (v) => { S.sumRange = { ...(S.sumRange || {}), to: v }; render(); });
const NICE = { zabka: 'Żabka', bolt: 'Bolt', glovo: 'Glovo', 'glovo prime': 'Glovo Prime', apple: 'Apple', amazon: 'Amazon', 'amazon prime': 'Amazon Prime', xkom: 'x-kom', mediaexpert: 'Media Expert', mcdonalds: "McDonald's", lidl: 'Lidl', biedronka: 'Biedronka', netflix: 'Netflix', youtube: 'YouTube Premium', spotify: 'Spotify', steam: 'Steam', csfloat: 'CSFloat', 'uber eats': 'Uber Eats', 'uber one': 'Uber One', uber: 'Uber', disney: 'Disney+', anthropic: 'Claude', allegro: 'Allegro', zalando: 'Zalando', rossmann: 'Rossmann', carrefour: 'Carrefour', intercity: 'PKP Intercity', inpost: 'InPost' };
registerPage('reports', {
  title: 'Reports',
  render() {
    if (!S.all) return '';
    const per = periodNow(), pick = periodPick(per);
    const custom = per.key === 'custom' ? list([['From', per.from, 'sumFrom'], ['To', per.to, 'sumTo']].map(([l, v, c]) => `<label class="row"><span class="row-in"><span class="row-t">${l}</span><input type="date" class="date-in" value="${v}" data-change="${c}"></span></label>`)) : '';
    const top0 = `<div class="under-title">${pick}</div>${custom}`;
    if (!per.months.length) return `${top0}${empty('chart', 'No Payments', 'Nothing in this period.')}`;
    const W = S.all.filter((t) => t.date >= per.from && t.date <= per.to), days = dayDiff(per.from, per.to) + 1, nM = per.byMonth ? Math.max(1, per.months.length) : Math.max(days / 30.44, 1 / 30.44);
    const exp = W.filter((t) => t.type === 'expense' && cost(t) > 0), inc = W.filter((t) => t.type === 'income' && cost(t) > 0), E = sum(exp), I = sum(inc), saved = I - E;
    const fx = sum(exp.filter((t) => isFixedCat(t.categoryId))), tr = sum(exp.filter((t) => isTripCat(t.categoryId))), BIG = 100000;
    const cats = new Map(); exp.forEach((t) => { const id = rootId(t.categoryId), c = cats.get(id) || { id, sum: 0 }; c.sum += cost(t); cats.set(id, c); });
    const catL = bySum(cats);
    const months = per.months.map((m) => ({ m, e: sum(exp.filter((t) => t.date.startsWith(m))), i: sum(inc.filter((t) => t.date.startsWith(m))) }));
    const mer = new Map(); exp.forEach((t) => { const k = placeKey(t), g = mer.get(k) || { k, name: NICE[k] || placeName(t), sum: 0, n: 0 }; g.sum += cost(t); g.n++; mer.set(k, g); });
    const places = bySum(mer).slice(0, 8), often = [...mer.values()].sort((a, b) => b.n - a.n).slice(0, 5), biggest = [...exp].sort((a, b) => cost(b) - cost(a)).slice(0, 5), small = exp.filter((t) => cost(t) < 3000);
    const wd = [0, 0, 0, 0, 0, 0, 0]; exp.filter((t) => cost(t) <= BIG).forEach((t) => { wd[new Date(t.date + 'T12:00:00').getDay()] += cost(t); });
    const topWd = wd.indexOf(Math.max(...wd)), dear = [...months].sort((a, b) => b.e - a.e)[0], cheap = [...months].filter((x) => x.e).sort((a, b) => a.e - b.e)[0];
    const rate = S.payRate || 3150, work = per.months.map((m) => ({ m, h: hrs(workShifts(m)) })).filter((x) => x.h > 0), wh = work.reduce((s, x) => s + x.h, 0);
    const incC = new Map(); inc.forEach((t) => { const c = incC.get(t.categoryId) || { id: t.categoryId, sum: 0 }; c.sum += cost(t); incC.set(t.categoryId, c); });
    return `${top0}
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">${per.byMonth ? 'Spent per month' : `Spent in ${n1(days, 'day')}`}</span>${big(mr(per.byMonth ? E / nM : E), 'zł', 'x34')}<span class="ro-s">${fmtDay(per.from)} – ${fmtDay(per.to)}</span></div>
        ${stats([['Income', zr(I)], ['Spent', zr(E)], [saved >= 0 ? 'Saved' : 'Over income', zr(Math.abs(saved)), saved >= 0 ? 'is-in' : 'is-warn'], ['Saving rate', `${I ? Math.round((saved / I) * 100) : 0}%`]])}</div>`)}
      ${months.length > 1 ? card(`<div class="pad">${chart({ pts: months.map((x) => ({ v: x.e, l: MON[+x.m.slice(5) - 1][0], full: monthYear(x.m), s: `Income ${zr(x.i)}, <span class="${tone(x.i - x.e)}">${signedZl(x.i - x.e, true)}</span>`, on: true, go: { d: 'yearMonth', p: { m: x.m } } })), color: COL.green, h: 140, head: { l: 'Month by month', big: big(mr(E), 'zł'), s: 'Tap a month to open it' }, big: (v) => big(mr(v), 'zł') })}</div>`) : ''}
      ${sec('Categories')}${list(catL.map((c) => row({ t: esc(catById(c.id).name), sub: `${Math.max(1, Math.round((c.sum / E) * 100))}%${per.byMonth ? `, ${zr(c.sum / nM)} a month` : ''}`, v: zr(c.sum), lead: catTile(c.id), attrs: to('category', { id: c.id, per: 1 }) })))}
      ${list([row({ t: 'Everyday', v: zr(E - fx - tr) }), row({ t: 'Fixed', v: zr(fx) }), tr && row({ t: 'Trips', v: zr(tr) }), row({ t: 'Without big purchases', sub: 'Over 1 000 zł each', v: `${zr(sum(exp.filter((t) => cost(t) <= BIG)) / nM)} / month` })])}
      ${sec('Where It Goes')}${list(places.map((g) => row({ t: esc(g.name), sub: n1(g.n, 'payment'), v: zr(g.sum), attrs: to('merchant', { key: g.k, per: 1 }) })))}
      ${sec('Most Often')}${list(often.map((g) => row({ t: esc(g.name), sub: `About ${zr(g.sum / g.n)} each`, v: `${g.n}×`, attrs: to('merchant', { key: g.k, per: 1 }) })))}
      ${sec('Largest Payments')}${list(biggest.map((t) => payRow(t, 'date')))}
      ${incC.size ? sec('Income') + list(bySum(incC).map((c) => row({ t: esc(catById(c.id).name), sub: per.byMonth ? `${zr(c.sum / nM)} a month` : '', v: zr(c.sum), lead: catTile(c.id), attrs: to('category', { id: c.id, per: 1 }) }))) : ''}
      ${work.length ? sec('Work') + list([row({ t: 'Hours', v: hFmt(wh) }), row({ t: 'Pay from the schedule', v: zr(wh * rate) }), I && row({ t: 'Share of income', v: `${Math.round(((wh * rate) / I) * 100)}%` })]) : ''}
      ${sec('Good to Know')}${list([row({ t: 'Payments under 30 zł', sub: `${small.length} of them`, v: zr(sum(small)) }), row({ t: 'Most expensive day', sub: 'Without payments over 1 000 zł', v: WDAYS[topWd] }), months.length > 1 && row({ t: 'Most expensive month', sub: monthYear(dear.m), v: zr(dear.e), attrs: act('yearMonth', { m: dear.m }), chev: true }), months.length > 1 && cheap && row({ t: 'Cheapest month', sub: monthYear(cheap.m), v: zr(cheap.e), attrs: act('yearMonth', { m: cheap.m }), chev: true })])}
      ${note('Transfers between your own accounts don’t count.')}`;
  },
});

// ---------- Kategorie (ustawienia) i import ----------
registerPage('categories', {
  title: 'Categories',
  right: () => pill('Add', act('newCat', { type: 'expense' })),
  render() {
    const one = (c, sub) => row({ t: esc(c.name), v: c.fixed && !sub ? 'fixed' : '', lead: catTile(c.id, sub ? 'sm' : ''), attrs: act('editCat', { id: c.id }), chev: true, cls: sub ? 'is-sub' : '' });
    const roots = (type) => S.cats.filter((c) => (c.type || 'expense') === type && !c.hidden && !c.parentId);
    const hidden = S.cats.filter((c) => c.hidden);
    return `${roots('expense').map((r) => list([one(r), ...subsOf(r.id).map((s) => one(s, true))])).join('')}${sec('Income', link('Add', act('newCat', { type: 'income' })))}${list(roots('income').map((c) => one(c)))}${hidden.length ? sec('Hidden') + list(hidden.map((c) => one(c))) : ''}`;
  },
});
registerPage('statements', {
  title: 'Bank Statements',
  render() {
    const accs = S.assets.filter((a) => a.kind === 'account' && a.auto);
    return `${list(accs.map((a) => row({ t: esc(a.name), v: a.asOf ? longDay(a.asOf) : '', lead: tile('bank', COL.gray) })))}
      ${note(accs.length ? 'Date of the last imported statement.' : '')}
      <label class="wide-btn is-fill">Choose Files<input type="file" id="import-file" accept=".csv,text/csv" multiple hidden></label>
      ${note('PKO: History, choose the dates since the last import, download as CSV. Add the Revolut statement too. Pick all files at once, duplicates are skipped.')}
      ${list([row({ t: 'Send From iPhone', sub: 'Share a statement straight from the bank app', lead: tile('phone', COL.dark), attrs: to('stshort') })])}`;
  },
  bind(v) { v.querySelector('#import-file').addEventListener('change', (e) => M.startImport([...e.target.files])); },
});
registerPage('import', {
  title: 'Import',
  right: () => (S.imp ? pill('Import', act('impGo')) : ''),
  render() {
    const p = S.imp;
    if (!p) return empty('down', 'Nothing to Import', 'Choose files in Bank Statements.');
    const nNew = p.groupList.reduce((s, g) => s + g.rows.length, 0), miss = p.groupList.filter((g) => g.include && !g.cat).length;
    const total = p.groupList.filter((g) => g.include).reduce((s, g) => s + g.rows.length, 0) + p.transfers.length + p.matched.length;
    const opts = (type, sel) => `<option value="">Choose a category</option>` + S.cats.filter((c) => c.type === type && !c.hidden && !c.parentId).flatMap((r) => [r, ...subsOf(r.id)]).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.parentId ? '\u00a0\u00a0\u00a0' : ''}${esc(c.name)}</option>`).join('');
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${esc(p.accounts.join(', '))}</span>${big(nNew, nNew === 1 ? 'new payment' : 'new payments', 'x34')}<span class="ro-s">${fmtDay(p.from)} – ${fmtDay(p.to)}</span></div></div>`)}
      ${list([row({ t: 'Match your entries', v: `${p.matched.length}` }), row({ t: 'Own transfers and cash', v: `${p.transfers.length}` }), row({ t: 'Already imported', v: `${p.already}` })])}
      ${p.groupList.length ? sec('Places') + note(miss ? `${n1(miss, 'place')} without a category, at the top. Your choice is remembered.` : 'Your choice is remembered for next time.') + list(p.groupList.map((g, i) => `<div class="row imp ${g.include ? '' : 'is-off'}"><input type="checkbox" class="tick" data-change="impOn" data-i="${i}" ${g.include ? 'checked' : ''} aria-label="Import ${esc(g.name)}"><span class="row-in"><span class="row-t">${esc(prettyName(g.name))}<small>${n1(g.rows.length, 'payment')}, ${g.type === 'income' ? '+' : ''}${zl(sum(g.rows))}</small></span><select data-change="impCat" data-i="${i}" class="sel ${g.cat ? '' : 'need'}" aria-label="Category">${opts(g.type, g.cat)}</select></span></div>`)) : ''}
      <button class="wide-btn is-fill" id="imp-go"${act('impGo')}>${miss ? `Choose ${n1(miss, 'Category', 'Categories')}` : `Import ${n1(total, 'Payment')}`}</button>${wide('Cancel', act('impCancel'), 'is-danger')}`;
  },
});
onChange('impOn', (on, el) => { S.imp.groupList[+el.dataset.i].include = on; renderNow(); });
onChange('impCat', (v, el) => { S.imp.groupList[+el.dataset.i].cat = v || null; el.blur(); renderNow(); });
onAction('impGo', () => M.runImport());
onAction('impCancel', () => { S.imp = null; back(); });

// ---------- Akcje ----------
onAction('editTx', ({ id }) => { const t = M.findTx(id); if (t?.splitTotal || t?.splitOf) { toast('Put the payment back together to edit it'); return; } M.openTxSheet({ tx: t }); });
onAction('delTx', async ({ id }) => { if (!await ask('Delete this payment?', 'Delete Payment')) return; back(); setTimeout(() => M.deleteTx(id), 350); });
onAction('rate', async ({ id }) => {
  const t = M.findTx(id); if (!t) return;
  const v = await choose({ title: 'Czy ten wydatek był potrzebny?', items: [5, 4, 3, 2, 1].map((n) => ({ label: NEC[n][0], value: n, on: t.necessity === n })) });
  if (!v) return;
  t.necessity = v; renderNow();
  updateDoc(userDoc('transactions', id), { necessity: v }).catch(handleDbError);
});
/** Wpływ, który zwraca część zakupu: przelew od znajomych, zwrot ze sklepu o innej nazwie. */
onAction('refundPick', async ({ id }) => {
  const t = M.findTx(id); if (!t) return;
  const now = S.refunds.of.get(id)?.id, from = addDays(t.date, -60), to2 = addDays(t.date, 14);
  const l = (S.all || []).filter((q) => q.type === 'expense' && q.date >= from && q.date <= to2 && (q.id === now || cost(q) >= t.amount)).sort((a, b) => (b.id === now) - (a.id === now) || Math.abs(dayDiff(a.date, t.date)) - Math.abs(dayDiff(b.date, t.date)) || cost(b) - cost(a)).slice(0, 8);
  const v = await choose({ title: 'Money back for', text: l.length ? '' : 'No payment big enough in the last 60 days.', items: [...l.map((q) => ({ label: `${prettyName(q.merchant || q.note || catById(q.categoryId).name)}, ${zl(q.amount)}, ${fmtDay(q.date)}`, value: q.id, on: q.id === now })), ...(now ? [{ label: 'Nothing', value: 'none' }] : [])] });
  if (!v || v === now) return;
  updateDoc(userDoc('transactions', id), { refundOf: v }).then(() => { M.budgetDirty(); toast(v === 'none' ? 'Counts as income' : 'Taken off that payment'); }).catch(handleDbError);
});
onAction('review', async ({ id, same }) => { await M.resolveReview(id, same); });
onAction('editCat', ({ id }) => M.openCatSheet(S.cats.find((c) => c.id === id)));
onAction('newCat', ({ type }) => M.openCatSheet(null, type || 'expense'));
onAction('editAsset', ({ id }) => M.openAssetSheet(S.assets.find((a) => a.id === id)));
onAction('newAsset', ({ kind }) => M.openAssetSheet(null, kind));
onAction('editRec', ({ id }) => M.openRecSheet(S.recurring.find((r) => r.id === id)));
onAction('newRec', (p) => M.openRecSheet(null, p));
onAction('payNow', ({ id }) => { const r = S.recurring.find((x) => x.id === id); if (r) M.openTxSheet({ prefill: { amount: (r.amount / 100).toFixed(2), note: r.name, cat: M.CAT_FOR_REC(r) } }); });
onAction('subAdd', async ({ key, name, amount }) => { try { await addDoc(userCol('recurring'), { name, emoji: '🔁', amount, every: 1, type: 'expense', startsOn: null, endsOn: null, match: key, order: S.recurring.length }); toast('Added'); } catch (e) { handleDbError(e); } });
onAction('subSkip', ({ key }) => { S.ignoredSubs = [...new Set([...(S.ignoredSubs || []), key])]; renderNow(); setDoc(userDoc('meta', 'settings'), { ignoredSubs: S.ignoredSubs }, { merge: true }).catch(handleDbError); });
onAction('editGoal', ({ id }) => M.openGoalSheet(S.goals.find((g) => g.id === id)));
onAction('newGoal', ({ e, n }) => M.openGoalSheet(null, { emoji: e, name: n }));
onAction('link', ({ u }) => window.open(u, '_blank', 'noopener'));
