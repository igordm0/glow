// ===== Glow – Settings i ekrany pomocnicze =====
import { S, $, esc, fmt, registerPage, onAction, userDoc, userCol, toast, handleDbError, APP_VERSION, DEMO, ask, startDate, isLive, todayISO, showSheet, hideSheets, fmtDay, longDay, n1, initials } from './core.js';
import { setDoc, addDoc, updateDoc, deleteDoc, getDocs, query, where, writeBatch, db, serverTimestamp, signOutUser } from './fs.js';
import { COL, tile, to, act, row, list, card, sec, note, pill, wide, empty, onChange } from './ui.js';
import { staleBanks } from './cash-ui.js';
import { pushOn } from './push.js';

registerPage('settings', {
  title: 'Settings',
  render() {
    return `<div class="me"><span class="avatar big-av"><span>${initials()}</span></span><h2>${esc(S.user.displayName || 'You')}</h2><p>${esc(S.user.email || '')}</p></div>
      ${list([
        row({ t: 'Categories', lead: tile('tag', COL.orange), attrs: to('categories') }),
        row({ t: 'Store Rules', v: Object.keys(S.rules || {}).length || '', lead: tile('bag', '#F08C00'), attrs: to('rules') }),
        row({ t: 'Bank Statements', lead: tile('down', COL.green), attrs: to('statements') }),
        row({ t: 'Data Sources', v: staleBanks().length ? 'Check' : 'Fresh', lead: tile('cloud', COL.blue), attrs: to('sources') }),
        row({ t: 'Trips', v: S.trips.filter((t) => !t.cancelled && (t.to || '9999') >= todayISO()).length || '', lead: tile('plane', '#32ADE6'), attrs: to('trips') }),
        row({ t: 'Notes for the Bot', lead: tile('book', COL.orange), attrs: to('context') }),
      ])}
      ${list([
        `<label class="row">${tile('person', COL.gray)}<span class="row-in"><span class="row-t">Name</span><input class="text-in" value="${esc(S.ownName)}" data-change="ownName" placeholder="First and last name" aria-label="Your name"></span></label>`,
        `<label class="row">${tile('work', COL.indigo)}<span class="row-in"><span class="row-t">Pay per hour</span><span class="num-wrap"><input class="num-in" inputmode="decimal" value="${fmt((S.payRate || 3150) / 100, 2)}" data-change="payRate" aria-label="Pay per hour"><i>zł</i></span></span></label>`,
      ])}${note('Your name is used to recognise transfers between your own accounts.')}
      ${list([
        row({ t: 'Notifications', v: pushOn() ? 'On' : '', lead: tile('bell', COL.red), attrs: to('push') }),
        row({ t: 'iPhone Widget', lead: tile('phone', COL.dark), attrs: to('widget') }),
        row({ t: 'Apple Pay Shortcut', lead: tile('card', COL.dark), attrs: to('applepay') }),
        row({ t: 'Send Statements From iPhone', lead: tile('down', COL.dark), attrs: to('stshort') }),
        row({ t: 'Shortcuts and Links', lead: tile('bolt', COL.dark), attrs: to('keys') }),
        row({ t: 'Export', lead: tile('doc', COL.blue), attrs: to('export') }),
      ])}
      ${list([`<label class="row">${tile('shield', COL.gray)}<span class="row-in"><span class="row-t">Hide amounts<small>For the bus or the office</small></span><input type="checkbox" class="switch" data-change="hide" ${S.hide ? 'checked' : ''}></span></label>`])}
      ${list([row({ t: isLive() ? 'Counting since' : 'Counting starts', v: longDay(startDate()) }), row({ t: 'What’s New', v: `${APP_VERSION}${DEMO ? ' demo' : ''}`, attrs: to('news') })])}
      ${wide(DEMO ? 'Leave Demo' : 'Sign Out', act('logout'), 'is-danger')}
      ${note('Your data from the bank, the bot and this app lives in one database that only you can see.')}`;
  },
});
onAction('logout', async () => { if (DEMO || await ask('Sign out of Glow?', 'Sign Out')) signOutUser(); });
onChange('ownName', (v) => { S.ownName = v.trim(); setDoc(userDoc('meta', 'settings'), { ownName: S.ownName }, { merge: true }).then(() => toast('Saved')).catch(handleDbError); });

// ---------- Wyjazdy ----------
registerPage('trips', {
  title: 'Trips',
  right: () => pill('Add', act('newTrip')),
  render() {
    const t = todayISO(), l = S.trips.filter((x) => !x.cancelled), one = (x) => row({ t: esc(x.name || 'Wyjazd'), sub: `${fmtDay(x.from)} – ${x.to ? fmtDay(x.to) : 'open'}`, v: (() => { const s = (S.all || []).filter((q) => q.tripId === x.id).reduce((a, q) => a + q.amount, 0); return s ? `${fmt(s / 100, 2)} zł` : ''; })(), lead: tile('plane', '#32ADE6'), attrs: act('editTrip', { id: x.id }), chev: true });
    const now = l.filter((x) => (x.to || '9999') >= t), past = l.filter((x) => (x.to || '9999') < t);
    return l.length ? `${now.length ? list(now.map(one)) : ''}${past.length ? sec('Past') + list(past.map(one)) : ''}${note('Payments from these days go to Wyjazd and don’t touch your everyday limits.')}` : empty('plane', 'No Trips', 'Add one, or write to the bot: jadę do Krakowa 20–22.12');
  },
});
let trip = null;
function openTrip(t) {
  trip = t || null;
  $('#trip-name').value = t?.name || ''; $('#trip-from').value = t?.from || todayISO(); $('#trip-to').value = t?.to || '';
  $('#trip-delete').classList.toggle('hidden', !t);
  showSheet($('#trip-sheet'));
}
onAction('newTrip', () => openTrip(null));
onAction('editTrip', ({ id }) => openTrip(S.trips.find((t) => t.id === id)));
$('#trip-cancel').addEventListener('click', hideSheets);
$('#trip-save').addEventListener('click', async () => {
  const data = { name: $('#trip-name').value.trim() || 'Wyjazd', from: $('#trip-from').value || todayISO(), to: $('#trip-to').value || null };
  if (data.to && data.to < data.from) { toast('The end date is before the start'); return; }
  hideSheets();
  try {
    if (trip) await updateDoc(userDoc('trips', trip.id), data);
    else await addDoc(userCol('trips'), { ...data, createdAt: serverTimestamp(), source: 'web' });
    toast('Saved');
  } catch (e) { handleDbError(e); }
});
$('#trip-delete').addEventListener('click', async () => {
  const t = trip; if (!t || !await ask(`Delete “${t.name}”?`, 'Delete Trip', 'Payments go back to their old categories.')) return;
  hideSheets();
  try {
    const snap = await getDocs(query(userCol('transactions'), where('tripId', '==', t.id))), b = writeBatch(db);
    snap.docs.forEach((d) => { const x = d.data(); if (x.origCategoryId) b.update(d.ref, { categoryId: x.origCategoryId, origCategoryId: null, tripId: null }); });
    b.update(userDoc('trips', t.id), { cancelled: true });
    await b.commit();
    toast(`Deleted, ${n1(snap.size, 'payment')} moved back`);
  } catch (e) { handleDbError(e); }
});

// ---------- Kontekst dla bota ----------
registerPage('context', {
  title: 'Notes for the Bot',
  right: () => pill('Add', act('newCtx')),
  render: () => (S.context.length ? list(S.context.slice(0, 40).map((c) => row({ t: esc(c.text), sub: `${fmtDay(c.date)}${c.to ? ` – ${fmtDay(c.to)}` : ''}`, attrs: act('delCtx', { id: c.id }), cls: 'long' }))) + note('The bot keeps these in mind when it rates payments and gives advice. Tap one to delete it.') : empty('book', 'No Notes', 'Exams, a new project, being ill: the bot will keep it in mind.')),
});
onAction('newCtx', () => { $('#ctx-text').value = ''; $('#ctx-from').value = todayISO(); $('#ctx-to').value = ''; showSheet($('#ctx-sheet')); setTimeout(() => $('#ctx-text').focus(), 60); });
onAction('delCtx', async ({ id }) => { const c = S.context.find((x) => x.id === id); if (!c || !await ask('Delete this note?', 'Delete Note', c.text)) return; try { await deleteDoc(userDoc('glowup_context', id)); } catch (e) { handleDbError(e); } });
$('#ctx-cancel').addEventListener('click', hideSheets);
$('#ctx-save').addEventListener('click', async () => {
  const text = $('#ctx-text').value.trim();
  if (!text) { toast('Write something first'); return; }
  hideSheets();
  try { await addDoc(userCol('glowup_context'), { text, date: $('#ctx-from').value || todayISO(), ...($('#ctx-to').value ? { to: $('#ctx-to').value } : {}), tags: [], source: 'web', createdAt: serverTimestamp() }); toast('Saved'); } catch (e) { handleDbError(e); }
});

// ---------- Widżet i Apple Pay ----------
const steps = (l) => card(`<ol class="howto">${l.map((x) => `<li>${x}</li>`).join('')}</ol>`);
registerPage('widget', {
  title: 'iPhone Widget',
  render: () => `${steps(['Install <b>Scriptable</b> from the App Store. It’s free.', 'Copy the code below, add a new script in Scriptable, paste it and name it <b>Glow</b>.', 'Run it once and paste your token. Get it on the server: <code>grep IPHONE_TOKEN /opt/glow/secrets/.env</code>', 'On the Home Screen: Edit, Add Widget, Scriptable (medium), Edit Widget, Script: <b>Glow</b>, When Interacting: <b>Run Script</b>.'])}<button class="wide-btn is-fill"${act('copyWidget')}>Copy Widget Code</button>`,
});
onAction('copyWidget', async () => { try { await navigator.clipboard.writeText(await (await fetch('widget-scriptable.js', { cache: 'no-store' })).text()); toast('Copied, paste it in Scriptable'); } catch { window.open('widget-scriptable.js', '_blank'); } });
registerPage('stshort', {
  title: 'Send From iPhone',
  render: () => `${card('<div class="pad"><p class="para"><b>The easy way:</b> open the statement, tap Share, choose Discord and send it to your bot. It imports the file and tells you what was added. Nothing to set up.</p></div>')}
    ${sec('Without Discord')}${card(`<ol class="howto"><li>Open <b>Shortcuts</b> and make a new one. Name it <b>Wyciąg do Glow</b>.</li><li>In its details turn on <b>Show in Share Sheet</b> and accept only <b>Files</b>.</li><li>Add <b>Get Contents of URL</b>. The address is the one from your Apple Pay shortcut, with <code>/api/wyciag</code> at the end instead of <code>/api/pay</code>.</li><li>Tap <b>Show More</b>: Method <b>POST</b>, the same <b>Authorization</b> header, Request Body <b>File</b>, and as the file choose <b>Shortcut Input</b>.</li><li>Add <b>Show Result</b>.</li></ol>`)}
    ${note('Then in Revolut or in a file from your bank: Share, Wyciąg do Glow. You see what was added. The same file sent twice adds nothing.')}
    ${note('No Apple Pay shortcut with an address like that? Then use Discord, it does the same.')}`,
});
registerPage('applepay', {
  title: 'Apple Pay Shortcut',
  render: () => `${card(`<div class="pad"><p class="para">The bot already saves Apple Pay payments through your automation in Shortcuts and rates them.</p><p class="para">To add them by hand instead, use the <b>Open URL</b> action with this address:</p><code class="block">${esc(location.origin + location.pathname)}?amount=<b>[Amount]</b>&amp;merchant=<b>[Merchant]</b></code></div>`)}`,
});
