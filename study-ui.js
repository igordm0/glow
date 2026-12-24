// ===== Glow – Exams: sesja, projekty i obrona. Plan nauki układa study.js wokół zmian w DSC =====
import { S, esc, todayISO, addDays, dayDiff, dowOf, WD, WDAYS, longDay, dayName, n1, fmt1, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, ask, shiftOn, toMin } from './core.js';
import { setDoc } from './fs.js';
import { ahead, daysTo, hoursLeft, logged, studyPlan, studyStart } from './study.js';
import { COL, tile, to, act, big, row, card, list, sec, note, pill, wide, empty, seg, bar, chart, onChange } from './ui.js';

const KIND = { exam: ['Exam', 'cap', COL.indigo], project: ['Project', 'doc', COL.blue], thesis: ['Thesis', 'book', COL.teal], defence: ['Defence', 'shield', '#F08C00'] };
const kindOf = (it) => KIND[it.kind] || KIND.exam, kTile = (it, cls) => tile(kindOf(it)[1], it.done ? COL.gray : kindOf(it)[2], cls), hh = (h) => `${fmt1(h)}\u00a0h`;
const inDays = (d) => { const n = dayDiff(todayISO(), d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`; };
const save = (items, more = {}) => { S.study = items; Object.assign(S.studySet, more); PL = null; renderNow(); return setDoc(userDoc('meta', 'study'), { items, ...S.studySet, at: new Date().toISOString() }).catch(handleDbError); };
const put = (id, up) => save(S.study.map((x) => (x.id === id ? { ...x, ...up } : x)));

// praca i zajęcia z kalendarza w danym dniu, w godzinach
// (tydzień bez grafiku: zmiany jeszcze nie są znane, więc liczymy pół dnia zamiast całego wolnego)
const known = (d) => (S.work || []).some((w) => w.monday && w.monday <= d && d <= addDays(w.monday, 6));
const busy = (d) => { const s = shiftOn(d); return Math.max(known(d) || s ? 0 : 3, s?.hours || 0) + S.events.filter((e) => e.date === d && !e.allDay && e.start && e.end && e.end > e.start).reduce((a, e) => a + (toMin(e.end) - toMin(e.start)) / 60, 0); };
let PL = null;
/** Plan liczony raz na zmianę danych: { days, short, need, ok }. */
export function studyNow() {
  const h = new Date().getHours(), sig = [S.study, S.work, S.events, todayISO(), h, S.studySet.max, S.studySet.skip];
  if (!PL || sig.some((x, i) => x !== PL.sig[i])) PL = { sig, plan: studyPlan({ items: S.study, today: todayISO(), busy, max: S.studySet.max || 4, skip: S.studySet.skip || [], nowHour: h }) };
  return PL.plan;
}
const itemOf = (id) => S.study.find((x) => x.id === id);
const dayOf = (d) => studyNow().days.find((x) => x.date === d);
/** Wiersze na ekran dnia i kalendarz: [[minuta, html]] – termin i zaplanowana nauka. */
export function studyRows(d) {
  const out = S.study.filter((x) => x.date === d).map((x) => [x.time ? toMin(x.time) : -1, row({ t: esc(x.name), sub: kindOf(x)[0], v: x.time || 'All day', lead: kTile(x), attrs: to('exam', { id: x.id }) })]);
  const p = dayOf(d); if (p?.load) { const at = d === todayISO() && new Date().getHours() >= 10 ? null : studyStart(shiftOn(d), p.load); out.push([at ? toMin(at) : 1438, row({ t: 'Study', sub: p.blocks.map((b) => `${esc(itemOf(b.id)?.name || '')} ${hh(b.h)}`).join(', '), v: at || hh(p.load), lead: tile('book', COL.purple), attrs: to('study') })]); }
  return out;
}
export const examOn = (d) => S.study.some((x) => x.date === d && !x.done);
/** Na Summary: nauka na dziś albo termin w ciągu tygodnia. */
export function studyAlert() {
  const t = todayISO(), n = ahead(S.study, t)[0]; if (!n) return null;
  const p = dayOf(t), days = daysTo(t, n.date);
  return p?.load ? { t: `Study today: ${hh(p.load)}`, sub: p.blocks.map((b) => `${esc(itemOf(b.id)?.name || '')}`).join(', ') } : days <= 7 ? { t: `${esc(n.name)}: ${days ? inDays(n.date).toLowerCase() : 'today'}`, sub: [kindOf(n)[0], n.time].filter(Boolean).join(', ') } : null;
}
const itemRow = (it) => { const l = logged(it), left = hoursLeft(it), sh = studyNow().short[it.id]; return row({ t: esc(it.name), sub: it.done ? `${longDay(it.date)}${it.grade ? `, grade ${esc(it.grade)}` : ''}` : `${longDay(it.date)}${it.hours ? `, ${left ? `${hh(left)} left` : 'all hours done'}` : ''}${sh ? `<br><span class="is-warn">${hh(sh)} do not fit</span>` : ''}`, v: it.done ? '' : inDays(it.date), vcls: 'ink', lead: kTile(it), attrs: to('exam', { id: it.id }), after: '' }); };

registerPage('study', {
  title: 'Exams',
  right: () => pill('Add', act('examNew')),
  render() {
    const t = todayISO(), l = ahead(S.study, t), past = S.study.filter((x) => !l.includes(x)).sort((a, b) => (a.date < b.date ? 1 : -1)), p = studyNow(), n = l[0];
    if (!S.study.length) return `${empty('cap', 'No Exams Yet', 'Add exams, projects and your defence. Glow spreads the hours over days when you have time, around your shifts.')}${wide('Add the First One', act('examNew'), 'is-fill')}`;
    const td = dayOf(t), doneT = S.study.reduce((s, x) => s + (+x.log?.[t] || 0), 0), next = p.days.slice(0, 14);
    return `${n ? card(`<button class="hero-btn"${to('exam', { id: n.id })}><span><span class="ro-l">${esc(n.name)}</span>${big(dayDiff(t, n.date) > 1 ? dayDiff(t, n.date) : inDays(n.date), dayDiff(t, n.date) > 1 ? 'days' : '', 'x44')}<small>${kindOf(n)[0]}, ${WDAYS[dowOf(n.date)].toLowerCase()} ${longDay(n.date)}${n.time ? `, ${n.time}` : ''}</small></span></button>`) : ''}
      ${Object.keys(p.short).length ? card(`<div class="verdict" style="--c:#F08C00"><span class="v-ic"><b class="v-n">!</b></span><h2>Not Enough Days</h2><p>${Object.entries(p.short).map(([id, h]) => `${esc(itemOf(id).name)}: ${hh(h)} do not fit`).join('. ')}. Start earlier in the day, raise your daily limit or plan fewer hours.</p></div>`) : ''}
      ${n ? sec('Today', doneT ? `<span class="sec-v">${hh(doneT)} done</span>` : '') + (td?.load ? list(td.blocks.map((b) => row({ t: esc(itemOf(b.id).name), sub: hh(b.h), lead: kTile(itemOf(b.id)), attrs: act('studyLog', { id: b.id, h: b.h }), after: '<span class="mini-btn">Done</span>', chev: false }))) : card(`<p class="ch-empty">${doneT ? 'Done for today' : p.need ? 'Nothing planned for today' : 'All planned hours are done'}</p>`)) : ''}
      ${next.some((d) => d.load) ? card(`<div class="pad">${chart({ pts: next.map((d) => ({ v: d.load, l: next.length > 9 ? WD[dowOf(d.date)][0] : WD[dowOf(d.date)], full: dayName(d.date), s: [d.blocks.map((b) => `${esc(itemOf(b.id).name)} ${hh(b.h)}`).join(', ') || 'No study', shiftOn(d.date) ? `work ${hh(shiftOn(d.date).hours)}` : ''].filter(Boolean).join(', '), on: d.date === t, go: { o: 'studyday', p: { d: d.date } } })), color: COL.purple, soft: false, h: 120, tick: (v) => fmt1(v), head: { l: 'Study plan, next 2 weeks', big: big(fmt1(next.reduce((s, d) => s + d.load, 0)), 'hours', 'x34') }, big: (v) => big(fmt1(v), 'h', 'x34') })}</div>`) : ''}
      ${l.length ? sec('Ahead') + list(l.map(itemRow)) : ''}
      ${past.length ? sec('Behind You') + list(past.map(itemRow)) : ''}
      ${n ? list([`<label class="row"><span class="row-in"><span class="row-t">Most hours on a free day</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${fmt1(S.studySet.max || 4)}" data-change="studyMax" aria-label="Most hours on a free day"><i>h</i></span></span></label>`]) : ''}
      ${n ? note('On a day with a short shift the plan takes half of that, after a long shift one hour. Weeks without a schedule count as half until you add it. Tap a day on the chart to leave it free.') : ''}`;
  },
});
registerPage('studyday', {
  title: ({ d }) => dayName(d).split(',')[0],
  render({ d }) {
    const p = dayOf(d), s = shiftOn(d), off = (S.studySet.skip || []).includes(d), at = p?.load ? studyStart(s, p.load) : null; if (!p) return empty('cap', 'Nothing Here', '');
    return `<p class="under-date">${WDAYS[dowOf(d)]}, ${longDay(d)}</p>
      ${card(`<div class="pad"><div class="ro"><span class="ro-l">Study</span>${big(fmt1(p.load), 'hours', 'x44')}<span class="ro-s">${off ? 'You left this day free' : at ? `Good time to start: ${at}` : p.load ? 'After work' : 'Nothing planned'}</span></div></div>`)}
      ${p.blocks.length ? list(p.blocks.map((b) => row({ t: esc(itemOf(b.id).name), sub: `In ${n1(daysTo(d, itemOf(b.id).date), 'day')}`, v: hh(b.h), lead: kTile(itemOf(b.id)), attrs: to('exam', { id: b.id }) }))) : ''}
      ${list([s && row({ t: 'Work', v: `${s.start} – ${s.end}`, lead: tile('work', COL.indigo), attrs: to('work') }), row({ t: 'Day Details', attrs: to('day', { date: d }), cls: 'is-link' })])}
      ${wide(off ? 'Study on This Day' : 'Leave This Day Free', act('studySkip', { d }))}`;
  },
});
onAction('studySkip', ({ d }) => { const was = S.studySet.skip || [], on = was.includes(d), t = todayISO(); save(S.study, { skip: [...was.filter((x) => x !== d && x >= t), ...(on ? [] : [d])] }); toast(on ? 'Back in the plan' : 'This day stays free'); });
onChange('studyMax', (v) => { const n = Math.round((parseFloat(String(v).replace(',', '.')) || 0) * 2) / 2; if (n < 1 || n > 14) { toast('Enter 1 to 14 hours'); renderNow(); return; } save(S.study, { max: n }); });

function addLog(id, h) { const it = itemOf(id), t = todayISO(), was = S.study; if (!it) return; save(was.map((x) => (x.id === id ? { ...x, log: { ...(x.log || {}), [t]: Math.max(0, Math.round(((+x.log?.[t] || 0) + h) * 2) / 2) } } : x))); toast(`${h > 0 ? '+' : '−'}${hh(Math.abs(h))}, ${it.name}`, 6000, () => save(was)); }
/** Czas z ekranu Focus: dokładne minuty, a nie pełne pół godziny. */
export function logFocus(id, min, date) { const was = S.study; if (itemOf(id)) save(was.map((x) => (x.id === id ? { ...x, log: { ...(x.log || {}), [date]: Math.round(((+x.log?.[date] || 0) + min / 60) * 100) / 100 } } : x))); }
onAction('studyLog', ({ id, h }) => addLog(id, h));

// ---------- Jeden termin ----------
const EX = {};
const field = (t, inner, sub = '') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span>${inner}</span></label>`;
const form = (x) => list([
  field('Name', `<input id="ex-name" class="text-in" maxlength="60" placeholder="Sieci komputerowe" value="${esc(x.name || '')}" autocomplete="off">`),
  field('Date', `<input id="ex-date" type="date" class="date-in" value="${x.date || ''}">`), field('Time', `<input id="ex-time" type="time" class="date-in" value="${x.time || ''}">`),
  field('Hours to study', `<span class="num-wrap"><input id="ex-hours" class="num-in" inputmode="decimal" placeholder="0" value="${x.hours ? fmt1(x.hours) : ''}"><i>h</i></span>`, 'Your guess, you can change it later'),
]);
const readForm = () => { const v = (id) => document.querySelector(id)?.value?.trim() || '', hours = Math.round((parseFloat(v('#ex-hours').replace(',', '.')) || 0) * 2) / 2; return { name: v('#ex-name'), date: v('#ex-date'), time: v('#ex-time') || null, hours: Math.max(0, Math.min(500, hours)) }; };
onAction('examNew', () => { Object.assign(EX, { kind: 'exam', name: '', date: '', time: '', hours: '' }); openPage('exam', { id: 'new' }); });
onAction('exKind', ({ k, id }) => { if (id === 'new') { Object.assign(EX, readForm(), { kind: k }); renderNow(); } else put(id, { kind: k }); });
onAction('examSave', () => {
  const f = readForm(); if (!f.name || !f.date) { toast('Enter a name and a date'); return; }
  save([...S.study, { id: Math.random().toString(36).slice(2, 10), kind: EX.kind, ...f, log: {}, createdAt: todayISO() }]); back(); toast(f.hours ? 'Added, your study plan is ready' : 'Added');
});
registerPage('exam', {
  title: ({ id }) => (id === 'new' ? 'New Date' : ''),
  enter: ({ id }) => { if (id === 'new' && !EX.kind) EX.kind = 'exam'; },
  render({ id }) {
    const kinds = seg(Object.entries(KIND).map(([k, v]) => [k, v[0]]), id === 'new' ? EX.kind : itemOf(id)?.kind || 'exam', 'exKind', { id });
    if (id === 'new') return `${kinds}${form(EX)}${wide('Add', act('examSave'), 'is-fill')}${note('Not sure how many hours? A rough number is enough to spread the work.')}`;
    const it = itemOf(id); if (!it) return empty('cap', 'Not here anymore', 'It may have been deleted.');
    const t = todayISO(), l = logged(it), p = studyNow(), days = p.days.filter((d) => d.blocks.some((b) => b.id === id)), live = !it.done && it.date >= t, log = Object.entries(it.log || {}).filter(([, h]) => h > 0).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    return `<div class="pay-hero">${kTile(it, 'xl')}<h2>${esc(it.name)}</h2>${live ? big(dayDiff(t, it.date) > 1 ? dayDiff(t, it.date) : inDays(it.date), dayDiff(t, it.date) > 1 ? 'days' : '', 'x44') : ''}<p>${kindOf(it)[0]}, ${longDay(it.date)}${it.time ? `, ${it.time}` : ''}</p></div>
      ${it.hours ? card(`<div class="pad"><div class="ro"><span class="ro-l">Studied</span>${big(fmt1(l), `of ${fmt1(it.hours)} h`, 'x34')}</div>${bar(l / it.hours, l >= it.hours ? COL.green : COL.purple, 'fat')}</div>`) : ''}
      ${live ? `${sec('I Just Studied')}<div class="chips-row">${[0.5, 1, 1.5, 2, 3].map((h) => `<button class="sub-chip"${act('studyLog', { id, h })}>${hh(h)}</button>`).join('')}${it.log?.[t] ? `<button class="sub-chip"${act('studyLog', { id, h: -0.5 })}>−${hh(0.5)}</button>` : ''}</div>` : ''}
      ${p.short[id] ? note(`<span class="is-warn">${hh(p.short[id])} do not fit before this date.</span>`) : ''}
      ${days.length ? sec('Plan') + list(days.slice(0, 10).map((d) => row({ t: dayName(d.date), sub: shiftOn(d.date) ? `Work ${shiftOn(d.date).start} – ${shiftOn(d.date).end}` : known(d.date) ? 'No shift' : 'Schedule not known yet', v: hh(d.blocks.find((b) => b.id === id).h), vsub: studyStart(shiftOn(d.date), d.load) || '', attrs: to('studyday', { d: d.date }) }))) + (days.length > 10 ? note(`And ${n1(days.length - 10, 'more day', 'more days')}.`) : '') : ''}
      ${log.length ? sec('Done So Far') + list(log.slice(0, 8).map(([d, h]) => row({ t: dayName(d), v: hh(h) }))) : ''}
      ${sec('Details')}${kinds}${form(it)}
      ${it.done || !live ? list([field('Grade', `<input id="ex-grade" class="text-in" maxlength="8" placeholder="4,5" value="${esc(it.grade || '')}" autocomplete="off">`)]) : ''}
      ${wide(it.done ? 'Not Finished Yet' : it.kind === 'exam' || it.kind === 'defence' ? 'Passed' : 'Handed In', act('examDone', { id }), it.done ? '' : 'is-fill')}
      ${wide('Delete', act('examDel', { id }), 'is-danger')}`;
  },
  bind(v, { id }) {
    if (id === 'new') { if (!EX.name) setTimeout(() => v.querySelector('#ex-name')?.focus({ preventScroll: true }), 400); return; }
    v.querySelectorAll('#ex-name, #ex-date, #ex-time, #ex-hours').forEach((i) => i.addEventListener('change', () => { const f = readForm(); if (!f.name || !f.date) { toast('A name and a date are needed'); renderNow(); return; } put(id, f); }));
    v.querySelector('#ex-grade')?.addEventListener('change', (e) => put(id, { grade: e.target.value.trim() || null }));
  },
});
onAction('examDone', ({ id }) => { const was = S.study, it = itemOf(id); if (!it) return; put(id, { done: !it.done, doneAt: it.done ? null : todayISO() }); toast(it.done ? 'Back in the plan' : 'Well done!', 6000, () => save(was)); });
onAction('examDel', async ({ id }) => { const was = S.study, it = itemOf(id); if (!it || !await ask(`Delete “${it.name}”?`, 'Delete')) return; back(); setTimeout(() => { save(was.filter((x) => x.id !== id)); toast('Deleted', 6000, () => save(was)); }, 350); });
