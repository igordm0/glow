// ===== Glow – Skin Care: kroki na rano i wieczór, etapy planu, poradnik, zapas i zdjęcia twarzy (liczy skin.js, plan w meta/skin) =====
import { S, esc, todayISO, addDays, dowOf, WD, longDay, dayName, n1, registerPage, renderNow, onAction, toast, handleDbError, userDoc } from './core.js';
import { updateDoc } from './fs.js';
import { mutateDay } from './body.js';
import { mondayOf } from './week.js';
import { dayNo, done, left, nextStage, patch, photoPlan, rate, runsOut, stageAt, stages, ticked, todo } from './skin.js';
import { deletePhoto, savePhoto, skinPhotos } from './photos.js';
import { COL, tile, to, act, big, row, list, card, sec, note, wide, empty, seg, bar, svg } from './ui.js';

const BLUE = '#32ADE6', TICK = svg('tick', 18, 3), WN = { am: 'Morning', pm: 'Evening' }, name = (x) => esc(x.short || x.name);
const plan = () => (S.skin?.stages?.length && S.skin.products?.length ? S.skin : null);
/** Po północy (do 4:00) wieczorna pielęgnacja należy jeszcze do wczoraj. */
const skinDate = () => (new Date().getHours() < 4 ? addDays(todayISO(), -1) : todayISO());
const whenNow = () => { const h = new Date().getHours(); return h >= 4 && h < 15 ? 'am' : 'pm'; };
const save = (up) => { S.skin = { ...S.skin, ...up }; renderNow(); return updateDoc(userDoc('meta', 'skin'), up).catch(handleDbError); };
const setTicks = (d, w, ids) => mutateDay(d, (x) => { x.skin = { ...(x.skin || {}), [w]: ids }; }).catch(handleDbError);
onAction('skinStep', ({ d, w, id }) => { const l = ticked(S.days, d, w); setTicks(d, w, l.includes(id) ? l.filter((x) => x !== id) : [...l, id]); });
onAction('skinAll', ({ d, w }) => setTicks(d, w, done(plan(), d, w, S.days) ? [] : todo(plan(), d, w, S.days).map((x) => x.id)));

const steps = (l) => l.map(name).join(' → ');
/** Jeden wiersz na Summary i Close the Day: cała poranna albo wieczorna pielęgnacja. */
export function skinRow(d = skinDate(), when = null) {
  const p = plan(); if (!p) return ''; const w = when || (todo(p, d, whenNow(), S.days).length ? whenNow() : 'pm'), l = todo(p, d, w, S.days); if (!l.length) return '';
  const ok = done(p, d, w, S.days); return `<div class="row task hab ${ok ? 'is-on' : ''}"><button class="tk" aria-label="${ok ? 'Undo' : 'Done'}: skin care, ${WN[w].toLowerCase()}"${act('skinAll', { d, w })}><i>${TICK}</i></button><button class="row-in"${to('skin')}><span class="row-t"><span class="row-n">Skin Care: ${WN[w].toLowerCase()}</span><small>${steps(l)}</small></span></button></div>`;
}
/** Na Summary: kończy się krem albo pora na zdjęcie. */
export function skinAlert() {
  const p = plan(), d = todayISO(); if (!p || !dayNo(p, d)) return null;
  const low = p.products.find((x) => { const n = left(p, x.id, S.days); return n != null && n <= 4; }); if (low) return { t: `${name(low)} is running out`, sub: `${n1(left(p, low.id, S.days), 'portion')} left`, page: 'skinitem', args: { id: low.id } };
  const ph = photoPlan(p, d).find((x) => x.due && !(p.shots || []).includes(x.id)); return ph ? { t: 'Take a photo of your face', sub: 'Same place and light as before', page: 'skinphotos', args: {} } : null;
}
export const skinDay = () => dayNo(plan(), skinDate());

const span = (s, l) => { const n = l[s.i + 1]; return n ? (n.week - 1 === s.week ? `Week ${s.week}` : `Weeks ${s.week}–${n.week - 1}`) : `From week ${s.week}`; };
/** Co nowego wnosi etap w porównaniu z poprzednim. */
function whatsNew(p, s) {
  const prev = stages(p)[s.i - 1], by = (id) => name(p.products.find((x) => x.id === id) || { name: id }), out = []; if (!prev) return '';
  for (const w of ['am', 'pm']) for (const id of s[w]) {
    const every = s.every?.[id] || 1, was = prev[w].includes(id) ? prev.every?.[id] || 1 : 0, fresh = !was; if (!fresh && was === every) continue;
    out.push(`${by(id)} ${w === 'am' ? 'in the morning too' : every === 2 ? 'every other evening' : every > 2 ? `every ${every} evenings` : 'every evening'}${s.ask && w === 'am' ? ', if your skin takes it well' : ''}`);
  }
  return out.join(', ');
}
const stepList = (p, d, w, l) => list(l.map((x) => { const on = ticked(S.days, d, w).includes(x.id); return `<div class="row task hab ${on ? 'is-on' : ''}"><button class="tk" aria-label="${on ? 'Undo' : 'Done'}: ${name(x)}"${act('skinStep', { d, w, id: x.id })}><i>${TICK}</i></button><button class="row-in"${to('skinitem', { id: x.id })}><span class="row-t"><span class="row-n">${name(x)}${x.opt ? ' <em class="opt">optional</em>' : ''}</span><small>${esc(x.dose || '')}</small></span></button></div>`; }));
const texts = (l) => list((l || []).map((x) => row({ t: `<b>${esc(x.t)}</b>`, sub: esc(x.s || ''), cls: 'news' })));
const MODES = [['fine', 'Fine'], ['dry', 'Dry'], ['burn', 'Burning']];
const doctor = (p) => (p.doctor?.length ? sec('When to See a Doctor') + texts(p.doctor) : '');

registerPage('skin', {
  title: 'Skin Care',
  render() {
    const p = plan(); if (!p) return empty('drop', 'No Plan Yet', 'Send your skin care guide to Claude. Your steps for every morning and evening will be here.');
    const d = skinDate(), n = dayNo(p, d), links = list([row({ t: 'Plan', sub: 'What changes and when', lead: tile('list', COL.indigo), attrs: to('skinplan') }), row({ t: 'Guide', sub: 'How to apply, rules, when to see a doctor', lead: tile('book', COL.orange), attrs: to('skinguide') }), row({ t: 'Face Photos', lead: tile('camera', COL.gray), attrs: to('skinphotos') })]);
    const stock = list(p.products.filter((x) => !x.step).map((x) => { const k = left(p, x.id, S.days), out = runsOut(p, x.id, S.days, d); return row({ t: name(x), sub: out ? `Lasts until about ${longDay(out)}` : '', v: k != null ? `${k} left` : '', vcls: k != null && k <= 4 ? 'is-warn' : '', lead: tile('drop', BLUE), attrs: to('skinitem', { id: x.id }) }); }));
    if (!n) return `<div class="pay-hero">${tile('drop', BLUE, 'xl')}<h2>${esc(p.title || 'Skin Care')}</h2><p>${p.start ? `Starts ${dayName(p.start).split(',')[0].toLowerCase()}, ${longDay(p.start)}, in the evening` : 'Day 1 is the first evening. Pick when you start.'}</p></div>
      ${list([`<label class="row"><span class="row-in"><span class="row-t">First evening</span><input type="date" class="date-in" id="skin-start" min="${addDays(todayISO(), -60)}" value="${p.start || todayISO()}"></span></label>`])}${wide(p.start ? 'Change' : 'Start', act('skinStart'), 'is-fill')}${links}${sec('Products')}${stock}`;
    const s = stageAt(p, d), all = stages(p), nx = nextStage(p, d), mode = p.mode && d >= (p.modeFrom || '') ? p.mode : 'fine', r = rate(p, d, S.days), help = mode === 'fine' ? null : (p.trouble || []).find((x) => x.mode === mode), order = whenNow() === 'am' ? ['am', 'pm'] : ['pm', 'am'], wk = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(d), i));
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">${span(s, all)}</span>${big(`Day ${n}`, '', 'x34')}<span class="ro-s">${r.of ? `${r.done} of ${r.of} done in the last 7 days` : 'The first evening'}</span></div>${nx ? `${bar((n - s.from + 1) / (nx.stage.from - s.from), BLUE, 'mid')}<p class="sub">From ${longDay(nx.date)}: ${whatsNew(p, nx.stage)}</p>` : ''}</div>`)}
      ${s.ask && !p.twice && !p.asked && mode === 'fine' ? sec('Does Your Skin Take It Well?') + list([row({ t: 'Yes, add it in the morning too', attrs: act('skinTwice', { v: true }), chev: true }), row({ t: 'Stay at once a day', sub: 'Fine as well, if it works for you', attrs: act('skinTwice', { v: false }), chev: true })]) : ''}
      ${order.map((w) => { const l = todo(p, d, w, S.days); return l.length ? sec(WN[w], done(p, d, w, S.days) ? '<span class="sec-v is-in">Done</span>' : `<button class="link"${act('skinAll', { d, w })}>Tick All</button>`) + stepList(p, d, w, l) + note(p.products.filter((x) => mode !== 'burn' && x.slow && s[w].includes(x.id) && !(s.ask && w === 'am') && !l.some((y) => y.id === x.id)).map((x) => `No ${name(x)} ${w === 'am' ? 'this morning' : 'tonight'}, your skin gets a break.`).join(' ')) : ''; }).join('')}
      ${sec('How Is Your Skin?')}${seg(MODES, mode, 'skinMode')}
      ${help ? texts([help]) + (mode === 'burn' ? note('When you go back to Fine, the plan starts again from week 1.') + doctor(p) : '') : ''}
      ${sec('This Week')}${card(`<div class="hab-w"><span></span>${wk.map((x) => `<b class="${x === d ? 'now' : ''}">${WD[dowOf(x)]}</b>`).join('')}${['am', 'pm'].map((w) => `<span>${WN[w]}</span>${wk.map((x) => (x > d || !todo(p, x, w, S.days).length ? '<i class="nil"></i>' : `<button class="${done(p, x, w, S.days) ? 'on' : ''}" aria-label="${WN[w]}, ${longDay(x)}"${act('skinAll', { d: x, w })}><i></i></button>`)).join('')}`).join('')}</div>`)}
      ${links}${sec('Products')}${stock}`;
  },
});
onAction('skinStart', () => { const v = document.getElementById('skin-start')?.value; if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) { toast('Pick a day'); return; } save(patch(plan(), 'start', v)); toast(v > todayISO() ? `Starts ${longDay(v)}` : 'Started'); });
onAction('skinTwice', ({ v }) => { save({ ...patch(plan(), v ? 'twice' : 'once'), asked: true }); toast('Saved'); });
onAction('skinMode', ({ k }) => { const p = plan(), was = { start: p.start, extra: p.extra || {}, twice: !!p.twice, mode: p.mode || null, modeFrom: p.modeFrom || null }; if (k === (p.mode || 'fine')) return; save(patch(p, k, skinDate())); toast({ fine: p.mode === 'burn' ? 'Back to week 1' : 'Back to the plan', dry: 'Gentler plan', burn: 'Only the cream for now' }[k], 6000, () => save(was)); });

registerPage('skinplan', {
  title: 'Plan',
  render() {
    const p = plan(); if (!p) return empty('drop', 'No Plan Yet'); const all = stages(p), d = skinDate(), cur = stageAt(p, d), by = (id) => p.products.find((x) => x.id === id), seq = (s, w) => s[w].map((id) => `${name(by(id))}${w === 'pm' && s.every?.[id] === 2 ? ' (every other evening)' : ''}`).join(' → ');
    return `${all.map((s) => `${sec(span(s, all), cur?.i === s.i ? '<span class="sec-v">Now</span>' : p.start ? `<span class="sec-v">${longDay(addDays(p.start, s.from - 1))}</span>` : '')}${list([row({ t: 'Morning', sub: `${seq(s, 'am')}${s.ask ? '. Only if your skin takes it well' : ''}`, cls: 'news' }), row({ t: 'Evening', sub: seq(s, 'pm'), cls: 'news' })])}`).join('')}
      ${cur && stages(p)[cur.i + 1] ? wide('Stay One Week Longer', act('skinLonger')) + note(`You are in ${span(cur, all).toLowerCase()}. Later stages move by a week too.`) : ''}
      ${p.start ? list([`<label class="row"><span class="row-in"><span class="row-t">First evening</span><input type="date" class="date-in" id="skin-start" value="${p.start}"></span></label>`]) + wide('Change the Start', act('skinStart')) : ''}${(p.notes || []).map((x) => note(esc(x))).join('')}`;
  },
});
onAction('skinLonger', () => { const was = S.skin.extra || {}; save(patch(plan(), 'longer', skinDate())); toast('One more week here', 6000, () => save({ extra: was })); });
registerPage('skinguide', { title: 'Guide', render: () => { const p = plan(); return p ? `${sec('How to Apply')}${texts(p.how)}${sec('If Something Is Wrong')}${texts(p.trouble)}${sec('Rules')}${list((p.rules || []).map((x) => row({ t: esc(x), cls: 'long' })))}${doctor(p)}${(p.fine || []).map((x) => note(esc(x))).join('')}` : empty('drop', 'No Plan Yet'); } });
registerPage('skinitem', {
  title: ({ id }) => name(plan()?.products.find((x) => x.id === id) || { name: '' }),
  render({ id }) {
    const p = plan(), x = p?.products.find((q) => q.id === id); if (!x) return empty('drop', 'Not here anymore'); const k = left(p, id, S.days), out = runsOut(p, id, S.days, skinDate());
    return `${list([row({ t: esc(x.name), sub: esc(x.why || ''), cls: 'news' }), x.dose && row({ t: 'How much', sub: esc(x.dose), cls: 'news' }), x.how && row({ t: 'How', sub: esc(x.how), cls: 'news' }), x.optNote && row({ t: 'When you can skip it', sub: esc(x.optNote), cls: 'news' })])}
      ${k != null ? card(`<div class="pad"><div class="ro"><span class="ro-l">Left in this pack, about</span>${big(k, `of ${n1(x.uses, 'portion')}`, 'x34')}${out ? `<span class="ro-s">Lasts until about ${longDay(out)}</span>` : ''}</div>${bar(k / x.uses, BLUE, 'mid')}</div>`) + wide('I Opened a New One', act('skinPack', { id })) + (x.buy ? note(esc(x.buy)) : '') : ''}`;
  },
});
onAction('skinPack', ({ id }) => { const was = S.skin.packs || {}; save({ packs: { ...was, [id]: todayISO() } }); toast('Counting from today', 6000, () => save({ packs: was })); });

// ---------- Zdjęcia twarzy ----------
const when = (n) => (n === 1 ? 'Day 1' : `After ${Math.round((n - 1) / 7)} weeks`);
registerPage('skinphotos', {
  title: 'Face Photos',
  render() {
    const p = plan(); if (!p) return empty('drop', 'No Plan Yet'); const L = skinPhotos(); if (!L) return '<p class="ch-empty">Loading…</p>';
    const l = photoPlan(p, todayISO()), has = (x) => L.find((q) => q.id === x.id), got = l.filter(has), fig = (x) => `<figure class="ph-fig"><img src="${has(x).img}" alt="Your face, ${when(x.day).toLowerCase()}"><figcaption><b>${when(x.day)}</b><span>${longDay(x.date)}</span></figcaption></figure>`;
    if (!l.length) return empty('camera', 'Start the Plan First', 'Then take a photo on day 1 and after 4, 8 and 12 weeks.');
    return `<input type="file" accept="image/*" id="sk-file" hidden>${got.length > 1 ? `<div class="ph-compare">${fig(got[0])}${fig(got[got.length - 1])}</div>` : got.length ? `<div class="ph-single">${fig(got[0])}</div>` : empty('camera', 'Same Place, Same Light', 'Only you can see these photos.')}
      ${list(l.map((x) => row({ t: when(x.day), sub: longDay(x.date), v: has(x) ? 'Replace' : x.date <= todayISO() ? 'Add' : '', vcls: 'ink', lead: tile('camera', has(x) ? COL.green : COL.gray), attrs: x.date <= todayISO() ? act('skinShot', { id: x.id }) : '' })))}
      ${got.length ? wide(`Delete: ${when(got[got.length - 1].day)}`, act('skinShotDel', { id: got[got.length - 1].id }), 'is-danger') : ''}`;
  },
  bind(v) { v.querySelector('#sk-file')?.addEventListener('change', async (e) => { const f = e.target.files?.[0], id = e.target.dataset.id; if (!f || !id) return; await savePhoto(id, f); if (skinPhotos()?.some((x) => x.id === id)) save({ shots: [...new Set([...(S.skin.shots || []), id])] }); }); },
});
onAction('skinShot', ({ id }) => { const f = document.getElementById('sk-file'); if (f) { f.dataset.id = id; f.click(); } });
onAction('skinShotDel', async ({ id }) => { await deletePhoto(id); if (!skinPhotos()?.some((x) => x.id === id)) save({ shots: (S.skin.shots || []).filter((x) => x !== id) }); });
