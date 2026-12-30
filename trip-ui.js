// ===== Glow – Trips: bilety, noclegi i wydatki w trasie razem, wyjazd po wyjeździe =====
import { S, $, esc, todayISO, addDays, dayDiff, fmtDay, n1, cost, catById, isTripCat, registerPage, onAction, userDoc, userCol, toast, handleDbError, showSheet, hideSheets, ask, back } from './core.js';
import { addDoc, updateDoc, getDocs, query, where, writeBatch, db, serverTimestamp } from './fs.js';
import { tile, catTile, to, act, big, zr, row, list, card, sec, note, pill, empty } from './ui.js';
import { payRow } from './money-ui.js';
import { pickTrip } from './cattree.js';

const SKY = '#32ADE6', live = () => S.trips.filter((x) => !x.cancelled), end = (x) => x.to || '9999-12-31';
const days = (x) => dayDiff(x.from, x.to || todayISO()) + 1;
export function tripOf(t) {
  if (t.tripId) return live().find((x) => x.id === t.tripId) || null;
  return isTripCat(t.categoryId) ? pickTrip(t.date, catById(t.categoryId).name, live()) : null;
}
const spend = () => (S.all || []).filter((t) => t.type === 'expense' && cost(t) > 0 && (t.tripId || isTripCat(t.categoryId)));
const total = (l) => l.reduce((s, t) => s + cost(t), 0);
export const tripTx = (x) => spend().filter((t) => tripOf(t)?.id === x.id);
const whenIs = (x) => { const t = todayISO(), n = dayDiff(t, x.from); return n > 1 ? `in ${n} days` : n === 1 ? 'starts tomorrow' : end(x) >= t ? 'now' : ''; };
const span = (x) => (x.to === x.from ? fmtDay(x.from) : `${fmtDay(x.from)} – ${x.to ? fmtDay(x.to) : 'open'}`);
/** Wyjazd, który trwa albo zaczyna się w ciągu tygodnia. */
export const tripSoon = () => live().filter((x) => end(x) >= todayISO() && dayDiff(todayISO(), x.from) <= 7).sort((a, b) => (a.from < b.from ? -1 : 1))[0] || null;
export const tripLine = (x) => { const w = whenIs(x); return w === 'now' ? 'On a trip now' : w[0].toUpperCase() + w.slice(1); };

registerPage('trips', {
  title: 'Trips', right: () => pill('Add', act('newTrip')),
  render() {
    const t = todayISO(), l = live(), all = spend(), y = t.slice(0, 4), loose = all.filter((x) => !tripOf(x)), one = (x) => { const s = total(tripTx(x)); return row({ t: esc(x.name || 'Wyjazd'), sub: [span(x), whenIs(x)].filter(Boolean).join(', '), v: s ? zr(s) : '', lead: tile('plane', SKY), attrs: to('trip', { id: x.id }) }); };
    if (!l.length && !all.length) return empty('plane', 'No Trips', 'Add one before you go. Tickets, stays and everything you pay on the way will be here, not in your limits.');
    const now = l.filter((x) => end(x) >= t).sort((a, b) => (a.from < b.from ? -1 : 1)), past = l.filter((x) => end(x) < t).sort((a, b) => (a.from < b.from ? 1 : -1)), inY = all.filter((x) => x.date.startsWith(y));
    return `${card(`<div class="pad"><div class="ro"><span class="ro-l">Trips in ${y}</span>${big(zr(total(inY)).replace(/\s*zł$/, ''), 'zł', 'x34')}<span class="ro-s">${n1(inY.length, 'payment')}</span></div></div>`)}
      ${now.length ? sec('Next') + list(now.map(one)) : ''}${past.length ? sec('Past') + list(past.map(one)) : ''}
      ${loose.length ? sec('Without a Trip', `<span class="sec-v">${zr(total(loose))}</span>`) + list(loose.slice(0, 8).map((x) => payRow(x, 'date'))) + note('Add a trip with these days and they will move there.') : ''}
      ${note('What you pay on the days of a trip goes to Wyjazd by itself. So do Intercity, FlixBus, flights and hotels, even when you buy them earlier. None of it touches your limits.')}`;
  },
});
registerPage('trip', {
  title: ({ id }) => esc(live().find((x) => x.id === id)?.name || 'Trip'), right: ({ id }) => pill('Edit', act('editTrip', { id })),
  render({ id }) {
    const x = live().find((q) => q.id === id); if (!x) return empty('plane', 'Not here anymore', 'It may have been deleted.');
    const l = tripTx(x).sort((a, b) => (a.date < b.date ? 1 : -1)), s = total(l), by = new Map(); l.forEach((t) => { const g = by.get(t.categoryId) || { id: t.categoryId, v: 0, n: 0 }; g.v += cost(t); g.n++; by.set(t.categoryId, g); }); const w = whenIs(x), d = days(x);
    return `<div class="pay-hero">${tile('plane', SKY, 'xl')}<h2>${esc(x.name || 'Wyjazd')}</h2>${big(zr(s).replace(/\s*zł$/, ''), 'zł', 'x44')}<p>${[span(x), n1(d, 'day'), w].filter(Boolean).join(', ')}</p></div>
      ${s ? list([...by.values()].sort((a, b) => b.v - a.v).map((g) => row({ t: esc(catById(g.id).name), sub: n1(g.n, 'payment'), v: zr(g.v), lead: catTile(g.id) }))) + (x.from <= todayISO() && d > 1 ? list([row({ t: 'Per day', v: zr(s / Math.min(d, dayDiff(x.from, todayISO()) + 1)) })]) : '') + sec('Payments') + list(l.map((t) => payRow(t, 'date'))) : card('<p class="ch-empty">Nothing paid yet</p>')}
      ${x.from > todayISO() ? note(`From ${fmtDay(x.from)} on, your payments go here by themselves.`) : ''}`;
  },
});
let trip = null;
function openTrip(t) {
  trip = t || null;
  $('#trip-name').value = t?.name || ''; $('#trip-from').value = t?.from || todayISO(); $('#trip-to').value = t?.to || (t ? '' : addDays(todayISO(), 2));
  $('#trip-delete').classList.toggle('hidden', !t); showSheet($('#trip-sheet'));
}
onAction('newTrip', () => openTrip(null));
onAction('editTrip', ({ id }) => openTrip(S.trips.find((t) => t.id === id)));
$('#trip-cancel').addEventListener('click', hideSheets);
$('#trip-save').addEventListener('click', async () => {
  const data = { name: $('#trip-name').value.trim() || 'Wyjazd', from: $('#trip-from').value || todayISO(), to: $('#trip-to').value || null };
  if (data.to && data.to < data.from) { toast('The end date is before the start'); return; }
  hideSheets();
  try { if (trip) await updateDoc(userDoc('trips', trip.id), data); else await addDoc(userCol('trips'), { ...data, createdAt: serverTimestamp(), source: 'web' }); toast('Saved'); } catch (e) { handleDbError(e); }
});
$('#trip-delete').addEventListener('click', async () => {
  const t = trip; if (!t || !await ask(`Delete “${t.name}”?`, 'Delete Trip', 'Payments go back to their old categories.')) return;
  hideSheets(); back();
  try {
    const snap = await getDocs(query(userCol('transactions'), where('tripId', '==', t.id))), b = writeBatch(db);
    snap.docs.forEach((d) => { const x = d.data(); if (x.origCategoryId) b.update(d.ref, { categoryId: x.origCategoryId, origCategoryId: null, tripId: null }); });
    b.update(userDoc('trips', t.id), { cancelled: true }); await b.commit(); toast(`Deleted, ${n1(snap.size, 'payment')} moved back`);
  } catch (e) { handleDbError(e); }
});
