// ===== Glow – pieniądze w ruchu: ile zostaje, ile można odłożyć, co odstaje, dni bez wydatków, kalkulatory, reguły sklepów, dzielenie płatności =====
import {
  S, esc, todayISO, addDays, dayDiff, parseAmount, moneyNum, MONTHS, MON, dowOf, longDay, n1, fmt1, norm, catById, rootId, subsOf, isTripCat, registerPage, renderNow, setParams, topPage, back, onAction, toast, handleDbError, userDoc, ask, choose, cost,
} from './core.js';
import { deleteDoc, setDoc, updateDoc, writeBatch, db } from './fs.js';
import * as M from './money.js';
import { planNumbers, withCurrentMonth, monthYear, goMonth, goalInfo } from './money-ui.js';
import { isSalary } from './cash.js';
import { TAX, flat, grow, noSpend, putAside, runway, unusual } from './flow.js';
import { COL, tile, catTile, goalTile, mr, zl, zr, signedZl, tone, to, act, big, row, card, list, sec, note, wide, empty, seg, bar, stats, chart, onChange, svg } from './ui.js';

const saveSet = (up) => setDoc(userDoc('meta', 'settings'), up, { merge: true }).catch(handleDbError);
const numRow = (t, key, v, unit, sub = '') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${v}" data-change="calcSet" data-k="${key}" aria-label="${t}"><i>${unit}</i></span></span></label>`;

// ---------- Ile można odłożyć ----------
const keepOf = () => S.keep ?? 50000;
/** { v, low, m, usual, cash } – ile można dziś odłożyć, trzymając się limitów, i ile przy zwykłych wydatkach. null bez kont. */
export function asideNow() {
  if (!S.all || !S.assets.some((a) => a.kind === 'account' && a.value != null)) return null;
  const c = M.cashNowPlan(), live = withCurrentMonth(M.liveAccounts), cash = live.total - live.due, keep = keepOf();
  return { ...putAside({ rows: c.limits, cash, keep }), usual: putAside({ rows: c.usual, cash, keep }), cash, keep };
}
/** Wypłata z ostatnich trzech dni: pora zdecydować, co z nią. */
export const paidLately = () => { const t = todayISO(); return (S.all || []).find((x) => isSalary(x) && x.date <= t && dayDiff(x.date, t) <= 3) || null; };
registerPage('aside', {
  title: 'Put Aside',
  render() {
    const a = asideNow(); if (!a) return S.all ? empty('bank', 'No Account Yet', 'Import a statement first, then Glow knows how much cash you have.') : '<p class="ch-empty">Loading…</p>';
    const { sim, plan } = planNumbers(), goals = [...S.goals].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).map((g) => ({ g, i: goalInfo(g, sim, plan) })).filter((x) => x.i.left > 0), why = a.m ? `Your lowest month ahead is ${monthYear(a.m).toLowerCase()}, with ${zr(a.low)} left.` : `Every month ahead ends higher than today.`;
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">You can put aside today</span>${big(mr(a.v), 'zł', `x44 ${a.v ? '' : 'is-warn'}`)}<span class="ro-s">${a.v ? 'if you keep to your limits' : 'Nothing right now, you will need this cash'}</span></div></div>`)}
      ${note(why)}
      ${list([row({ t: 'Cash after fixed payments', v: zr(a.cash), lead: tile('bank', COL.gray), attrs: to('accounts') }), row({ t: 'Lowest in the next 6 months', sub: a.m ? monthYear(a.m) : 'Today', v: zr(a.low), vcls: a.low < 0 ? 'is-warn' : '', lead: tile('trend', COL.blue), attrs: to('forecast') }), row({ t: 'If you spend as usual', sub: a.usual.m ? `Lowest: ${monthYear(a.usual.m).toLowerCase()}` : '', v: a.usual.v ? zr(a.usual.v) : 'Nothing', lead: tile('chart', COL.green) })])}
      ${list([`<label class="row"><span class="row-in"><span class="row-t">Always keep<small>Money you don’t want to touch</small></span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${mr(keepOf())}" data-change="keepCash" aria-label="Always keep"><i>zł</i></span></span></label>`])}
      ${goals.length ? sec('Where It Could Go') + list(goals.slice(0, 4).map(({ g, i }) => row({ t: esc(g.name), sub: `${zr(i.left)} to go`, v: a.v ? `${Math.min(100, Math.round((a.v / i.left) * 100))}%` : '', lead: goalTile(g), attrs: to('goal', { id: g.id }) }))) : ''}
      ${list([row({ t: 'What It Grows Into', sub: 'With and without tax', lead: tile('trend', COL.green), attrs: to('calc', { k: 'grow' }) })])}
      ${note('Counted from your schedule, fixed payments, planned big costs and limits. It is arithmetic, not financial advice.')}`;
  },
});
onChange('keepCash', (v) => { S.keep = Math.max(0, parseAmount(v) || 0); renderNow(); saveSet({ keep: S.keep }); });

// ---------- Ile zostaje ----------
registerPage('flow', {
  title: 'Cash Flow',
  render() {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const t = M.ym(new Date()), tr = (S.trend || []).filter((x) => x.inc || x.exp), full = tr.filter((x) => x.key < t), last = (n) => full.slice(-n), rate = (l) => { const i = l.reduce((s, x) => s + x.inc, 0), e = l.reduce((s, x) => s + x.exp, 0); return i ? Math.round(((i - e) / i) * 100) : null; }, avg = (l, k) => (l.length ? l.reduce((s, x) => s + x[k], 0) / l.length : 0);
    if (!full.length) return empty('chart', 'Not Enough Data', 'One full month is needed first.');
    const c = M.cashNowPlan(), next = c.usual.slice(1, 4), need = next.length ? next.reduce((s, r) => s + r.bills + r.daily, 0) / next.length : 0, a = asideNow(), iv = M.investNow(), pc = (x) => (x == null ? '—' : `${x < 0 ? '−' : ''}${Math.abs(x)}%`);
    const pts = tr.map((x) => ({ v: x.inc - x.exp, l: MON[+x.key.slice(5) - 1], full: monthYear(x.key), s: `In ${zr(x.inc)}, out ${zr(x.exp)}`, go: goMonth(x.key) })), L = last(3), r3 = rate(L), rA = rate(full);
    return `${card(`<div class="pad">${chart({ type: 'line', color: COL.green, h: 160, pts, zeroBase: true, goal: 0, head: { l: `Left over a month, last ${n1(L.length, 'full month')}`, big: big(mr(avg(L, 'inc') - avg(L, 'exp')), 'zł', `x34 ${avg(L, 'inc') < avg(L, 'exp') ? 'is-warn' : ''}`), s: `In ${zr(avg(L, 'inc'))}, out ${zr(avg(L, 'exp'))}` }, big: (v) => big(mr(v), 'zł', 'x34') })}</div>`)}
      ${card(`<div class="pad"><span class="ro-l">Saving rate</span>${stats([[`Last ${L.length} months`, pc(r3), r3 < 0 ? 'is-warn' : ''], [`All ${full.length}`, pc(rA), rA < 0 ? 'is-warn' : ''], ['Best month', pc(Math.max(...full.filter((x) => x.inc).map((x) => Math.round(((x.inc - x.exp) / x.inc) * 100)), -999))]])}</div>`)}${note('The part of your income that stays. Transfers between your accounts don’t count, money for investing counts as saved.')}
      ${a ? sec('If Income Stopped') + list([row({ t: 'Your cash would last', sub: `At ${zr(need)} a month`, v: `${fmt1(runway(a.cash, need) || 0)} months`, lead: tile('shield', COL.green) }), iv && row({ t: 'With investments', v: `${fmt1(runway(a.cash + iv, need) || 0)} months`, lead: tile('trend', COL.blue) })]) + list([row({ t: 'You Can Put Aside', v: zr(a.v), lead: tile('in', COL.green), attrs: to('aside') })]) : ''}
      ${sec('Months')}${list([...tr].reverse().map((x) => row({ t: monthYear(x.key), sub: `In ${zr(x.inc)}, out ${zr(x.exp)}`, v: signedZl(x.inc - x.exp, true), vcls: tone(x.inc - x.exp), attrs: act('yearMonth', { m: x.key }), chev: true })))}`;
  },
});

// ---------- Co odstaje ----------
const placeName = (t) => M.prettyName(t.merchant || t.note || '');
const everyday = (t) => { const k = M.kindOf(t); return k === 'daily' || k === 'large'; };
let OD = { sig: null, l: [] };
export function oddNow() {
  if (!S.all || !S.ready.cats) return []; const sig = [S.all, S.cats, S.recurring, S.plan, todayISO()]; if (OD.sig?.every((x, i) => x === sig[i])) return OD.l;
  const from = addDays(todayISO(), -190), tx = S.all.filter((t) => t.type === 'expense' && t.date >= from && cost(t) > 0 && everyday(t)).map((t) => ({ id: t.id, date: t.date, amount: cost(t), cat: rootId(t.categoryId), place: t.merchant ? M.merchantKey(t.merchant) : '' }));
  OD = { sig, l: unusual(tx, todayISO()) }; return OD.l;
}
registerPage('odd', {
  title: 'Worth a Look',
  render() {
    const l = oddNow(), cats = l.filter((x) => x.kind === 'cat'), pays = l.filter((x) => x.kind === 'pay'), d = +todayISO().slice(8);
    if (!l.length) return empty('check', 'Nothing Unusual', 'This month looks like the ones before.');
    return `${cats.length ? sec('Categories') + list(cats.map((x) => row({ t: esc(catById(x.id).name), sub: `Usually ${zr(x.usual)} by day ${d}`, v: zr(x.now), vsub: `+${zr(x.more)}`, lead: catTile(x.id), attrs: to('category', { id: x.id }) }))) + note('Compared with the middle one of your last three months, up to the same day.') : ''}
      ${pays.length ? sec('Payments') + list(pays.map((x) => { const t = M.findTx(x.id); return row({ t: esc(placeName(t)), sub: `${longDay(t.date)}, usually about ${zr(x.usual)} there`, v: zr(x.now), lead: catTile(t.categoryId), attrs: to('payment', { id: x.id }) }); })) : ''}`;
  },
});

// ---------- Dni bez wydatków ----------
export function quietDays() {
  const by = {}; (S.all || []).forEach((t) => { if (t.type === 'expense' && cost(t) > 0 && everyday(t)) by[t.date] = (by[t.date] || 0) + cost(t); });
  const first = (S.all || []).reduce((a, t) => (t.date < a ? t.date : a), todayISO()), from = first > addDays(todayISO(), -365) ? first : addDays(todayISO(), -365); return { by, ...noSpend(by, from, todayISO()) };
}
registerPage('quiet', {
  title: 'No-Spend Days',
  render() {
    if (!S.all) return ''; const t = todayISO(), q = quietDays(), m = t.slice(0, 7), first = `${m}-01`, pad0 = (dowOf(first) + 6) % 7, dim = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), months = new Map(); q.list.forEach((x) => { const k = x.d.slice(0, 7), a = months.get(k) || { z: 0, n: 0 }; a.n++; if (x.z) a.z++; months.set(k, a); });
    const goal = S.quietGoal || 10;
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${MONTHS[+m.slice(5) - 1]}</span>${big(q.month, `of ${n1(q.of, 'day')}`, 'x44')}<span class="ro-s">${q.month >= goal ? 'Goal reached' : `Goal ${goal}, ${goal - q.month} to go`}</span></div>${bar(q.month / goal, COL.green, 'mid')}
        <div class="hab-m cal7">${['P', 'W', 'Ś', 'C', 'P', 'S', 'N'].map((x) => `<em>${x}</em>`).join('')}${'<i class="nil"></i>'.repeat(pad0)}${Array.from({ length: dim }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, '0')}`; return d > t ? `<i class="nil">${i + 1}</i>` : `<button class="${q.by[d] ? '' : 'on'} ${d === t ? 'now' : ''}" aria-label="${longDay(d)}, ${q.by[d] ? zl(q.by[d]) : 'nothing spent'}"${to('day', { date: d })}>${i + 1}</button>`; }).join('')}</div></div>`)}
      ${list([row({ t: 'In a row now', v: n1(q.row, 'day') }), row({ t: 'Longest run', v: n1(q.best, 'day') }), `<label class="row"><span class="row-in"><span class="row-t">Goal for a month</span><span class="num-wrap"><input class="num-in" inputmode="numeric" value="${goal}" data-change="quietGoal" aria-label="Goal for a month"><i>days</i></span></span></label>`])}
      ${sec('Months')}${list([...months].reverse().slice(0, 12).map(([k, x]) => row({ t: monthYear(k), v: n1(x.z, 'day'), vsub: `${Math.round((x.z / x.n) * 100)}%` })))}
      ${note('Fixed payments and trips don’t break a no-spend day.')}`;
  },
});
onChange('quietGoal', (v) => { const n = Math.max(1, Math.min(31, Math.round(+v || 0))); S.quietGoal = n; renderNow(); saveSet({ quietGoal: n }); });

// ---------- Kalkulatory (liczby zostają tylko w tej przeglądarce) ----------
const CALC = { grow: { start: 0, monthly: 50000, years: 10, rate: 7, how: 'oki' }, flat: { price: 40000000, down: 20, rate: 7, years: 30, fees: 2 } };
try { const c = JSON.parse(localStorage.getItem('glow.calc') || 'null'); if (c) Object.keys(CALC).forEach((k) => Object.assign(CALC[k], c[k])); } catch { /* brak */ }
/** Pierwsze liczby z Twoich danych, dopóki nic nie wpiszesz. */
const fillGrow = (k) => { if (k !== 'grow' || CALC.grow.touched) return; CALC.grow.start = M.investNow() || 0; const p = S.all ? planNumbers().plan : 0; if (p > 5000) CALC.grow.monthly = Math.round(p / 5000) * 5000; };
const HOW = { oki: ['OKI', 'OKI: from January 2027. No tax on gains, you can take the money out any time. Above 100 000 zł you pay 0,85% of the surplus a year.'], ike: ['IKE', 'IKE: no tax on gains if you take the money out after 60. In 2027 you can put in up to 30 099 zł.'], belka: ['Normal', 'A normal account: 19% tax on what you earn, counted here at the end.'] };
registerPage('calc', {
  title: 'Calculators',
  enter: ({ k }) => fillGrow(k || 'grow'),
  render({ k = 'grow' }) {
    const tabs = seg([['grow', 'Investing'], ['flat', 'Flat']], k, 'calcTab');
    if (k === 'flat') {
      const c = CALC.flat, saved = S.all ? Math.max(0, asideNow()?.v || 0) + M.investNow() : 0, plan = S.all ? planNumbers().plan : 0, r = flat({ ...c, saved, monthly: Math.max(0, plan) }), when = r.months == null ? 'Not with what is left over now' : !r.months ? 'You have enough already' : r.months > 600 ? 'More than 50 years' : (() => { const n = new Date(); return monthYear(M.ym(new Date(n.getFullYear(), n.getMonth() + r.months, 1))); })();
      return `${tabs}${list([numRow('Price', 'price', mr(c.price), 'zł'), numRow('Your own part', 'down', fmt1(c.down), '%', 'Banks usually ask for 10 to 20%'), numRow('Interest', 'rate', fmt1(c.rate), '%'), numRow('For how long', 'years', c.years, 'years'), numRow('Notary, agent, moving', 'fees', fmt1(c.fees), '%')])}
        ${card(`<div class="pad"><div class="ro"><span class="ro-l">Monthly payment</span>${big(mr(r.pay), 'zł', 'x44')}<span class="ro-s">Loan ${zr(r.loan)}, interest in total ${zr(r.interest)}</span></div></div>`)}
        ${list([row({ t: 'You need at the start', sub: `${zr(r.own)} own part, ${zr(r.extra)} costs`, v: zr(r.need), vcls: 'ink' }), saved > 0 && row({ t: 'You already have', sub: 'Investments and what you can put aside', v: zr(saved) }), r.left > 0 && row({ t: 'Still to save', v: zr(r.left) }), row({ t: 'You could buy in', sub: r.months ? `Saving ${zr(plan)} a month` : '', v: when }), row({ t: 'Income a bank would like to see', sub: 'Payment up to 40% of it', v: `${zr(r.income)}` })])}
        ${note('A rough count with equal payments. Rent, bills and insurance come on top. The bank decides about the loan.')}`;
    }
    const c = CALC.grow, r = grow(c), all = Object.keys(HOW).map((h) => [h, grow({ ...c, how: h })]), best = Math.max(...all.map(([, x]) => x.end));
    return `${tabs}${list([numRow('You start with', 'start', mr(c.start), 'zł'), numRow('Every month', 'monthly', mr(c.monthly), 'zł'), numRow('For how long', 'years', c.years, 'years'), numRow('Yearly growth', 'rate', fmt1(c.rate), '%', 'A guess, some years are below zero')])}
      ${seg(Object.entries(HOW).map(([h, x]) => [h, x[0]]), c.how, 'calcHow')}
      ${card(`<div class="pad">${chart({ type: 'line', color: COL.green, h: 170, zeroBase: true, tick: (v) => (v >= 100000 ? `${Math.round(v / 100000)}k` : mr(v)), pts: r.list.map((x) => ({ v: x.v, l: x.y ? `${x.y} y` : 'Now', full: x.y ? `After ${n1(x.y, 'year')}` : 'Now', s: `You put in ${zr(x.in)}` })), second: { pts: r.list.map((x) => x.in) }, head: { l: `After ${n1(c.years, 'year')}`, big: big(mr(r.end), 'zł', 'x34'), s: '<span class="lgd"><i></i>Value</span><span class="lgd is-2"><i></i>Put in</span>' }, big: (v) => big(mr(v), 'zł', 'x34') })}</div>`)}
      ${list([row({ t: 'You put in', v: zr(r.put) }), row({ t: 'Growth', v: signedZl(r.gain, true), vcls: tone(r.gain) }), row({ t: 'Tax', v: zr(r.tax) })])}${note(`${HOW[c.how][1]}${r.overIke ? ' <span class="is-warn">Your amounts are above the yearly limit.</span>' : ''}`)}
      ${sec('Side by Side')}${list(all.map(([h, x]) => row({ t: HOW[h][0], sub: x.tax ? `Tax ${zr(x.tax)}` : 'No tax', v: zr(x.end), vcls: x.end === best ? 'ink' : '' })))}${note(`Rules for ${TAX.year}, checked in December 2026. Nobody knows future returns: this shows how the numbers work, it is not advice.`)}`;
  },
});
onAction('calcTab', ({ k }) => { fillGrow(k); setParams({ k }); });
onAction('calcHow', ({ k }) => { CALC.grow.how = k; keepCalc(); renderNow(); });
const keepCalc = () => { try { localStorage.setItem('glow.calc', JSON.stringify(CALC)); } catch { /* brak */ } };
const LIMITS = { start: [0, 1e9], monthly: [0, 1e8], price: [1e6, 1e10], years: [1, 50], rate: [-20, 30], down: [0, 100], fees: [0, 15] };
onChange('calcSet', (v, el) => {
  const k = el.dataset.k, tab = topPage()?.params?.k || 'grow', cash = ['start', 'monthly', 'price'].includes(k), n = cash ? parseAmount(v) || 0 : parseFloat(String(v).replace(',', '.')), [lo, hi] = LIMITS[k];
  if (Number.isFinite(n)) { CALC[tab][k] = Math.max(lo, Math.min(hi, k === 'years' ? Math.round(n) : n)); CALC[tab].touched = true; keepCalc(); } renderNow();
});

// ---------- Reguły sklepów: sklep → kategoria ----------
const RU = { q: '' };
const ruleRows = () => { const q = norm(RU.q), l = Object.entries(S.rules || {}).map(([id, r]) => ({ id, ...r })).filter((r) => r.categoryId && (!q || norm(`${r.merchant || ''} ${r.id} ${catById(r.categoryId).name}`).includes(q))).sort((a, b) => (a.merchant || a.id).localeCompare(b.merchant || b.id, 'pl')); return l.length ? list(l.slice(0, 200).map((r) => row({ t: esc(M.prettyName(r.merchant || r.id)), v: esc(catById(r.categoryId).none ? 'Deleted category' : catById(r.categoryId).name), vcls: catById(r.categoryId).none ? 'is-warn' : '', lead: catTile(r.categoryId), attrs: act('ruleEdit', { id: r.id }), chev: true }))) + (l.length > 200 ? note(`${l.length - 200} more. Search to find them.`) : '') : card('<p class="ch-empty">Nothing found</p>'); };
registerPage('rules', {
  title: 'Store Rules', enter: () => { RU.q = ''; },
  render: () => (Object.keys(S.rules || {}).length ? `<label class="search">${svg('search', 17, 2.4)}<input id="rule-q" type="search" placeholder="Search stores" value="${esc(RU.q)}" autocomplete="off"></label><div id="rule-list">${ruleRows()}</div>${note('When a new payment comes from this store, it goes to this category. Rules are added when you choose a category yourself.')}` : empty('tag', 'No Rules Yet', 'Choose a category for a payment and Glow will remember it for that store.')),
  bind(v) { const i = v.querySelector('#rule-q'); i?.addEventListener('input', () => { RU.q = i.value; v.querySelector('#rule-list').innerHTML = ruleRows(); }); },
});
const catItems = (type, cur) => S.cats.filter((c) => (c.type || 'expense') === type && !c.hidden && !c.parentId && !isTripCat(c.id)).flatMap((r) => [{ label: r.name, value: r.id, on: r.id === cur }, ...subsOf(r.id).filter((c) => !c.hidden).map((c) => ({ label: `– ${c.name}`, value: c.id, on: c.id === cur }))]);
onAction('ruleEdit', async ({ id }) => {
  const r = S.rules[id]; if (!r) return; const type = catById(r.categoryId).type || 'expense', v = await choose({ title: M.prettyName(r.merchant || id), items: [...catItems(type, r.categoryId), { label: 'Delete This Rule', value: '*del', danger: true }] }); if (!v || v === r.categoryId) return;
  if (v === '*del') { delete S.rules[id]; renderNow(); try { await deleteDoc(userDoc('rules', id)); toast('Rule deleted', 6000, () => { S.rules[id] = r; setDoc(userDoc('rules', id), r).catch(handleDbError); }); } catch (e) { handleDbError(e); } return; }
  S.rules[id] = { ...r, categoryId: v }; renderNow(); updateDoc(userDoc('rules', id), { categoryId: v }).catch(handleDbError);
  const l = (S.all || []).filter((t) => M.merchantKey(t.merchant || '') === id && t.categoryId === r.categoryId && !t.tripId);
  if (l.length && await ask(`Move ${n1(l.length, 'earlier payment')} too?`, 'Move', `From ${catById(r.categoryId).name} to ${catById(v).name}`, false)) { try { for (let i = 0; i < l.length; i += 400) { const b = writeBatch(db); l.slice(i, i + 400).forEach((t) => b.update(userDoc('transactions', t.id), { categoryId: v })); await b.commit(); } toast(`${n1(l.length, 'payment')} moved`); } catch (e) { handleDbError(e); } } else toast('Saved for new payments');
});

// ---------- Jedna płatność w kilku kategoriach ----------
const SP = { id: null, parts: [] };
export const partsOf = (t) => (S.all || []).filter((x) => x.splitOf === t.id);
const wholeOf = (t) => t.splitTotal || t.amount, left = () => wholeOf(M.findTx(SP.id)) - SP.parts.reduce((s, p) => s + (p.amount || 0), 0);
registerPage('split', {
  title: 'Split Payment',
  enter: ({ id }) => { const t = M.findTx(id); SP.id = id; SP.parts = t ? partsOf(t).map((p) => ({ id: p.id, cat: p.categoryId, amount: p.amount })) : []; if (!SP.parts.length && t) SP.parts = [{ cat: null, amount: 0 }]; },
  render({ id }) {
    const t = M.findTx(id); if (!t || t.type !== 'expense') return empty('card', 'Not here anymore', 'It may have been deleted.');
    const r = left(), sel = (i, cur) => `<select class="sel ${cur ? '' : 'need'}" data-change="partCat" data-i="${i}" aria-label="Category"><option value="">Choose</option>${catItems('expense', cur).map((c) => `<option value="${c.value}" ${c.on ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select>`;
    return `<p class="under-date">${esc(placeName(t))}, ${longDay(t.date)}</p>${card(`<div class="pad"><div class="ro"><span class="ro-l">Whole payment</span>${big(moneyNum(wholeOf(t)), 'zł', 'x34')}</div></div>`)}
      ${list([row({ t: esc(catById(t.categoryId).name), sub: 'What is left stays here', v: zl(r), vcls: r <= 0 ? 'is-warn' : 'ink', lead: catTile(t.categoryId) })])}
      ${SP.parts.map((p, i) => list([`<label class="row"><span class="row-in"><span class="row-t">Category</span>${sel(i, p.cat)}</span></label>`, `<label class="row"><span class="row-in"><span class="row-t">Amount</span><span class="num-wrap"><input class="num-in" inputmode="decimal" placeholder="0" value="${p.amount ? moneyNum(p.amount) : ''}" data-change="partAmt" data-i="${i}" aria-label="Amount"><i>zł</i></span></span></label>`, `<button class="row is-link is-danger"${act('partDel', { i })}><span class="row-in"><span class="row-t">Remove This Part</span></span></button>`])).join('')}
      ${wide('Add a Part', act('partAdd'))}${wide('Save', act('partSave'), 'is-fill')}${note('For one receipt with different things, for example food and a gift. Every part counts in its own limit, and the bank statement still matches the whole payment.')}`;
  },
});
onChange('partCat', (v, el) => { SP.parts[+el.dataset.i].cat = v || null; renderNow(); });
onChange('partAmt', (v, el) => { SP.parts[+el.dataset.i].amount = Math.max(0, parseAmount(v) || 0); renderNow(); });
onAction('partAdd', () => { SP.parts.push({ cat: null, amount: 0 }); renderNow(); });
onAction('partDel', ({ i }) => { SP.parts.splice(i, 1); renderNow(); });
onAction('partSave', async () => {
  const t = M.findTx(SP.id); if (!t) return; const l = SP.parts.filter((p) => p.amount || p.cat), old = partsOf(t), total = wholeOf(t);
  if (l.some((p) => !p.cat || !p.amount)) { toast('Every part needs a category and an amount'); return; } if (left() <= 0) { toast('Leave something in the first category'); return; }
  const b = writeBatch(db), stay = new Set(l.map((p) => p.id).filter(Boolean)); old.filter((x) => !stay.has(x.id)).forEach((x) => b.delete(userDoc('transactions', x.id)));
  l.forEach((p) => { const id = p.id || `split_${t.id}_${Math.random().toString(36).slice(2, 8)}`; b.set(userDoc('transactions', id), { type: 'expense', amount: p.amount, categoryId: p.cat, date: t.date, merchant: t.merchant || '', note: t.note || '', source: 'split', importId: id, splitOf: t.id, status: t.status || 'quick', ...(t.account ? { account: t.account } : {}), ...(t.bank ? { bank: t.bank } : {}), ...(t.necessity ? { necessity: t.necessity } : {}), ...(t.createdAt ? { createdAt: t.createdAt } : {}) }); });
  b.update(userDoc('transactions', t.id), { amount: total - l.reduce((s, p) => s + p.amount, 0), splitTotal: l.length ? total : null });
  try { await b.commit(); M.budgetDirty(); back(); toast(l.length ? `Split into ${l.length + 1}` : 'One payment again'); } catch (e) { handleDbError(e); }
});
onAction('unsplit', async ({ id }) => { const t = M.findTx(id); if (!t?.splitTotal || !await ask('Put it back together?', 'Put Together', 'The other parts disappear, the whole amount returns to the first category.')) return; const b = writeBatch(db); partsOf(t).forEach((x) => b.delete(userDoc('transactions', x.id))); b.update(userDoc('transactions', id), { amount: t.splitTotal, splitTotal: null }); try { await b.commit(); M.budgetDirty(); toast('One payment again'); } catch (e) { handleDbError(e); } });
/** Części na ekranie płatności. */
export function splitCard(t) {
  if (t.type !== 'expense') return ''; const p = partsOf(t), of = t.splitOf && M.findTx(t.splitOf);
  if (of) return list([row({ t: 'Part of a payment', sub: `${zl(wholeOf(of))} in total`, lead: tile('swap', COL.gray), attrs: to('payment', { id: of.id }) })]);
  return p.length ? sec('Split') + list([row({ t: esc(catById(t.categoryId).name), v: zl(t.amount), lead: catTile(t.categoryId) }), ...p.map((x) => row({ t: esc(catById(x.categoryId).name), v: zl(x.amount), lead: catTile(x.categoryId), attrs: to('payment', { id: x.id }) })), row({ t: '<b>Whole payment</b>', v: `<b>${zl(wholeOf(t))}</b>`, vcls: 'ink' }), row({ t: 'Change', attrs: to('split', { id: t.id }), cls: 'is-link', chev: false }), row({ t: 'Put Back Together', attrs: act('unsplit', { id: t.id }), cls: 'is-link', chev: false })]) : '';
}
