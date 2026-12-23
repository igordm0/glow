// ===== Glow – zależności z Twoich danych + podsumowanie miesiąca (karty) =====
import { S, esc, todayISO, addDays, daysInMonth, moneyShort, fmt1, MONTHS, WDAYS, rootCat, isTripCat, workShifts, hrs, rateZl, startDate, cost, longDay, okWeight } from './core.js';
import { isFixedTx, isFixedCatM, prettyName } from './money.js';
import { permTest, holm } from './stats.js';

const sumA = (a) => a.reduce((s, x) => s + x, 0);
const avg = (a) => (a.length ? sumA(a) / a.length : 0);
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : 0);
const zl = (g) => `${moneyShort(Math.round(g / 100) * 100)} zł`;
const isVar = (t) => t.type === 'expense' && !isFixedTx(t) && !isFixedCatM(t.categoryId) && !isTripCat(t.categoryId) && cost(t) <= 100000;
const trained = (d) => !!(d && ((d.workouts || []).length || (d.gymVisits || []).length));

/** Wydatki zmienne dzień po dniu (bez stałych, wyjazdów i zakupów > 1000 zł). */
function spendByDay(from, to) {
  const m = {};
  for (const t of S.all || []) if (t.date >= from && t.date <= to && isVar(t)) m[t.date] = (m[t.date] || 0) + cost(t);
  return m;
}
function dayRange(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; }

// ---------- Zależności ----------
/**
 * Porównuje grupy dni. Do wniosków trafia tylko różnica, której nie da się rozsądnie wytłumaczyć przypadkiem:
 * test permutacyjny z poprawką na liczbę porównań (stats.js), min. 8 dni w grupie i różnica ≥ 15%.
 * `tested` – co sprawdzono i z jakim skutkiem (też to, w czym zależności nie widać).
 * Okno: ostatnie 90 dni od startu liczenia, bez dzisiaj (dzień jeszcze trwa).
 */
export function correlations({ from: f0, to: t0 } = {}) {
  const today = todayISO();
  const to = t0 || addDays(today, -1);
  const from = f0 || [addDays(to, -89), startDate() > '2026-01-01' && startDate() <= to ? startDate() : addDays(to, -89)].sort().at(-1);
  const days = dayRange(from, to);
  const spend = spendByDay(from, to);
  const D = (d) => S.days[d] || {};
  const out = [];
  const MIN = 8;
  const tests = []; // { key, name, p, text, ok } albo { key, name, few }
  const NAMES = { 'sleep-spend': 'Sleep and spending', 'gym-spend': 'Gym and spending', 'work-spend': 'Work and spending', weekend: 'Weekends and spending', dow: 'Weekday and spending', 'sleep-work': 'Work and sleep', 'train-fat': 'Gym and body fat', 'train-kg': 'Gym and weight' };
  const compare = (key, label, groupA, groupB, nameA, nameB, fmtv = zl, unit = 'spend') => {
    const a = groupA.map((d) => (unit === 'spend' ? spend[d] || 0 : unit(d))).filter((v) => v != null);
    const b = groupB.map((d) => (unit === 'spend' ? spend[d] || 0 : unit(d))).filter((v) => v != null);
    if (a.length < MIN || b.length < MIN) { tests.push({ key, few: Math.min(a.length, b.length) }); return; }
    const ma = avg(a), mb = avg(b), p = pct(ma, mb);
    tests.push({ key, p: permTest([a, b], key), big: Math.abs(p) >= (unit === 'spend' ? 15 : 5) && Math.max(ma, mb) > 0, text: `${label(p, fmtv(ma), fmtv(mb), nameA, nameB)} <small>${a.length} and ${b.length} days compared</small>` });
  };

  // 1. sen a wydatki tego dnia (sen zapisany pod dniem pobudki)
  const slept = days.filter((d) => D(d).sleepH);
  compare('sleep-spend', (p, a, b) => p > 0
    ? `After a night under 7 h you spend <b>${a}</b> a day, after a good one <b>${b}</b>. That is ${p}% more.`
    : `After a short night you spend less: <b>${a}</b> a day instead of <b>${b}</b>.`,
  slept.filter((d) => D(d).sleepH < 7), slept.filter((d) => D(d).sleepH >= 7));

  // 2. trening a wydatki (dopiero od pierwszego zapisanego treningu – wcześniejsze dni to brak danych, nie brak treningu)
  const firstGym = days.find((d) => trained(D(d)));
  const gymDays = firstGym ? days.filter((d) => d >= firstGym) : [];
  compare('gym-spend', (p, a, b) => p < 0
    ? `On gym days you spend <b>${a}</b>, on other days <b>${b}</b>. That is ${-p}% less.`
    : `On gym days you spend more: <b>${a}</b> instead of <b>${b}</b>. Food after the gym may be the reason.`,
  gymDays.filter((d) => trained(D(d))), gymDays.filter((d) => !trained(D(d))));

  // 3. praca a wydatki
  const workSet = new Set(workShifts().map((s) => s.date));
  // tylko dni z tygodni, na które jest grafik – bez grafiku nie wiadomo, czy dzień był wolny
  const wk = (d) => addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
  const known = new Set((S.work || []).flatMap((w) => [...(w.shifts || []).map((x) => x.date), ...(w.off || [])]).map(wk));
  const planned = days.filter((d) => known.has(wk(d)));
  compare('work-spend', (p, a, b) => `On work days you spend <b>${a}</b>, on days off <b>${b}</b>.`,
    planned.filter((d) => workSet.has(d)), planned.filter((d) => !workSet.has(d)));

  // 4. weekend a tydzień
  const dow = (d) => new Date(d + 'T12:00:00').getDay();
  compare('weekend', (p, a, b) => p > 0
    ? `On weekends you spend <b>${a}</b> a day, on weekdays <b>${b}</b>. That is ${p}% more.`
    : `On weekends you spend less than on weekdays: <b>${a}</b> instead of <b>${b}</b>.`,
  days.filter((d) => [0, 6].includes(dow(d))), days.filter((d) => ![0, 6].includes(dow(d))));

  // 5. najdroższy dzień tygodnia
  if (days.length >= 28) {
    const byDow = Array.from({ length: 7 }, (_, i) => days.filter((d) => dow(d) === i).map((d) => spend[d] || 0));
    const means = byDow.map(avg), all = avg(days.map((d) => spend[d] || 0));
    const top = means.indexOf(Math.max(...means));
    const p = pct(means[top], all);
    tests.push({ key: 'dow', p: permTest(byDow, 'dow'), big: p >= 30, text: `Your most expensive weekday: <b>${WDAYS[top].toLowerCase()}</b>, ${zl(means[top])} on average, ${p}% above a normal day.` });
  }

  // 6. sen przed dniem pracy
  compare('sleep-work', (p, a, b) => `Before a work day you sleep <b>${a}</b>, before a day off <b>${b}</b>.`,
    slept.filter((d) => known.has(wk(d)) && workSet.has(d)), slept.filter((d) => known.has(wk(d)) && !workSet.has(d)), null, null, (v) => `${fmt1(v)} h`, (d) => D(d).sleepH);

  // 7. tygodnie z treningami a tłuszcz / waga (zmiana tydzień do tygodnia)
  const weeks = [];
  for (let s = from; addDays(s, 13) <= to; s = addDays(s, 7)) {
    const w1 = dayRange(s, addDays(s, 6)), w2 = dayRange(addDays(s, 7), addDays(s, 13));
    const last = (list, k) => list.map((d) => D(d)[k]).filter((v) => v != null).at(-1);
    const fatA = last(w1, 'bodyFat'), fatB = last(w2, 'bodyFat'), kgA = last(w1, 'weightKg'), kgB = last(w2, 'weightKg');
    weeks.push({ n: w2.filter((d) => trained(D(d))).length, fat: fatA != null && fatB != null ? fatB - fatA : null, kg: kgA != null && kgB != null ? kgB - kgA : null });
  }
  for (const [k, unit, name] of [['fat', 'pts', 'body fat'], ['kg', 'kg', 'weight']]) {
    const hi = weeks.filter((w) => w.n >= 3 && w[k] != null).map((w) => w[k]), lo = weeks.filter((w) => w.n < 3 && w[k] != null).map((w) => w[k]);
    if (hi.length < 4 || lo.length < 4) continue; // z 2–3 tygodni nic nie wynika
    const a = avg(hi), b = avg(lo), f = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt1(Math.abs(v))} ${unit}`;
    tests.push({ key: 'train-' + k, p: permTest([hi, lo], 'train-' + k), big: Math.abs(a - b) >= 0.2, text: `In weeks with 3 or more workouts your ${name} changes by <b>${f(a)}</b>, in other weeks by <b>${f(b)}</b>. <small>${hi.length} and ${lo.length} weeks compared</small>` });
  }
  const run = tests.filter((t) => t.p != null), adj = holm(run.map((t) => t.p));
  run.forEach((t, i) => { t.p = adj[i]; t.ok = t.big && adj[i] < 0.05; if (t.ok) out.push({ key: t.key, p: adj[i], text: t.text }); });
  out.sort((a, b) => a.p - b.p);
  const tested = tests.map((t) => ({ key: t.key, name: NAMES[t.key] || t.key, ok: !!t.ok, p: t.p, few: t.few }));
  const filled = days.filter((d) => spend[d] || D(d).sleepH || D(d).weightKg).length;
  return { list: out, tested, days: days.length, filled };
}

// ---------- Podsumowanie miesiąca ----------
export function monthSummary(ym) {
  const [y, m] = ym.split('-').map(Number);
  const from = `${ym}-01`, to = `${ym}-${String(daysInMonth(y, m - 1)).padStart(2, '0')}`;
  const pm = new Date(y, m - 2, 1), pym = `${pm.getFullYear()}-${String(pm.getMonth() + 1).padStart(2, '0')}`;
  const tx = (S.all || []).filter((t) => t.date >= from && t.date <= to);
  const varTx = tx.filter(isVar);
  const prevVar = (S.all || []).filter((t) => t.date.startsWith(pym) && isVar(t));
  const varSum = sumA(varTx.map((t) => cost(t))), prevSum = sumA(prevVar.map((t) => cost(t)));
  const fixed = sumA(tx.filter((t) => t.type === 'expense' && !isVar(t) && !isTripCat(t.categoryId)).map((t) => cost(t)));
  const expAll = sumA(tx.filter((t) => t.type === 'expense').map((t) => cost(t)));
  const inc = sumA(tx.filter((t) => t.type === 'income').map((t) => cost(t)));
  const byRoot = {};
  for (const t of varTx) { const r = rootCat(t.categoryId); const k = r.name || 'Inne'; (byRoot[k] = byRoot[k] || { name: k, v: 0 }).v += cost(t); }
  const cats = Object.values(byRoot).sort((a, b) => b.v - a.v);
  const biggest = [...varTx].sort((a, b) => cost(b) - cost(a))[0] || null;
  const spend = spendByDay(from, to);
  const last = ym === todayISO().slice(0, 7) ? addDays(todayISO(), -1) : to;
  const days = dayRange(from, last < from ? from : last);
  const zeroDays = days.filter((d) => !spend[d]).length;
  const topDay = Object.entries(spend).sort((a, b) => b[1] - a[1])[0] || null;
  const D = (d) => S.days[d] || {};
  const w = days.map((d) => D(d).weightKg).filter(Boolean), fat = days.map((d) => D(d).bodyFat).filter(Boolean);
  const sl = days.map((d) => D(d).sleepH).filter(Boolean);
  const trainings = days.filter((d) => trained(D(d))).length;
  const gymMin = sumA(days.flatMap((d) => (D(d).gymVisits || []).map((v) => v.min || 0)));
  const shifts = workShifts(ym);
  const journal = days.filter((d) => D(d).journal).map((d) => ({ d, t: D(d).journal }));
  const pickJ = journal.length <= 3 ? journal : [journal[0], journal[Math.floor(journal.length / 2)], journal.at(-1)];
  const full = days.filter((d) => [spend[d] != null || tx.some((t) => t.date === d), D(d).sleepH, D(d).weightKg, D(d).journal].filter(Boolean).length >= 4).length;
  const targets = S.plan?.targets || {};
  const overs = Object.values(byRoot).map((c) => { const root = S.cats.find((x) => !x.parentId && x.name === c.name); const lim = root ? targets[root.id] : null; return lim ? { ...c, lim, over: c.v - lim } : null; }).filter((x) => x && x.over > 0).sort((a, b) => b.over - a.over);
  return { ym, y, m, label: MONTHS[m - 1], varSum, prevSum, fixed, expAll, inc, cats, biggest, zeroDays, days: days.length, topDay, w, fat, sl, trainings, gymMin, shifts, journal, pickJ, full, overs };
}

const card = (cls, inner) => `<section class="wr-card ${cls}">${inner}</section>`;
export function summaryHTML(ym) {
  const s = monthSummary(ym);
  const c = correlations({ from: `${ym}-01`, to: [`${ym}-${String(daysInMonth(s.y, s.m - 1)).padStart(2, '0')}`, addDays(todayISO(), -1)].sort()[0] });
  const diff = s.prevSum ? pct(s.varSum, s.prevSum) : null, cell = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const cards = [];
  cards.push(card('wr-intro', `<p class="wr-kicker">Recap</p><h2>${esc(s.label)}<br>${s.y}</h2>
    <div class="wr-big">${zl(s.varSum)}</div><p class="wr-sub">everyday spending${diff != null ? `, <b class="${diff > 0 ? 'neg' : 'pos'}">${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'}</b> than the month before` : ''}</p>
    <p class="wr-sub">Complete days (money, sleep, weight, journal): <b>${s.full} of ${s.days}</b></p>`));
  cards.push(card('wr-money', `<p class="wr-kicker">Money</p>
    <div class="wr-grid">${cell('Income', zl(s.inc))}${cell('All spending', zl(s.expAll))}${cell('Fixed bills', zl(s.fixed))}${cell('Left over', `${s.inc - s.expAll >= 0 ? '+' : '−'}${zl(Math.abs(s.inc - s.expAll))}`, s.inc - s.expAll >= 0 ? 'pos' : 'neg')}</div>
    <p class="wr-sub">Days without spending: <b>${s.zeroDays}</b>${s.topDay ? `. Most expensive day: <b>${longDay(s.topDay[0])}</b>, ${zl(s.topDay[1])}` : ''}</p>`));
  if (s.cats.length) cards.push(card('wr-cats', `<p class="wr-kicker">Where it went</p>
    <div class="wr-bars">${s.cats.slice(0, 5).map((x) => `<div class="wr-bar"><span>${esc(x.name)}</span><i style="--w:${Math.round((x.v / s.cats[0].v) * 100)}%"></i><b>${zl(x.v)}</b></div>`).join('')}</div>
    ${s.biggest ? `<p class="wr-sub">Largest payment: <b>${esc(s.biggest.merchant || s.biggest.note || 'no name')}</b>, ${zl(cost(s.biggest))}</p>` : ''}`));
  cards.push(card('wr-body', `<p class="wr-kicker">Body</p>
    <div class="wr-grid">${cell('Weight', s.w.length ? `${fmt1(s.w[0])} → ${fmt1(s.w.at(-1))} kg` : '—')}${cell('Body fat', s.fat.length ? `${fmt1(s.fat[0])} → ${fmt1(s.fat.at(-1))}%` : '—')}${cell('Workouts', s.trainings)}${cell('At the gym', s.gymMin ? `${Math.round(s.gymMin / 60)} h` : '—')}</div>`));
  cards.push(card('wr-sleep', `<p class="wr-kicker">Sleep and work</p>
    <div class="wr-grid">${cell('Average sleep', s.sl.length ? `${fmt1(avg(s.sl))} h` : '—')}${cell('Nights over 7 h', s.sl.length ? `${Math.round((s.sl.filter((v) => v >= 7).length / s.sl.length) * 100)}%` : '—')}${cell('Hours at DSC', `${fmt1(hrs(s.shifts) || 0)} h`)}${cell('Earned', zl(hrs(s.shifts) * rateZl() * 100))}</div>`));
  if (s.pickJ.length) cards.push(card('wr-journal', `<p class="wr-kicker">Journal</p>
    ${s.pickJ.map((j) => `<blockquote>${esc(j.t)}<cite>${longDay(j.d)}</cite></blockquote>`).join('')}`));
  if (c.list.length) cards.push(card('wr-ins', `<p class="wr-kicker">Patterns</p><div class="wr-pat">${c.list.slice(0, 3).map((x) => `<p>${x.text}</p>`).join('')}</div>`));
  const nextTip = s.overs[0] ? `<b>${esc(s.overs[0].name)}</b> went over its limit the most, by ${zl(s.overs[0].over)}. That is the easiest place to save.`
    : s.cats[0] ? `Most went to <b>${esc(s.cats[0].name)}</b>. Cutting it by 20% leaves ${zl(s.cats[0].v * 0.2)} more a month for your goals.` : 'Set limits to have something to compare with.';
  cards.push(card('wr-next', `<p class="wr-kicker">Next month</p><p class="wr-lead">${nextTip}</p><button class="wr-close-btn" data-wrclose>Done</button>`));
  return overlay(cards, 'Month recap');
}

// ---------- Podsumowanie roku ----------
export function yearSummaryHTML(y) {
  const Y = String(y), tx = (S.all || []).filter((t) => t.date.startsWith(Y)), exp = tx.filter((t) => t.type === 'expense' && cost(t) > 0), inc = tx.filter((t) => t.type === 'income' && cost(t) > 0), E = sumA(exp.map(cost)), I = sumA(inc.map(cost)), cell = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const group = (l, key) => { const m = new Map(); l.forEach((t) => { const k = key(t); if (!k) return; const x = m.get(k) || { name: k, v: 0, n: 0 }; x.v += cost(t); x.n++; m.set(k, x); }); return [...m.values()].sort((a, b) => b.v - a.v); };
  const cats = group(exp, (t) => rootCat(t.categoryId).name || 'Inne'), places = group(exp.filter((t) => !isFixedTx(t)), (t) => prettyName(t.merchant || '')).filter((x) => x.n > 1), often = [...places].sort((a, b) => b.n - a.n)[0], months = group(tx.filter((t) => t.type === 'expense'), (t) => t.date.slice(0, 7)).sort((a, b) => (a.name < b.name ? -1 : 1)), dear = [...months].sort((a, b) => b.v - a.v)[0], full = months.filter((m) => m.name < todayISO().slice(0, 7)), cheap = [...full].sort((a, b) => a.v - b.v)[0], big = [...exp].sort((a, b) => cost(b) - cost(a)).slice(0, 5), mn = (k) => MONTHS[+k.slice(5) - 1];
  const D = Object.values(S.days).filter((d) => d?.date?.startsWith(Y)).sort((a, b) => (a.date < b.date ? -1 : 1)), kg = D.filter(okWeight).map((d) => d.weightKg), sl = D.filter((d) => d.sleepH).map((d) => d.sleepH), gym = D.filter(trained).length, steps = D.filter((d) => d.steps).map((d) => d.steps), sh = workShifts(Y), J = D.filter((d) => d.journal), pick = J.length <= 4 ? J : [0, 1, 2, 3].map((i) => J[Math.floor((i / 3) * (J.length - 1))]);
  const rated = exp.filter((t) => t.necessity), waste = sumA(rated.filter((t) => t.necessity <= 2).map(cost)), day = Object.entries(spendByDay(`${Y}-01-01`, `${Y}-12-31`)).sort((a, b) => b[1] - a[1])[0], first = tx.map((t) => t.date).sort()[0], cards = [];
  cards.push(card('wr-intro', `<p class="wr-kicker">Your year</p><h2>${Y}</h2><div class="wr-big">${zl(E)}</div><p class="wr-sub">spent in ${exp.length} payments${first && first.slice(5, 7) !== '01' ? `, counted since ${longDay(first)}` : ''}</p>`));
  cards.push(card('wr-money', `<p class="wr-kicker">Money</p><div class="wr-grid">${cell('Income', zl(I))}${cell('Spent', zl(E))}${cell(I >= E ? 'Saved' : 'Over income', zl(Math.abs(I - E)), I >= E ? 'pos' : 'neg')}${cell('Saving rate', `${I ? Math.round(((I - E) / I) * 100) : 0}%`)}</div>${dear ? `<p class="wr-sub">Most expensive month: <b>${mn(dear.name)}</b>, ${zl(dear.v)}${cheap && cheap !== dear ? `. Cheapest: <b>${mn(cheap.name)}</b>, ${zl(cheap.v)}` : ''}</p>` : ''}`));
  if (cats.length) cards.push(card('wr-cats', `<p class="wr-kicker">Where it went</p><div class="wr-bars">${cats.slice(0, 6).map((x) => `<div class="wr-bar"><span>${esc(x.name)}</span><i style="--w:${Math.round((x.v / cats[0].v) * 100)}%"></i><b>${zl(x.v)}</b></div>`).join('')}</div>${often ? `<p class="wr-sub">Visited most: <b>${esc(often.name)}</b>, ${often.n} times, ${zl(often.v)}</p>` : ''}`));
  if (big.length) cards.push(card('wr-money', `<p class="wr-kicker">Biggest payments</p><div class="wr-bars">${big.map((t) => `<div class="wr-bar"><span>${esc(prettyName(t.merchant || t.note || ''))}</span><i style="--w:${Math.round((cost(t) / cost(big[0])) * 100)}%"></i><b>${zl(cost(t))}</b></div>`).join('')}</div>${rated.length ? `<p class="wr-sub">You called <b>${zl(waste)}</b> of it not needed</p>` : ''}${day ? `<p class="wr-sub">Most expensive day: <b>${longDay(day[0])}</b>, ${zl(day[1])}</p>` : ''}`));
  cards.push(card('wr-body', `<p class="wr-kicker">Body</p><div class="wr-grid">${cell('Workouts', gym)}${cell('Weight', kg.length ? `${fmt1(kg[0])} → ${fmt1(kg.at(-1))} kg` : '—')}${cell('Average sleep', sl.length ? `${fmt1(avg(sl))} h` : '—')}${cell('Steps a day', steps.length ? Math.round(avg(steps)).toLocaleString('pl-PL') : '—')}</div>`));
  if (sh.length) cards.push(card('wr-sleep', `<p class="wr-kicker">Work</p><div class="wr-grid">${cell('Hours at DSC', `${fmt1(hrs(sh))} h`)}${cell('Shifts', sh.length)}${cell('Earned', zl(hrs(sh) * rateZl() * 100))}${cell('Longest shift', `${fmt1(Math.max(...sh.map((s) => s.hours || 0)))} h`)}</div>`));
  if (pick.length) cards.push(card('wr-journal', `<p class="wr-kicker">Journal</p>${pick.map((d) => `<blockquote>${esc(d.journal)}<cite>${longDay(d.date)}</cite></blockquote>`).join('')}`));
  cards.push(card('wr-next', `<p class="wr-kicker">${y + 1}</p><p class="wr-lead">${I > E ? `You kept <b>${zl(I - E)}</b> this year.` : `You spent <b>${zl(E - I)}</b> more than you earned.`} ${cats[0] ? `<b>${esc(cats[0].name)}</b> took the most, so that is where the next year can change the most.` : ''}</p><button class="wr-close-btn" data-wrclose>Done</button>`));
  return cards;
}
const overlay = (cards, label) => `<div class="wr-overlay" id="wr-overlay" role="dialog" aria-modal="true" aria-label="${label}"><button class="wr-x" data-wrclose aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M1.5 1.5l11 11M12.5 1.5l-11 11"/></svg></button>
    <div class="wr-track">${cards.join('')}</div><div class="wr-dots">${cards.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div></div>`;
/** Od 28 grudnia do 15 stycznia: podsumowanie kończącego się roku, dopóki nie zostanie otwarte. */
export function pendingYear() {
  const t = todayISO(), md = t.slice(5), y = md >= '12-28' ? +t.slice(0, 4) : md <= '01-15' ? +t.slice(0, 4) - 1 : null;
  if (!y || !(S.all || []).some((x) => x.date.startsWith(String(y)))) return null;
  try { if (localStorage.getItem('glow.summarySeen.' + y)) return null; } catch { /* brak */ }
  return y;
}

/** ym: 'RRRR-MM' albo sam rok (liczba). */
export function openSummary(ym) {
  document.getElementById('wr-overlay')?.remove();
  document.body.insertAdjacentHTML('beforeend', typeof ym === 'number' ? overlay(yearSummaryHTML(ym), 'Year recap') : summaryHTML(ym));
  const ov = document.getElementById('wr-overlay'), track = ov.querySelector('.wr-track'), dots = [...ov.querySelectorAll('.wr-dots i')];
  const mark = () => { const i = Math.round(track.scrollLeft / track.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
  track.addEventListener('scroll', mark, { passive: true }); mark();
  dots.forEach((d) => d.addEventListener('click', () => track.scrollTo({ left: +d.dataset.i * track.clientWidth, behavior: 'smooth' })));
  ov.querySelectorAll('[data-wrclose]').forEach((b) => b.addEventListener('click', () => ov.remove()));
  const key = (e) => { if (e.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', key); } };
  document.addEventListener('keydown', key);
  try { localStorage.setItem('glow.summarySeen.' + ym, '1'); } catch { /* brak */ }
}

/** Poprzedni miesiąc, jeśli jest 1–7 dzień miesiąca i podsumowanie nie było jeszcze otwarte. */
export function pendingSummary() {
  const n = new Date();
  if (n.getDate() > 7) return null;
  const p = new Date(n.getFullYear(), n.getMonth() - 1, 1);
  const ym = `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}`;
  if (ym < startDate().slice(0, 7)) return null;
  try { if (localStorage.getItem('glow.summarySeen.' + ym)) return null; } catch { /* brak */ }
  return { ym, label: MONTHS[p.getMonth()] };
}
