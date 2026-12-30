// ===== Glow – codzienny rytm: Close the Day, nawyki, cele roku, rok w kratkach =====
import { S, esc, todayISO, addDays, dayDiff, dowOf, MON, WD, WDAYS, fmt, fmt1, longDay, n1, norm, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, choose, ask, cost, shiftOn, isOffDay, okWeight, setParams, workShifts, haptic } from './core.js';
import { setDoc, updateDoc } from './fs.js';
import { mutateDay, tonight } from './body.js';
import { tagRow } from './life-ui.js';
import { skinRow } from './skin-ui.js';
import { openTasks, shiftShort, taskRow, mondayOf } from './week.js';
import { toRate } from './budget-ui.js';
import { dueOn } from './money.js';
import { COL, tile, recTile, zl, zr, hm, to, act, big, row, card, list, sec, link, note, pill, wide, empty, bar, svg, onChange } from './ui.js';

const trained = (d) => !!(d?.workouts?.length || d?.gymVisits?.length);
const saveProfile = (up) => { S.profile = { ...S.profile, ...up }; renderNow(); return setDoc(userDoc('glowup_meta', 'profile'), up, { merge: true }).catch(handleDbError); };
/** Ile dni z rzędu (do dziś albo do wczoraj, jeśli dziś jeszcze nic). */
export function streak(ok, today = todayISO()) { let d = ok(today) ? today : addDays(today, -1), n = 0; while (ok(d) && n < 3000) { n++; d = addDays(d, -1); } return n; }

// ---------- Nawyki (lista w glowup_meta/profile → habits, odhaczenia w dniu → habits { id: true }; ten sam zapis co w bocie) ----------
export const habits = () => S.profile.habits || [];
const didHabit = (id, d) => !!S.days[d]?.habits?.[id];
const HIC = [[/kreatyn|suplement|witamin|tablet|lek/, 'pill', COL.teal], [/skincare|twarz|krem|zeb/, 'drop', '#32ADE6'], [/czyta|ksiaz/, 'book', COL.orange], [/rozciag|joga|mobil|spacer/, 'walk', COL.green], [/slodycz|cukier|dieta|jedz|bialk/, 'food', '#F08C00'], [/nauk|studi|angiel|kod/, 'cap', COL.indigo], [/sen|spac|telefon/, 'moon', COL.indigo], [/woda|wody|pic/, 'drop', COL.blue], [/silown|trening|pomp/, 'gym', COL.pink]];
const habitTile = (h) => { const n = norm(h.name), x = HIC.find(([re]) => re.test(n)); return tile(x?.[1] || 'check', x?.[2] || COL.gray); };
const TICK = svg('tick', 18, 3);
export const habitRow = (h, d = todayISO(), sub = '') => `<div class="row task hab ${didHabit(h.id, d) ? 'is-on' : ''}"><button class="tk" aria-label="${didHabit(h.id, d) ? 'Undo' : 'Done'}: ${esc(h.name)}"${act('habit', { id: h.id, d })}><i>${TICK}</i></button><button class="row-in"${to('habit', { id: h.id })}><span class="row-t"><span class="row-n">${esc(h.name)}</span>${sub ? `<small>${sub}</small>` : ''}</span></button></div>`;
onAction('habit', ({ id, d }) => mutateDay(d, (x) => { x.habits = { ...(x.habits || {}), [id]: !x.habits?.[id] }; }).catch(handleDbError));
/** Podpis nawyku: seria dni albo, przy celu tygodniowym, ile już w tym tygodniu. */
const habitSub = (h, t = todayISO()) => { if (h.perWeek && h.perWeek < 7) { const m = mondayOf(t), n = Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter((d) => d <= t && didHabit(h.id, d)).length; return n >= h.perWeek ? `<span class="is-in">${n} of ${h.perWeek} this week</span>` : `${n} of ${h.perWeek} this week`; } const s = streak((d) => didHabit(h.id, d)); return s > 1 ? `${s} days in a row` : ''; };
onChange('habWhen', (v, el) => { saveProfile({ habits: habits().map((h) => { if (h.id !== el.dataset.id) return h; const { when, ...x } = h; return v ? { ...x, when: v } : x; }) }); });
onChange('habWeek', (v, el) => { const n = Math.max(1, Math.min(7, Math.round(+v || 7))); saveProfile({ habits: habits().map((h) => { if (h.id !== el.dataset.id) return h; const { perWeek, ...x } = h; return n < 7 ? { ...x, perWeek: n } : x; }) }); });
const PRESET = ['Kreatyna', 'Skincare wieczorem', '10 min czytania', 'Rozciąganie', 'Bez słodyczy', '30 min nauki'];
registerPage('habits', {
  title: 'Habits',
  right: () => pill('Add', act('habitAdd')),
  render() {
    const l = habits(), t = todayISO(), wk = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(t), i));
    if (!l.length) return `${empty('check', 'No Habits Yet', 'Small things you want to do every day. Tap one to add it.')}${list(PRESET.map((n) => row({ t: n, lead: habitTile({ name: n }), attrs: act('habitNew', { n }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>` })))}`;
    const done = l.filter((h) => didHabit(h.id, t)).length;
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Today</span>${big(done, `of ${l.length}`, 'x34')}</div>${bar(done / l.length, COL.green, 'mid')}</div>`)}
      ${[['rano', 'Morning'], ['', l.some((h) => h.when) ? 'Any Time' : ''], ['wieczór', 'Evening']].map(([w, n]) => { const g = l.filter((h) => (h.when || '') === w); return g.length ? (n ? sec(n) : '') + list(g.map((h) => habitRow(h, t, habitSub(h, t)))) : ''; }).join('')}
      ${sec('This Week')}${card(`<div class="hab-w"><span></span>${wk.map((d) => `<b class="${d === t ? 'now' : ''}">${WD[dowOf(d)]}</b>`).join('')}${l.map((h) => `<span>${esc(h.name)}</span>${wk.map((d) => (d > t ? '<i class="nil"></i>' : `<button class="${didHabit(h.id, d) ? 'on' : ''}" aria-label="${esc(h.name)}, ${longDay(d)}"${act('habit', { id: h.id, d })}><i></i></button>`)).join('')}`).join('')}</div>`)}
      ${list([row({ t: 'Challenge', sub: '30, 60 or 75 days with a few rules', lead: tile('flag', COL.red), attrs: to('challenge') }), row({ t: 'Days Without', sub: 'Fast food, delivery, anything you quit', lead: tile('shield', COL.green), attrs: to('without') })])}
      ${note('You can also write to the bot: zrobiłem kreatynę i skincare.')}`;
  },
});
const newHabit = (name) => { const n = name.trim().slice(0, 40); if (!n) return; if (habits().some((h) => norm(h.name) === norm(n))) { toast('You already have this one'); return; } saveProfile({ habits: [...habits(), { id: Math.random().toString(36).slice(2, 10), name: n, emoji: '✅' }] }); };
onAction('habitNew', ({ n }) => newHabit(n));
onAction('habitAdd', async () => { const have = habits().map((h) => norm(h.name)), v = await choose({ title: 'New Habit', items: [...PRESET.filter((n) => !have.includes(norm(n))).map((n) => ({ label: n, value: n })), { label: 'Write My Own', value: '*' }] }); if (v === '*') openPage('habit', { id: 'new' }); else if (v) newHabit(v); });
registerPage('habit', {
  title: ({ id }) => esc(habits().find((h) => h.id === id)?.name || 'New Habit'),
  render({ id }) {
    const h = habits().find((x) => x.id === id), t = todayISO(), field = `<label class="row"><span class="row-in"><span class="row-t">Name</span><input id="hab-name" class="text-in" maxlength="40" placeholder="Kreatyna" value="${esc(h?.name || '')}" autocomplete="off"></span></label>`;
    if (!h) return id === 'new' ? `${list([field])}${wide('Add Habit', act('habitSave', { id }), 'is-fill')}` : empty('check', 'Not here anymore', 'It may have been deleted.');
    const days = Object.keys(S.days).filter((d) => didHabit(id, d)).sort(), m30 = Array.from({ length: 30 }, (_, i) => addDays(t, -i)), first = days[0] || t, span = Math.max(1, Math.min(30, dayDiff(first, t) + 1)), n30 = m30.filter((d) => didHabit(id, d)).length;
    let best = 0, run = 0, prev = null; days.forEach((d) => { run = prev && dayDiff(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">In a row</span>${big(streak((d) => didHabit(id, d)), 'days', 'x44')}</div></div>`)}
      ${list([row({ t: 'Last 30 days', v: `${Math.round((n30 / span) * 100)}%` }), row({ t: 'Longest streak', v: n1(best, 'day') }), row({ t: 'Done in total', v: n1(days.length, 'time') })])}
      ${card(`<div class="pad"><span class="ro-l">Last 5 weeks</span><div class="hab-m">${Array.from({ length: 35 }, (_, i) => { const d = addDays(mondayOf(t), i - 28); return d > t ? '<i class="nil"></i>' : `<button class="${didHabit(id, d) ? 'on' : ''} ${d === t ? 'now' : ''}" aria-label="${longDay(d)}"${act('habit', { id, d })}>${+d.slice(8)}</button>`; }).join('')}</div></div>`)}
      ${list([field, `<label class="row"><span class="row-in"><span class="row-t">When</span><select class="sel" data-change="habWhen" data-id="${id}" aria-label="When">${[['', 'Any time'], ['rano', 'Morning'], ['wieczór', 'Evening']].map(([k, n]) => `<option value="${k}" ${(h.when || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></span></label>`, `<label class="row"><span class="row-in"><span class="row-t">How often</span><span class="num-wrap"><input class="num-in" inputmode="numeric" value="${h.perWeek || 7}" data-change="habWeek" data-id="${id}" aria-label="Days a week"><i>days a week</i></span></span></label>`])}${wide('Delete Habit', act('habitDel', { id }), 'is-danger')}`;
  },
  bind(v, { id }) { const i = v.querySelector('#hab-name'); if (!i) return; if (id === 'new') { setTimeout(() => i.focus({ preventScroll: true }), 400); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveHabit(id, i.value); } }); } else i.addEventListener('change', () => saveHabit(id, i.value)); },
});
const saveHabit = (id, name) => { if (!name.trim()) return; if (id === 'new') { newHabit(name); back(); return; } saveProfile({ habits: habits().map((h) => (h.id === id ? { ...h, name: name.trim() } : h)) }); toast('Saved'); };
onAction('habitSave', ({ id }) => { const v = document.querySelector('#hab-name')?.value || ''; if (!v.trim()) { toast('Enter a name'); return; } saveHabit(id, v); });
onAction('habitDel', async ({ id }) => { const was = habits(), h = was.find((x) => x.id === id); if (!h || !await ask(`Delete “${h.name}”?`, 'Delete Habit', 'Days you already marked stay in your data.')) return; back(); setTimeout(() => { saveProfile({ habits: was.filter((x) => x.id !== id) }); toast('Deleted', 6000, () => saveProfile({ habits: was })); }, 350); });

// ---------- Close the Day ----------
const closedOn = (d) => !!S.days[d]?.closedAt;
export const dayStreak = () => streak(closedOn);
/** Co zostało do zrobienia dziś wieczorem. */
function dayParts(d) {
  const x = S.days[d] || {}, h = habits(), rate = toRate().filter((t) => t.date === d);
  return { x, rate, parts: [x.mood != null, x.energy != null, !!x.journal, !rate.length, ...(h.length ? [h.every((q) => x.habits?.[q.id])] : [])] };
}
export const dayClosed = (d = todayISO()) => closedOn(d);
const FACE = ['Awful', 'Bad', 'Okay', 'Good', 'Great'], scale5 = (k, cur, names) => `<div class="five" role="group">${[1, 2, 3, 4, 5].map((n) => `<button class="${cur === n ? 'on' : ''}" aria-pressed="${cur === n}"${act('feel', { k, n })}><i>${n}</i><small>${names[n - 1]}</small></button>`).join('')}</div>`;
onAction('feel', ({ k, n }) => { const d = closeDate(); mutateDay(d, (x) => { x[k] = x[k] === n ? null : n; }).catch(handleDbError); });
/** Po północy (do 4:00) zamykamy jeszcze wczorajszy dzień. */
export const closeDate = () => (new Date().getHours() < 4 ? addDays(todayISO(), -1) : todayISO());
registerPage('close', {
  title: 'Close the Day',
  render() {
    const d = closeDate(), { x, rate, parts } = dayParts(d), t2 = addDays(d, 1), left = openTasks().filter((t) => t.due && t.due <= d), s = shiftOn(t2), ev = S.events.filter((e) => e.date === t2), tk = openTasks().filter((t) => t.due === t2), bills = dueOn(t2);
    const ok = parts.filter(Boolean).length, tn = tonight(d);
    return `<p class="under-date">${WDAYS[dowOf(d)]}, ${longDay(d)}</p>
      ${card(`<div class="pad"><b class="q">How do you feel?</b>${scale5('mood', x.mood, FACE)}<b class="q">Energy</b>${scale5('energy', x.energy, ['Empty', 'Low', 'Okay', 'High', 'Full'])}<b class="q">What was in it?</b>${tagRow(d)}</div>`)}
      ${list([row({ t: 'Journal', sub: x.journal ? esc(x.journal) : 'One sentence about today', lead: tile('book', COL.orange), attrs: act('journal', { d }), chev: true, cls: x.journal ? 'long' : '' }), rate.length ? row({ t: 'Rate today’s payments', v: String(rate.length), lead: tile('star', '#F0AD00'), attrs: to('rateall') }) : row({ t: 'Payments rated', v: '<span class="is-in">Done</span>', lead: tile('star', '#F0AD00') })])}
      ${habits().length || skinRow(d, 'pm') ? sec('Habits') + list([skinRow(d, 'pm'), ...habits().map((h) => habitRow(h, d))]) : ''}
      ${left.length ? sec('Not Finished', link('Move All to Tomorrow', act('moveAll', { d }))) + list(left.map((t) => taskRow(t, t.due < d))) : ''}
      ${sec('Tomorrow')}${list([s ? row({ t: 'Work', sub: `${fmt1(s.hours)} h at DSC`, v: shiftShort(s), lead: tile('work', COL.indigo), attrs: to('work') }) : row({ t: isOffDay(t2) ? 'Day off' : 'No shift', lead: tile('work', COL.gray) }), ...ev.map((e) => row({ t: esc(e.title), v: e.allDay || !e.start ? 'All day' : e.start, lead: tile('cal', COL.green), attrs: to('day', { date: t2 }) })), ...tk.map((t) => row({ t: esc(t.title), v: t.time || '', lead: tile('check', COL.orange), attrs: act('editTask', { id: t.id }), chev: true })), ...bills.map((b) => row({ t: esc(b.r.name), sub: 'Bill due', v: zl(b.r.amount), lead: recTile(b.r), attrs: to('recurring', { id: b.r.id }) })), tn?.bed && row({ t: 'Go to bed at', sub: `${hm(tn.goal)} of sleep, up at ${tn.wake}`, v: tn.bed, lead: tile('moon', COL.teal), attrs: to('sleep') })])}
      ${closedOn(d) ? card(`<div class="verdict" style="--c:${COL.green}"><span class="v-ic">${svg('tick', 32, 2.6)}</span><h2>Day Closed</h2><p>${dayStreak() > 1 ? `${dayStreak()} days in a row.` : 'See you tomorrow.'}</p></div>`) : wide(`Close the Day${ok < parts.length ? `, ${ok} of ${parts.length} done` : ''}`, act('closeDay', { d }), 'is-fill')}`;
  },
});
onAction('closeDay', ({ d }) => { mutateDay(d, (x) => { x.closedAt = new Date().toISOString(); }).then(() => { const n = dayStreak(); toast(n > 1 ? `Closed, ${n} days in a row` : 'Day closed'); }).catch(handleDbError); });
onAction('moveAll', async ({ d }) => {
  const l = openTasks().filter((t) => t.due && t.due <= d).map((t) => ({ id: t.id, due: t.due, postponed: t.postponed || 0 })), next = addDays(d, 1);
  l.forEach((t) => { const x = S.tasks.find((q) => q.id === t.id); if (x) x.due = next; }); renderNow();
  try { await Promise.all(l.map((t) => updateDoc(userDoc('glowup_tasks', t.id), { due: next, reminded: false, postponed: t.postponed + 1 }))); toast(`${n1(l.length, 'task')} moved to tomorrow`, 6000, () => Promise.all(l.map((t) => updateDoc(userDoc('glowup_tasks', t.id), { due: t.due, postponed: t.postponed }))).catch(handleDbError)); } catch (e) { handleDbError(e); }
});

// ---------- Cele na rok (glowup_meta/profile → year_goals; te same pola co w bocie) ----------
const goalsY = () => S.profile.year_goals || [];
const GK = { waga: ['Weight', 'kg'], 'ciężar': ['Lift', 'kg'], treningi: ['Workouts', 'workouts'], liczba: ['Number', ''], 'tak/nie': ['Yes or no', ''] };
/** Postęp celu: { now, pct, text }. Waga, siła i treningi liczą się same. */
export function goalProgress(g, y = g.year || 2027) {
  const days = Object.values(S.days).filter((d) => d?.date && d.date <= todayISO()), inY = days.filter((d) => d.date.startsWith(String(y))), f = (v) => fmt1(v || 0);
  if (g.kind === 'tak/nie') return { pct: g.done ? 1 : 0, text: g.done ? 'Done' : 'Not yet' };
  if (g.kind === 'waga') { const l = days.filter(okWeight).sort((a, b) => (a.date < b.date ? -1 : 1)), now = l.at(-1)?.weightKg ?? null, st = g.start ?? l[0]?.weightKg; if (now == null || !g.target) return { pct: 0, text: 'No weight yet' }; const p = st === g.target ? 1 : (st - now) / (st - g.target); return { now, pct: Math.max(0, Math.min(1, p)), text: `${f(now)} kg, goal ${f(g.target)} kg` }; }
  if (g.kind === 'ciężar') { let best = 0; const k = norm(g.exercise || g.title); days.forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => { const n = norm(e.name); if (e.weightKg && (n.includes(k) || k.includes(n))) best = Math.max(best, e.weightKg); }))); return { now: best, pct: g.target ? Math.min(1, best / g.target) : 0, text: `Best ${f(best)} of ${f(g.target)} kg` }; }
  const now = g.kind === 'treningi' ? inY.filter(trained).length : g.current || 0; return { now, pct: g.target ? Math.min(1, now / g.target) : 0, text: `${f(now)} of ${f(g.target)}${g.unit ? ` ${esc(g.unit)}` : ''}` };
}
const yearNow = () => { const t = todayISO(); return +t.slice(0, 4) + (t.slice(5) >= '12-15' ? 1 : 0); };
registerPage('ygoals', {
  title: () => `${yearNow()} Goals`,
  right: () => pill('Add', act('ygAdd')),
  render() {
    const l = goalsY(), t = todayISO(), y = yearNow(), at = t < `${y}-01-01` ? 0 : (dayDiff(`${y}-01-01`, t) + 1) / 365;
    if (!l.length) return empty('flag', 'No Goals Yet', 'A weight, a lift, 150 workouts, 12 books. Weight, lifts and workouts count themselves.') + wide('Add a Goal', act('ygAdd'), 'is-fill');
    return `${l.map((g) => { const p = goalProgress(g, y); return `<button class="card goal"${to('ygoal', { id: g.id })}><span class="goal-h">${tile({ waga: 'scale', 'ciężar': 'gym', treningi: 'gym', 'tak/nie': 'check' }[g.kind] || 'target', { waga: COL.purple, 'ciężar': COL.pink, treningi: COL.pink, 'tak/nie': COL.green }[g.kind] || COL.blue)}<b>${esc(g.title)}</b></span>${bar(p.pct, p.pct >= 1 ? COL.green : COL.blue, 'mid')}<small>${p.text}${at > 0 && at < 1 && g.kind !== 'tak/nie' && p.pct < 1 ? `, ${p.pct >= at ? '<span class="is-in">on track</span>' : 'behind schedule'}` : ''}</small></button>`; }).join('')}
      ${note(at ? `${Math.round(at * 100)}% of the year is behind you.` : `The year starts in ${n1(dayDiff(t, `${y}-01-01`), 'day')}.`)}`;
  },
});
const YG = {};
onAction('ygAdd', async () => { const k = await choose({ title: 'What Kind of Goal?', items: [['waga', 'Weight'], ['treningi', 'Number of Workouts'], ['ciężar', 'Lift Record'], ['liczba', 'Something to Count'], ['tak/nie', 'Yes or No']].map(([value, label]) => ({ value, label })) }); if (k) openPage('ygoal', { id: 'new', k }); });
registerPage('ygoal', {
  title: ({ id }) => (id === 'new' ? 'New Goal' : 'Goal'),
  enter: ({ id, k }) => { const g = goalsY().find((x) => x.id === id); Object.keys(YG).forEach((q) => delete YG[q]); Object.assign(YG, g ? { ...g } : { kind: k, title: '', target: '', unit: GK[k]?.[1] || '' }); },
  render({ id, k }) {
    const g = id === 'new' ? { kind: k } : goalsY().find((x) => x.id === id); if (!g) return empty('flag', 'Not here anymore', 'It may have been deleted.');
    const inp = (l, key, val, ph, num) => `<label class="row"><span class="row-in"><span class="row-t">${l}</span><input class="${num ? 'num-in' : 'text-in'}" data-yg="${key}" ${num ? 'inputmode="decimal"' : 'maxlength="60"'} placeholder="${ph}" value="${esc(val ?? '')}" autocomplete="off"></span></label>`, p = id === 'new' ? null : goalProgress(g);
    return `${p ? card(`<div class="pad"><div class="ro"><span class="ro-l">${esc(g.title)}</span>${big(`${Math.round(p.pct * 100)}%`, '', 'x44')}<span class="ro-s">${p.text}</span></div>${bar(p.pct, p.pct >= 1 ? COL.green : COL.blue, 'mid')}</div>`) : ''}
      ${list([inp('Goal', 'title', YG.title, { waga: 'Zejść do 76 kg', 'ciężar': 'Wycisnąć 100 kg', treningi: '150 treningów', liczba: '12 książek', 'tak/nie': 'Obrona inżynierki' }[g.kind] || ''), g.kind !== 'tak/nie' && inp('Target', 'target', YG.target, '0', true), g.kind === 'ciężar' && inp('Exercise', 'exercise', YG.exercise, 'Wyciskanie sztangi'), g.kind === 'liczba' && inp('Unit', 'unit', YG.unit, 'książek'), g.kind === 'liczba' && id !== 'new' && inp('So far', 'current', YG.current ?? 0, '0', true)])}
      ${id !== 'new' && g.kind === 'liczba' ? `<div class="btns"><button class="btn-soft"${act('ygStep', { id, n: -1 })}>−1</button><button class="btn-fill"${act('ygStep', { id, n: 1 })}>+1</button></div>` : ''}
      ${id !== 'new' && g.kind === 'tak/nie' ? wide(g.done ? 'Not Done Yet' : 'Mark as Done', act('ygDone', { id }), g.done ? '' : 'is-fill') : ''}
      ${wide(id === 'new' ? 'Add Goal' : 'Save', act('ygSave', { id, k }), id === 'new' ? 'is-fill' : '')}${id !== 'new' ? wide('Delete Goal', act('ygDel', { id }), 'is-danger') : ''}`;
  },
  bind(v) { v.querySelectorAll('[data-yg]').forEach((i) => i.addEventListener('input', () => { YG[i.dataset.yg] = i.value; })); },
});
const num = (x) => { const v = parseFloat(String(x ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
onAction('ygSave', ({ id, k }) => {
  const kind = id === 'new' ? k : YG.kind, title = String(YG.title || '').trim(), target = num(YG.target); if (!title) { toast('Enter a title'); return; } if (kind !== 'tak/nie' && !target) { toast('Enter a target'); return; }
  const w = Object.values(S.days).filter(okWeight).sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1)?.weightKg, g = { ...(id === 'new' ? { id: Math.random().toString(36).slice(2, 10), year: yearNow(), ...(kind === 'waga' && w ? { start: w } : {}), ...(kind === 'liczba' ? { current: 0 } : {}) } : goalsY().find((x) => x.id === id)), kind, title, ...(target ? { target } : {}), ...(YG.unit ? { unit: String(YG.unit).trim() } : {}), ...(YG.exercise ? { exercise: String(YG.exercise).trim() } : {}), ...(id !== 'new' && kind === 'liczba' ? { current: num(YG.current) || 0 } : {}) };
  back(); setTimeout(() => { saveProfile({ year_goals: id === 'new' ? [...goalsY(), g] : goalsY().map((x) => (x.id === id ? g : x)) }); toast('Saved'); }, 350);
});
onAction('ygStep', ({ id, n }) => { const l = goalsY().map((g) => (g.id === id ? { ...g, current: Math.max(0, (g.current || 0) + n) } : g)); YG.current = l.find((g) => g.id === id)?.current; saveProfile({ year_goals: l }); });
onAction('ygDone', ({ id }) => saveProfile({ year_goals: goalsY().map((g) => (g.id === id ? { ...g, done: !g.done } : g)) }));
onAction('ygDel', async ({ id }) => { const was = goalsY(), g = was.find((x) => x.id === id); if (!g || !await ask(`Delete “${g.title}”?`, 'Delete Goal')) return; back(); setTimeout(() => { saveProfile({ year_goals: was.filter((x) => x.id !== id) }); toast('Deleted', 6000, () => saveProfile({ year_goals: was })); }, 350); });

// ---------- Rok w kratkach: 12 miesięcy × 31 dni, kolor = natężenie ----------
const spentBy = () => { const m = {}; (S.all || []).forEach((t) => { if (t.type === 'expense' && cost(t) <= 100000) m[t.date] = (m[t.date] || 0) + cost(t); }); return m; };
const YM = {
  spend: ['Spending', COL.blue, () => { const m = spentBy(), first = Object.keys(m).sort()[0]; return (d) => m[d] ?? (first && d >= first && d <= todayISO() ? 0 : null); }, (v) => zl(v), 'Payments over 1 000 zł are left out'],
  gym: ['Gym', COL.pink, () => (d) => (S.days[d] ? (trained(S.days[d]) ? 1 : 0) : null), (v) => (v ? 'Workout' : 'No workout'), ''],
  sleep: ['Sleep', COL.teal, () => (d) => S.days[d]?.sleepH ?? null, (v) => hm(v), ''],
  steps: ['Steps', '#F08C00', () => (d) => S.days[d]?.steps ?? null, (v) => `${fmt(v)} steps`, ''],
  work: ['Work', COL.indigo, () => { const m = {}; workShifts().forEach((s) => { m[s.date] = (m[s.date] || 0) + (s.hours || 0); }); const first = Object.keys(m).sort()[0], last = Object.keys(m).sort().pop(); return (d) => m[d] ?? (first && d >= first && d <= last ? 0 : null); }, (v) => (v ? `${fmt1(v)} h` : 'Off'), ''],
  mood: ['Mood', COL.green, () => (d) => S.days[d]?.mood ?? null, (v) => `${FACE[v - 1]}`, ''],
};
registerPage('yearmap', {
  title: ({ y }) => `${y || todayISO().slice(0, 4)}, Day by Day`,
  render({ y = +todayISO().slice(0, 4), k = 'spend', d: sel }) {
    const [name, col, mk, f, extra] = YM[k], get = mk(), t = todayISO(), vals = [], cells = [];
    for (let m = 0; m < 12; m++) for (let i = 1; i <= 31; i++) { const d = `${y}-${String(m + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`, real = i <= new Date(y, m + 1, 0).getDate(), v = real && d <= t ? get(d) : null; if (v) vals.push(v); cells.push({ d, real, v }); }
    vals.sort((a, b) => a - b); const q = (p) => vals[Math.min(vals.length - 1, Math.floor(vals.length * p))], cut = k === 'gym' ? [] : [q(0.25), q(0.5), q(0.75)], lv = (v) => (v == null ? '' : !v ? 'z' : `l${k === 'gym' ? 4 : 1 + cut.filter((c) => v > c).length}`);
    const s = sel && cells.find((c) => c.d === sel), has = cells.filter((c) => c.v != null), on = has.filter((c) => c.v), sum = on.reduce((a, c) => a + c.v, 0);
    const top = !on.length ? 'No data yet' : k === 'spend' ? zr(sum) : k === 'gym' ? n1(on.length, 'workout') : k === 'work' ? `${fmt(Math.round(sum))} h` : k === 'mood' ? `${fmt1(sum / on.length)} of 5` : f(k === 'steps' ? Math.round(sum / on.length) : sum / on.length);
    const stat = k === 'spend' ? [['Per day', zr(sum / Math.max(1, has.length))], ['Days without spending', String(has.length - on.length)]] : k === 'gym' ? [['Workouts', String(on.length)], ['Per week', fmt1((on.length / Math.max(7, has.length)) * 7)]] : k === 'work' ? [['Shifts', String(on.length)], ['Average shift', on.length ? `${fmt1(sum / on.length)} h` : '—']] : [['Days with data', String(on.length)], k === 'mood' ? ['Good and great days', String(on.filter((c) => c.v >= 4).length)] : ['Best day', on.length ? f(Math.max(...on.map((c) => c.v))) : '—']];
    return `<div class="chips-row">${Object.entries(YM).map(([id, x]) => `<button class="sub-chip ${id === k ? 'active' : ''}"${act('ymKind', { k: id })}>${x[0]}</button>`).join('')}</div>
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">${s ? `${WDAYS[dowOf(s.d)]}, ${longDay(s.d)}` : name}</span><span class="big">${s ? (s.v == null ? 'No data' : f(s.v)) : top}</span><span class="ro-s">${s ? '&nbsp;' : { spend: `Spent in ${y}`, gym: `In ${y}`, work: `At DSC in ${y}` }[k] || `Average in ${y}`}</span></div>
        <div class="px" data-px style="--c:${col}">${MON.map((m, i) => `<em>${m[0]}</em>${cells.slice(i * 31, i * 31 + 31).map((c) => `<i class="${c.real ? lv(c.v) : 'no'} ${c.d === t ? 'now' : ''} ${c.d === sel ? 'sel' : ''}"></i>`).join('')}`).join('')}</div>
        <div class="px-l"><span>Less</span>${['z', 'l1', 'l2', 'l3', 'l4'].map((l) => `<i class="${l}" style="--c:${col}"></i>`).join('')}<span>More</span></div></div>`)}
      ${s ? wide('Day Details', to('day', { date: s.d })) : ''}
      ${list(stat.map(([a, b]) => row({ t: a, v: b })))}
      ${note(extra)}
      <div class="btns"><button class="btn-soft"${act('ymYear', { y: y - 1 })}>${y - 1}</button><button class="btn-soft" ${y >= +t.slice(0, 4) ? 'disabled' : ''}${act('ymYear', { y: y + 1 })}>${y + 1}</button></div>`;
  },
  bind(v, { y = +todayISO().slice(0, 4) }) {
    const g = v.querySelector('[data-px]');
    g.addEventListener('click', (e) => { const r = g.getBoundingClientRect(), w = g.querySelector('em').getBoundingClientRect().width + 2, i = Math.floor(((e.clientX - r.left - w) / (r.width - w)) * 31), m = Math.floor(((e.clientY - r.top) / r.height) * 12); if (i < 0 || i > 30 || m < 0 || m > 11 || i + 1 > new Date(y, m + 1, 0).getDate()) return; haptic(); setParams({ d: `${y}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}` }); });
  },
});
onAction('ymKind', ({ k }) => setParams({ k }));
onAction('ymYear', ({ y }) => setParams({ y, d: undefined }));
