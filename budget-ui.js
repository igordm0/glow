// ===== Glow – budżet i decyzje: Today's Budget, grupy wydatków, Can I Buy It?, lista „poczekaj”, rok, ocenianie =====
import { S, esc, todayISO, addDays, dayDiff, parseAmount, moneyNum, MONTHS, MON, longDay, dayName, n1, fmt1, catById, rootId, rootCat, isTripCat, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, choose, setParams, cost, dayMonth } from './core.js';
import { setDoc, updateDoc } from './fs.js';
import * as M from './money.js';
import { planNumbers, payRow, withCurrentMonth, monthYear, txName, monthWindow, goMonth } from './money-ui.js';
import { judge } from './budget.js';
import { COL, tile, catTile, catColor, catIcon, recTile, mr, zl, zr, signedZl, tone, to, act, big, row, card, list, sec, note, pill, wide, empty, seg, bar, chart, onChange, svg } from './ui.js';

const sum = (l) => l.reduce((a, t) => a + cost(t), 0);
export const LARGE_C = '#F08C00';
/** Grupy, na które dzieli się każdy miesiąc. Razem dają całość wydatków. */
export const GROUPS = [
  ['daily', 'Everyday', COL.blue, 'cart', 'Food, transport, small things. These count in your limits.'],
  ['large', 'Large', LARGE_C, 'box', 'Single payments of 200 zł or more. They count in your limits too.'],
  ['planned', 'Fixed', COL.purple, 'loop', 'Fixed payments, subscriptions, the dentist and anything you took out of the limits.'],
  ['trip', 'Trips', COL.teal, 'plane', 'Payments made during trips.'],
];
/** Pasek podzielony na części, z odstępami między kolorami. */
export const splitBar = (parts, cls = '') => { const t = parts.reduce((s, p) => s + p.v, 0); return t ? `<span class="split ${cls}" aria-hidden="true">${parts.filter((p) => p.v > 0).map((p) => `<i style="flex:${Math.max(p.v / t, 0.012).toFixed(4)};--c:${p.c}"></i>`).join('')}</span>` : ''; };

/** Kółko limitu: ile już poszło, kreska = ile miesiąca minęło. */
export function ring({ ratio, color, over, pace = null, size = 60, w = 7, inner = '', dash = false }) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, ratio)), a = pace == null ? 0 : pace * 2 * Math.PI - Math.PI / 2, m = size / 2, x = (k) => (m + Math.cos(a) * k).toFixed(1), y = (k) => (m + Math.sin(a) * k).toFixed(1);
  return `<span class="lring" style="width:${size}px;height:${size}px;--c:${over ? COL.red : color}"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" aria-hidden="true"><circle class="lr-t ${dash ? 'is-dash' : ''}" cx="${m}" cy="${m}" r="${r}" stroke-width="${w}"/>${p > 0 ? `<circle class="lr-f" cx="${m}" cy="${m}" r="${r}" stroke-width="${w}" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${m} ${m})"/>` : ''}${pace != null && !over ? `<path class="lr-p" d="M${x(r - w / 2 - 1.5)} ${y(r - w / 2 - 1.5)}L${x(r + w / 2 + 1.5)} ${y(r + w / 2 + 1.5)}"/>` : ''}</svg><span>${inner}</span></span>`;
}
const envRing = (e, b, size, w) => ring({ ratio: e.ratio, color: catColor(e.id), over: e.over > 0, pace: b.cur ? b.day / b.dim : null, size, w, inner: `<span style="color:${e.over ? 'var(--red)' : catColor(e.id)}">${svg(catIcon(e.id), size > 90 ? 34 : size < 45 ? 17 : size < 55 ? 20 : 22, 2.2)}</span>` });
export { envRing };
/** Stałe opłaty: kolor neutralny, bo tu się nie wybiera. Kreskowanie = jeszcze nie zeszło, ale prawie wydane. */
export const FIX_C = '#8E8E93', FIX_H = 'repeating-linear-gradient(135deg, #8E8E93 0 2.5px, transparent 2.5px 5.5px)';
export const fixRing = (f, size, w) => ring({ ratio: f.total ? f.paid / f.total : 1, color: FIX_C, over: false, size, w, dash: f.due > 0, inner: `<span style="color:${FIX_C}">${svg(f.due ? 'lock' : 'tick', size > 90 ? 34 : size < 55 ? 20 : 22, 2.2)}</span>` });

// ---------- Today's Budget ----------
/** Najważniejsze liczby na dziś: używa ich Summary, widżet i bot liczą tak samo (budget.js). */
export function budgetToday() {
  const b = M.budgetFor();
  return b && b.env.length ? b : null;
}
const endDay = (b) => dayMonth(b.dim, +b.month.slice(5) - 1);
registerPage('budget', {
  title: 'Budget',
  right: () => pill('Limits', to('limits')),
  render() {
    const b = budgetToday();
    if (!b) return S.all ? empty('plan', 'No Limits Yet', 'Set a limit for food or fun and you’ll see how much you can spend each day.') + wide('Set Limits', to('limits'), 'is-fill') : '<p class="ch-empty">Loading…</p>';
    const over = b.leftToday < 0, today = todayISO(), spent = S.txCur.filter((t) => t.date === today && t.type === 'expense');
    const pts = b.cum.map((v, i) => ({ v, l: `${i + 1} ${MON[+b.month.slice(5) - 1].toLowerCase()}`, go: { o: 'day', p: { date: `${b.month}-${String(i + 1).padStart(2, '0')}` } }, full: longDay(`${b.month}-${String(i + 1).padStart(2, '0')}`), s: b.byDay[i] ? `${zl(b.byDay[i])} that day` : 'Nothing that day' }));
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Left until ${endDay(b)}</span>${big(mr(b.left), 'zł', 'x44')}</div>${bar(b.limit ? 1 - b.left / b.limit : 0, b.left ? COL.green : COL.red)}<p class="sub">of ${mr(b.limit)} zł in your limits</p></div>`)}
      ${list([row({ t: 'For today', sub: b.todaySpent ? `${zl(b.todaySpent)} spent of ${zl(b.perDay)}` : 'Nothing spent yet', v: over ? `${zl(-b.leftToday)} over` : zl(b.leftToday), vcls: over ? 'is-warn' : 'ink' }), b.tomorrow != null && row({ t: 'For tomorrow', v: zl(b.tomorrow) })])}
      ${sec('Limits')}
      ${list(b.env.map((e) => row({ t: esc(e.name), sub: e.over ? `${mr(e.spent)} of ${mr(e.limit)} zł` : `${mr(e.spent)} of ${mr(e.limit)} zł, ${zr(e.left / b.daysLeft)} a day`, v: e.over ? `${zr(e.over)} over` : `${zr(e.left)} left`, vcls: e.over ? 'is-warn' : 'ink', lead: catTile(e.id), attrs: to('category', { id: e.id }) })))}
      ${b.env.some((e) => e.subs.length) ? sec('Inside Your Limits') + list(b.env.flatMap((e) => e.subs.map((s) => row({ t: esc(s.name), sub: `${mr(s.spent)} of ${mr(s.limit)} zł, in ${esc(e.name)}`, v: s.over ? `${zr(s.over)} over` : `${zr(s.left)} left`, vcls: s.over ? 'is-warn' : 'ink', lead: catTile(s.id), attrs: to('category', { id: s.id }) })))) : ''}
      ${note(`For today: what is left in each limit, split evenly over the days until ${endDay(b)}. Going over one limit doesn’t take money from the others.${b.suggested ? ' You have no limits yet, so your averages are used.' : ''}`)}
      ${sec(MONTHS[+b.month.slice(5) - 1])}
      ${card(`<div class="pad">${chart({ type: 'line', color: b.spent > b.limit ? COL.red : COL.blue, h: 170, pts, second: { pts: pts.map((_, i) => (b.limit * (i + 1)) / b.dim) }, zeroBase: true, head: { l: 'Spent from your limits', big: big(mr(b.spent), `of ${mr(b.limit)} zł`), s: '<span class="lgd"><i></i>You</span><span class="lgd is-2"><i></i>Even pace</span>' }, big: (v) => big(mr(v), 'zł') })}</div>`)}
      ${sec('Paid Today', spent.length ? `<span class="sec-v">${zl(sum(spent))}</span>` : '')}${spent.length ? list(spent.map((t) => payRow(t))) : card('<p class="ch-empty">Nothing yet</p>')}`;
  },
});

// ---------- Jedna grupa wydatków w miesiącu ----------
registerPage('group', {
  title: ({ k }) => GROUPS.find((g) => g[0] === k)?.[1] || 'Payments',
  render({ k }) {
    const key = `${S.month.y}-${String(S.month.m + 1).padStart(2, '0')}`, b = M.budgetFor(key), g = GROUPS.find((x) => x[0] === k); if (!b || !g) return empty('cart', 'Nothing Here', '');
    const ids = new Set(b.buckets[k].ids), tx = S.tx.filter((t) => ids.has(t.id)).sort((a, c) => (k === 'large' ? cost(c) - cost(a) : a.date < c.date ? 1 : -1));
    const cats = new Map(); tx.forEach((t) => { const id = k === 'planned' ? t.categoryId : rootId(t.categoryId), x = cats.get(id) || { id, sum: 0, n: 0 }; x.sum += cost(t); x.n++; cats.set(id, x); });
    const months = monthWindow(6, key);
    const pts = months.map((m) => { const x = M.budgetFor(m); return { v: x.buckets[k].sum, l: MON[+m.slice(5) - 1], full: monthYear(m), s: n1(x.buckets[k].n, 'payment'), on: m === key, go: goMonth(m) }; });
    return `${card(`<div class="pad">${chart({ pts, color: g[2], h: 130, head: { l: MONTHS[S.month.m], big: big(mr(b.buckets[k].sum), 'zł', 'x34'), s: n1(b.buckets[k].n, 'payment') }, big: (v) => big(mr(v), 'zł', 'x34') })}</div>`)}${note(g[4])}
      ${cats.size > 1 ? sec('Categories') + list([...cats.values()].sort((a, c) => c.sum - a.sum).map((c) => row({ t: esc(catById(c.id).name), sub: n1(c.n, 'payment'), v: zl(c.sum), lead: catTile(c.id), attrs: to('payments', { cat: c.id, k, type: 'expense', ...(k === 'planned' ? { only: 1 } : {}) }) }))) : ''}
      ${tx.length ? sec('Payments') + list(tx.slice(0, 80).map((t) => payRow(t, 'date'))) : empty('cart', 'Nothing Here', `No payments here, ${monthYear(key)}.`)}`;
  },
});
onChange('txLimit', (on, el) => { const t = M.findTx(el.dataset.id); if (!t) return; t.noLimit = !on; M.budgetDirty(); renderNow(); updateDoc(userDoc('transactions', t.id), { noLimit: !on }).catch(handleDbError); });
onChange('catLimit', (on, el) => { const c = S.cats.find((x) => x.id === el.dataset.id); if (!c) return; c.noLimit = !on; M.budgetDirty(); renderNow(); updateDoc(userDoc('categories', c.id), { noLimit: !on }).catch(handleDbError); });

// ---------- Can I Buy It? ----------
const BUY = { price: '', name: '', cat: null, wish: null }; // wish = wracamy do rzeczy z listy, znika z niej dopiero po decyzji
const saveWishes = (items) => { S.wishes = items; renderNow(); return setDoc(userDoc('meta', 'wishlist'), { items, at: new Date().toISOString() }).catch(handleDbError); };
/** Wszystko, co mówi, czy zakup ma sens: limit, gotówka po rachunkach, najgorszy moment roku, cel, godziny pracy. */
export function buyFacts(price, cat) {
  const b = M.budgetFor(), e = M.envFor(rootId(cat), b), { sim, plan } = planNumbers(), live = withCurrentMonth(M.liveAccounts);
  const after = live.total - live.due, low = sim.rows.slice(0, 12).reduce((a, r) => (r.cashP < a.v ? { v: r.cashP, m: r.m } : a), { v: after, m: null });
  const goal = [...S.goals].sort((a, c) => (a.order ?? 0) - (c.order ?? 0)).find((g) => g.target && (g.kind === 'cash' ? M.goalBase() : g.saved || 0) < g.target) || null;
  const delay = goal && plan > 0 ? Math.round((price / plan) * 30.4) : null, hours = price / (S.payRate || 3150);
  return { b, e, plan, after, low, goal, delay, hours, verdict: judge({ price, env: e, cash: after, low: low.v, monthly: plan }) };
}
const span = (d) => (d < 1 ? 'less than a day' : d < 14 ? n1(d, 'day') : d < 70 ? n1(Math.round(d / 7), 'week') : n1(Math.round(d / 30.4), 'month'));
const VERDICT = { yes: ['Go Ahead', 'tick', COL.green], wait: ['Better Wait', 'clock', LARGE_C], no: ['Skip It', 'cross', COL.red] };
function why(f, price) {
  const v = f.verdict, c = f.e ? esc(f.e.name) : '';
  return {
    cash: `After this month’s bills you have ${zr(Math.max(0, f.after))}. This costs more.`,
    low: `You can pay today, but later your cash would drop below zero${f.low.m ? ` (${monthYear(f.low.m).toLowerCase()})` : ''}.`,
    fits: `It fits in ${c}. ${zr(f.e ? f.e.left - price : 0)} would be left for ${n1(f.b?.daysLeft || 1, 'day')}.`,
    next: `${c} has ${f.e?.over ? `no room left, it is ${zr(f.e.over)} over` : `only ${zr(f.e?.left || 0)} left`}. It fits in next month’s limit.`,
    save: `It costs ${fmt1(price / (f.e?.limit || 1))}× your monthly limit for ${c}. Put money aside for ${n1(v.months, 'month')} first.`,
    big: `It would take ${n1(v.months, 'month')} of your whole ${c} limit.`,
    small: 'It is a small part of what you save each month.',
    part: `It would take ${Math.round((price / Math.max(1, f.plan)) * 100)}% of what you save in a month. Give it a few days.`,
    much: 'It costs more than you save in a whole month.',
  }[v.why] || '';
}
function buyResult() {
  const price = parseAmount(BUY.price); if (!price) return `<p class="note center-t">Type a price and you’ll see what it does to your month, your goal and your savings.</p>`;
  if (!S.all) return '<p class="ch-empty">Loading…</p>';
  const f = buyFacts(price, BUY.cat), [t, ic, c] = VERDICT[f.verdict.v], e = f.e;
  return `${card(`<div class="verdict" style="--c:${c}"><span class="v-ic">${ic === 'cross' ? '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg>' : svg(ic, 32, 2.6)}</span><h2>${t}</h2><p>${why(f, price)}</p></div>`)}
    ${e ? card(`<div class="pad"><div class="ro"><span class="ro-l">${esc(e.name)} after this</span>${big(mr(e.spent + price), `of ${mr(e.limit)} zł`, e.spent + price > e.limit ? 'is-warn' : '')}</div>${splitBar([{ v: e.spent, c: catColor(e.id) }, { v: price, c: 'var(--label)' }, { v: Math.max(0, e.limit - e.spent - price), c: 'var(--fill)' }], 'fat')}<p class="sub"><span class="lgd" style="--c:${catColor(e.id)}"><i></i>Already spent</span><span class="lgd" style="--c:var(--label)"><i></i>This purchase</span></p></div>`) : ''}
    ${list([
      row({ t: 'Work to pay for it', v: `${fmt1(f.hours)} h at DSC`, lead: tile('work', COL.indigo) }),
      f.goal && f.delay != null && row({ t: esc(f.goal.name), v: `${span(f.delay)} later`, lead: tile('flag', COL.orange), attrs: to('goal', { id: f.goal.id }) }),
      row({ t: 'Cash after bills', v: zr(f.after - price), vcls: f.after - price < 0 ? 'is-warn' : '', lead: tile('bank', COL.gray) }),
      f.low.m && row({ t: 'Lowest cash ahead', sub: monthYear(f.low.m), v: zr(f.low.v - price), vcls: f.low.v - price < 0 ? 'is-warn' : '', lead: tile('trend', COL.blue), attrs: to('forecast') }),
    ])}
    <div class="btns"><button class="${f.verdict.v === 'yes' ? 'btn-soft' : 'btn-fill'}"${act('wishWait')}>Wait 7 Days</button><button class="btn-soft"${act('wishSkip')}>Not Buying</button></div>
    ${note('Paid with Apple Pay? The payment shows up by itself, you don’t need to add it.')}`;
}
const buyCats = () => S.cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && !isTripCat(c.id));
registerPage('buy', {
  title: 'Can I Buy It?',
  render() {
    if (!BUY.cat) BUY.cat = S.cats.find((c) => c.name === 'Przyjemności' && !c.parentId)?.id || buyCats()[0]?.id || null;
    return `<div class="amount-row"><input id="buy-price" class="amount-input" inputmode="decimal" placeholder="0" autocomplete="off" value="${esc(BUY.price)}" aria-label="Price"><span class="currency">zł</span></div>
      ${list([`<label class="row"><span class="row-in"><span class="row-t">What is it?</span><input id="buy-name" class="text-in" placeholder="Słuchawki" maxlength="60" value="${esc(BUY.name)}" autocomplete="off"></span></label>`])}
      <div class="chips-row">${buyCats().map((c) => `<button class="sub-chip ${c.id === BUY.cat ? 'active' : ''}"${act('buyCat', { id: c.id })}>${esc(c.name)}</button>`).join('')}</div>
      <div id="buy-out">${buyResult()}</div>${S.wishes.length ? list([row({ t: 'Waiting List', v: `${S.wishes.filter((w) => w.status === 'wait').length || ''}`, lead: tile('clock', LARGE_C), attrs: to('wishes') })]) : ''}`;
  },
  bind(v) {
    const p = v.querySelector('#buy-price'), n = v.querySelector('#buy-name'), size = () => { p.style.width = `${Math.max(2, (p.value || p.placeholder).length + 0.4)}ch`; };
    size(); p.addEventListener('input', () => { BUY.price = p.value; size(); v.querySelector('#buy-out').innerHTML = buyResult(); });
    n.addEventListener('input', () => { BUY.name = n.value; });
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter') p.blur(); });
    if (!BUY.price) setTimeout(() => p.focus({ preventScroll: true }), 450);
  },
});
onAction('buyCat', ({ id }) => { BUY.cat = id; renderNow(); });
export const openBuy = () => { Object.assign(BUY, { price: '', name: '', wish: null }); openPage('buy'); };
onAction('buyNew', openBuy);
const addWish = (status) => {
  const price = parseAmount(BUY.price), today = todayISO(); if (!price) return;
  const item = { id: Math.random().toString(36).slice(2, 10), name: BUY.name.trim() || 'Zakup', price, cat: BUY.cat, at: today, until: status === 'wait' ? addDays(today, 7) : null, status, ...(status === 'skip' ? { doneAt: today } : {}) };
  const old = BUY.wish; Object.assign(BUY, { price: '', name: '', wish: null }); saveWishes([item, ...S.wishes.filter((x) => x.id !== old)]); back();
  toast(status === 'wait' ? `Ask yourself again on ${longDay(item.until)}` : `${zr(price)} stays with you`);
};
onAction('wishWait', () => addWish('wait'));
onAction('wishSkip', () => addWish('skip'));
export const wishesReady = () => S.wishes.filter((w) => w.status === 'wait' && w.until <= todayISO());
registerPage('wishes', {
  title: 'Waiting List',
  right: () => pill('Add', act('buyNew')),
  render() {
    const t = todayISO(), wait = S.wishes.filter((w) => w.status === 'wait').sort((a, b) => (a.until < b.until ? -1 : 1)), skip = S.wishes.filter((w) => w.status === 'skip'), year = skip.filter((w) => (w.doneAt || w.at).startsWith(t.slice(0, 4)));
    if (!S.wishes.length) return empty('clock', 'Nothing Waiting', 'Check a price first. If you’re not sure, let it wait 7 days.') + wide('Can I Buy It?', act('buyNew'), 'is-fill');
    const line = (w) => row({ t: esc(w.name), sub: w.status === 'wait' ? (w.until <= t ? '<span class="is-in">Ready to decide</span>' : `${n1(dayDiff(t, w.until), 'day')} to go`) : longDay(w.doneAt || w.at), v: zr(w.price), lead: w.cat ? catTile(w.cat) : tile('bag', COL.gray), attrs: act('wish', { id: w.id }), chev: true });
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Not spent in ${t.slice(0, 4)}</span>${big(mr(year.reduce((a, w) => a + w.price, 0)), 'zł', 'x34')}<span class="ro-s">${year.length ? `${n1(year.length, 'purchase')} you decided against` : 'Things you decide against add up here'}</span></div></div>`)}
      ${wait.length ? sec('Waiting') + list(wait.map(line)) : ''}${skip.length ? sec('Not Bought') + list(skip.slice(0, 30).map(line)) : ''}`;
  },
});
onAction('wish', async ({ id }) => {
  const w = S.wishes.find((x) => x.id === id); if (!w) return;
  const v = await choose({ title: w.name, text: zl(w.price), items: w.status === 'wait' ? [{ label: 'Check Again', value: 'check' }, { label: 'Not Buying', value: 'skip' }, { label: 'I Bought It', value: 'bought' }, { label: 'Delete', value: 'del', danger: true }] : [{ label: 'Check Again', value: 'check' }, { label: 'Delete', value: 'del', danger: true }] });
  if (!v) return;
  if (v === 'check') { Object.assign(BUY, { price: moneyNum(w.price).replace(/\s/g, '').replace(',00', ''), name: w.name, cat: w.cat, wish: w.id }); openPage('buy'); return; }
  if (v === 'skip') toast(`${zr(w.price)} stays with you`);
  saveWishes(v === 'skip' ? S.wishes.map((x) => (x.id === id ? { ...x, status: 'skip', doneAt: todayISO() } : x)) : S.wishes.filter((x) => x.id !== id));
});

// ---------- Rok ----------
/** Od połowy grudnia pokazujemy już następny rok. */
export const mainYear = () => { const t = todayISO(); return +t.slice(0, 4) + (t.slice(5) >= '12-15' ? 1 : 0); };
/** Wydatek zaliczony do innego roku niż rok płatności: przełącznik przy opłacie jednorazowej. */
const recYear = (r) => r.forYear || null;
export function yearData(y) {
  const today = todayISO(), other = new Set(S.recurring.filter((r) => recYear(r) && recYear(r) !== y).map((r) => r.id)), moved = [];
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = `${y}-${String(i + 1).padStart(2, '0')}`; if (m > today.slice(0, 7)) return { m, future: true, saved: null };
    const b = M.budgetFor(m), tx = (S.all || []).filter((t) => t.date.startsWith(m)), exp = tx.filter((t) => { if (t.type !== 'expense') return false; const o = other.has(b.bills.get(t.id)); if (o) moved.push(t); return !o; }), inc = tx.filter((t) => t.type === 'income');
    return { m, inc: sum(inc), exp: sum(exp), saved: sum(inc) - sum(exp), cur: m === today.slice(0, 7) };
  });
  const { sim } = planNumbers(), planOf = new Map(sim.rows.map((r) => [r.m, r.resP + S.recurring.filter((x) => !x.every && x.startsOn === r.m && other.has(x.id)).reduce((s, x) => s + x.amount, 0)]));
  const done = months.filter((x) => !x.future), saved = done.reduce((s, x) => s + x.saved, 0), planned = months.filter((x) => x.future).reduce((s, x) => s + (planOf.get(x.m) || 0), 0);
  const forecast = saved + planned, own = S.plan.year?.[y], target = own || Math.max(0, Math.floor(forecast / 50000) * 50000);
  return { y, months, planOf, saved, forecast, target, own: !!own, moved, inc: done.reduce((s, x) => s + x.inc, 0), exp: done.reduce((s, x) => s + x.exp, 0), started: `${y}-01-01` <= today, over: `${y}-12-31` < today, other };
}
/** Rok albo jego pierwsza połowa (na nią jest osobny cel): { …yearData, k, to, label }. */
export function spanData(y, k = null) {
  const t = todayISO(), d = yearData(y); k = k || (t <= `${y}-06-30` ? 'h1' : 'y'); if (k !== 'h1') return { ...d, k, key: String(y), to: `${y}-12-31` };
  const months = d.months.slice(0, 6), done = months.filter((x) => !x.future), add = (f) => done.reduce((s, x) => s + f(x), 0), saved = add((x) => x.saved), forecast = saved + months.filter((x) => x.future).reduce((s, x) => s + (d.planOf.get(x.m) || 0), 0), own = S.plan.year?.[`${y}h1`];
  return { ...d, k, key: `${y}h1`, to: `${y}-06-30`, months, saved, forecast, target: own || Math.max(0, Math.floor(forecast / 50000) * 50000), own: !!own, inc: add((x) => x.inc), exp: add((x) => x.exp), over: `${y}-06-30` < t };
}
registerPage('year', {
  title: ({ y }) => String(y || mainYear()),
  right: ({ y }) => { const c = y || mainYear(); return `<span class="arrows"><button aria-label="Previous year"${act('yearMove', { y: c - 1 })}><svg width="11" height="19" viewBox="0 0 11 19"><path d="M9.500 1.500l-8 8 8 8"/></svg></button><button aria-label="Next year" ${c >= mainYear() ? 'disabled' : ''}${act('yearMove', { y: c + 1 })}><svg width="11" height="19" viewBox="0 0 11 19"><path d="M1.500 1.500l8 8-8 8"/></svg></button></span>`; },
  render({ y: y0, k }) {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const y = y0 || mainYear(), d = spanData(y, k), half = d.k === 'h1', today = todayISO(), start = `${y}-01-01`, len = dayDiff(start, d.to) + 1, at = d.started ? Math.min(1, (dayDiff(start, today) + 1) / len) : 0;
    let run = 0; const pts = [{ v: d.started ? 0 : null, l: '', full: `1 stycznia ${y}` }, ...d.months.map((x, i) => { if (!x.future) run += x.saved; return { v: x.future ? null : run, l: MON[i][0], go: x.future ? null : { d: 'yearMonth', p: { m: x.m } }, full: monthYear(x.m), s: x.future ? '' : `<span class="${tone(x.saved)}">${signedZl(x.saved, true)}</span> this month` }; })];
    const best = d.months.filter((x) => !x.future && !x.cur && x.saved > 0).sort((a, b) => b.saved - a.saved)[0], diff = d.saved - d.target * at;
    const planned = S.recurring.filter((r) => !r.every && r.type !== 'income' && (r.startsOn || '').startsWith(String(y)) && r.startsOn.slice(0, 7) <= d.to.slice(0, 7));
    const inSpan = (S.all || []).filter((t) => t.type === 'expense' && t.date >= start && t.date <= d.to), of = (n) => inSpan.filter((t) => rootCat(t.categoryId).name === n).reduce((s, t) => s + cost(t), 0), extra = d.started ? [['Przyjemności', of('Przyjemności')], ['Wyjazd', of('Wyjazd')]].map(([n, v]) => ({ n, v, id: S.cats.find((c) => !c.parentId && c.name === n)?.id })).filter((x) => x.id) : [];
    return `${seg([['h1', 'First 6 Months'], ['y', 'Whole Year']], d.k, 'yearSpan', { y })}
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">${d.started ? `Saved, ${half ? 'styczeń – czerwiec' : y}` : `Goal, ${half ? 'styczeń – czerwiec' : y}`}</span>${big(mr(d.started ? d.saved : d.target), 'zł', `x44 ${d.started && d.saved < 0 ? 'is-warn' : ''}`)}</div>${d.started ? `${bar(d.target ? d.saved / d.target : 0, COL.green, 'mid')}<p class="sub">${d.over ? `of ${zr(d.target)}` : `of ${zr(d.target)}, ${diff >= 0 ? `<span class="is-in">${zr(diff)} ahead</span>` : `<span class="is-warn">${zr(-diff)} behind</span>`}`}</p>` : `<p class="sub">Starts in ${n1(dayDiff(today, start), 'day')}, from zero</p>`}</div>`)}
      ${d.started ? card(`<div class="pad">${chart({ type: 'line', color: COL.green, h: 170, pts, second: d.target ? { pts: pts.map((_, i) => (d.target * i) / d.months.length) } : null, zeroBase: true, head: { l: 'Month by month', big: big(mr(d.saved), 'zł'), s: '<span class="lgd" style="--c:#34C759"><i></i>You</span><span class="lgd is-2"><i></i>Even pace</span>' }, big: (v) => big(mr(v), 'zł') })}</div>`) : ''}
      ${list([!d.over && `<label class="row"><span class="row-in"><span class="row-t">Goal<small>${d.own ? 'Clear it to use your plan' : 'From your plan and limits'}</small></span><span class="num-wrap ${d.own ? '' : 'is-avg'}"><input class="num-in" inputmode="decimal" value="${mr(d.target)}" data-change="yearGoal" data-y="${d.key}" aria-label="Goal"><i>zł</i></span></span></label>`, !d.over && row({ t: d.started ? `Expected by ${half ? 'June' : 'December'}` : 'Your plan gives', v: zr(d.forecast) }), d.started && row({ t: 'Income', v: zr(d.inc) }), d.started && row({ t: 'Spent', v: zr(d.exp) }), d.started && d.inc > 0 && row({ t: 'Saving rate', v: `${Math.round((d.saved / d.inc) * 100)}%` }), best && row({ t: 'Best month', sub: monthYear(best.m), v: signedZl(best.saved, true) })])}
      ${extra.length ? sec('What You Allowed Yourself') + list(extra.map((x) => row({ t: esc(x.n), v: x.v ? zr(x.v) : 'Nothing', vcls: x.v ? 'ink' : 'is-in', lead: catTile(x.id), attrs: x.n === 'Wyjazd' ? to('trips') : to('category', { id: x.id }) }))) : ''}
      ${d.started && !half ? list([row({ t: `${y} Recap`, lead: tile('spark', COL.indigo), attrs: act('recap', { ym: y }), chev: true }), row({ t: 'Day by Day', lead: tile('cal', COL.blue), attrs: to('yearmap', { y }) })]) : ''}
      ${sec('Months')}${list(d.months.map((x) => (x.future ? row({ t: MONTHS[+x.m.slice(5) - 1], sub: 'Planned', v: `<span class="dim">${signedZl(d.planOf.get(x.m) || 0, true)}</span>` }) : row({ t: MONTHS[+x.m.slice(5) - 1], sub: x.inc || x.exp ? `${mr(x.inc)} in, ${mr(x.exp)} out` : 'No payments yet', v: x.inc || x.exp ? signedZl(x.saved, true) : '', vcls: tone(x.saved), attrs: act('yearMonth', { m: x.m }), chev: true }))))}
      ${planned.length ? sec('Big Costs') + list(planned.map((r) => { const o = recYear(r) && recYear(r) !== y; return row({ t: esc(r.name), sub: o ? `Counts as a ${recYear(r)} cost` : monthYear(r.startsOn), v: o ? `<span class="dim">${zr(r.amount)}</span>` : zr(r.amount), lead: recTile(r), attrs: to('recurring', { id: r.id }) }); })) : ''}
      ${note('Saved means income minus spending. Changes in XTB and skins are not included.')}`;
  },
});
onAction('yearMove', ({ y }) => setParams({ y, k: undefined }));
onAction('yearSpan', ({ y, k }) => setParams({ y, k }));
onAction('yearMonth', ({ m }) => { S.month = { y: +m.slice(0, 4), m: +m.slice(5) - 1 }; import('./core.js').then((c) => { c.subscribeMonth(); openPage('month'); }); });
onChange('yearGoal', (v, el) => { const g = v.trim() ? parseAmount(v) : null; S.plan = { ...S.plan, year: { ...(S.plan.year || {}), [el.dataset.y]: g || null } }; renderNow(); M.savePlan(); });
onChange('recYear', (on, el) => { const r = S.recurring.find((x) => x.id === el.dataset.id); if (!r) return; r.forYear = on ? +r.startsOn.slice(0, 4) - 1 : +r.startsOn.slice(0, 4); renderNow(); updateDoc(userDoc('recurring', r.id), { forYear: r.forYear }).catch(handleDbError); });
export { recYear };

// ---------- Szybkie ocenianie ----------
export const NEC = { 5: ['Konieczny', '#34C759'], 4: ['Potrzebny', '#8CCB3F'], 3: ['W porządku', '#F0AD00'], 2: ['Zachcianka', '#FF7A00'], 1: ['Zbędny', '#FF3B30'] };
const RT = { skip: new Set(), last: null };
/** Nieocenione wydatki z ostatnich 45 dni, od największych; stałych opłat nie oceniamy. */
export const toRate = () => { const from = addDays(todayISO(), -45); return (S.all || []).filter((t) => t.type === 'expense' && !t.necessity && t.date >= from && cost(t) >= 500 && !t.needsReview && M.kindOf(t) !== 'planned').sort((a, b) => cost(b) - cost(a)); };
export function worthParts(list) { const by = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0, 0: 0 }; list.forEach((t) => { by[NEC[t.necessity] ? t.necessity : 0] += cost(t); }); return by; }
export function worthCard(txs, title) {
  const by = worthParts(txs), rated = [5, 4, 3, 2, 1].reduce((s, k) => s + by[k], 0); if (!rated) return '';
  return card(`<div class="pad"><div class="ro"><span class="ro-l">${title}</span>${big(mr(by[2] + by[1]), 'zł')}<span class="ro-s">on zachcianki and zbędne, ${Math.round(((by[2] + by[1]) / rated) * 100)}% of what you rated</span></div>${splitBar([5, 4, 3, 2, 1].map((k) => ({ v: by[k], c: NEC[k][1] })), 'fat')}<div class="split-l">${[5, 4, 3, 2, 1].filter((k) => by[k]).map((k) => `<span style="--c:${NEC[k][1]}"><i></i>${NEC[k][0]}<b>${zr(by[k])}</b></span>`).join('')}</div></div>`);
}
registerPage('rateall', {
  title: 'Rate Payments',
  right: () => (RT.last ? pill('Undo', act('rateUndo')) : ''),
  render() {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const all = toRate(), q = all.filter((t) => !RT.skip.has(t.id)), t = q[0], mon = S.txCur.filter((x) => x.type === 'expense' && M.kindOf(x) !== 'planned');
    const c = t && catById(t.categoryId), rootN = t && rootCat(t.categoryId).name;
    return `${t ? `<div class="rate-c"><span class="rate-n">${n1(q.length, 'payment')} left, ${zr(sum(q))}</span>${catTile(t.categoryId, 'xl')}<h2>${txName(t)}</h2>${big(moneyNum(cost(t)), 'zł', 'x44')}<p>${dayName(t.date)}<br>${esc(c.parentId ? `${rootN}, ${c.name}` : c.name)}${t.note && t.note !== t.merchant ? `<br>${esc(t.note)}` : ''}</p></div>
      <div class="rate-b">${[5, 4, 3, 2, 1].map((k) => `<button${act('rateOne', { id: t.id, k })}><i style="background:${NEC[k][1]}"></i>${NEC[k][0]}</button>`).join('')}</div>${wide('Skip', act('rateSkip', { id: t.id }))}`
      : empty('check', 'All Rated', all.length ? `You skipped ${n1(all.length, 'payment')}.` : 'Nothing left from the last 45 days.')}
      ${worthCard(mon, MONTHS[new Date().getMonth()])}`;
  },
});
onAction('rateOne', ({ id, k }) => { const t = M.findTx(id); if (!t) return; t.necessity = k; RT.last = { id }; renderNow(); updateDoc(userDoc('transactions', id), { necessity: k }).catch(handleDbError); });
onAction('rateSkip', ({ id }) => { RT.skip.add(id); RT.last = { id, skip: true }; renderNow(); });
onAction('rateUndo', () => { const l = RT.last; if (!l) return; RT.last = null; if (l.skip) RT.skip.delete(l.id); else { const t = M.findTx(l.id); if (t) { t.necessity = null; updateDoc(userDoc('transactions', l.id), { necessity: null }).catch(handleDbError); } } renderNow(); });
