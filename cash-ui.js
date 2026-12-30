// ===== Glow – co będzie z pieniędzmi: Cash Ahead, nowe limity, zmiany cen, kto komu wisi, świeżość danych =====
import { S, esc, todayISO, addDays, dayDiff, parseAmount, MONTHS, MON, fmtDay, longDay, fmt1, catById, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, choose, ask, cost, workShifts, dayMonth, okWeight } from './core.js';
import { setDoc, updateDoc } from './fs.js';
import * as M from './money.js';
import { monthYear, txName } from './money-ui.js';
import { everydayFilter, firstBelow, lowPoint, lowWith, pickCut, proposeLimits, usualSpend, ymAdd } from './cash.js';
import { netTx } from './budget.js';
import { COL, tile, catTile, recTile, mr, zl, zr, signedZl, tone, to, act, big, row, card, list, sec, link, note, pill, wide, empty, seg, chart, onChange } from './ui.js';

const inMonth = (m) => MONTHS[+m.slice(5) - 1].toLowerCase(), cap = (s) => s[0].toUpperCase() + s.slice(1);
const GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const axis = (v) => (Math.abs(v) >= 100000 ? `${v < 0 ? '−' : ''}${fmt1(Math.abs(v) / 100000)}k` : mr(v));

// ---------- Cash Ahead ----------
const CA = { mode: 'usual', n: 12 };
onAction('cashMode', ({ k }) => { CA.mode = k; renderNow(); });
const year = (c, k = CA.mode, n = 12) => c[k].slice(0, n + 1);
onAction('cashLen', () => { CA.n = CA.n === 12 ? 24 : 12; renderNow(); });
/** Krótko o prognozie: do Summary, okna zakupu i bota. */
export function cashAlert() {
  if (!S.all || !S.assets.some((a) => a.kind === 'account' && a.value != null)) return null;
  const c = M.cashNowPlan(), a = lowPoint(year(c, 'usual')), b = lowPoint(year(c, 'limits'));
  return a.v < 0 ? { usual: a, limits: b, first: firstBelow(year(c, 'usual')) } : null;
}
const once = () => S.recurring.filter((r) => !r.every && r.type !== 'income' && r.startsOn && r.startsOn.slice(0, 7) >= todayISO().slice(0, 7));
/** Najbliższy termin i najmniejsza liczba rat, przy których gotówka nie spada poniżej zera: { to, parts } albo null. */
export function bestMove(r, mode = CA.mode) {
  const from = r.startsOn.slice(0, 7);
  for (let k = 0; k <= 9; k++) for (let parts = 1; parts <= 6; parts++) for (let d = 0; d <= k; d++) {
    if (d + (parts - 1) !== k) continue;
    if (lowPoint(year(M.cashNowPlan({ [r.id]: { to: ymAdd(from, d), parts } }), mode)).v >= 0) return { to: ymAdd(from, d), parts };
  }
  return null;
}
const moveText = (x, from) => (x.parts > 1 ? `${x.parts} parts from ${inMonth(x.to)}` : x.to === from ? `pay in ${inMonth(x.to)}` : `move it to ${inMonth(x.to)}`);
const KIND = { pay: ['work', COL.indigo], inc: ['in', COL.green], daily: ['cart', COL.blue], bill: ['loop', COL.purple], once: ['bolt', '#F08C00'] };
function itemRow(x, m) {
  const r = S.recurring.find((q) => q.id === x.id), plus = x.kind === 'pay' || x.kind === 'inc';
  const t = x.kind === 'daily' ? 'Everyday spending' : x.kind === 'pay' ? 'Pay from DSC' : esc(x.name);
  const sub = x.kind === 'pay' ? `${cap(inMonth(ymAdd(m, -1)))}: ${x.h} h${x.est ? ', partly a guess' : ''}` : x.kind === 'daily' ? (CA.mode === 'usual' ? 'Like in the last 3 months' : 'Within your limits') : x.usual ? `Usually ${plus ? 'comes' : 'sent'} around ${dayMonth(x.day, +m.slice(5) - 1)}` : x.parts ? `Part ${x.part} of ${x.parts}` : x.full ? 'Once a year' : x.every ? 'Yearly, spread over months' : '';
  return row({ t, sub, v: `${plus ? '+' : ''}${zr(x.amount)}`, vcls: plus ? 'is-in' : 'ink', lead: r && x.kind !== 'pay' ? recTile(r) : tile(x.usual && !plus ? 'house' : KIND[x.kind][0], x.usual && !plus ? COL.teal : KIND[x.kind][1]), attrs: x.usual ? act('skipUsual', { key: x.key, name: x.name }) : x.kind === 'pay' ? to('income') : x.kind === 'daily' ? to('limits') : x.kind === 'once' ? to('move', { id: x.id }) : r ? to('recurring', { id: x.id }) : '', chev: true });
}
registerPage('forecast', {
  title: 'Cash Ahead',
  render() {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    if (!S.assets.some((a) => a.kind === 'account' && a.value != null)) return empty('trend', 'No Account Balance', 'Import a bank statement or add an account first.') + wide('Open Accounts', to('accounts'), 'is-fill');
    const c = M.cashNowPlan(), rows = year(c, CA.mode, CA.n), low = lowPoint(rows), now = M.cashNow(), bad = low.v < 0, costs = once().filter((r) => r.startsOn.slice(0, 7) <= rows.at(-1).m).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1)), before = costs.filter((r) => r.startsOn.slice(0, 7) <= low.m);
    const pts = [{ v: now, l: 'Now', full: 'Today' }, ...rows.map((r) => ({ v: r.end, l: MON[+r.m.slice(5) - 1][0], full: monthYear(r.m), s: `<span class="${tone(r.net)}">${signedZl(r.net, true)}</span> that month`, go: { o: 'cashmonth', p: { m: r.m } } }))];
    const out = rows.slice(1).reduce((s, r) => s + r.bills + r.daily, 0) / (rows.length - 1), other = lowPoint(year(c, CA.mode === 'usual' ? 'limits' : 'usual', CA.n));
    return `${seg([['usual', 'As Usual'], ['limits', 'With My Limits']], CA.mode, 'cashMode')}
      ${card(`<div class="pad">${chart({ type: 'line', color: bad ? COL.red : COL.green, h: 180, pts, tick: axis, goal: bad ? 0 : null, head: { l: bad ? `Lowest point, ${monthYear(low.m).toLowerCase()}` : 'Lowest point', big: big(mr(low.v), 'zł', `x44 ${bad ? 'is-warn' : ''}`), s: bad ? 'Below zero if nothing changes' : monthYear(low.m) }, big: (v) => big(mr(v), 'zł', `x44 ${v < 0 ? 'is-warn' : ''}`) })}</div>`)}
      ${note(CA.mode === 'usual' ? `Everyday spending ${zr(c.daily.usual)} a month, your average from the last 3 months. ${other.v > low.v + 5000 ? `With your limits the lowest point is ${zr(other.v)}.` : ''}` : `Everyday spending ${zr(c.daily.limits)} a month, because you stay within your limits. At your usual pace the lowest point is ${zr(other.v)}.`)}
      ${bad && (before.length || other.v > low.v + 5000) ? sec('What Helps') + list([CA.mode === 'usual' && other.v > low.v + 5000 && row({ t: 'Stay within your limits', sub: `Lowest point ${zr(other.v)}`, lead: tile('plan', COL.indigo), attrs: act('cashMode', { k: 'limits' }), chev: true }), ...before.map((r) => { const x = bestMove(r); return row({ t: esc(r.name), sub: x ? cap(moveText(x, r.startsOn.slice(0, 7))) : 'Not enough on its own', v: zr(r.amount), lead: recTile(r), attrs: to('move', { id: r.id }) }); })]) + (before.length ? note('Tap a cost to see what happens when you move it or pay in parts.') : '') : ''}
      ${sec('Month by Month', link(CA.n === 12 ? 'Show 2 Years' : 'Show 1 Year', act('cashLen')))}${list(rows.map((r, i) => row({ t: `${MONTHS[+r.m.slice(5) - 1]}${i && r.m.slice(5) === '01' ? ` ${r.m.slice(0, 4)}` : ''}`, sub: i ? `+${mr(r.inc)}, −${mr(r.bills + r.daily + r.once)}` : 'What is left of this month', v: zr(r.end), vsub: `<span class="${tone(r.net)}">${signedZl(r.net, true)}</span>`, vcls: `ink ${r.end < 0 ? 'is-warn' : ''}`, attrs: to('cashmonth', { m: r.m }) })))}
      ${sec('Counted From')}${list([
        row({ t: 'Cash today', v: zr(now), lead: tile('bank', COL.gray), attrs: to('accounts') }),
        row({ t: 'Pay', sub: 'Hours from your schedule', v: `${zr(rows[1].items.find((x) => x.kind === 'pay')?.amount || 0)}`, lead: tile('work', COL.indigo), attrs: to('income') }),
        row({ t: 'Fixed payments', sub: 'Every month', v: zr(rows[1].bills), lead: tile('lock', COL.gray), attrs: to('subscriptions') }),
        row({ t: 'One-time expenses', v: costs.length ? zr(costs.reduce((s, r) => s + r.amount, 0)) : '', lead: tile('bolt', '#F08C00'), attrs: to('oneoffs') }),
        out > 0 && row({ t: 'Without any pay', sub: 'How long your cash would last', v: now > 0 ? `${fmt1(now / out)} months` : '0 months', lead: tile('shield', COL.teal) }),
      ])}
      ${note('Investments are not counted. The bot uses the same numbers.')}`;
  },
});
onAction('skipUsual', async ({ key, name }) => { const m = todayISO().slice(0, 7); if (!await ask(`No ${name} this month?`, 'Leave It Out', 'It will no longer be counted in this month’s forecast.')) return; S.plan = { ...S.plan, skipUsual: [...(S.plan.skipUsual || []).filter((x) => x.slice(0, 7) >= addDays(`${m}-01`, -1).slice(0, 7)), `${m}:${key}`] }; renderNow(); M.savePlan(); });
registerPage('cashmonth', {
  title: ({ m }) => monthYear(m),
  render({ m }) {
    if (!S.all) return '';
    const r = M.cashNowPlan()[CA.mode].find((x) => x.m === m); if (!r) return empty('trend', 'Nothing Here', '');
    const inc = r.items.filter((x) => x.kind === 'pay' || x.kind === 'inc'), out = r.items.filter((x) => !inc.includes(x));
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Cash at the end</span>${big(mr(r.end), 'zł', `x44 ${r.end < 0 ? 'is-warn' : ''}`)}<span class="ro-s">Starts with ${zr(r.start)}, <span class="${tone(r.net)}">${signedZl(r.net, true)}</span></span></div></div>`)}
      ${sec('In', `<span class="sec-v">${zr(r.inc)}</span>`)}${inc.length ? list(inc.map((x) => itemRow(x, m))) : card('<p class="ch-empty">No more income this month</p>')}
      ${sec('Out', `<span class="sec-v">${zr(r.bills + r.once + r.daily)}</span>`)}${out.length ? list(out.map((x) => itemRow(x, m))) : card('<p class="ch-empty">Nothing planned</p>')}`;
  },
});

// ---------- Przesuń albo rozłóż wydatek ----------
const MV = {};
onAction('mvTo', ({ to: m }) => { MV.to = m; renderNow(); });
onAction('mvParts', ({ k }) => { MV.parts = +k; renderNow(); });
registerPage('move', {
  title: '',
  enter: ({ id }) => { const r = S.recurring.find((x) => x.id === id); Object.assign(MV, { id, to: r?.startsOn?.slice(0, 7) || todayISO().slice(0, 7), parts: 1 }); },
  right: ({ id }) => pill('Edit', act('editRec', { id })),
  render({ id }) {
    const r = S.recurring.find((x) => x.id === id); if (!r || r.every) return empty('bolt', 'Not a One-Time Cost', 'It may have been changed already.');
    if (!S.all) return '';
    if (MV.id !== id) PAGE_ENTER(id);
    const cur = todayISO().slice(0, 7), from = r.startsOn.slice(0, 7), first = from < cur ? cur : from, months = Array.from({ length: 9 }, (_, i) => ymAdd(first, i)), same = MV.to === from && MV.parts === 1;
    const was = year(M.cashNowPlan()), is = same ? was : year(M.cashNowPlan({ [id]: { to: MV.to, parts: MV.parts } })), a = lowPoint(was), b = lowPoint(is), tip = bestMove(r), part = Math.round(r.amount / MV.parts);
    const pts = is.map((x) => ({ v: x.end, l: MON[+x.m.slice(5) - 1][0], full: monthYear(x.m), s: same ? '' : `Now ${zr(was.find((q) => q.m === x.m).end)}` }));
    return `<div class="pay-hero">${recTile(r, 'xl')}<h2>${esc(r.name)}</h2>${big(mr(r.amount), 'zł', 'x44')}<p>${MV.parts > 1 ? `${MV.parts} × ${zr(part)}, ${inMonth(MV.to)} to ${inMonth(ymAdd(MV.to, MV.parts - 1))}` : monthYear(MV.to)}</p></div>
      ${sec('When')}<div class="chips-row">${months.map((m) => `<button class="sub-chip ${m === MV.to ? 'active' : ''}"${act('mvTo', { to: m })}>${MONTHS[+m.slice(5) - 1]}</button>`).join('')}</div>
      ${sec('Pay In')}${seg([1, 2, 3, 4, 6, 10].map((k) => [k, k === 1 ? 'One' : `${k}`]), MV.parts, 'mvParts')}
      ${card(`<div class="pad">${chart({ type: 'line', color: b.v < 0 ? COL.red : COL.green, h: 150, pts, tick: axis, goal: b.v < 0 || a.v < 0 ? 0 : null, second: same ? null : { pts: was.map((x) => x.end) }, head: { l: `Lowest point, ${inMonth(b.m)}`, big: big(mr(b.v), 'zł', `x34 ${b.v < 0 ? 'is-warn' : ''}`), s: same ? 'As planned now' : `Now it is ${zr(a.v)}, ${inMonth(a.m)}` }, big: (v) => big(mr(v), 'zł', `x34 ${v < 0 ? 'is-warn' : ''}`) })}</div>`)}
      ${same && a.v < 0 ? note(tip ? `To stay above zero: ${moveText(tip, from)}.` : 'Moving this one is not enough. Try your limits or hours as well.') : b.v >= 0 && !same ? note('With this change your cash stays above zero.') : ''}
      ${!same ? wide('Save This Plan', act('mvSave', { id }), 'is-fill') : tip && a.v < 0 && (tip.to !== from || tip.parts > 1) ? wide(`Try It: ${cap(moveText(tip, from))}`, act('mvTry', tip)) : ''}`;
  },
});
const PAGE_ENTER = (id) => { const r = S.recurring.find((x) => x.id === id); Object.assign(MV, { id, to: r.startsOn.slice(0, 7), parts: 1 }); };
onAction('mvTry', (x) => { Object.assign(MV, x); renderNow(); });
onAction('mvSave', async ({ id }) => {
  const r = S.recurring.find((x) => x.id === id); if (!r) return;
  const old = { amount: r.amount, every: r.every || 0, startsOn: r.startsOn, endsOn: r.endsOn || null, forYear: r.forYear ?? null }, n = MV.parts;
  const up = n > 1 ? { amount: Math.round(r.amount / n), every: 1, startsOn: MV.to, endsOn: ymAdd(MV.to, n - 1) } : { startsOn: MV.to };
  try { await updateDoc(userDoc('recurring', id), up); back(); toast(n > 1 ? `Planned in ${n} parts` : `Moved to ${inMonth(MV.to)}`, 6000, () => updateDoc(userDoc('recurring', id), old).catch(handleDbError)); } catch (e) { handleDbError(e); }
});

// ---------- Nowe limity na miesiąc ----------
const NL = { k: 'mid', own: {}, m: null };
/** Miesiąc, na który warto teraz ustawić limity: od 25. następny, do 5. bieżący. */
export const limitsMonth = () => { const t = todayISO(), d = +t.slice(8), cur = t.slice(0, 7); return d >= 23 ? ymAdd(cur, 1) : cur; };
export const limitsDue = () => { const d = +todayISO().slice(8), m = limitsMonth(); return !!S.all && (d >= 23 || d <= 5) && S.plan.limitsFor !== m && !(S.plan.until >= m) && usualNow().total > 0 ? m : null; };
function usualNow() { const tx = netTx(S.all || [], S.cats); return usualSpend(tx, everydayFilter(S.cats, S.recurring), todayISO().slice(0, 7)); }
/** Propozycja ze wspólnego silnika plus kwoty zmienione ręcznie na tym ekranie. */
const proposed = () => proposeLimits({ by: usualNow().by, cats: S.cats, targets: S.plan.targets || {}, cut: NL.k }).map((r) => ({ ...r, limit: NL.own[r.id] ?? r.limit }));
onAction('nlCut', ({ k }) => { NL.k = k; NL.own = {}; renderNow(); });
registerPage('newlimits', {
  title: ({ m }) => `Limits, ${inMonth(m || limitsMonth())}`,
  enter: ({ m }) => { const nx = S.plan.next; NL.own = nx?.month === (m || limitsMonth()) ? Object.fromEntries(Object.entries(nx.targets || {}).filter(([, v]) => v > 0)) : {}; if (S.all) { const p = M.cashNowPlan(); NL.k = pickCut({ rows: year(p, 'usual'), usual: p.daily.usual, from: m || limitsMonth(), by: p.by, cats: S.cats, targets: S.plan.targets || {} }); } },
  render({ m = limitsMonth() }) {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const rows = proposed(); if (!rows.length) return empty('plan', 'Not Enough Data', 'Come back after your first full month.');
    const tot = rows.reduce((s, r) => s + r.limit, 0), usual = rows.reduce((s, r) => s + r.usual, 0), c = M.cashNowPlan(), next = c.usual.find((x) => x.m === m && x.m > todayISO().slice(0, 7)) || c.usual[1];
    const left = next.inc - next.bills - tot, sim = lowWith(year(c, 'usual'), c.daily.usual, tot, m);
    return `${seg([['easy', 'Gentle'], ['mid', 'Balanced'], ['hard', 'Strict']], NL.k, 'nlCut')}
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">All limits together</span>${big(mr(tot), 'zł', 'x44')}<span class="ro-s">You usually spend ${zr(usual)}</span></div></div>`)}
      ${list(rows.map((r) => `<label class="row">${catTile(r.id)}<span class="row-in"><span class="row-t">${esc(catById(r.id).name)}<small>Usually ${zr(r.usual)}${r.now ? `, limit now ${zr(r.now)}` : ''}</small></span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${mr(r.limit)}" data-change="nlOwn" data-id="${r.id}" aria-label="Limit for ${esc(catById(r.id).name)}"><i>zł</i></span></span></label>`))}
      ${list([row({ t: `Left over, ${inMonth(next.m)}`, sub: 'After bills and these limits', v: zr(left), vcls: left < 0 ? 'is-warn' : 'is-in' }), next.once && row({ t: 'One-time costs', sub: 'On top of that', v: `−${zr(next.once)}`, attrs: to('oneoffs') }), row({ t: 'Lowest cash ahead', sub: monthYear(sim.m), v: zr(sim.v), vcls: sim.v < 0 ? 'is-warn' : 'ink', attrs: to('forecast') })])}
      ${sim.v < 0 ? note(NL.k === 'hard' ? 'Limits alone are not enough here. Move a big cost in Cash Ahead as well.' : 'Your cash still goes below zero. Try Strict or move a big cost in Cash Ahead.') : ''}
      ${wide(m > todayISO().slice(0, 7) ? `Use From 1 ${GEN[+m.slice(5) - 1]}` : 'Use These Limits', act('nlSave', { m }), 'is-fill')}
      ${note('Food, health, transport and studies stay as they really are, the rest goes down. You can change every amount above.')}
      ${wide('Keep My Current Limits', act('nlKeep', { m }))}`;
  },
});
onChange('nlOwn', (v, el) => { NL.own[el.dataset.id] = Math.max(0, parseAmount(v)); renderNow(); });
onAction('nlSave', ({ m }) => {
  const rows = proposed(), cur = todayISO().slice(0, 7), sum = zr(rows.reduce((s, r) => s + r.limit, 0)), nulls = (o) => Object.fromEntries(Object.keys(o || {}).map((k) => [k, null])), set = Object.fromEntries(rows.map((r) => [r.id, r.limit || null]));
  const was = { targets: { ...(S.plan.targets || {}) }, off: [...(S.plan.off || [])], limitsFor: S.plan.limitsFor || null, next: S.plan.next || null };
  // limity na przyszły miesiąc czekają w plan.next, bieżący miesiąc zostaje bez zmian
  if (m > cur) S.plan = { ...S.plan, next: { month: m, targets: { ...nulls(S.plan.next?.targets), ...set } }, limitsFor: m };
  else S.plan = { ...S.plan, targets: { ...nulls(was.targets), ...set }, off: was.off.filter((x) => !(x in set)), limitsFor: m };
  M.savePlan(); back();
  toast(m > cur ? `${sum} a month, from 1 ${GEN[+m.slice(5) - 1]}` : `New limits: ${sum} a month`, 7000, () => { S.plan = { ...S.plan, ...was, ...(m > cur ? {} : { targets: { ...nulls(set), ...was.targets } }), next: was.next && m > cur ? { ...was.next, targets: { ...nulls(set), ...was.next.targets } } : was.next }; renderNow(); M.savePlan(); });
});
onAction('nlDrop', async () => { const nx = S.plan.next; if (!nx || !await ask('Keep today’s limits next month?', 'Drop the New Ones')) return; S.plan = { ...S.plan, next: null }; renderNow(); M.savePlan(); toast('Dropped', 6000, () => { S.plan = { ...S.plan, next: nx }; renderNow(); M.savePlan(); }); });
/** Zapowiedź limitów z następnego miesiąca, na ekran Limits. */
export const nextLimitsRow = () => { const nx = S.plan.next; return nx?.month > todayISO().slice(0, 7) ? list([row({ t: `From 1 ${GEN[+nx.month.slice(5) - 1]}`, sub: Object.entries(nx.targets || {}).filter(([, v]) => v > 0).map(([id, v]) => `${esc(catById(id).name)} ${mr(v)}`).join(', '), v: zr(Object.values(nx.targets || {}).reduce((s, v) => s + (v || 0), 0)), lead: tile('cal', COL.indigo), attrs: to('newlimits', { m: nx.month }) }), row({ t: 'Drop these new limits', attrs: act('nlDrop'), cls: 'is-link', chev: false })]) : ''; };
onAction('nlKeep', ({ m }) => { S.plan = { ...S.plan, limitsFor: m, ...(S.plan.next?.month === m ? { next: null } : {}) }; M.savePlan(); back(); toast('Your limits stay as they are'); });

// ---------- Ceny subskrypcji: plan kontra ostatnia płatność ----------
/** [{ r, was, now, date }] – opłaty, za które ostatnio zeszło co innego, niż jest w planie. */
export function priceChanges() {
  if (!S.all) return [];
  const out = [];
  for (const r of S.recurring) {
    if (r.type === 'income' || !(r.every > 0) || r.approx || r.debt || !r.amount) continue;
    const l = S.all.filter((t) => t.type === 'expense' && M.recMatches(r, t)).sort((a, b) => (a.date < b.date ? 1 : -1)), t = l[0]; if (!t || t.date < addDays(todayISO(), r.every > 1 ? -400 : -45)) continue;
    const now = cost(t); if (now > 0 && Math.abs(now - r.amount) >= 100 && Math.abs(now - r.amount) / r.amount >= 0.02) out.push({ r, was: r.amount, now, date: t.date });
  }
  return out;
}
onAction('priceFix', async ({ id, amount }) => { const r = S.recurring.find((x) => x.id === id); if (!r) return; const old = r.amount; try { await updateDoc(userDoc('recurring', id), { amount }); toast(`${r.name}: ${zl(amount)}`, 6000, () => updateDoc(userDoc('recurring', id), { amount: old }).catch(handleDbError)); } catch (e) { handleDbError(e); } });
export const priceRows = () => { const l = priceChanges(); return l.length ? sec('Price Changed') + list(l.map((x) => row({ t: esc(x.r.name), sub: `Plan says ${zl(x.was)}, you paid ${zl(x.now)} on ${longDay(x.date)}`, lead: recTile(x.r), after: `<span class="mini-btn">Update</span>`, attrs: act('priceFix', { id: x.r.id, amount: x.now }), chev: false }))) : ''; };

// ---------- Kto komu wisi ----------
const OW = { dir: 'in', amount: '', who: '', what: '' };
const saveOwed = (items) => { S.owed = items; renderNow(); return setDoc(userDoc('meta', 'owed'), { items, at: new Date().toISOString() }).catch(handleDbError); };
const words = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').split(/[^a-z0-9]+/).filter((w) => w.length > 2);
/** Przelew, który wygląda na oddane pieniądze: to samo imię, zbliżona kwota, po dacie długu. */
export const owedMatch = (o) => (S.all || []).filter((t) => t.date >= o.at && t.type === (o.dir === 'in' ? 'income' : 'expense') && Math.abs(t.amount - o.amount) <= Math.max(500, o.amount * 0.1) && words(o.who).some((w) => words(`${t.merchant} ${t.note}`).some((x) => x.startsWith(w.slice(0, Math.max(3, w.length - 1)))))).sort((a, b) => (a.date < b.date ? -1 : 1))[0] || null;
export const owedOpen = () => (S.owed || []).filter((o) => !o.doneAt);
registerPage('owed', {
  title: 'Money Owed',
  enter: (p) => Object.assign(OW, { dir: 'in', who: '', amount: p.amount ? mr(p.amount) : '', what: p.what || '', tx: p.tx || null }),
  render() {
    const open = owedOpen(), done = (S.owed || []).filter((o) => o.doneAt).slice(0, 15), sumOf = (d) => open.filter((o) => o.dir === d).reduce((s, o) => s + o.amount, 0);
    const line = (o) => { const t = !o.doneAt && owedMatch(o); return row({ t: esc(o.who), sub: t ? `<span class="is-in">Looks paid: ${zl(t.amount)}, ${longDay(t.date)}</span>` : [esc(o.what), longDay(o.at)].filter(Boolean).join(', '), v: zr(o.amount), vcls: o.doneAt ? '' : 'ink', lead: tile(o.dir === 'in' ? 'in' : 'up', o.doneAt ? COL.gray : o.dir === 'in' ? COL.green : '#F08C00'), attrs: act('owed', { id: o.id }), chev: true }); };
    return `${open.length ? card(`<div class="pad">${`<div class="stats top0"><div><span>They owe you</span><b class="is-in">${zr(sumOf('in'))}</b></div><div><span>You owe</span><b>${zr(sumOf('out'))}</b></div></div>`}</div>`) : ''}
      ${open.length ? list(open.map(line)) : ''}
      ${sec('Add')}${seg([['in', 'They Owe Me'], ['out', 'I Owe']], OW.dir, 'owDir')}
      ${list([`<label class="row"><span class="row-in"><span class="row-t">Who</span><input id="ow-who" class="text-in" placeholder="Kacper" maxlength="40" value="${esc(OW.who)}" autocomplete="off"></span></label>`, `<label class="row"><span class="row-in"><span class="row-t">Amount</span><span class="num-wrap"><input id="ow-amount" class="num-in" inputmode="decimal" placeholder="0" value="${esc(OW.amount)}"><i>zł</i></span></span></label>`, `<label class="row"><span class="row-in"><span class="row-t">What for</span><input id="ow-what" class="text-in" placeholder="Pizza" maxlength="60" value="${esc(OW.what)}" autocomplete="off"></span></label>`])}
      ${wide('Add', act('owAdd'), 'is-fill')}${note('When a transfer from that person shows up, Glow points it out here.')}
      ${done.length ? sec('Settled') + list(done.map(line)) : ''}`;
  },
  bind(v) { [['#ow-who', 'who'], ['#ow-amount', 'amount'], ['#ow-what', 'what']].forEach(([s, k]) => v.querySelector(s)?.addEventListener('input', (e) => { OW[k] = e.target.value; })); },
});
onAction('owDir', ({ k }) => { OW.dir = k; renderNow(); });
onAction('owAdd', () => {
  const amount = parseAmount(OW.amount), who = OW.who.trim(); if (!who || !amount) { toast('Enter a name and an amount'); return; }
  const o = { id: Math.random().toString(36).slice(2, 10), dir: OW.dir, who, amount, what: OW.what.trim(), at: todayISO(), ...(OW.tx ? { tx: OW.tx } : {}) };
  Object.assign(OW, { who: '', amount: '', what: '', tx: null }); saveOwed([o, ...(S.owed || [])]); toast(OW.dir === 'in' ? `${who} owes you ${zr(amount)}` : `You owe ${who} ${zr(amount)}`);
});
onAction('owed', async ({ id }) => {
  const o = S.owed.find((x) => x.id === id); if (!o) return; const t = !o.doneAt && owedMatch(o), was = S.owed;
  const v = await choose({ title: `${o.who}, ${zl(o.amount)}`, text: o.what, items: [...(o.doneAt ? [{ label: 'Not Settled Yet', value: 'open' }] : [{ label: 'Settled', value: 'done' }]), ...(t && o.tx && o.dir === 'in' ? [{ label: 'Settled, Take It off My Payment', value: 'link' }] : []), { label: 'Delete', value: 'del', danger: true }] });
  if (!v) return;
  if (v === 'link') updateDoc(userDoc('transactions', t.id), { refundOf: o.tx }).catch(handleDbError);
  saveOwed(v === 'del' ? was.filter((x) => x.id !== id) : was.map((x) => (x.id === id ? { ...x, doneAt: v === 'open' ? null : todayISO() } : x)));
  toast(v === 'del' ? 'Deleted' : v === 'open' ? 'Open again' : 'Settled', 6000, () => saveOwed(was));
});
onAction('splitTx', ({ id }) => { const t = M.findTx(id); if (t) openPage('owed', { amount: Math.round(cost(t) / 2), what: txName(t).replace(/&amp;/g, '&').replace(/&#39;/g, "'"), tx: id }); });

// ---------- Skąd są dane i jak stare ----------
const OLD = 10; // dni, po których wyciąg uznajemy za stary
export const staleBanks = () => S.assets.filter((a) => a.kind === 'account' && a.auto && a.asOf && dayDiff(a.asOf.slice(0, 10), todayISO()) > OLD).sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
registerPage('sources', {
  title: 'Data Sources',
  render() {
    const t = todayISO(), last = (f) => Object.keys(S.days).filter((d) => d <= t && f(S.days[d])).sort().pop() || null, ago = (d) => { const n = dayDiff(d, t); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`; };
    const dot = (d, max) => `<span class="st-dot ${!d ? 'off' : dayDiff(d, t) <= max ? 'ok' : 'old'}"></span>`, line = (name, d, max, ic, c, attrs, sub = '') => row({ t: name, sub, v: d ? ago(d) : 'Nothing yet', lead: tile(ic, c), after: dot(d, max), attrs, chev: !!attrs });
    const banks = S.assets.filter((a) => a.kind === 'account' && a.auto), quick = (S.all || []).filter((x) => !x.importId && x.source !== 'import' && x.type !== 'transfer').map((x) => x.date).sort().pop(), sh = workShifts().at(-1)?.date, inv = S.assets.filter((a) => a.kind !== 'account' && a.feed), stale = staleBanks();
    return `${card(`<div class="verdict" style="--c:${stale.length ? '#F08C00' : COL.green}"><span class="v-ic">${stale.length ? '<b class="v-n">!</b>' : '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 12.500l4.200 4.200 8.800-9.400"/></svg>'}</span><h2>${stale.length ? 'Bank Data Is Old' : 'Up to Date'}</h2><p>${stale.length ? `${stale.map((a) => esc(a.name)).join(', ')}: add a new statement so the balance and forecast are right.` : 'Your bank statements are fresh.'}</p></div>`)}
      ${stale.length ? wide('Add Statements', to('statements'), 'is-fill') : ''}
      ${sec('Bank')}${list([...banks.map((a) => line(esc(a.name), a.asOf?.slice(0, 10), OLD, 'bank', COL.gray, to('account', { id: a.id }))), line('Apple Pay and quick entries', quick, 7, 'card', COL.dark, to('payments'))])}
      ${sec('Body')}${list([line('Sleep', last((d) => d?.sleepH), 2, 'moon', COL.teal, to('sleep')), line('Weight', last(okWeight), 7, 'scale', COL.purple, to('weight')), line('Steps', last((d) => d?.steps), 2, 'walk', COL.orange, to('steps')), line('Gym', last((d) => d?.workouts?.length || d?.gymVisits?.length), 7, 'gym', COL.pink, to('gym')), line('Journal', last((d) => d?.journal), 2, 'book', COL.orange, '')])}
      ${sec('Work and Investments')}${list([row({ t: 'Work schedule', v: sh ? `Until ${fmtDay(sh)}` : 'Nothing yet', lead: tile('work', COL.indigo), after: `<span class="st-dot ${sh && sh >= t ? 'ok' : 'old'}"></span>`, attrs: to('work') }), ...inv.map((a) => line(a.feed === 'steam' ? 'Skins' : esc(a.name), a.asOf?.slice(0, 10), 2, a.feed === 'steam' ? 'game' : 'trend', a.feed === 'steam' ? COL.purple : COL.blue, to('feed', { feed: a.feed })))])}
      ${note('Green means fresh, orange means it is worth checking. Phone and scale data comes in by itself.')}`;
  },
});
