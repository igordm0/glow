// ===== Glow – życie: jedzenie, wymiary, cele ciała, nastrój, dziennik, wyzwanie, skupienie, dni bez, przegląd tygodnia, start roku (liczy life.js) =====
import {
  S, esc, todayISO, addDays, dayDiff, dowOf, MONTHS, WD, WDAYS, fmt, fmt1, fmtDay, longDay, dayName, n1, norm, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, choose, ask, cost, catById, rootId, bodyGoals, okWeight, workShifts, hrs, setParams, topPage, startDate, isLive,
} from './core.js';
import { setDoc } from './fs.js';
import { mutateDay, newId, gymDays } from './body.js';
import { mondayOf, openTasks, taskRow } from './week.js';
import { logFocus } from './study-ui.js';
import * as M from './money.js';
import { toRate } from './budget-ui.js';
import { staleBanks, limitsDue } from './cash-ui.js';
import { ahead } from './study.js';
import { datesAhead, longState, ruleDone, weightTrend } from './life.js';
import { permTest } from './stats.js';
import { clock } from './train-ui.js';
import { COL, tile, catTile, zr, zl, hm, to, act, big, hmBig, row, card, list, fold, sec, link, note, pill, wide, empty, seg, bar, chart, onChange, svg } from './ui.js';

const saveProfile = (up) => { S.profile = { ...S.profile, ...up }; renderNow(); return setDoc(userDoc('glowup_meta', 'profile'), up, { merge: true }).catch(handleDbError); };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const f1 = (x) => fmt1(x).replace(/,0$/, ''), avg = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0), trained = (d) => !!(d?.workouts?.length || d?.gymVisits?.length);
const range = (n, end = todayISO()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
const input = (t, attrs, val, unit = '', sub = '', cls = 'num-in') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span>${cls === 'text-in' ? `<input class="text-in" ${attrs} value="${esc(val ?? '')}" autocomplete="off" aria-label="${t}">` : `<span class="num-wrap"><input class="num-in" inputmode="decimal" ${attrs} value="${esc(val ?? '')}" autocomplete="off" aria-label="${t}">${unit ? `<i>${unit}</i>` : ''}</span>`}</span></label>`;

// ---------- Cele ciała ----------
const BG = [['sleep_goal_h', 'Sleep', 'h', 'sleep', 4, 12], ['steps_goal', 'Steps', 'a day', 'steps', 1000, 60000], ['workouts_per_week', 'Workouts', 'a week', 'perWeek', 1, 14], ['kcal_goal', 'Calories', 'kcal', 'kcal', 1200, 6000], ['protein_goal_g', 'Protein', 'g', 'protein', 30, 400], ['target_weight_kg', 'Weight', 'kg', null, 40, 200]];
registerPage('bodygoals', { title: 'Body Goals', render: () => { const g = bodyGoals(); return `${list(BG.map(([k, t, u, id]) => input(t, `data-change="bodyGoal" data-k="${k}" placeholder="—"`, (id ? g[id] : S.profile[k]) ? f1(id ? g[id] : S.profile[k]).replace(/\s/g, '') : '', u)))}${note('The bot uses the same goals. Clear calories, protein or weight to have no goal there.')}`; } });
onChange('bodyGoal', (v, el) => { const [k, t, , , lo, hi] = BG.find((x) => x[0] === el.dataset.k), n = num(v); if (n == null && /kcal|protein|target/.test(k)) { saveProfile({ [k]: null }); return; } if (n == null || n < lo || n > hi) { toast(`${t}: ${fmt(lo)} to ${fmt(hi)}`); renderNow(); return; } saveProfile({ [k]: k === 'sleep_goal_h' || k === 'target_weight_kg' ? Math.round(n * 10) / 10 : Math.round(n) }); toast('Saved'); });

// ---------- Jedzenie ----------
const TYPES = [['śniadanie', 'Breakfast'], ['obiad', 'Lunch'], ['kolacja', 'Dinner'], ['przekąska', 'Snack'], ['inne', 'Other']], typeNow = () => { const h = new Date().getHours(); return h < 11 ? 'śniadanie' : h < 17 ? 'obiad' : h < 22 ? 'kolacja' : 'przekąska'; }, typeName = (t) => TYPES.find((x) => x[0] === t)?.[1] || esc(t || '');
const mealsOf = (d) => S.days[d]?.meals || [];
/** Posiłki z ostatnich 45 dni, najczęstsze pierwsze. */
const usualMeals = () => { const m = new Map(); range(45).forEach((d) => mealsOf(d).forEach((x) => { const k = norm(x.name), a = m.get(k) || { ...x, n: 0 }; m.set(k, { ...x, n: a.n + 1, last: d }); })); return [...m.values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)); };
const addMeal = (d, x) => mutateDay(d, (q) => { q.meals = [...(q.meals || []), Object.fromEntries(Object.entries({ id: newId(), name: x.name, type: x.type || typeNow(), kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat, at: new Date().toISOString() }).filter(([, v]) => v != null && v !== ''))]; }).catch(handleDbError);
/** Ile naprawdę spalasz: średnie kalorie minus to, co odłożyła waga (7700 kcal = 1 kg). Dopiero od 10 zapisanych dni z 14 i trendu wagi. */
export function realBurn() {
  const l = range(14, addDays(todayISO(), -1)).map((d) => S.days[d]?.kcal).filter((k) => k > 800); if (l.length < 10) return null;
  const w = weightTrend(Object.values(S.days).filter((d) => d?.date && okWeight(d)).map((d) => ({ date: d.date, v: d.weightKg })).sort((a, b) => (a.date < b.date ? -1 : 1)), todayISO()); if (w?.week == null) return null;
  return Math.round((avg(l) - (w.week * 7700) / 7) / 10) * 10;
}
registerPage('food', {
  title: 'Food', right: ({ date }) => pill('Add', to('meal', { id: 'new', date: date || todayISO() })),
  render({ date = todayISO() }) {
    const t = todayISO(), d = S.days[date] || {}, g = bodyGoals(), l = mealsOf(date), sum = (k) => Math.round(l.reduce((s, m) => s + (+m[k] || 0), 0)), kc = sum('kcal'), pr = sum('protein'), P = range(14), pts = P.map((x) => ({ v: S.days[x]?.kcal || null, l: fmtDay(x), full: dayName(x), s: S.days[x]?.protein ? `Protein ${S.days[x].protein} g` : '', on: x === date, go: { d: 'foodDay', p: { date: x } } })), usual = usualMeals().filter((m) => !l.some((x) => norm(x.name) === norm(m.name))).slice(0, 6), full = P.filter((x) => x < t && S.days[x]?.kcal > 0), rb = realBurn();
    return `<div class="under-title"><button class="mini-btn"${act('foodDay', { date: addDays(date, -1) })}>Earlier</button><b>${dayName(date).split(',')[0]}</b><button class="mini-btn" ${date >= t ? 'disabled' : ''}${act('foodDay', { date: addDays(date, 1) })}>Later</button></div>
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">Calories</span>${big(fmt(kc), g.kcal ? `of ${fmt(g.kcal)} kcal` : 'kcal', 'x34')}<span class="ro-s">${g.kcal ? (kc <= g.kcal ? `${fmt(g.kcal - kc)} left` : `${fmt(kc - g.kcal)} more than planned`) : ''}</span></div>${g.kcal ? bar(kc / g.kcal, COL.orange, 'mid') : ''}
        <div class="ro gap-t"><span class="ro-l">Protein</span>${big(pr, g.protein ? `of ${g.protein} g` : 'g')}</div>${g.protein ? bar(pr / g.protein, COL.pink, 'mid') : ''}${sum('carbs') || sum('fat') ? `<p class="sub">Carbs ${sum('carbs')} g, fat ${sum('fat')} g</p>` : ''}</div>`)}
      ${l.length ? list(l.map((m) => row({ t: esc(m.name), sub: [typeName(m.type), m.protein ? `${Math.round(m.protein)} g protein` : ''].filter(Boolean).join(', '), v: m.kcal ? `${fmt(m.kcal)} kcal` : '', attrs: to('meal', { id: m.id, date }) }))) : card('<p class="ch-empty">Nothing added</p>')}
      ${usual.length ? sec('Add Again') + list(usual.map((m) => row({ t: esc(m.name), sub: m.n > 1 ? `${m.n} times lately` : `Last ${fmtDay(m.last)}`, v: m.kcal ? `${fmt(m.kcal)} kcal` : '', attrs: act('mealAgain', { name: m.name, date }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>`, chev: false }))) : ''}
      ${full.length > 1 ? card(`<div class="pad">${chart({ pts, color: COL.orange, h: 130, goal: g.kcal, tick: (v) => fmt(v), head: { l: 'Average, 14 days', big: big(fmt(Math.round(avg(full.map((x) => S.days[x].kcal)))), 'kcal'), s: `Protein ${Math.round(avg(full.map((x) => S.days[x].protein || 0)))} g` }, big: (v) => big(fmt(v), 'kcal') })}</div>`) : ''}
      ${rb ? list([row({ t: 'You burn about', sub: 'From your meals and weight over two weeks', v: `${fmt(rb)} kcal` })]) : ''}
      ${list([`<div class="row"><span class="row-in"><span class="row-t">Water<small>Only if you want to count it</small></span><span class="row-v">${d.waterMl ? `${f1(d.waterMl / 1000)} l` : '—'}</span></span><button class="mini-btn"${act('water', { date, n: -250 })} aria-label="Remove 250 ml">−</button><button class="mini-btn"${act('water', { date, n: 250 })} aria-label="Add 250 ml">+250 ml</button></div>`, row({ t: 'Goals', attrs: to('bodygoals') })])}
      ${note('Fastest way: write to the bot what you ate, or send a photo. It estimates calories and protein.')}`;
  },
});
onAction('foodDay', ({ date }) => { if (date <= todayISO()) { if (topPage()?.name === 'food') setParams({ date }); else openPage('food', { date }); } });
onAction('mealAgain', ({ name, date }) => { const m = usualMeals().find((x) => x.name === name); if (m) { addMeal(date, { ...m, type: typeNow() }); toast(`${m.name} added`); } });
onAction('water', ({ date, n }) => mutateDay(date, (d) => { d.waterMl = Math.max(0, (d.waterMl || 0) + n); }).catch(handleDbError));
const MF = {};
registerPage('meal', {
  title: ({ id }) => (id === 'new' ? 'New Meal' : 'Meal'),
  enter: ({ id, date }) => { const m = mealsOf(date).find((x) => x.id === id) || {}; Object.assign(MF, { name: m.name || '', kcal: m.kcal ?? '', protein: m.protein ?? '', carbs: m.carbs ?? '', fat: m.fat ?? '', type: m.type || typeNow() }); },
  render: ({ id, date }) => `<p class="under-date">${dayName(date)}</p><div class="chips-row">${TYPES.map(([k, t]) => `<button class="sub-chip ${MF.type === k ? 'active' : ''}"${act('mealType', { k })}>${t}</button>`).join('')}</div>
    ${list([input('What', 'data-mf="name" maxlength="80" placeholder="Skyr z owocami"', MF.name, '', '', 'text-in'), input('Calories', 'data-mf="kcal" placeholder="0"', MF.kcal, 'kcal'), input('Protein', 'data-mf="protein" placeholder="0"', MF.protein, 'g'), input('Carbs', 'data-mf="carbs" placeholder="—"', MF.carbs, 'g'), input('Fat', 'data-mf="fat" placeholder="—"', MF.fat, 'g')])}
    ${wide(id === 'new' ? 'Add' : 'Save', act('mealSave', { id, date }), 'is-fill')}${id !== 'new' ? wide('Delete', act('mealDel', { id, date }), 'is-danger') : ''}`,
  bind(v, { id }) { v.querySelectorAll('[data-mf]').forEach((i) => i.addEventListener('input', () => { MF[i.dataset.mf] = i.value; })); if (id === 'new') setTimeout(() => v.querySelector('[data-mf=name]')?.focus({ preventScroll: true }), 400); },
});
onAction('mealType', ({ k }) => { MF.type = k; renderNow(); });
onAction('mealSave', ({ id, date }) => { const name = MF.name.trim(), v = (k, hi) => { const n = num(MF[k]); return n == null ? null : Math.max(0, Math.min(hi, Math.round(n))); }, x = { name, type: MF.type, kcal: v('kcal', 9000), protein: v('protein', 900), carbs: v('carbs', 1500), fat: v('fat', 900) }; if (!name) { toast('What did you eat?'); return; } back(); setTimeout(() => { if (id === 'new') addMeal(date, x); else mutateDay(date, (d) => { d.meals = (d.meals || []).map((m) => (m.id === id ? Object.fromEntries(Object.entries({ ...m, ...x }).filter(([, q]) => q != null)) : m)); }).catch(handleDbError); toast(id === 'new' ? 'Added' : 'Saved'); }, 350); });
onAction('mealDel', ({ id, date }) => { const was = [...mealsOf(date)]; back(); setTimeout(() => { mutateDay(date, (d) => { d.meals = (d.meals || []).filter((m) => m.id !== id); }).catch(handleDbError); toast('Deleted', 6000, () => mutateDay(date, (d) => { d.meals = was; }).catch(handleDbError)); }, 350); });

// ---------- Wymiary (dzień → measurements, te same nazwy co w bocie) ----------
const MS = [['waistCm', 'Waist'], ['chestCm', 'Chest'], ['armCm', 'Arm'], ['thighCm', 'Thigh']], MD = {};
registerPage('measures', {
  title: 'Measurements',
  enter: () => Object.keys(MD).forEach((k) => delete MD[k]),
  render({ k = 'waistCm' }) {
    const days = Object.values(S.days).filter((d) => d?.measurements && d.date <= todayISO()).sort((a, b) => (a.date < b.date ? -1 : 1)), of = (q) => days.filter((d) => d.measurements[q] > 0).map((d) => ({ date: d.date, v: d.measurements[q] })), p = of(k), name = MS.find((x) => x[0] === k)[1], ago = p.length ? dayDiff(days.at(-1).date, todayISO()) : null;
    return `${p.length ? `${seg(MS.filter(([q]) => of(q).length), k, 'msTab')}${card(`<div class="pad">${chart({ type: 'line', color: COL.purple, h: 160, tick: (v) => fmt1(v), pts: p.slice(-40).map((x) => ({ v: x.v, l: fmtDay(x.date), full: longDay(x.date), go: { o: 'day', p: { date: x.date } } })), head: { l: `${name}, ${longDay(p.at(-1).date)}`, big: big(f1(p.at(-1).v), 'cm', 'x34'), s: p.length > 1 ? `${p.at(-1).v > p[0].v ? '+' : '−'}${f1(Math.abs(p.at(-1).v - p[0].v))} cm since ${longDay(p[0].date)}` : '' }, big: (v) => big(f1(v), 'cm', 'x34') })}</div>`)}` : empty('body', 'No Measurements Yet', 'Once every two weeks is enough. The tape often shows a change before the scale does.')}
      ${sec('Measure Today')}${list(MS.map(([q, t]) => input(t, `data-ms="${q}" placeholder="${of(q).length ? f1(of(q).at(-1).v) : '—'}"`, MD[q] ?? '', 'cm')))}${wide('Save', act('msSave'), 'is-fill')}
      ${note(`${ago != null ? `Last time ${ago ? `${n1(ago, 'day')} ago` : 'today'}. ` : ''}Measure in the morning, always in the same place. Leave a field empty to skip it.`)}`;
  },
  bind(v) { v.querySelectorAll('[data-ms]').forEach((i) => i.addEventListener('input', () => { MD[i.dataset.ms] = i.value; })); },
});
onAction('msTab', ({ k }) => setParams({ k }));
onAction('msSave', () => { const up = Object.fromEntries(Object.entries(MD).map(([k, v]) => [k, num(v)]).filter(([, v]) => v > 0)); if (!Object.keys(up).length) { toast('Enter at least one number'); return; } if (Object.values(up).some((v) => v < 15 || v > 250)) { toast('Check the numbers, they are in centimetres'); return; } Object.keys(MD).forEach((k) => delete MD[k]); mutateDay(todayISO(), (d) => { d.measurements = { ...(d.measurements || {}), ...up }; }).catch(handleDbError); toast('Saved'); });

// ---------- Nastrój ----------
const FACE = ['Awful', 'Bad', 'Okay', 'Good', 'Great'];
export const TAGS = ['Znajomi', 'Rodzina', 'Nauka', 'Gry', 'Spacer', 'Randka', 'Stres', 'Choroba'];
export const tagRow = (d) => `<div class="chips-row in">${TAGS.map((t) => { const on = (S.days[d]?.tags || []).includes(t); return `<button class="sub-chip ${on ? 'active' : ''}" aria-pressed="${on}"${act('tag', { d, t })}>${t}</button>`; }).join('')}</div>`;
onAction('tag', ({ d, t }) => mutateDay(d, (x) => { const l = x.tags || []; x.tags = l.includes(t) ? l.filter((q) => q !== t) : [...l, t]; }).catch(handleDbError));
registerPage('mood', {
  title: 'Mood',
  render({ k = 'mood' }) {
    const t = todayISO(), all = Object.values(S.days).filter((d) => d?.date <= t && d.date > addDays(t, -180) && d[k] != null).sort((a, b) => (a.date < b.date ? -1 : 1)); if (!all.length) return `${seg([['mood', 'Mood'], ['energy', 'Energy']], k, 'moodK')}${empty('spark', 'Nothing Yet', 'Mark how you feel in Close the Day. After two weeks you will see what helps.')}${wide('Close the Day', to('close'), 'is-fill')}`;
    const P = range(30), last = all.filter((d) => d.date >= P[0]), shift = new Set(workShifts().map((s) => s.date)), dow = [1, 2, 3, 4, 5, 6, 0].map((i) => { const l = all.filter((d) => dowOf(d.date) === i).map((d) => d[k]); return { v: l.length >= 2 ? avg(l) : null, l: WD[i], full: WDAYS[i], s: n1(l.length, 'day') }; });
    const T = [...TAGS.map((g) => [g, (d) => (d.tags || []).includes(g)]), ['Work', (d) => shift.has(d.date)], ['Gym', trained], ['7 h of sleep or more', (d) => (d.sleepH ? d.sleepH >= 7 : null)]].map(([name, f]) => { const a = all.filter((d) => f(d) === true).map((d) => d[k]), b = all.filter((d) => f(d) === false).map((d) => d[k]); return { name, a, b, diff: avg(a) - avg(b), ok: a.length >= 5 && b.length >= 5 }; }), cmp = T.filter((x) => x.ok).map((x) => ({ ...x, sure: permTest([x.a, x.b], `mood-${x.name}`) < 0.05 })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)), few = T.filter((x) => !x.ok && x.a.length);
    const diary = all.filter((d) => d.journal).reverse().slice(0, 5);
    return `${seg([['mood', 'Mood'], ['energy', 'Energy']], k, 'moodK')}
      ${card(`<div class="pad">${chart({ type: 'line', color: COL.green, h: 150, axis: false, pts: P.map((d) => ({ v: S.days[d]?.[k] ?? null, l: fmtDay(d), full: dayName(d), s: esc(S.days[d]?.journal || '').slice(0, 60), go: { o: 'day', p: { date: d } } })), head: { l: 'Average, last 30 days', big: big(last.length ? fmt1(avg(last.map((d) => d[k]))) : '—', 'of 5', 'x34'), s: `${n1(last.length, 'day')} marked` }, big: (v) => big(k === 'mood' ? FACE[v - 1] : v, k === 'mood' ? '' : 'of 5') })}</div>`)}
      ${card(`<div class="pad"><span class="ro-l">By weekday</span>${chart({ pts: dow, color: COL.green, h: 90, axis: false, soft: false, values: (v) => fmt1(v), big: (v) => big(fmt1(v), 'of 5') })}</div>`)}
      ${cmp.length ? sec('What Goes With It') + list(cmp.map((x) => row({ t: esc(x.name), sub: `${fmt1(avg(x.a))} on ${n1(x.a.length, 'day')}, ${fmt1(avg(x.b))} on other days${x.sure ? '' : '. Could be chance'}`, v: `${x.diff >= 0 ? '+' : '−'}${fmt1(Math.abs(x.diff))}`, vcls: x.sure ? (x.diff > 0 ? 'is-in' : 'is-warn') : '' }))) + note('Colored numbers are too big to be chance. A link is not proof of a cause.') : ''}
      ${few.length ? note(`Not enough days yet: ${few.map((x) => esc(x.name)).join(', ')}.`) : ''}
      ${diary.length ? sec('Journal', link('Show All', to('journal'))) + list(diary.map((d) => row({ t: longDay(d.date), sub: esc(d.journal), v: d.mood ? FACE[d.mood - 1] : '', attrs: to('day', { date: d.date }), cls: 'long' }))) : ''}`;
  },
});
onAction('moodK', ({ k }) => setParams({ k }));
registerPage('journal', {
  title: 'Journal', right: () => pill('Write', act('journal', { d: todayISO() })),
  render() {
    const t = todayISO(), l = Object.values(S.days).filter((d) => d?.journal && d.date <= t).sort((a, b) => (a.date < b.date ? 1 : -1)), m = new Map(); if (!l.length) return empty('book', 'Nothing Written Yet', 'One sentence a day is enough. In a year you will be glad you have it.'); l.forEach((d) => { const k = d.date.slice(0, 7); m.set(k, [...(m.get(k) || []), d]); });
    const ago = [['A month ago', 30], ['Half a year ago', 182], ['A year ago', 365]].map(([n, k]) => [n, S.days[addDays(t, -k)]]).filter(([, d]) => d?.journal), one = (d, title) => row({ t: title || `${WDAYS[dowOf(d.date)]}, ${longDay(d.date)}`, sub: esc(d.journal), v: d.mood ? FACE[d.mood - 1] : '', attrs: to('day', { date: d.date }), cls: 'long' });
    return `${list([row({ t: 'Days written', v: `${l.length}` }), row({ t: 'Mood and energy', attrs: to('mood') })])}${ago.length ? sec('Back Then') + list(ago.map(([n, d]) => one(d, n))) : ''}${[...m].slice(0, 12).map(([k, x]) => sec(`${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}`) + fold(`journal-${k}`, x.map((d) => one(d)))).join('')}`;
  },
});

// ---------- Wyzwanie: długie (30, 60, 75 dni) i tygodniowe od bota ----------
const RULES = [['sleep', 'Sleep enough', 'sleep'], ['steps', 'Reach your steps', 'steps'], ['gym', 'Workout or a long walk', null], ['read', 'Read 10 pages', null], ['sweets', 'No sweets', null], ['skin', 'Skincare', null], ['study', '30 minutes of study', null], ['fast', 'No fast food', null], ['phone', 'No phone in bed', null], ['journal', 'One sentence in the journal', 'journal']];
const long = () => S.profile.long || null, goalsL = () => { const g = bodyGoals(); return { sleep: g.sleep, steps: g.steps }; };
export const longNow = () => longState(long(), S.days, todayISO(), goalsL());
const LF = { days: 30, rules: ['sleep', 'steps', 'gym', 'sweets'], own: '' };
export function weekChallenge() {
  const c = S.profile.challenge; if (!c?.title || !c.end || c.end < todayISO()) return null; const ds = Array.from({ length: dayDiff(c.start, c.end) + 1 }, (_, i) => addDays(c.start, i)).filter((d) => d <= todayISO()), h = c.metric === 'nawyk' ? (S.profile.habits || []).find((x) => norm(x.name).includes(norm(c.habit || c.title)) || norm(c.habit || c.title).includes(norm(x.name))) : null;
  const f = { woda: (d) => (d.waterMl || 0) >= (c.dailyTarget || 2000), treningi: trained, 'białko': (d) => (d.protein || 0) >= (c.dailyTarget || 100), kroki: (d) => (d.steps || 0) >= (c.dailyTarget || 8000), sen: (d) => (d.sleepH || 0) >= (c.dailyTarget || 7), nawyk: (d) => !!(h && d.habits?.[h.id]) }[c.metric]; if (!f) return { ...c, done: null };
  return { ...c, done: ds.filter((d) => f(S.days[d] || {})).length, left: dayDiff(todayISO(), c.end) };
}
registerPage('challenge', {
  title: 'Challenge',
  render() {
    const c = long(), w = weekChallenge(), wk = w ? sec('This Week') + card(`<div class="pad"><b class="q">${esc(w.title)}</b>${w.description ? `<p class="sub">${esc(w.description)}</p>` : ''}${w.done != null ? `<div class="ro gap-t">${big(w.done, `of ${n1(w.targetDays || 7, 'day')}`)}</div>${bar(w.done / (w.targetDays || 7), w.done >= (w.targetDays || 7) ? COL.green : COL.blue, 'mid')}` : ''}</div>`) + note(`Set by the bot, ${w.left ? `${n1(w.left, 'day')} left` : 'last day'}.`) : '';
    if (!c) {
      return `${empty('flag', 'Start a Challenge', 'A few simple rules, every day, for 30 to 75 days. A missed day does not end it.')}
        ${seg([[30, '30 days'], [60, '60 days'], [75, '75 days']], LF.days, 'lfDays')}
        ${sec('Your Rules')}${list(RULES.map(([k, t, auto]) => `<label class="row"><span class="row-in"><span class="row-t">${t}${auto ? '<small>Counts by itself</small>' : ''}</span><input type="checkbox" class="switch" data-change="lfRule" data-k="${k}" ${LF.rules.includes(k) ? 'checked' : ''}></span></label>`))}
        ${list([input('Your own rule', 'id="lf-own" maxlength="50" placeholder="Zimny prysznic"', LF.own, '', '', 'text-in')])}${wide(`Start ${LF.days} Days`, act('lfGo'), 'is-fill')}${note('Three or four rules work better than eight.')}${wk}`;
    }
    const s = longNow(), t = todayISO(), d = S.days[t] || {};
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${esc(c.title)}</span>${big(s.soon ? 'Soon' : s.over ? 'Finished' : `Day ${s.day}`, s.soon || s.over ? '' : `of ${s.n}`, 'x44')}<span class="ro-s">${s.soon ? `Starts in ${n1(s.soon, 'day')}` : `${n1(s.full, 'full day')}, ${Math.round(s.pct * 100)}%`}</span></div>${bar(s.day / s.n, COL.green, 'mid')}<div class="dots75">${s.list.map((x) => `<i class="${x.s}" title="${longDay(x.iso)}"></i>`).join('')}</div></div>`)}
      ${s.over ? card(`<div class="verdict" style="--c:${COL.green}"><span class="v-ic">${svg('tick', 32, 2.6)}</span><h2>${s.pct >= 0.8 ? 'Great Job' : 'You Made It'}</h2><p>${n1(s.full, 'full day')} out of ${s.n}.</p></div>`) : s.soon ? '' : sec('Today', `<span class="sec-v">${s.doneToday} of ${c.rules.length}</span>`) + list(c.rules.map((r) => { const on = ruleDone(r, d, goalsL()), au = r.auto && !d.long?.[r.id]; return `<div class="row task hab ${on ? 'is-on' : ''}"><button class="tk" aria-label="${on ? 'Undo' : 'Done'}: ${esc(r.text)}"${act('longTick', { id: r.id })}><i>${svg('tick', 18, 3)}</i></button><span class="row-in"><span class="row-t"><span class="row-n">${esc(r.text)}</span>${au ? `<small>${on ? 'Counted by itself' : 'Counts by itself, or tick it'}</small>` : ''}</span></span></div>`; }))}
      ${list([row({ t: 'Full days in a row', v: String(s.row) }), row({ t: 'Yesterday', v: s.list.find((x) => x.iso === addDays(t, -1)) ? `${s.list.find((x) => x.iso === addDays(t, -1)).k} of ${c.rules.length}` : '—', attrs: s.day > 1 && !s.over ? act('longYes') : '', chev: s.day > 1 && !s.over })])}
      ${wide(s.over ? 'New Challenge' : 'End the Challenge', act('longEnd'), s.over ? 'is-fill' : 'is-danger')}${wk}`;
  },
  bind(v) { v.querySelector('#lf-own')?.addEventListener('input', (e) => { LF.own = e.target.value; }); },
});
onAction('lfDays', ({ k }) => { LF.days = +k; renderNow(); });
onChange('lfRule', (on, el) => { LF.rules = on ? [...LF.rules, el.dataset.k] : LF.rules.filter((x) => x !== el.dataset.k); });
onAction('lfGo', () => { const rules = [...RULES.filter(([k]) => LF.rules.includes(k)).map(([id, text, auto]) => ({ id, text, ...(auto ? { auto } : {}) })), ...(LF.own.trim() ? [{ id: `own${newId()}`, text: LF.own.trim() }] : [])]; if (!rules.length) { toast('Choose at least one rule'); return; } saveProfile({ long: { id: newId(), title: `Glow ${LF.days}`, start: todayISO(), days: LF.days, rules } }); toast('Day 1. Go!'); });
const tickLong = (iso, id) => { const c = long(), r = c.rules.find((x) => x.id === id), was = ruleDone(r, S.days[iso], goalsL()); if (was && !S.days[iso]?.long?.[id]) { toast('This one is counted from your data'); return; } mutateDay(iso, (d) => { d.long = { ...(d.long || {}), [id]: !d.long?.[id] }; }).catch(handleDbError); };
onAction('longTick', ({ id }) => tickLong(todayISO(), id));
onAction('longYes', async () => { const c = long(), y = addDays(todayISO(), -1), v = await choose({ title: 'Yesterday', text: 'Tap a rule you did', items: c.rules.map((r) => ({ label: r.text, value: r.id, on: ruleDone(r, S.days[y], goalsL()) })) }); if (v) tickLong(y, v); });
onAction('longEnd', async () => { const c = long(), s = longNow(); if (!s.over && !await ask('End the challenge?', 'End It', `You are on day ${s.day} of ${s.n}.`)) return; const h = [...(S.profile.long_history || []), { title: c.title, start: c.start, days: c.days, full: s.full, end: todayISO() }].slice(-20); saveProfile({ long: null, long_history: h }); toast('Ended', 6000, () => saveProfile({ long: c, long_history: h.slice(0, -1) })); });

// ---------- Skupienie: czas liczony od godziny, więc przerwa w innej aplikacji niczego nie psuje ----------
const FK = 'glow.focus'; let FO = null, fTick = null; try { FO = JSON.parse(localStorage.getItem(FK) || 'null'); } catch { FO = null; }
const fKeep = () => { try { if (FO) localStorage.setItem(FK, JSON.stringify(FO)); else localStorage.removeItem(FK); } catch { /* brak */ } }, fLeft = () => (FO ? (FO.paused ? FO.left : (FO.until - Date.now()) / 1000) : 0), FS = { min: 25, item: null };
export const focusNow = () => (FO && fLeft() > 0 ? { left: fLeft(), what: FO.name } : null);
const focusMin = (d) => (S.days[d]?.focus || []).reduce((s, x) => s + (x.min || 0), 0);
function fDone(min) { const f = FO; FO = null; fKeep(); clearInterval(fTick); if (min < 1) { renderNow(); return; } const d = new Date(f.start), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; mutateDay(iso, (x) => { x.focus = [...(x.focus || []), { id: newId(), start: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, min, ...(f.item ? { item: f.item } : {}), what: f.name }]; }).catch(handleDbError); if (f.item) logFocus(f.item, min, iso); try { navigator.vibrate?.(300); } catch { /* brak */ } toast(`${min} min saved${f.item ? ` to ${f.name}` : ''}`); }
const fCheck = () => { if (FO && !FO.paused && fLeft() <= 0) { fDone(FO.min); return true; } return false; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) fCheck(); }); setInterval(() => { if (S.user && S.ready.days) fCheck(); }, 5000);
registerPage('focus', {
  title: 'Focus',
  render() {
    const t = todayISO(), ex = ahead(S.study, t), P = range(7), wk = P.reduce((s, d) => s + focusMin(d), 0), td = S.days[t]?.focus || [];
    if (FO) { const l = Math.max(0, fLeft()), p = 1 - l / (FO.min * 60), r = 104, c = 2 * Math.PI * r; return `<div class="focus"><svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="${r}"/><circle class="on" id="fo-r" cx="120" cy="120" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 120 120)"/></svg><div><b id="fo-t">${clock(Math.ceil(l))}</b><small>${esc(FO.name)}</small></div></div><div class="btns"><button class="btn-soft"${act('foPause')}>${FO.paused ? 'Continue' : 'Pause'}</button><button class="btn-soft"${act('foStop')}>Stop</button></div>${note('You can lock the phone. The time keeps counting and saves itself when you come back.')}`; }
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Focused today</span>${hmBig(focusMin(t) / 60, 'x34')}<span class="ro-s">${hm(wk / 60)} in 7 days</span></div></div>`)}
      ${seg([[25, '25 min'], [50, '50 min'], [90, '90 min']], FS.min, 'foMin')}
      ${sec('What For')}<div class="chips-row">${[...ex.map((x) => [x.id, x.name]), [null, 'Something else']].map(([id, n]) => `<button class="sub-chip ${FS.item === id ? 'active' : ''}"${act('foItem', { id })}>${esc(n)}</button>`).join('')}</div>
      ${wide('Start', act('foGo'), 'is-fill')}${note(ex.length ? 'Time for an exam goes straight to its study plan.' : 'Add an exam in Exams and this time will count toward it.')}
      ${td.length ? sec('Today') + list(td.map((x) => row({ t: esc(x.what || 'Focus'), sub: x.start, v: `${x.min} min`, lead: tile('clock', COL.purple) }))) : ''}
      ${wk ? card(`<div class="pad">${chart({ pts: P.map((d) => ({ v: focusMin(d), l: WD[dowOf(d)], full: dayName(d), on: d === t })), color: COL.purple, h: 110, axis: false, soft: true, values: (v) => v, head: { l: 'Last 7 days', big: hmBig(wk / 60), s: '' }, big: (v) => big(v, 'min') })}</div>`) : ''}`;
  },
  bind() { clearInterval(fTick); if (!FO) return; const c = 2 * Math.PI * 104; fTick = setInterval(() => { if (!FO || topPage()?.name !== 'focus') { clearInterval(fTick); return; } if (fCheck()) return; const l = Math.max(0, fLeft()), e = document.querySelector('#fo-t'), r = document.querySelector('#fo-r'); if (e) e.textContent = clock(Math.ceil(l)); if (r) r.style.strokeDashoffset = c * (l / (FO.min * 60)); }, 500); },
});
onAction('foMin', ({ k }) => { FS.min = +k; renderNow(); }); onAction('foItem', ({ id }) => { FS.item = id; renderNow(); });
onAction('foGo', () => { const x = S.study.find((q) => q.id === FS.item); FO = { start: Date.now(), until: Date.now() + FS.min * 60000, min: FS.min, item: x?.id || null, name: x?.name || 'Skupienie' }; fKeep(); renderNow(); });
onAction('foPause', () => { if (!FO) return; if (FO.paused) { FO.until = Date.now() + FO.left * 1000; delete FO.paused; delete FO.left; } else { FO.left = fLeft(); FO.paused = true; } fKeep(); renderNow(); });
onAction('foStop', async () => { if (!FO) return; const min = Math.floor((FO.min * 60 - fLeft()) / 60); if (min >= 1) { const v = await choose({ title: `You focused for ${min} min`, items: [{ label: 'Save It', value: 's' }, { label: 'Throw Away', value: 'x', danger: true }] }); if (!v) return; if (v === 's') { fDone(min); return; } } FO = null; fKeep(); renderNow(); });

// ---------- Dni bez: liczone same z płatności albo od daty ----------
const wo = () => S.profile.without || [];
const lastPay = (c) => (S.all || []).filter((t) => t.type === 'expense' && cost(t) > 0 && (t.categoryId === c || rootId(t.categoryId) === c) && t.date <= todayISO()).reduce((a, t) => (t.date > a ? t.date : a), '');
const firstDay = () => (S.all || []).reduce((a, t) => (t.date < a ? t.date : a), todayISO());
const woDays = (w) => { const s = w.cat ? [lastPay(w.cat) || firstDay(), w.since || ''].sort().at(-1) : w.since; return s ? Math.max(0, dayDiff(s, todayISO())) : 0; };
registerPage('without', {
  title: 'Days Without', right: () => pill('Add', act('woAdd')),
  render: () => (wo().length ? `${wo().map((w) => { const n = woDays(w), last = w.cat ? lastPay(w.cat) : w.since; return `<button class="card goal"${act('woMenu', { id: w.id })}><span class="goal-h">${w.cat ? catTile(w.cat) : tile('shield', COL.green)}<b>${esc(w.name)}</b></span><span class="goal-n">${big(n, n === 1 ? 'day' : 'days', 'x34')}</span><small>${w.cat ? (last ? `Last payment ${longDay(last)}` : 'No payments yet') : `Since ${longDay(w.since)}`}${w.best > n ? `, best ${w.best}` : ''}</small></button>`; }).join('')}${note('Counters with a category start again by themselves when a payment shows up.')}` : `${empty('shield', 'Count the Days Without', 'Fast food, delivery, new skins, cigarettes. A category counts by itself from your payments.')}${wide('Add', act('woAdd'), 'is-fill')}`),
});
onAction('woAdd', async () => { const cats = S.cats.filter((c) => c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && /dostaw|fast|miescie|gry|skin|amazon|sklepy|rozryw/i.test(norm(c.name))), v = await choose({ title: 'Days Without', text: 'A category counts by itself', items: [...cats.map((c) => ({ label: c.name, value: c.id })), { label: 'Something Else', value: '*' }] }); if (!v) return; if (v === '*') { openPage('woNew', {}); return; } if (wo().some((w) => w.cat === v)) { toast('You already have this one'); return; } saveProfile({ without: [...wo(), { id: newId(), name: `Bez: ${catById(v).name}`, cat: v }] }); });
const WF = { name: '', since: '' };
registerPage('woNew', { title: 'Days Without', enter: () => { WF.name = ''; WF.since = todayISO(); }, render: () => `${list([input('Without what', 'id="wo-name" maxlength="40" placeholder="Papierosy"', WF.name, '', '', 'text-in'), `<label class="row"><span class="row-in"><span class="row-t">Since</span><input type="date" id="wo-since" class="date-in" max="${todayISO()}" value="${WF.since}"></span></label>`])}${wide('Start', act('woSave'), 'is-fill')}`, bind(v) { v.querySelector('#wo-name').addEventListener('input', (e) => { WF.name = e.target.value; }); v.querySelector('#wo-since').addEventListener('input', (e) => { WF.since = e.target.value; }); } });
onAction('woSave', () => { const n = WF.name.trim(); if (!n || !WF.since || WF.since > todayISO()) { toast('Enter a name and a date'); return; } back(); setTimeout(() => saveProfile({ without: [...wo(), { id: newId(), name: `Bez: ${n}`, since: WF.since }] }), 350); });
onAction('woMenu', async ({ id }) => { const was = wo(), w = was.find((x) => x.id === id), v = await choose({ title: w.name, items: [...(w.cat ? [{ label: 'Show Payments', value: 'p' }] : []), { label: 'Start Again From Today', value: 'r' }, { label: 'Delete', value: 'd', danger: true }] }); if (v === 'p') openPage('category', { id: w.cat }); if (v === 'r') { saveProfile({ without: was.map((x) => (x.id === id ? { ...x, since: todayISO(), best: Math.max(x.best || 0, woDays(x)) } : x)) }); toast('Counting again from today', 6000, () => saveProfile({ without: was })); } if (v === 'd') { saveProfile({ without: was.filter((x) => x.id !== id) }); toast('Deleted', 6000, () => saveProfile({ without: was })); } });

// ---------- Przegląd tygodnia ----------
const RV = { p: ['', '', ''], note: '', for: null };
/** Tydzień do przeglądu: od soboty ten bieżący, w poniedziałek i wtorek jeszcze poprzedni. */
export const reviewWeek = () => { const t = todayISO(), d = (dowOf(t) + 6) % 7; return d >= 5 ? mondayOf(t) : d <= 1 ? addDays(mondayOf(t), -7) : mondayOf(t); };
export const reviewDue = () => { const d = dowOf(todayISO()), h = new Date().getHours(); return (d === 0 && h >= 15) || d === 1 ? S.profile.reviewed !== reviewWeek() : false; };
registerPage('review', {
  title: 'Week Review',
  enter: () => { const nx = addDays(reviewWeek(), 7), p = S.profile.week_plan; RV.for = nx; RV.p = ['', '', '']; RV.note = ''; if (p?.start === nx) { (p.priorities || []).slice(0, 3).forEach((x, i) => { RV.p[i] = x.text; }); RV.note = p.note || ''; } },
  render() {
    const a = reviewWeek(), z = addDays(a, 6), t = todayISO(), ds = Array.from({ length: 7 }, (_, i) => addDays(a, i)).filter((d) => d <= t), nx = addDays(a, 7), nz = addDays(a, 13), inW = (d, x, y) => d >= x && d <= y, day = (t2) => { const k = M.kindOf(t2); return k === 'daily' || k === 'large'; };
    const sp = (x, y) => (S.all || []).filter((q) => q.type === 'expense' && inW(q.date, x, y) && day(q)).reduce((s, q) => s + cost(q), 0), now = sp(a, z), was = avg([1, 2, 3, 4].map((k) => sp(addDays(a, -7 * k), addDays(a, -7 * k + ds.length - 1)))), b = M.budgetFor(), over = (b?.env || []).filter((e) => e.over || e.status === 'fast'), nr = toRate().filter((q) => inW(q.date, a, z)).length;
    const D = ds.map((d) => S.days[d] || {}), sl = D.map((d) => d.sleepH).filter(Boolean), st = D.map((d) => d.steps).filter(Boolean), g = gymDays(a), goal = bodyGoals(), md = D.map((d) => d.mood).filter(Boolean), hb = (S.profile.habits || []).length ? D.reduce((s, d) => s + S.profile.habits.filter((h) => d.habits?.[h.id]).length, 0) / (S.profile.habits.length * ds.length) : null;
    const done = S.tasks.filter((q) => q.status === 'done' && inW(q.doneDate || '', a, z)).length, late = openTasks().filter((q) => q.due && q.due < t), sh = workShifts().filter((s) => inW(s.date, nx, nz)), ex = ahead(S.study, nx).filter((q) => q.date <= addDays(nz, 7)), dt = datesAhead(S.dates, nx, 13), ev = S.events.filter((e) => inW(e.date, nx, nz)), old = S.profile.week_plan?.start === a ? S.profile.week_plan.priorities || [] : [];
    return `<p class="under-date">${fmtDay(a)} – ${fmtDay(z)}</p>
      ${sec('Money')}${list([row({ t: 'Everyday spending', sub: was ? `Usually ${zr(was)} by this day` : '', v: zr(now), vsub: was ? `${now > was ? '+' : '−'}${Math.round(Math.abs(now / was - 1) * 100)}%` : '', vcls: 'ink' }), ...over.map((e) => row({ t: esc(e.name), v: e.over ? `${zr(e.over)} over` : 'Too fast', vcls: 'is-warn', lead: catTile(e.id), attrs: to('category', { id: e.id }) })), nr && row({ t: 'Payments without a rating', v: String(nr), attrs: to('rateall') })])}
      ${sec('Body')}${list([row({ t: 'Workouts', v: `${g.done} of ${goal.perWeek}`, vcls: g.done >= goal.perWeek ? 'is-in' : '' }), sl.length && row({ t: 'Sleep, average', v: hm(avg(sl)) }), st.length && row({ t: 'Steps, average', v: fmt(Math.round(avg(st))) }), md.length && row({ t: 'Mood, average', v: `${fmt1(avg(md))} of 5` }), hb != null && row({ t: 'Habits', v: `${Math.round(hb * 100)}%` })])}
      ${old.length ? sec('Your Priorities') + list(old.map((p) => row({ t: esc(p.text), v: { zrobione: 'Done', 'w trakcie': 'Started', porzucone: 'Dropped' }[p.status] || 'Not done', vcls: p.status === 'zrobione' ? 'is-in' : '' }))) : ''}
      ${sec('Tasks')}${list([row({ t: 'Done this week', v: String(done) })])}${late.length ? list(late.slice(0, 6).map((q) => taskRow(q))) + note('Overdue. Do it, move it or delete it.') : ''}
      ${sec('Next Week')}${list([row({ t: 'Work', sub: sh.length ? sh.map((s) => WD[dowOf(s.date)]).join(', ') : '', v: sh.length ? `${fmt1(hrs(sh))} h` : 'No schedule yet', lead: tile('work', COL.indigo), attrs: to('work') }), ...ex.map((q) => row({ t: esc(q.name), sub: longDay(q.date), v: q.time || '', lead: tile('cap', COL.purple), attrs: to('exam', { id: q.id }) })), ...dt.map((q) => row({ t: esc(q.name), sub: longDay(q.on), lead: tile('gift', '#AF52DE'), attrs: to('date', { id: q.id }) })), ...ev.slice(0, 5).map((e) => row({ t: esc(e.title), sub: longDay(e.date), v: e.start || '', lead: tile('cal', COL.green), attrs: to('day', { date: e.date }) }))])}
      ${sec('Three Things That Matter')}${list([0, 1, 2].map((i) => `<label class="row"><span class="row-in"><input class="text-in left" data-rv="${i}" maxlength="80" placeholder="${['Najważniejsza rzecz', 'Druga', 'Trzecia'][i]}" value="${esc(RV.p[i])}" autocomplete="off" aria-label="Priority ${i + 1}"></span></label>`))}
      ${wide(S.profile.reviewed === a ? 'Save Again' : 'Finish Review', act('rvSave'), 'is-fill')}`;
  },
  bind(v) { v.querySelectorAll('[data-rv]').forEach((i) => i.addEventListener('input', () => { RV.p[+i.dataset.rv] = i.value; })); },
});
onAction('rvSave', () => { const l = RV.p.map((x) => x.trim()).filter(Boolean), cur = S.profile.week_plan, keepS = (x) => (cur?.start === RV.for && (cur.priorities || []).find((p) => p.text === x)?.status) || 'do zrobienia', a = reviewWeek(); saveProfile({ reviewed: a, ...(l.length ? { week_plan: { start: RV.for, end: addDays(RV.for, 6), note: RV.note || '', priorities: l.map((text) => ({ text, status: keepS(text) })) } } : {}) }); back(); toast('Week reviewed'); });

// ---------- Start liczenia (1 stycznia): co przygotować ----------
/** Lista rzeczy do sprawdzenia przed startem. null, gdy jest za wcześnie albo już po (10 dni po starcie). */
export function readyList() {
  const t = todayISO(), s = startDate(), n = dayDiff(t, s); if (n > 14 || n < -10 || !S.all) return null; const y = s.slice(0, 7), sb = staleBanks(), nr = toRate().length, lim = S.plan.next?.month === y || (t >= s && S.plan.limitsFor === y) || Object.values(S.plan.targets || {}).some((v) => v > 0), yg = (S.profile.year_goals || []).length, sh = workShifts(y).length, dup = (S.all || []).filter((q) => /test apple pay/i.test(`${q.merchant} ${q.note}`));
  return [
    [!sb.length, 'Fresh bank statements', sb.length ? `${sb.length} older than a week. This sets your opening balance` : 'All fresh', to('statements')], [!limitsDue() && lim, 'Limits for the new month', limitsDue() ? 'Choose them once, they start on the 1st' : 'Set', to('newlimits')], [!nr, 'Rate the old payments', nr ? `${n1(nr, 'payment')} left` : 'All rated', to('rateall')],
    [yg > 0, 'Goals for the year', yg ? n1(yg, 'goal') : 'Weight, workouts, savings', to('ygoals')], [sh > 0, 'Work schedule', sh ? `${n1(sh, 'shift')} in ${MONTHS[+y.slice(5) - 1].toLowerCase()}` : 'Nothing for the first month yet', to('work')], [!!S.profile.target_weight_kg && !!bodyGoals().protein, 'Body goals', 'Sleep, steps, weight, protein', to('bodygoals')],
    ...(dup.length ? [[false, 'Delete the test payment', `${zl(dup[0].amount)}, ${longDay(dup[0].date)}`, to('payment', { id: dup[0].id })]] : []),
  ];
}
registerPage('ready', {
  title: () => `Ready for ${startDate().slice(0, 4)}`,
  render() {
    const l = readyList(); if (!l) return empty('flag', 'Nothing to Prepare', 'This list appears two weeks before counting starts.'); const k = l.filter((x) => x[0]).length, n = dayDiff(todayISO(), startDate());
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${n > 0 ? `Counting starts in ${n1(n, 'day')}` : isLive() ? 'Counting has started' : ''}</span>${big(k, `of ${l.length} ready`, 'x34')}</div>${bar(k / l.length, COL.green, 'mid')}</div>`)}${list(l.map(([ok, t, s, a]) => row({ t, sub: s, lead: tile(ok ? 'tick' : 'ring', ok ? COL.green : COL.gray), attrs: a })))}${note(`Averages, records and yearly numbers count from ${longDay(startDate())}. Earlier payments stay, they are only used to know what is usual for you.`)}`;
  },
});
