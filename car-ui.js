// ===== Glow – Car: ile auto kosztuje miesięcznie i od kiedy na nie stać (rachunek w car.js, gotówka z Cash Ahead) =====
import { S, esc, todayISO, parseAmount, MONTHS, MON, fmt, fmt1, n1, norm, rootCat, registerPage, renderNow, onAction, toast, handleDbError, userDoc, userCol, rateZl } from './core.js';
import { setDoc, addDoc, updateDoc } from './fs.js';
import * as M from './money.js';
import { monthYear } from './money-ui.js';
import { splitBar } from './budget-ui.js';
import { CAR0, carCost, carWhen, maxPrice, withCar } from './car.js';
import { COL, tile, goalTile, mr, zl, zr, to, act, big, row, card, list, sec, link, note, wide, empty, seg, stats, chart, onChange } from './ui.js';

const inMonth = (m) => monthYear(m).toLowerCase();
const carGoal = () => S.goals.find((g) => /\bauto\b|samoch/.test(norm(g.name || '')));
/** Ustawienia auta: zapisane → cena z celu „Auto” → domyślne. */
export const carNow = () => ({ ...CAR0, ...(carGoal()?.target && !S.car?.price ? { price: carGoal().target } : {}), ...(S.car || {}) });
const CR = { mode: 'limits' }, ROWS = new WeakMap();
const rowsFor = (mode) => { const p = M.cashNowPlan(); if (!ROWS.has(p)) ROWS.set(p, {}); return (ROWS.get(p)[mode] ||= p.what(mode, { months: 48 })); };
const hasCash = () => S.all && S.assets.some((a) => a.kind === 'account' && a.value != null);
/** Krótko: { usual, limits } – pierwszy miesiąc, w którym stać, albo null. */
export const carAnswer = () => (hasCash() ? { usual: carWhen(rowsFor('usual'), carNow()), limits: carWhen(rowsFor('limits'), carNow()) } : null);
onAction('carMode', ({ k }) => { CR.mode = k; renderNow(); });

const PARTS = [['fuel', 'Fuel', COL.orange], ['oc', 'OC insurance', COL.blue], ['service', 'Service', COL.teal], ['rata', 'Instalment', COL.purple]];
const num = (k, t, v, unit, sub = '') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${v}" data-change="carNum" data-k="${k}" aria-label="${t}"><i>${unit}</i></span></span></label>`;
const sw = (k, t, on, sub = '') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="switch" data-change="carSw" data-k="${k}" ${on ? 'checked' : ''}></span></label>`;
const axis = (v) => (v >= 100000 ? `${fmt1(v / 100000)}k` : mr(v));

registerPage('car', {
  title: 'Car',
  render() {
    if (!S.all) return '<p class="ch-empty">Loading…</p>';
    const c = carNow(), x = carCost(c), hours = x.monthly / 100 / rateZl(), g = carGoal(), tr = M.cashNowPlan().by, now = [...tr].filter(([id]) => rootCat(id).name === 'Transport').reduce((s, [, v]) => s + v, 0);
    let when = '';
    if (hasCash()) {
      const A = carAnswer(), rows = rowsFor(CR.mode), hit = A[CR.mode], other = A[CR.mode === 'usual' ? 'limits' : 'usual'], L = withCar(rows, c, hit?.k ?? 1), avg = Math.round(rows.slice(1, 25).reduce((s, r) => s + r.net, 0) / 24);
      const pts = rows.slice(1, 25).map((r, i) => ({ v: maxPrice(rows, c, i + 1), l: `${MON[+r.m.slice(5) - 1]} ${r.m.slice(2, 4)}`, full: `Bought in ${inMonth(r.m)}`, s: 'The most you could pay' }));
      when = `${seg([['usual', 'As Usual'], ['limits', 'With My Limits']], CR.mode, 'carMode')}
        ${card(`<div class="pad">${chart({ type: 'line', color: hit ? COL.green : COL.blue, h: 160, pts, tick: axis, goal: c.price, zeroBase: true, head: { l: `A car for ${zr(c.price)}`, big: `<span class="big x34">${hit ? monthYear(hit.m) : 'Not yet'}</span>`, s: hit ? `You keep at least ${zr(c.buffer)} for a year after that` : 'Not in the next 3 years' }, big: (v) => big(mr(v), 'zł', 'x34') })}<p class="sub"><span class="lgd" style="--c:${hit ? COL.green : COL.blue}"><i></i>The most you could pay</span><span class="lgd is-2"><i></i>Your price</span></p></div>`)}
        ${note(`${CR.mode === 'usual' ? (other ? `If you stay within your limits: ${inMonth(other.m)}.` : 'Staying within your limits is not enough on its own either.') : other ? `At your usual pace: ${inMonth(other.m)}.` : 'At your usual pace, not in the next 3 years.'} ${hit ? `At the end of that month about ${zr(Math.max(0, L[hit.k]))} is left in your accounts.` : `You put aside about ${zr(Math.max(0, avg))} a month now, before the car.`}`)}`;
    } else when = `${empty('trend', 'No Account Balance', 'Import a bank statement and you’ll see when you can afford it.')}`;
    return `${when}
      ${sec('Every Month')}
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">What the car takes each month</span>${big(mr(x.monthly), 'zł', 'x34')}</div>${splitBar(PARTS.map(([k, , col]) => ({ v: x[k], c: col })), 'fat')}<div class="groups in">${PARTS.filter(([k]) => x[k] > 0).map(([k, t, col]) => `<div><span><i style="--c:${col}"></i>${t}</span><b>${mr(x[k])} zł</b></div>`).join('')}</div></div>`)}
      ${list([
        row({ t: 'Work to pay for it', sub: `${fmt(rateZl(), 2)} zł an hour at DSC`, v: `${fmt1(hours)} h a month`, lead: tile('work', COL.indigo) }),
        c.km > 0 && row({ t: 'Each kilometre', v: zl(Math.round(x.perKm)), lead: tile('car', COL.gray) }),
        now >= 500 && row({ t: 'Transport today', sub: 'Your average without a car', v: `${zr(now)} a month`, lead: tile('train', COL.gray) }),
        row({ t: 'Needed to start', sub: [x.tax ? `2% tax ${zr(x.tax)}` : '', `registration ${zr(x.fees - x.tax)}`, `OC ${zr(c.oc)}`].filter(Boolean).join(', '), v: zr(x.start), lead: tile('bank', COL.gray) }),
        row({ t: 'All of it in 3 years', v: zr(x.years3), lead: tile('chart', COL.gray) }),
      ])}
      ${sec('The Car')}
      ${list([num('price', 'Price', mr(c.price), 'zł'), sw('priv', 'From a private person', c.priv, '2% tax to pay in 14 days'), num('km', 'Driving', fmt(c.km), 'km a month'), num('l100', 'Fuel use', fmt1(c.l100), 'l / 100 km'), num('fuel', 'Fuel price', fmt(c.fuel / 100, 2), 'zł / l'), num('oc', 'OC for a year', mr(c.oc), 'zł'), num('service', 'Service and tyres', mr(c.service), 'zł a year'), num('buffer', 'Always keep', mr(c.buffer), 'zł', 'In your accounts, for a year after')])}
      ${note(S.car ? 'OC changes a lot from offer to offer. Put in a real quote for the car you want.' : 'These are starting points: the average OC for drivers aged 18–25, petrol from December 2026, and a guess for service. Change them to match the car you want.')}
      ${sec('Loan')}
      ${list([sw('loan', 'Pay in instalments', c.loan), ...(c.loan ? [num('down', 'Own money first', mr(c.down), 'zł'), num('rate', 'Interest', fmt1(c.rate), '% a year'), num('months', 'Instalments', c.months, 'months'), row({ t: 'One instalment', v: zr(x.rata), vcls: 'ink' }), row({ t: 'What the loan costs', sub: 'Interest you pay on top', v: zr(x.interest), vcls: x.interest ? 'is-warn' : '' })] : [])])}
      ${c.loan ? note('The bank may add a fee or insurance. Compare RRSO, not only the instalment.') : ''}
      ${g ? list([row({ t: esc(g.name), sub: g.target ? `Goal ${zr(g.target)}` : 'Goal without an amount', lead: goalTile(g), attrs: to('goal', { id: g.id }) })]) : ''}
      ${!g ? wide('Add as a Goal', act('carGoal')) : g.target !== x.start ? wide(`Set the Goal to ${zr(x.start)}`, act('carGoal')) : ''}`;
  },
});
const saveCar = (up) => { S.car = { ...carNow(), ...up }; renderNow(); setDoc(userDoc('meta', 'settings'), { car: S.car }, { merge: true }).catch(handleDbError); };
const LIM = { price: [0, 5e7], km: [0, 10000], l100: [0, 40], fuel: [100, 2000], oc: [0, 5e6], service: [0, 5e6], buffer: [0, 5e7], down: [0, 5e7], rate: [0, 40], months: [1, 120] };
onChange('carNum', (val, el) => {
  const k = el.dataset.k, g = parseAmount(val), v = ['price', 'fuel', 'oc', 'service', 'buffer', 'down'].includes(k) ? g : k === 'l100' || k === 'rate' ? Math.round(g / 10) / 10 : Math.round(g / 100), [a, b] = LIM[k];
  if (g == null || Number.isNaN(v) || v < a || v > b || (!v && !/0/.test(val))) { toast('Enter a number that makes sense here'); renderNow(); return; }
  saveCar({ [k]: v });
});
onChange('carSw', (on, el) => saveCar({ [el.dataset.k]: on }));
onAction('carGoal', async () => {
  if (!S.car?.price) saveCar({}); // cena z celu zostaje ceną auta, zanim cel dostanie doliczone opłaty
  const x = carCost(carNow()), g = carGoal(), was = g?.target ?? null;
  try {
    if (g) { await updateDoc(userDoc('goals', g.id), { target: x.start }); toast('Goal updated', 6000, () => updateDoc(userDoc('goals', g.id), { target: was }).catch(handleDbError)); }
    else { await addDoc(userCol('goals'), { name: 'Auto', emoji: '🚗', kind: 'cash', target: x.start, saved: 0, deadline: null, order: S.goals.length }); toast('Added to your goals'); }
  } catch (e) { handleDbError(e); }
});
