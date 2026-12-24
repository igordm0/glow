// ===== Glow – ważne daty: urodziny, dokumenty, gwarancje, zwroty (meta/dates; bot przypomina rano, liczy life.js) =====
import { S, esc, todayISO, addDays, longDay, WDAYS, dowOf, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, ask } from './core.js';
import { setDoc } from './fs.js';
import { REMIND, datesAhead, nextDate, plusMonths, turns } from './life.js';
import { COL, tile, to, act, big, row, list, sec, note, pill, wide, empty, onChange } from './ui.js';

export const DK = { birthday: ['Birthday', 'gift', '#AF52DE'], document: ['Document', 'doc', COL.blue], warranty: ['Warranty', 'shield', COL.green], return: ['Return', 'box', '#F08C00'], visit: ['Visit', 'cross', '#00C7BE'], other: ['Other', 'flag', COL.gray] };
const kd = (x) => DK[x.kind] || DK.other, inDays = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 60 ? `In ${n} days` : n < 700 ? `In ${Math.round(n / 30.4)} months` : `In ${Math.round(n / 365)} years`);
const save = (items) => { S.dates = items; renderNow(); return setDoc(userDoc('meta', 'dates'), { items, at: new Date().toISOString() }).catch(handleDbError); };
const line = (x) => row({ t: esc(x.name), sub: `${x.kind === 'birthday' ? (x.age ? `Turns ${x.age}, ` : 'Birthday, ') : `${kd(x)[0]}, `}${longDay(x.on)}`, v: inDays(x.days), vcls: x.days <= 7 ? 'ink' : '', lead: tile(kd(x)[1], kd(x)[2]), attrs: to('date', { id: x.id }) });
/** Na Summary: najbliższa data w ciągu tygodnia. */
export const dateAlert = () => datesAhead(S.dates, todayISO(), 7)[0] || null;
/** Wiersze na ekran dnia. */
export const dateRows = (d) => datesAhead(S.dates, d, 0).map((x) => row({ t: esc(x.name), sub: x.kind === 'birthday' ? (x.age ? `Turns ${x.age}` : 'Birthday') : kd(x)[0], v: 'All day', lead: tile(kd(x)[1], kd(x)[2]), attrs: to('date', { id: x.id }) }));
export const dateOn = (d) => (S.dates || []).some((x) => x.date && nextDate(x, d) === d);

registerPage('dates', {
  title: 'Dates', right: () => pill('Add', act('dateNew', {})),
  render() {
    const t = todayISO(), l = datesAhead(S.dates, t), past = (S.dates || []).filter((x) => !l.some((y) => y.id === x.id)).sort((a, b) => (a.date < b.date ? 1 : -1)), soon = l.filter((x) => x.days <= 30), later = l.filter((x) => x.days > 30);
    if (!S.dates.length) return `${empty('gift', 'No Dates Yet', 'Birthdays, your ID card, a warranty, the last day to return something. Glow reminds you before it is too late.')}${list(Object.entries(DK).map(([k, x]) => row({ t: x[0], lead: tile(x[1], x[2]), attrs: act('dateNew', { kind: k }), chev: true })))}`;
    return `${soon.length ? sec('Next 30 Days') + list(soon.map(line)) : ''}${later.length ? sec('Later') + list(later.map(line)) : ''}${past.length ? sec('Past') + list(past.map((x) => row({ t: esc(x.name), sub: `${kd(x)[0]}, ${longDay(x.date)}`, lead: tile(kd(x)[1], COL.gray), attrs: to('date', { id: x.id }) }))) : ''}${note('The reminder comes in the morning message. You can also write to the bot: urodziny Kuby 12.03.')}`;
  },
});
const DF = {};
onAction('dateNew', (p) => { openPage('date', { id: 'new', kind: p.kind || 'birthday', ...(p.name ? { name: p.name } : {}), ...(p.date ? { date: p.date } : {}), ...(p.tx ? { tx: p.tx } : {}) }); });
const field = (t, inner, sub = '') => `<label class="row"><span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span>${inner}</span></label>`;
const REM = [0, 1, 2, 4, 7, 14, 30, 60], remName = (n) => (n === 0 ? 'That day' : n === 1 ? '1 day' : `${n} days`);
registerPage('date', {
  title: ({ id }) => (id === 'new' ? 'New Date' : ''),
  enter: (p) => { Object.keys(DF).forEach((k) => delete DF[k]); const x = (S.dates || []).find((q) => q.id === p.id); Object.assign(DF, x ? JSON.parse(JSON.stringify(x)) : { kind: p.kind, name: p.name || '', date: p.date || '', yearly: p.kind === 'birthday', note: '', ...(p.tx ? { tx: p.tx } : {}) }); },
  render({ id }) {
    const old = id !== 'new' && (S.dates || []).find((x) => x.id === id); if (id !== 'new' && !old) return empty('gift', 'Not here anymore', 'It may have been deleted.');
    const t = todayISO(), n = old && datesAhead([old], t)[0], rem = DF.remind || REMIND[DF.kind] || REMIND.other, on = n ? n.on : old ? old.date : null, base = DF.tx && (S.all || []).find((x) => x.id === DF.tx);
    return `${old ? `<div class="pay-hero">${tile(kd(old)[1], n ? kd(old)[2] : COL.gray, 'xl')}<h2>${esc(old.name)}</h2>${n ? big(n.days > 1 ? n.days : inDays(n.days), n.days > 1 ? 'days' : '', 'x44') : ''}<p>${WDAYS[dowOf(on)]}, ${longDay(on)}${turns(old, on) ? `, turns ${turns(old, on)}` : ''}</p></div>` : ''}
      <div class="chips-row">${Object.entries(DK).map(([k, x]) => `<button class="sub-chip ${DF.kind === k ? 'active' : ''}"${act('dKind', { k })}>${x[0]}</button>`).join('')}</div>
      ${list([field('Name', `<input class="text-in" data-df="name" maxlength="60" placeholder="${{ birthday: 'Mama', document: 'Dowód osobisty', warranty: 'Laptop', return: 'Buty z Zalando', visit: 'Ortodonta' }[DF.kind] || 'Ważna rzecz'}" value="${esc(DF.name)}" autocomplete="off">`), field(DF.kind === 'birthday' ? 'Date of birth' : DF.kind === 'warranty' || DF.kind === 'document' ? 'Valid until' : DF.kind === 'return' ? 'Last day' : 'Date', `<input type="date" class="date-in" data-df="date" value="${DF.date}">`), field('Every year', `<input type="checkbox" class="switch" data-change="dYear" ${DF.yearly ? 'checked' : ''}>`), DF.kind === 'birthday' && DF.yearly && field('I don’t know the year', `<input type="checkbox" class="switch" data-change="dNoYear" ${DF.noYear ? 'checked' : ''}>`), field('Note', `<input class="text-in" data-df="note" maxlength="120" placeholder="Prezent, numer paragonu" value="${esc(DF.note || '')}" autocomplete="off">`)])}
      ${id === 'new' && (DF.kind === 'warranty' || DF.kind === 'return') ? `<div class="chips-row">${(DF.kind === 'return' ? [['14 days', 'd14'], ['30 days', 'd30'], ['100 days', 'd100']] : [['1 year', 'm12'], ['2 years', 'm24'], ['3 years', 'm36']]).map(([l, v]) => `<button class="sub-chip"${act('dFrom', { v, d: base?.date || t })}>${l} from ${base ? 'purchase' : 'today'}</button>`).join('')}</div>` : ''}
      ${sec('Remind Me')}<div class="chips-row">${REM.map((r) => `<button class="sub-chip ${rem.includes(r) ? 'active' : ''}" aria-pressed="${rem.includes(r)}"${act('dRem', { r })}>${remName(r)}</button>`).join('')}</div>${note('How long before. The bot tells you in the morning.')}
      ${base ? list([row({ t: 'Payment', v: `${longDay(base.date)}`, attrs: to('payment', { id: base.id }) })]) : ''}
      ${wide(id === 'new' ? 'Add' : 'Save', act('dSave', { id }), 'is-fill')}${old ? wide('Delete', act('dDel', { id }), 'is-danger') : ''}`;
  },
  bind(v, { id }) { v.querySelectorAll('[data-df]').forEach((i) => i.addEventListener('input', () => { DF[i.dataset.df] = i.value; })); if (id === 'new' && !DF.name) setTimeout(() => v.querySelector('[data-df=name]')?.focus({ preventScroll: true }), 400); },
});
onAction('dKind', ({ k }) => { DF.kind = k; if (k === 'birthday') DF.yearly = true; else if (k === 'warranty' || k === 'return') DF.yearly = false; delete DF.remind; renderNow(); });
onAction('dFrom', ({ v, d }) => { DF.date = v[0] === 'd' ? addDays(d, +v.slice(1)) : plusMonths(d, +v.slice(1)); renderNow(); });
onAction('dRem', ({ r }) => { const l = DF.remind || REMIND[DF.kind] || REMIND.other; DF.remind = (l.includes(r) ? l.filter((x) => x !== r) : [...l, r]).sort((a, b) => b - a); renderNow(); });
onChange('dYear', (on) => { DF.yearly = on; renderNow(); }); onChange('dNoYear', (on) => { DF.noYear = on; });
onAction('dSave', ({ id }) => {
  const name = String(DF.name || '').trim(); if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(DF.date || '')) { toast('Enter a name and a date'); return; } if (!DF.yearly && id === 'new' && DF.date < todayISO()) { toast('This date has already passed'); return; }
  const { id: _, ...f } = DF, x = Object.fromEntries(Object.entries({ ...f, id: id === 'new' ? Math.random().toString(36).slice(2, 10) : id, name, note: String(DF.note || '').trim() }).filter(([, v]) => v !== '' && v !== undefined && v !== false)), l = id === 'new' ? [...S.dates, x] : S.dates.map((q) => (q.id === id ? x : q));
  back(); setTimeout(() => { save(l); toast(id === 'new' ? 'Added' : 'Saved'); }, 350);
});
onAction('dDel', async ({ id }) => { const was = S.dates, x = was.find((q) => q.id === id); if (!x || !await ask(`Delete “${x.name}”?`, 'Delete')) return; back(); setTimeout(() => { save(was.filter((q) => q.id !== id)); toast('Deleted', 6000, () => save(was)); }, 350); });
