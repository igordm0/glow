// ===== Glow – Body: sen, waga, siłownia, kroki =====
import {
  S, esc, todayISO, addDays, fmt, fmt1, norm, MONTHS, MON, WDAYS, WD, dowOf, fmtDay, longDay, dayName, n1, registerView, registerPage, renderNow, render, userDoc, onAction, counts, bodyGoals, emptyDay, okWeight, okFat, setParams, shiftOn,
} from './core.js';
import { setDoc } from './fs.js';
import { correlations } from './insights.js';
import { bedtime, goalIn, readiness, sleepDebt, usualWake, weightTrend } from './life.js';
import { setsOf } from './training.js';
import { gymTop, readyWhy } from './train-ui.js';
import { longNow, weekChallenge } from './life-ui.js';
import { photosPage, bindPhotos } from './photos.js';
import { skinDay } from './skin-ui.js';
import { COL, to, act, big, hm, hmBig, row, list, card, sec, note, seg, hcard, head, chart, spark, minibars, pill, empty, tile, link } from './ui.js';

export const dayOf = (d) => S.days[d] || { ...emptyDay(d) };
export const newId = () => Math.random().toString(36).slice(2, 10);
/** Zmiana dnia na stronie – ten sam kształt danych co w bocie (z przeliczeniem sum). */
export async function mutateDay(date, fn) {
  const d = { ...emptyDay(date), ...JSON.parse(JSON.stringify(S.days[date] || {})) };
  fn(d);
  const sum = (k) => Math.round((d.meals || []).reduce((s, m) => s + (+m[k] || 0), 0));
  d.kcal = sum('kcal'); d.protein = sum('protein'); d.carbs = sum('carbs'); d.fat = sum('fat');
  d.workoutMin = Math.round((d.workouts || []).reduce((s, w) => s + (+w.durationMin || 0), 0));
  d.updatedAt = new Date().toISOString();
  // zapisujemy tylko to, co się zmieniło: bot mógł w tym czasie dopisać sen albo kroki
  const was = S.days[date] || {}, up = Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== undefined && JSON.stringify(v) !== JSON.stringify(was[k])));
  S.days[date] = d; render();
  await setDoc(userDoc('glowup_days', date), { date, ...up }, { merge: true });
}

// ---------- Serie ----------
const avg = (a) => { const v = a.filter((x) => x != null && x > 0); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0; };
const mondayOf = (iso) => addDays(iso, -((dowOf(iso) + 6) % 7));
const trained = (d) => !!(d?.workouts?.length || d?.gymVisits?.length);
const keysOf = (f) => Object.keys(S.days).filter((k) => k <= todayISO() && f(S.days[k])).sort();
const TERM = [['W', 'Week'], ['M', 'Month'], ['6M', '6 Months'], ['Y', 'Year']];
const T = { sleep: 'W', weight: 'M', fat: 'M', steps: 'W', gym: '6M', lift: 'Y' };
onAction('term', ({ w, k }) => { T[w] = k; renderNow(); });
/** Punkty wykresu dla okresu: dni (tydzień, miesiąc) albo średnie z tygodni / miesięcy. mode: 'avg' | 'sum' */
function termPoints(term, f, mode = 'avg') {
  const today = todayISO(), agg = (a) => { const v = a.filter((x) => x != null); return !v.length ? null : mode === 'sum' ? v.reduce((s, x) => s + x, 0) : v.reduce((s, x) => s + x, 0) / v.length; };
  const val = (d) => (d <= today ? f(S.days[d], d) : null);
  if (term === 'W' || term === 'M') {
    const n = term === 'W' ? 7 : 30;
    return Array.from({ length: n }, (_, i) => { const d = addDays(today, i - n + 1); return { d, v: val(d), l: term === 'W' ? WD[dowOf(d)] : fmtDay(d), full: dayName(d), on: d === today, days: 1, go: { o: 'day', p: { date: d } } }; });
  }
  if (term === '6M') {
    const s = mondayOf(addDays(today, -25 * 7));
    return Array.from({ length: 26 }, (_, i) => { const a = addDays(s, i * 7), ds = Array.from({ length: 7 }, (_, k) => addDays(a, k)); return { d: a, v: agg(ds.map(val)), l: MON[+a.slice(5, 7) - 1], full: `${fmtDay(a)} – ${fmtDay(ds[6])}`, on: a <= today && ds[6] >= today, days: 7 }; });
  }
  const n = new Date();
  return Array.from({ length: 12 }, (_, i) => { const dt = new Date(n.getFullYear(), n.getMonth() - 11 + i, 1), y = dt.getFullYear(), m = dt.getMonth(), k = `${y}-${String(m + 1).padStart(2, '0')}`; const ds = Object.keys(S.days).filter((d) => d.startsWith(k)); return { d: `${k}-01`, v: agg(ds.map(val)), l: MON[m][0], full: `${MONTHS[m]} ${y}`, on: i === 11, days: 30 }; });
}
const relDay = (d) => { const x = dayName(d).split(',')[0]; return x === 'Today' || x === 'Yesterday' ? x.toLowerCase() : d >= addDays(todayISO(), -6) ? x : fmtDay(d); };
const termName = { W: 'last 7 days', M: 'last 30 days', '6M': 'last 6 months', Y: 'last 12 months' };
const chg = (x, unit, dec = 1) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), dec).replace(/,0$/, '')} ${unit}`;

// ---------- Skróty używane też w Summary ----------
export function lastSleep() {
  const today = todayISO(), k = keysOf((d) => d?.sleepH).pop();
  if (!k) return null;
  const d = S.days[k];
  return { date: k, today: k === today, h: d.sleepH, start: d.sleepStart, end: d.sleepEnd };
}
export function weightInfo() {
  const ks = keysOf(okWeight), k = ks[ks.length - 1];
  if (!k) return null;
  const p = [...ks].reverse().find((x) => x <= addDays(k, -6)), fk = keysOf(okFat).pop();
  return { date: k, kg: S.days[k].weightKg, fat: fk ? S.days[fk].bodyFat : null, week: p ? Math.round((S.days[k].weightKg - S.days[p].weightKg) * 10) / 10 : null };
}
export function gymDays(ref = todayISO()) {
  const mon = mondayOf(ref), days = Array.from({ length: 7 }, (_, i) => { const d = addDays(mon, i); return { d, l: WD[(i + 1) % 7], on: trained(S.days[d]), today: d === todayISO() }; });
  return { days, done: days.filter((x) => x.on).length };
}
const gymMin = (d) => { const v = (d?.gymVisits || []).reduce((s, x) => s + (x.min || 0), 0); return v || (d?.workouts || []).reduce((s, w) => s + (+w.durationMin || 0), 0) || 0; };

// ---------- Zakładka Body ----------
const last7 = (f) => Array.from({ length: 7 }, (_, i) => f(S.days[addDays(todayISO(), i - 6)]) || 0);
registerView('body', {
  render() {
    const today = todayISO(), n = new Date(), sl = lastSleep(), w = weightInfo(), g = gymDays(), goal = bodyGoals();
    const sAvg = avg(last7((d) => d?.sleepH)), stK = keysOf((d) => d?.steps).pop(), stAvg = avg(last7((d) => d?.steps));
    const weights = keysOf(okWeight).filter((k) => k >= addDays(today, -30)).map((k) => S.days[k].weightKg);
    const lastGym = keysOf(trained).pop(), lm = lastGym ? gymMin(S.days[lastGym]) : 0;
    const weeks = Array.from({ length: 5 }, (_, i) => gymDays(addDays(today, (i - 4) * 7)).done);
    const c = correlations();
    return `${head('Body', { over: `${WDAYS[n.getDay()]}, ${longDay(today)}` })}
      ${hcard({ t: 'Sleep', ic: 'moon', tc: 'sleep', when: sl ? dayName(sl.date).split(',')[0] : '', attrs: to('sleep'), val: sl ? hmBig(sl.h) : big('—'), sub: sAvg ? `Average ${hm(sAvg)}` : 'Your iPhone sends it in the morning', graph: minibars(last7((d) => d?.sleepH), COL.teal) })}
      ${hcard({ t: 'Weight', ic: 'scale', tc: 'weight', when: w ? dayName(w.date).split(',')[0] : '', attrs: to('weight'), val: w ? big(fmt1(w.kg), 'kg') : big('—'), sub: w ? (w.fat ? `${fmt1(w.fat)}% body fat` : w.week != null ? `${chg(w.week, 'kg')} this week` : '') : 'Comes from your scale', graph: spark(weights, COL.purple) })}
      ${hcard({ t: 'Gym', ic: 'gym', tc: 'gym', when: 'This week', attrs: to('gym'), val: big(g.done, `of ${n1(goal.perWeek, 'workout')}`), sub: lastGym ? `Last: ${relDay(lastGym)}${lm ? `, ${lm} min` : ''}` : 'No workouts yet', graph: minibars(weeks, COL.pink) })}
      ${hcard({ t: 'Steps', ic: 'walk', tc: 'task', when: stK ? dayName(stK).split(',')[0] : '', attrs: to('steps'), val: stK ? big(fmt(S.days[stK].steps)) : big('—'), sub: stAvg ? `Average ${fmt(Math.round(stAvg))}` : 'Your iPhone sends them', graph: minibars(last7((d) => d?.steps), COL.orange) })}
      ${(() => { const c0 = longNow(), wc = weekChallenge(), dd = S.days[today] || {}, ms = keysOf((d) => d?.measurements).pop(); return list([row({ t: 'Food', v: dd.kcal ? `${fmt(dd.kcal)} kcal` : '', lead: tile('food', COL.orange), attrs: to('food') }), row({ t: 'Challenge', v: c0 && !c0.over && !c0.soon ? `Day ${c0.day} of ${c0.n}` : wc?.done != null ? `${wc.done} of ${wc.targetDays || 7}` : '', lead: tile('flag', COL.red), attrs: to('challenge') }), row({ t: 'Mood', v: dd.mood ? ['Awful', 'Bad', 'Okay', 'Good', 'Great'][dd.mood - 1] : '', lead: tile('spark', COL.green), attrs: to('mood') }), row({ t: 'Measurements', v: ms ? fmtDay(ms) : '', lead: tile('body', COL.purple), attrs: to('measures') })]); })()}
      ${list([row({ t: 'Skin Care', v: skinDay() ? `Day ${skinDay()}` : '', lead: tile('drop', '#32ADE6'), attrs: to('skin') }), row({ t: 'Habits', v: S.profile.habits?.length ? `${S.profile.habits.filter((h) => S.days[today]?.habits?.[h.id]).length} of ${S.profile.habits.length}` : '', lead: tile('check', COL.green), attrs: to('habits') }), row({ t: `${+today.slice(0, 4) + (today.slice(5) >= '12-15' ? 1 : 0)} Goals`, v: S.profile.year_goals?.length || '', lead: tile('flag', COL.blue), attrs: to('ygoals') }), row({ t: 'Day by Day', lead: tile('cal', COL.teal), attrs: to('yearmap', { k: 'gym' }) })])}
      ${list([row({ t: 'Patterns', v: c.list.length ? `${c.list.length} found` : '', lead: tile('spark', COL.indigo), attrs: to('patterns') }), row({ t: 'Body Photos', lead: tile('camera', COL.gray), attrs: to('photos') })])}`;
  },
});

// ---------- Sen ----------
/** Kiedy spać dziś: pod jutrzejszą zmianę albo zwykłą pobudkę, z poprawką na dług snu. */
export function tonight(d = todayISO()) {
  const goal = bodyGoals().sleep, sh = shiftOn(addDays(d, 1)), debt = sleepDebt(S.days, d, goal), b = bedtime({ shift: sh, goal, usual: usualWake(S.days, d), debt: debt?.h || 0 });
  return b ? { ...b, debt, sh, goal } : debt ? { debt, goal } : null;
}
function sleepPlan() {
  const t = tonight(), r = readiness(S.days, todayISO(), bodyGoals().sleep); if (!t) return '';
  return sec('Tonight') + list([t.bed && row({ t: 'Go to bed at', sub: `Up at ${t.wake}${t.shift ? `, work starts at ${t.sh.start}` : ', your usual time'}${t.extra ? `. ${t.extra} min earlier to catch up` : ''}`, v: `<b>${t.bed}</b>`, vcls: 'ink' }), t.debt && row({ t: 'Sleep debt', sub: `Missing to your goal, last ${n1(t.debt.nights, 'night')}`, v: t.debt.h ? hm(t.debt.h) : 'None', vcls: t.debt.h >= 5 ? 'is-warn' : t.debt.h ? '' : 'is-in' }), r && row({ t: { go: 'Ready for a hard workout', ok: 'Train, but not to the limit', easy: 'Take it easy today' }[r.v], sub: readyWhy(r), attrs: to('train') })]);
}
registerPage('sleep', {
  title: 'Sleep',
  render() {
    const term = T.sleep, pts = termPoints(term, (d) => d?.sleepH ?? null), goal = bodyGoals().sleep, vals = pts.map((p) => p.v), a = avg(vals), sl = lastSleep();
    const days = keysOf((d) => d?.sleepH).reverse(), span = { W: 7, M: 30, '6M': 182, Y: 365 }[term], from = addDays(todayISO(), -span + 1), inT = days.filter((d) => d >= from);
    const ok = inT.filter((d) => S.days[d].sleepH >= 7).length, times = (k, wrap) => { const v = inT.map((d) => S.days[d][k]).filter(Boolean).map((t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m + (wrap && h < 12 ? 1440 : 0); }); if (!v.length) return null; const m = Math.round(v.reduce((s, x) => s + x, 0) / v.length) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
    const bed = times('sleepStart', true), wake = times('sleepEnd');
    return `${seg(TERM, term, 'term', { w: 'sleep' })}
      ${card(`<div class="pad">${chart({ pts: pts.map((p) => ({ ...p, s: p.days === 1 && S.days[p.d]?.sleepStart ? `${S.days[p.d].sleepStart} – ${S.days[p.d].sleepEnd}` : '' })), color: COL.teal, h: 170, goal, tick: (v) => `${fmt1(v)} h`, head: { l: 'Average', big: a ? hmBig(a, 'x34') : big('—', '', 'x34'), s: termName[term].replace(/^l/, 'L') }, big: (v) => hmBig(v, 'x34') })}</div>`)}
      ${note(`The dashed line is your goal, ${hm(goal)}.`)}
      ${sleepPlan()}
      ${sl ? sec(sl.today ? 'Last Night' : dayName(sl.date)) + list([row({ t: 'Asleep', v: hm(sl.h) }), sl.start && row({ t: 'Fell asleep', v: sl.start }), sl.end && row({ t: 'Woke up', v: sl.end })]) : ''}
      ${inT.length > 1 ? sec(termName[term].replace(/^l/, 'L').replace(/ (d|m)/g, (m) => m.toUpperCase())) + list([row({ t: 'Nights with 7 h or more', v: `${ok} of ${inT.length}` }), bed && row({ t: 'Usually asleep at', v: bed }), wake && row({ t: 'Usually awake at', v: wake }), ...[['Shortest', 1], ['Longest', -1]].map(([t, f]) => { const d = [...inT].sort((a, b) => f * (S.days[a].sleepH - S.days[b].sleepH))[0]; return row({ t, sub: dayName(d), v: hm(S.days[d].sleepH), attrs: to('day', { date: d }) }); })]) : ''}
      ${days.length ? sec('Nights') + list(days.slice(0, 14).map((d) => row({ t: dayName(d), sub: S.days[d].sleepStart ? `${S.days[d].sleepStart} – ${S.days[d].sleepEnd}` : '', v: hm(S.days[d].sleepH), attrs: to('day', { date: d }) }))) : ''}`;
  },
});

// ---------- Waga i tłuszcz ----------
function linePage({ key, ok, unit, col, which, dec = 1, goal, empt }) {
  const term = T[which], span = { W: 7, M: 30, '6M': 182, Y: 365 }[term], from = addDays(todayISO(), -span + 1);
  const ks = keysOf(ok), inT = ks.filter((d) => d >= from), last = ks[ks.length - 1], first = inT[0];
  if (!last) return { html: empt, ks };
  const byDay = Array.from({ length: span }, (_, i) => addDays(from, i)), pts = byDay.map((d) => ({ v: ok(S.days[d]) ? S.days[d][key] : null, l: span <= 7 ? WD[dowOf(d)] : fmtDay(d), full: dayName(d), go: { o: 'day', p: { date: d } } }));
  const diff = first && first !== last ? S.days[last][key] - S.days[first][key] : null;
  return { ks, inT, last, html: `${seg(TERM, term, 'term', { w: which })}${card(`<div class="pad">${chart({ type: 'line', pts, color: col, h: 180, goal, tick: (v) => fmt1(v), head: { l: dayName(last), big: big(fmt(S.days[last][key], dec).replace(/,0$/, ''), unit, 'x34'), s: diff != null ? `${chg(diff, unit === '%' ? 'pts' : unit)} in the ${termName[term]}` : '' }, big: (v) => big(fmt1(v), unit, 'x34') })}</div>`)}` };
}
registerPage('weight', {
  title: 'Weight',
  right: () => pill('Add', act('quick', { k: 'weight' })),
  render() {
    const goal = S.profile.target_weight_kg || null;
    const W = linePage({ key: 'weightKg', ok: okWeight, unit: 'kg', col: COL.purple, which: 'weight', goal, empt: empty('scale', 'No Weight Yet', 'Add it here or step on your scale.') });
    const w = weightInfo(), fats = keysOf(okFat), f0 = fats[fats.length - 1], ks = W.ks;
    const tr = weightTrend(keysOf(okWeight).map((k) => ({ date: k, v: S.days[k].weightKg })), todayISO()), left = goal && tr ? goalIn(tr.now, goal, tr.week) : null;
    return `${W.html}${goal && w ? note(`The dashed line is your goal, ${fmt1(goal)} kg.`) : ''}
      ${tr && ks.length > 3 ? list([row({ t: 'Trend', sub: 'Without daily ups and downs', v: `${fmt1(tr.now)} kg`, vcls: 'ink' }), tr.week != null && row({ t: 'Pace', sub: 'Last four weeks', v: `${chg(tr.week, 'kg', 2)} a week` }), left && row({ t: 'You reach the goal', sub: 'At this pace', v: longDay(addDays(todayISO(), left)) })]) : ''}
      ${w ? list([goal && row({ t: 'To goal', v: chg(goal - w.kg, 'kg') }), w.week != null && row({ t: 'This week', v: chg(w.week, 'kg') }), f0 && row({ t: 'Body fat', v: `${fmt1(S.days[f0].bodyFat)}%`, attrs: to('fat') }), ...(ks.length > 1 ? [['Lowest', (a, b) => a - b], ['Highest', (a, b) => b - a]].map(([t, f]) => { const k = [...ks].sort((a, b) => f(S.days[a].weightKg, S.days[b].weightKg))[0]; return row({ t, sub: longDay(k), v: `${fmt1(S.days[k].weightKg)} kg`, attrs: to('day', { date: k }) }); }) : [])]) : ''}
      ${ks.length ? sec('Measurements') + list([...ks].reverse().slice(0, 20).map((k) => row({ t: dayName(k), sub: S.days[k].bodyFat ? `${fmt1(S.days[k].bodyFat)}% body fat` : '', v: `${fmt1(S.days[k].weightKg)} kg`, attrs: to('day', { date: k }) }))) : ''}`;
  },
});
registerPage('fat', {
  title: 'Body Fat',
  render() {
    const W = linePage({ key: 'bodyFat', ok: okFat, unit: '%', col: COL.orange, which: 'fat', empt: empty('scale', 'No Data Yet', 'Your scale measures it.') });
    return `${W.html}${W.ks.length ? sec('Measurements') + list([...W.ks].reverse().slice(0, 20).map((k) => row({ t: dayName(k), v: `${fmt1(S.days[k].bodyFat)}%`, attrs: to('day', { date: k }) }))) : ''}`;
  },
});

// ---------- Kroki ----------
registerPage('steps', {
  title: 'Steps',
  render() {
    const term = T.steps, pts = termPoints(term, (d) => d?.steps ?? null), goal = bodyGoals().steps, a = avg(pts.map((p) => p.v)), ks = keysOf((d) => d?.steps).reverse();
    if (!ks.length) return empty('walk', 'No Steps Yet', 'Your iPhone sends them once a day.');
    const best = ks.reduce((b, k) => (S.days[k].steps > S.days[b].steps ? k : b), ks[0]);
    return `${seg(TERM, term, 'term', { w: 'steps' })}${card(`<div class="pad">${chart({ pts, color: COL.orange, h: 170, goal, tick: (v) => (v >= 1000 ? `${fmt1(v / 1000)}k` : v), head: { l: 'Average per day', big: big(fmt(Math.round(a)), 'steps', 'x34'), s: termName[term].replace(/^l/, 'L') }, big: (v) => big(fmt(Math.round(v)), 'steps', 'x34') })}</div>`)}
      ${note(`The dashed line is your goal, ${fmt(goal)} steps.`)}
      ${list([row({ t: 'Best day', sub: longDay(best), v: fmt(S.days[best].steps), attrs: to('day', { date: best }) })])}${sec('Days')}${list(ks.slice(0, 14).map((k) => row({ t: dayName(k), v: fmt(S.days[k].steps), attrs: to('day', { date: k }) })))}`;
  },
});

// ---------- Siłownia ----------
const countedDays = () => Object.values(S.days).filter((d) => d?.date && counts(d.date) && d.date <= todayISO()).sort((a, b) => (a.date < b.date ? -1 : 1));
function lifts() {
  const m = new Map();
  countedDays().forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => {
    if (!e.weightKg) return;
    const k = norm(e.name), x = m.get(k) || { k, name: e.name, pts: [] }, last = x.pts[x.pts.length - 1];
    if (last?.date === d.date) { if (e.weightKg > last.v) Object.assign(last, { v: e.weightKg, reps: e.reps }); } else x.pts.push({ date: d.date, v: e.weightKg, reps: e.reps });
    m.set(k, x);
  })));
  return [...m.values()].sort((a, b) => b.pts.length - a.pts.length);
}
const woTitle = (d) => (d.workouts?.length ? d.workouts.map((w) => w.title).join(', ') : 'Gym');
registerPage('gym', {
  title: 'Gym',
  right: () => pill('Add', act('quick', { k: 'workout' })),
  render({ w: wk }) {
    const g = gymDays(), goal = bodyGoals().perWeek, ks = keysOf(trained).reverse(), today = todayISO();
    const weeks = Array.from({ length: 12 }, (_, i) => { const ref = addDays(mondayOf(today), (i - 11) * 7), x = gymDays(ref); return { v: x.done, l: i % 3 === 2 || i === 0 ? `${+ref.slice(8)}.${+ref.slice(5, 7)}` : '', full: `${fmtDay(ref)} – ${fmtDay(addDays(ref, 6))}`, on: wk ? ref === wk : i === 11, go: { d: 'gymWeek', p: { w: ref } } }; });
    const shown = wk ? ks.filter((k) => k >= wk && k <= addDays(wk, 6)) : ks.slice(0, 20);
    const L = lifts(), month = ks.filter((k) => k.startsWith(today.slice(0, 7))), mins = month.map((k) => gymMin(S.days[k])).filter(Boolean);
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">This week</span>${big(g.done, `of ${n1(goal, 'workout')}`, 'x34')}</div><span class="wkdots wide">${g.days.map((x) => `<span class="${x.on ? 'on' : ''} ${x.today ? 'now' : ''}"><i></i>${x.l}</span>`).join('')}</span></div>`)}
      ${wk ? '' : gymTop()}
      ${card(`<div class="pad">${chart({ pts: weeks, color: COL.pink, h: 130, tick: (v) => (Number.isInteger(v) ? v : ''), goal, head: { l: 'Last 12 weeks', big: big(fmt1(avg(weeks.map((w) => w.v))), 'a week'), s: '' }, big: (v) => big(v, v === 1 ? 'workout' : 'workouts') })}</div>`)}
      ${list([row({ t: 'This month', v: n1(month.length, 'workout') }), mins.length && row({ t: 'Average time', v: `${Math.round(avg(mins))} min` }), mins.length && row({ t: 'Time at the gym', v: hm(mins.reduce((s, x) => s + x, 0) / 60) })])}
      ${L.length ? sec('Strength', link('Records', to('records'))) + list(L.slice(0, 8).map((x) => { const a = x.pts[0], z = x.pts[x.pts.length - 1], d = z.v - a.v; return row({ t: esc(x.name), sub: `Best ${fmt1(Math.max(...x.pts.map((p) => p.v)))} kg`, v: `${fmt1(z.v)} kg`, vsub: d ? `<span class="${d > 0 ? 'is-in' : ''}">${chg(d, 'kg')}</span>` : '', vcls: 'ink', attrs: to('lift', { k: x.k }) }); })) : ''}
      ${ks.length ? sec(wk ? `${fmtDay(wk)} – ${fmtDay(addDays(wk, 6))}` : 'Workouts', wk ? link('Show All', act('gymWeek', { w: null })) : '') + (shown.length ? '' : card('<p class="ch-empty">No workouts this week</p>')) + list(shown.map((k) => { const d = S.days[k], m = gymMin(d), v = (d.gymVisits || [])[0]; return row({ t: esc(woTitle(d)), sub: `${dayName(k)}${v?.start && v?.end ? `, ${v.start} – ${v.end}` : ''}`, v: m ? `${m} min` : '', attrs: to('workout', { date: k }) }); })) : empty('gym', 'No Workouts Yet', 'Your iPhone saves gym visits by itself.')}
      ${note('Forgot to log it here? Tell the bot what you did, for example “wyciskanie 4x8 70”.')}`;
  },
});
onAction('gymWeek', ({ w }) => { setParams({ w: w || undefined }); });
registerPage('workout', {
  title: ({ date }) => dayName(date).split(',')[0],
  render({ date, pr = [] }) {
    const d = S.days[date];
    if (!trained(d)) return empty('gym', 'No Workout', 'Nothing saved on this day.');
    const m = gymMin(d);
    return `<div class="pay-hero">${tile('gym', COL.pink, 'xl')}<h2>${esc(woTitle(d))}</h2>${m ? big(m, 'min', 'x44') : ''}<p>${longDay(date)}</p></div>
      ${list((d.gymVisits || []).map((v) => row({ t: 'At the gym', v: `${v.start || '?'} – ${v.end || 'now'}` })))}
      ${(d.workouts || []).map((w) => `${(d.workouts.length > 1 || w.distanceKm) ? sec(esc(w.title)) : ''}${list([w.distanceKm && row({ t: 'Distance', v: `${fmt1(w.distanceKm)} km` }), ...(w.exercises || []).map((e) => row({ t: `${esc(e.name)}${pr.includes(e.name) ? ' <em class="tag-new">Record</em>' : ''}`, sub: e.log?.length ? setsOf(e).map((s) => (s.kg ? `${fmt1(s.kg)} × ${s.reps}` : s.reps)).join(', ') : e.sets ? `${e.sets} × ${e.reps ?? '?'}` : '', v: e.weightKg ? `${fmt1(e.weightKg)} kg` : '', attrs: e.weightKg ? to('lift', { k: norm(e.name) }) : '' }))])}`).join('')}`;
  },
});
registerPage('lift', {
  title: ({ k }) => esc(lifts().find((x) => x.k === k)?.name || ''),
  render({ k }) {
    const x = lifts().find((i) => i.k === k); if (!x) return empty('gym', 'No Data', '');
    const z = x.pts[x.pts.length - 1], best = x.pts.reduce((b, p) => (p.v > b.v ? p : b), x.pts[0]);
    return `${card(`<div class="pad">${chart({ type: 'line', color: COL.pink, h: 180, tick: (v) => fmt1(v), pts: x.pts.map((p) => ({ v: p.v, l: fmtDay(p.date), full: longDay(p.date), s: p.reps ? n1(p.reps, 'rep') : '', go: { o: 'workout', p: { date: p.date } } })), head: { l: 'Last time', big: big(fmt1(z.v), 'kg', 'x34'), s: longDay(z.date) }, big: (v) => big(fmt1(v), 'kg', 'x34') })}</div>`)}
      ${list([row({ t: 'Best', sub: longDay(best.date), v: `${fmt1(best.v)} kg`, attrs: to('workout', { date: best.date }) }), row({ t: 'Since the start', v: chg(z.v - x.pts[0].v, 'kg') })])}
      ${sec('History')}${list([...x.pts].reverse().slice(0, 20).map((p) => row({ t: dayName(p.date), sub: p.reps ? n1(p.reps, 'rep') : '', v: `${fmt1(p.v)} kg`, attrs: to('workout', { date: p.date }) })))}`;
  },
});

// ---------- Zależności i zdjęcia ----------
registerPage('patterns', {
  title: 'Patterns',
  render() {
    const c = correlations(), no = c.tested.filter((t) => !t.ok && t.p != null), few = c.tested.filter((t) => t.few != null);
    return `${c.list.length ? c.list.map((x) => card(`<div class="pad pat">${x.text}</div>`)).join('') : empty('spark', 'Nothing Clear Yet', `Looked at ${n1(c.days, 'day')}. No difference is big enough to rule out chance.`)}
      ${no.length ? sec('No Clear Link') + list(no.map((t) => row({ t: t.name }))) : ''}
      ${few.length ? sec('Not Enough Days') + list(few.map((t) => row({ t: t.name, v: `${t.few} of 8` }))) : ''}
      ${note('Only differences that passed a statistical test are shown. A link is not proof of a cause.')}`;
  },
});
registerPage('photos', { title: 'Body Photos', render: photosPage, bind: bindPhotos });
