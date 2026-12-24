// ===== Glow – trening: plany, zapis serii w trakcie, przerwy, rekordy, serie na partię, talerze (liczy training.js) =====
import { S, esc, todayISO, addDays, norm, fmt1, fmt, longDay, fmtDay, n1, registerPage, renderNow, render, openPage, back, onAction, toast, handleDbError, userDoc, choose, ask, topPage, setParams, go } from './core.js';
import { setDoc } from './fs.js';
import { mutateDay, newId } from './body.js';
import { mondayOf } from './week.js';
import { LIB, MUSCLES, PLANS, e1rm, find, history as past, nextRoutine, plates, records, suggest, toExercise, volume, warmup } from './training.js';
import { readiness } from './life.js';
import { bodyGoals } from './core.js';
import { COL, tile, to, act, big, row, card, list, sec, note, pill, wide, empty, bar, stats, onChange, svg } from './ui.js';

const kg = (x) => fmt1(x).replace(/,0$/, ''), saveGym = (up) => { S.gym = { ...S.gym, ...up }; renderNow(); return setDoc(userDoc('meta', 'gym'), { ...up, at: new Date().toISOString() }, { merge: true }).catch(handleDbError); };
const routines = () => S.gym.routines || [], routineOf = (id) => routines().find((r) => r.id === id), num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const optOf = (e) => ({ sets: e.sets || 3, lo: e.lo || 8, hi: e.hi || 12, step: find(e.name).step });
const setsText = (l) => { const k = Math.max(...l.map((s) => s.kg)), same = l.filter((s) => s.kg === k); return `${k ? `${kg(k)} kg × ` : ''}${same.map((s) => s.reps).join(', ')}`; };
const WHY = { first: 'First time: pick a weight you could lift 2 or 3 more times', up: 'You did every rep last time, so add weight', reps: 'Same weight, one more rep', easy: 'No progress for a while: go lighter, then build up' };

// ---------- Trening w toku (w pamięci telefonu, więc zamknięcie aplikacji niczego nie gubi) ----------
const KEY = 'glow.train'; let A = null;
try { A = JSON.parse(localStorage.getItem(KEY) || 'null'); if (A && Date.now() - A.start > 12 * 36e5) A = null; } catch { A = null; }
const keep = () => { try { if (A) localStorage.setItem(KEY, JSON.stringify(A)); else localStorage.removeItem(KEY); } catch { /* brak */ } };
export const training = () => A;
const fresh = (e) => { const s = suggest(past(S.days, e.name), optOf(e)); return { name: e.name, sets: e.sets || 3, lo: e.lo || 8, hi: e.hi || 12, rest: e.rest || find(e.name).rest, why: s.why, log: Array.from({ length: e.sets || 3 }, () => ({ kg: s.kg ?? '', reps: s.reps, ok: false })) }; };
function start(r) { A = { id: newId(), routine: r?.id || null, title: r?.name || 'Trening', start: Date.now(), ex: (r?.ex || []).map(fresh), rest: null }; keep(); if (topPage()?.name === 'train') { renderNow(); window.scrollTo({ top: 0 }); } else openPage('train', {}); awake(); }
onAction('trainStart', async ({ id }) => { if (A && !await ask('You already have a workout open', 'Start a New One', 'The open one will be thrown away.')) { openPage('train', {}); return; } start(id ? routineOf(id) : null); });

// ekran nie gaśnie podczas treningu (jeśli telefon na to pozwala)
let lock = null; const awake = async () => { try { if (A && !lock && !document.hidden) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } } catch { lock = null; } };
const asleep = () => { try { lock?.release(); } catch { /* brak */ } lock = null; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && topPage()?.name === 'train') awake(); });

// przerwa: liczona od godziny, więc po powrocie z innej aplikacji pokazuje prawdę
let audio = null, ticker = null; const beep = () => { try { const t = audio.currentTime; [0, 0.22].forEach((d) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18); o.start(t + d); o.stop(t + d + 0.2); }); } catch { /* brak dźwięku */ } };
export const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.floor(s) % 60)).padStart(2, '0')}`;
function tick() {
  const el = document.querySelector('#tr-time'); if (el && A) el.textContent = clock((Date.now() - A.start) / 1000);
  if (!A?.rest) return; const left = Math.ceil((A.rest.until - Date.now()) / 1000), r = document.querySelector('#tr-rest');
  if (left <= 0) { if (left > -3) { beep(); try { navigator.vibrate?.([200, 100, 200]); } catch { /* brak */ } } A.rest = null; keep(); r?.remove(); return; }
  if (r) { r.querySelector('b').textContent = clock(left); r.querySelector('i').style.width = `${(left / A.rest.len) * 100}%`; }
}
const restBar = () => (A?.rest ? `<div class="rest" id="tr-rest"><i style="width:${Math.max(0, ((A.rest.until - Date.now()) / 1000 / A.rest.len) * 100)}%"></i><span>Rest</span><b>${clock(Math.ceil((A.rest.until - Date.now()) / 1000))}</b><button${act('restMore')}>+30 s</button><button${act('restSkip')}>Skip</button></div>` : '');
onAction('restMore', () => { if (A?.rest) { A.rest.until += 30000; A.rest.len += 30; keep(); tick(); } });
onAction('restSkip', () => { if (A) { A.rest = null; keep(); renderNow(true); } });

registerPage('train', {
  title: () => esc(A?.title || 'Workout'),
  right: () => (A ? pill('Finish', act('trainEnd')) : ''),
  render() {
    if (!A) return pickCard();
    const done = A.ex.reduce((s, e) => s + e.log.filter((x) => x.ok).length, 0), all = A.ex.reduce((s, e) => s + e.log.length, 0);
    return `${restBar()}${card(`<div class="pad"><div class="ro"><span class="ro-l">Time</span><span class="big x34" id="tr-time">${clock((Date.now() - A.start) / 1000)}</span><span class="ro-s">${done} of ${n1(all, 'set')} done</span></div>${bar(all ? done / all : 0, COL.pink, 'mid')}</div>`)}
      ${A.ex.map((e, i) => { const h = past(S.days, e.name)[0], w = e.log.find((x) => !x.ok) && !e.log.some((x) => x.ok) && find(e.name).kind === 's' ? warmup(num(e.log[0]?.kg), S.gym.bar) : [];
    return card(`<div class="pad ex"><div class="ex-h"><button${act('exMenu', { i })}><b>${esc(e.name)}</b><small>${e.sets} × ${e.lo}–${e.hi}${h ? `, last ${fmtDay(h.date)}: ${setsText(h.sets)}` : ''}</small></button><button class="icon-dots" aria-label="Options: ${esc(e.name)}"${act('exMenu', { i })}>${svg('dots', 20)}</button></div>
        ${e.why ? `<p class="sub">${WHY[e.why]}</p>` : ''}${w.length ? `<p class="sub">Warm up: ${w.map((x) => `${kg(x.kg)} × ${x.reps}`).join(', ')}</p>` : ''}
        <div class="sets"><em>Set</em><em>kg</em><em>Reps</em><em></em>${e.log.map((s, k) => `<span class="${s.ok ? 'ok' : ''}">${k + 1}</span><input inputmode="decimal" data-tr="kg" data-i="${i}" data-k="${k}" value="${s.kg === '' ? '' : kg(num(s.kg))}" placeholder="0" aria-label="Set ${k + 1}, kilograms"><input inputmode="numeric" data-tr="reps" data-i="${i}" data-k="${k}" value="${s.reps || ''}" placeholder="0" aria-label="Set ${k + 1}, reps"><button class="tk ${s.ok ? 'on' : ''}" aria-pressed="${s.ok}" aria-label="Set ${k + 1} done"${act('setOk', { i, k })}><i>${svg('tick', 18, 3)}</i></button>`).join('')}</div>
        <button class="link"${act('setAdd', { i })}>Add Set</button></div>`); }).join('')}
      ${wide('Add Exercise', to('expick', { at: 'train' }))}${wide(done ? 'Finish Workout' : 'Throw Away', act(done ? 'trainEnd' : 'trainDrop'), done ? 'is-fill' : 'is-danger')}`;
  },
  bind(v) {
    awake(); clearInterval(ticker); ticker = setInterval(() => { if (!A || topPage()?.name !== 'train') { clearInterval(ticker); if (!A) asleep(); return; } tick(); }, 1000);
    v.querySelectorAll('[data-tr]').forEach((i) => { i.addEventListener('focus', () => i.select()); i.addEventListener('input', () => { const s = A.ex[+i.dataset.i].log[+i.dataset.k]; s[i.dataset.tr] = i.value.trim() === '' ? '' : num(i.value); keep(); }); i.addEventListener('change', () => { const e = A.ex[+i.dataset.i], k = +i.dataset.k, f = i.dataset.tr; e.log.slice(k + 1).forEach((s) => { if (!s.ok) s[f] = e.log[k][f]; }); keep(); render(); }); });
  },
});
onAction('setOk', ({ i, k }) => {
  const e = A?.ex[i], s = e?.log[k]; if (!s) return; if (!s.ok && !num(s.reps)) { toast('Enter the reps'); return; }
  s.ok = !s.ok; if (s.ok) { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* brak dźwięku */ } if (A.ex.some((x) => x.log.some((q) => !q.ok))) A.rest = { until: Date.now() + e.rest * 1000, len: e.rest }; } keep(); renderNow(true);
});
onAction('setAdd', ({ i }) => { const e = A.ex[i], l = e.log.at(-1); e.log.push({ kg: l?.kg ?? '', reps: l?.reps ?? e.lo, ok: false }); keep(); renderNow(true); });
onAction('exMenu', async ({ i }) => {
  const e = A.ex[i], w = num(e.log.find((x) => !x.ok)?.kg ?? e.log[0]?.kg), v = await choose({ title: e.name, items: [...(find(e.name).kind === 's' && w ? [{ label: `Plates for ${kg(w)} kg`, value: 'p' }] : []), { label: 'History', value: 'h' }, { label: `Rest: ${clock(e.rest)}`, value: 'r' }, { label: 'Remove the Last Set', value: 's' }, ...(i ? [{ label: 'Move Up', value: 'u' }] : []), { label: 'Remove Exercise', value: 'd', danger: true }] });
  if (v === 'p') openPage('plates', { w }); if (v === 'h') openPage('lift', { k: norm(e.name) });
  if (v === 'r') { const r = await choose({ title: 'Rest Between Sets', items: [45, 60, 90, 120, 150, 180, 240].map((s) => ({ label: clock(s), value: s, on: s === e.rest })) }); if (r) { e.rest = r; keep(); renderNow(true); } }
  if (v === 's' && e.log.length > 1) { e.log.pop(); keep(); renderNow(true); } if (v === 'u') { A.ex.splice(i - 1, 0, A.ex.splice(i, 1)[0]); keep(); renderNow(); } if (v === 'd') { A.ex.splice(i, 1); keep(); renderNow(); }
});
onAction('trainDrop', async () => { if (A?.ex.length && !await ask('Throw this workout away?', 'Throw Away')) return; A = null; keep(); asleep(); back(); });
onAction('trainEnd', async () => {
  const ex = A.ex.map((e) => toExercise(e.name, e.log.filter((s) => s.ok).map((s) => ({ kg: num(s.kg), reps: num(s.reps) })))).filter(Boolean); if (!ex.length) { toast('Tick at least one set first'); return; }
  const open = A.ex.reduce((s, e) => s + e.log.filter((x) => !x.ok).length, 0); if (open && !await ask('Finish the workout?', 'Finish', `${n1(open, 'set')} without a tick won’t be saved.`, false)) return;
  const d = new Date(A.start), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, was = new Map(records(S.days).map((r) => [norm(r.name), r])), min = Math.max(1, Math.min(300, Math.round((Date.now() - A.start) / 60000)));
  const pr = ex.filter((e) => { const r = was.get(norm(e.name)); return r && ((e.weightKg || 0) > r.kg || Math.max(...e.log.map((s) => e1rm(s.kg, s.reps))) > r.e1rm); }).map((e) => e.name), w = { id: A.id, type: 'siłownia', title: A.title, durationMin: min, exercises: ex, ...(A.routine ? { routine: A.routine } : {}), at: new Date().toISOString(), source: 'web' };
  try { mutateDay(date, (x) => { x.workouts = [...(x.workouts || []).filter((q) => q.id !== w.id), w]; }).catch(handleDbError); } catch (e) { handleDbError(e); return; }
  A = null; keep(); asleep(); go('body'); setTimeout(() => { openPage('gym', {}); openPage('workout', { date, pr }); }, 50); toast(pr.length ? `Saved, ${n1(pr.length, 'new record')}` : 'Workout saved');
});

// ---------- Wybór treningu ----------
const exLine = (r) => r.ex.map((e) => e.name).join(', ');
function pickCard() {
  const l = routines(), nx = nextRoutine(l, S.days), rd = readiness(S.days, todayISO(), bodyGoals().sleep), lastOf = (id) => Object.values(S.days).filter((d) => d?.workouts?.some((w) => w.routine === id)).map((d) => d.date).sort().at(-1);
  if (!l.length) return `${empty('gym', 'No Plan Yet', 'Pick a ready plan and change what you like, or build your own.')}${plansList()}${wide('Start Without a Plan', act('trainStart', {}))}`;
  return `${rd ? card(`<div class="pad"><div class="ro"><span class="ro-l">Today</span><span class="big">${{ go: 'Ready to train', ok: 'Train, but not to the limit', easy: 'Take it easy' }[rd.v]}</span><span class="ro-s">${readyWhy(rd)}</span></div></div>`) : ''}
    ${card(`<div class="pad ex"><span class="ro-l">Next in your plan</span><b class="q">${esc(nx.name)}</b><p class="sub">${esc(exLine(nx))}</p>${wide('Start', act('trainStart', { id: nx.id }), 'is-fill')}</div>`)}
    ${l.length > 1 ? sec('Or Another One') + list(l.filter((r) => r.id !== nx.id).map((r) => { const d = lastOf(r.id); return row({ t: esc(r.name), sub: d ? `Last ${fmtDay(d)}` : 'Not done yet', lead: tile('gym', COL.pink), attrs: act('trainStart', { id: r.id }), chev: true }); })) : ''}
    ${list([row({ t: 'Empty Workout', lead: tile('cross', COL.gray), attrs: act('trainStart', {}), chev: true }), row({ t: 'Edit Plan', lead: tile('pencil', COL.gray), attrs: to('routines') })])}`;
}
export const readyWhy = (r) => { const w = { sleep: 'Short night', debt: 'You are behind on sleep', row: `${r.row} training days in a row` }; return r.why.length ? r.why.map((x) => w[x]).join('. ') : 'You slept enough'; };
const plansList = () => list(Object.entries(PLANS).map(([k, p]) => row({ t: p.t, sub: `${p.s}: ${p.routines.map((r) => r.name).join(', ')}`, lead: tile('gym', COL.pink), attrs: act('planAdd', { k }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>` })));
onAction('planAdd', ({ k }) => { const was = routines(), add = PLANS[k].routines.map((r) => ({ id: newId(), name: r.name, ex: r.ex.map((e) => ({ ...e })) })); saveGym({ routines: [...was, ...add] }); toast(`${PLANS[k].t} added`, 6000, () => saveGym({ routines: was })); });

// ---------- Plany ----------
registerPage('routines', {
  title: 'Workout Plan', right: () => pill('Add', act('routineNew')),
  render: () => `${routines().length ? list(routines().map((r) => row({ t: esc(r.name), sub: esc(exLine(r)) || 'No exercises yet', lead: tile('gym', COL.pink), attrs: to('routine', { id: r.id }), cls: 'long' }))) + note('Glow suggests the one that has waited the longest.') : empty('gym', 'No Plan Yet', 'Pick a ready plan and change what you like.')}
    ${sec('Ready Plans')}${plansList()}
    ${list([`<label class="row"><span class="row-in"><span class="row-t">Barbell weight</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${kg(S.gym.bar || 20)}" data-change="barKg" aria-label="Barbell weight"><i>kg</i></span></span></label>`])}`,
});
onChange('barKg', (v) => { const n = num(v); if (n < 5 || n > 30) { toast('5 to 30 kg'); renderNow(); return; } saveGym({ bar: n }); });
onAction('routineNew', () => { const r = { id: newId(), name: `Trening ${routines().length + 1}`, ex: [] }; saveGym({ routines: [...routines(), r] }); openPage('routine', { id: r.id }); });
const putR = (id, fn) => saveGym({ routines: routines().map((r) => { if (r.id !== id) return r; const x = JSON.parse(JSON.stringify(r)); fn(x); return x; }) });
registerPage('routine', {
  title: ({ id }) => esc(routineOf(id)?.name || ''),
  render({ id }) {
    const r = routineOf(id); if (!r) return empty('gym', 'Not here anymore', 'It may have been deleted.');
    return `${list([`<label class="row"><span class="row-in"><span class="row-t">Name</span><input class="text-in" maxlength="40" value="${esc(r.name)}" data-change="rName" data-id="${id}" aria-label="Name"></span></label>`])}
      ${r.ex.map((e, i) => list([row({ t: `<b>${esc(e.name)}</b>`, sub: find(e.name).muscle ? MUSCLES[find(e.name).muscle] : '', attrs: act('rExMenu', { id, i }), chev: true }), `<div class="row trio">${[['sets', 'Sets', e.sets], ['lo', 'From', e.lo], ['hi', 'To reps', e.hi]].map(([k, t, v]) => `<label><small>${t}</small><input inputmode="numeric" value="${v}" data-change="rEx" data-id="${id}" data-i="${i}" data-k="${k}" aria-label="${esc(e.name)}, ${t}"></label>`).join('')}</div>`])).join('')}
      ${wide('Add Exercise', to('expick', { at: id }))}${r.ex.length ? wide('Start This Workout', act('trainStart', { id }), 'is-fill') : ''}${wide('Delete Workout', act('routineDel', { id }), 'is-danger')}`;
  },
});
onChange('rName', (v, el) => { if (v.trim()) putR(el.dataset.id, (r) => { r.name = v.trim(); }); else renderNow(); });
onChange('rEx', (v, el) => { const n = Math.max(1, Math.min(el.dataset.k === 'sets' ? 12 : 50, Math.round(num(v)) || 1)); putR(el.dataset.id, (r) => { const e = r.ex[+el.dataset.i]; e[el.dataset.k] = n; if (e.hi < e.lo) { if (el.dataset.k === 'lo') e.hi = e.lo; else e.lo = e.hi; } }); });
onAction('rExMenu', async ({ id, i }) => { const r = routineOf(id), v = await choose({ title: r.ex[i].name, items: [...(i ? [{ label: 'Move Up', value: 'u' }] : []), ...(i < r.ex.length - 1 ? [{ label: 'Move Down', value: 'n' }] : []), { label: 'Remove', value: 'd', danger: true }] }); if (v === 'u') putR(id, (x) => { x.ex.splice(i - 1, 0, x.ex.splice(i, 1)[0]); }); if (v === 'n') putR(id, (x) => { x.ex.splice(i + 1, 0, x.ex.splice(i, 1)[0]); }); if (v === 'd') putR(id, (x) => { x.ex.splice(i, 1); }); });
onAction('routineDel', async ({ id }) => { const was = routines(), r = routineOf(id); if (!r || !await ask(`Delete “${r.name}”?`, 'Delete Workout', 'Workouts you already did stay.')) return; back(); setTimeout(() => { saveGym({ routines: was.filter((x) => x.id !== id) }); toast('Deleted', 6000, () => saveGym({ routines: was })); }, 350); });

// ---------- Wybór ćwiczenia ----------
const EP = { q: '' };
const pickRows = (at) => { const q = norm(EP.q), mine = records(S.days).map((r) => r.name).filter((n) => !LIB.some((e) => norm(e.name) === norm(n))), l = LIB.filter((e) => !q || norm(`${e.name} ${MUSCLES[e.muscle]} ${e.muscle}`).includes(q)), own = mine.filter((n) => !q || norm(n).includes(q)), g = Object.keys(MUSCLES).map((m) => [m, l.filter((e) => e.muscle === m)]).filter(([, x]) => x.length), one = (n) => row({ t: esc(n), attrs: act('exPick', { n, at }), after: `<span class="add-i">${svg('cross', 18, 2.4)}</span>` });
  return `${EP.q.trim().length > 2 && !l.some((e) => norm(e.name) === q) && !own.some((n) => norm(n) === q) ? list([row({ t: `Add “${esc(EP.q.trim())}”`, attrs: act('exPick', { n: EP.q.trim(), at }), cls: 'is-link', chev: false })]) : ''}${own.length ? sec('Yours') + list(own.map(one)) : ''}${g.map(([m, x]) => sec(MUSCLES[m]) + list(x.map((e) => one(e.name)))).join('')}`; };
registerPage('expick', {
  title: 'Add Exercise', enter: () => { EP.q = ''; },
  render: ({ at }) => `<label class="search">${svg('search', 17, 2.4)}<input id="ep-q" type="search" placeholder="Search or type your own" maxlength="50" value="${esc(EP.q)}" autocomplete="off"></label><div id="ep-l">${pickRows(at)}</div>`,
  bind(v, { at }) { const i = v.querySelector('#ep-q'); i.addEventListener('input', () => { EP.q = i.value; v.querySelector('#ep-l').innerHTML = pickRows(at); }); },
});
onAction('exPick', ({ n, at }) => { const f = find(n), hi = f.rest <= 60 ? 15 : 12, e = { name: n, sets: 3, lo: hi === 15 ? 10 : 8, hi }; if (at === 'train') { if (!A) return; A.ex.push(fresh(e)); keep(); } else putR(at, (r) => { r.ex.push(e); }); back(); toast(`${n} added`); });

// ---------- Rekordy ----------
registerPage('records', {
  title: 'Records',
  render() {
    const l = records(S.days, addDays(todayISO(), -30)), days = Object.values(S.days).filter((d) => d?.workouts?.length || d?.gymVisits?.length), done = days.length, vol = (d) => (d.workouts || []).reduce((s, w) => s + (w.exercises || []).reduce((q, e) => q + (e.log?.length ? e.log.reduce((z, x) => z + x.kg * x.reps, 0) : (e.sets || 1) * (e.reps || 0) * (e.weightKg || 0)), 0), 0);
    const top = days.reduce((b, d) => { const v = vol(d); return v > b.v ? { v, d } : b; }, { v: 0, d: null }), step = [10, 25, 50, 100, 150, 200, 300, 500], next = step.find((x) => x > done), prev = [...step].reverse().find((x) => x <= done) || 0, wk = new Map(); days.forEach((d) => { const m = mondayOf(d.date); wk.set(m, (wk.get(m) || 0) + 1); });
    let row0 = 0, m = mondayOf(todayISO()); const goal = Math.min(bodyGoals().perWeek, 7); if ((wk.get(m) || 0) < goal) m = addDays(m, -7); while ((wk.get(m) || 0) >= goal) { row0++; m = addDays(m, -7); }
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Workouts so far</span>${big(done, next ? `of ${next}` : '', 'x44')}</div>${next ? bar((done - prev) / (next - prev), COL.pink, 'mid') : ''}</div>`)}
      ${list([row({ t: 'Weeks in a row with your goal', sub: `${n1(goal, 'workout')} a week`, v: String(row0) }), top.v && row({ t: 'Most weight in one workout', sub: longDay(top.d.date), v: `${fmt(Math.round(top.v))} kg`, attrs: to('workout', { date: top.d.date }) })])}
      ${l.length ? sec('Your Best') + list(l.map((r) => row({ t: `${esc(r.name)}${r.isNew ? ' <em class="tag-new">New</em>' : ''}`, sub: r.kg ? `Estimated max ${kg(r.e1rm)} kg` : 'Without weight', v: r.kg ? `${kg(r.kg)} kg` : `${r.reps}`, vsub: r.kg ? (r.reps ? `× ${r.reps}` : '') : 'reps', vcls: 'ink', attrs: r.kg ? to('lift', { k: norm(r.name) }) : '' }))) + note('Estimated max: the weight you could probably lift once, counted from your best set.') : empty('gym', 'No Records Yet', 'Log a workout with weights and your bests show up here.')}`;
  },
});

// ---------- Serie na partię ----------
registerPage('muscles', {
  title: 'Sets per Muscle',
  render({ w = 0 }) {
    const mon = addDays(mondayOf(todayISO()), w * 7), v = volume(S.days, mon, addDays(mon, 6)), avg = volume(S.days, addDays(mon, -28), addDays(mon, -1)), any = Object.values(v).some(Boolean) || Object.values(avg).some(Boolean), max = Math.max(20, ...Object.values(v));
    return `<div class="under-title"><button class="mini-btn"${act('muscW', { w: w - 1 })}>Earlier</button><b>${w ? `${fmtDay(mon)} – ${fmtDay(addDays(mon, 6))}` : 'This Week'}</b><button class="mini-btn" ${w >= 0 ? 'disabled' : ''}${act('muscW', { w: w + 1 })}>Later</button></div>
      ${any ? list(Object.entries(MUSCLES).map(([k, t]) => { const n = v[k], a = Math.round((avg[k] / 4) * 2) / 2; return `<div class="row mus"><span class="row-in"><span class="row-t">${t}<small>Usually ${fmt1(a).replace(/,0$/, '')} a week</small></span><span class="row-v ink">${fmt1(n).replace(/,0$/, '')}</span></span>${bar(n / max, n >= 10 ? COL.green : COL.orange, 'mid')}</div>`; })) + note('A common aim is 10 to 20 hard sets a week for a muscle. Orange is below 10. Helper muscles count as half a set.') : empty('body', 'Nothing to Count Yet', 'Log exercises and you will see which muscles get too little work.')}`;
  },
});
onAction('muscW', ({ w }) => setParams({ w: Math.min(0, w) }));

// ---------- Talerze i ciężar maksymalny ----------
const PC = { 25: '#D7263D', 20: '#1B6EF3', 15: '#E5B100', 10: '#2E9E4F', 5: '#8E8E93', 2.5: '#48484A', 1.25: '#AEAEB2' }, PL = { w: 60, kg: 60, reps: 8 };
registerPage('plates', {
  title: 'Plates and Max', enter: ({ w }) => { if (w) PL.w = w; },
  render() {
    const p = plates(PL.w, S.gym.bar), m = e1rm(PL.kg, PL.reps), f = (t, k, v, u) => `<label class="row"><span class="row-in"><span class="row-t">${t}</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${kg(v)}" data-change="plSet" data-k="${k}" aria-label="${t}"><i>${u}</i></span></span></label>`;
    return `${list([f('On the bar', 'w', PL.w, 'kg')])}${card(`<div class="pad"><span class="ro-l">On each side</span>${p.side.length ? `<div class="plates">${p.side.map((x) => `<i style="--c:${PC[x]};--h:${Math.round(34 + x * 2.4)}px">${kg(x)}</i>`).join('')}<u></u></div><p class="sub">${p.side.map((x) => `${kg(x)}`).join(' + ')} kg, bar ${kg(S.gym.bar)} kg</p>` : `<p class="sub">Just the bar, ${kg(S.gym.bar)} kg</p>`}${p.rest ? `<p class="sub is-warn">${kg(p.rest)} kg can’t be added with normal plates</p>` : ''}</div>`)}
      ${sec('How Much Could You Lift Once?')}${list([f('Weight', 'kg', PL.kg, 'kg'), f('Reps', 'reps', PL.reps, 'reps')])}${card(`<div class="pad"><div class="ro"><span class="ro-l">Estimated max</span>${big(kg(m), 'kg', 'x34')}</div>${stats([[95, 2], [90, 3], [85, 5], [75, 10]].map(([q, r]) => [`About ${r} reps`, `${kg(Math.round((m * q) / 250) * 2.5)} kg`]))}</div>`)}${note('Epley formula, most accurate below 10 reps.')}`;
  },
});
onChange('plSet', (v, el) => { const n = num(v); if (n > 0 && n <= 600) PL[el.dataset.k] = el.dataset.k === 'reps' ? Math.max(1, Math.round(n)) : n; renderNow(); });

/** Skrót na ekranie Gym: trwający trening albo start następnego. */
export function gymTop() {
  if (A) return list([row({ t: `<b>${esc(A.title)}</b>`, sub: 'Workout in progress', lead: tile('gym', COL.pink), v: 'Continue', attrs: to('train') })]);
  const l = routines(), nx = l.length ? nextRoutine(l, S.days) : null;
  return `${wide(nx ? `Start ${esc(nx.name)}` : 'Start a Workout', to('train'), 'is-fill')}${list([row({ t: 'Workout Plan', v: l.length ? n1(l.length, 'workout') : '', lead: tile('list', COL.pink), attrs: to('routines') }), row({ t: 'Records', lead: tile('star', '#F0AD00'), attrs: to('records') }), row({ t: 'Sets per Muscle', lead: tile('body', COL.indigo), attrs: to('muscles') }), row({ t: 'Plates and Max', lead: tile('scale', COL.gray), attrs: to('plates') })])}`;
}
