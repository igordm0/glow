// ===== Glow – Pieniądze: logika (konta, limity, plan, import) i okna edycji =====
// Ekrany są w money-ui.js.
import { S, $, pad, isoDate, todayISO, addDays as addDaysCore, daysInMonth, esc, moneyNum, money, parseAmount, n1, catById, userCol, userDoc, toast, handleDbError, showSheet, hideSheets, render, go, back, openPage, topPage, ask, hook, setMonth, loadAll, freshAll, COLORS, haptic, rootId, rootCat, subsOf, catLabel, isFixedCat, isTripCat, tripOn, tripCategoryFor, cost, workShifts } from './core.js';
import { db, addDoc, setDoc, updateDoc, deleteDoc, getDocs, query, where, serverTimestamp, writeBatch } from './fs.js';
import { parseBankFile, guessCategory, merchantKey } from './importer.js';
import { TRIP, guessPath as guessPathTree } from './cattree.js';
import { makeBudget, netTx } from './budget.js';
import { cashPlan, fixedMonth, ymAdd } from './cash.js';
import { catTile, catIcon, catColor, svg } from './ui.js';

export { merchantKey };
/** Po usunięciu czegoś zejdź z jego ekranu. */
const leave = (name, id) => { const t = topPage(); if (t?.name === name && t.params.id === id) back(); };

// Dane z Apple Pay / skrótu iOS: ?amount=12,99&merchant=Żabka
const params = new URLSearchParams(location.search);
let pendingPrefill = null;
if (params.has('amount') || params.has('add')) {
  pendingPrefill = { amount: params.get('amount') || '', merchant: (params.get('merchant') || '').trim(), type: params.get('type') === 'income' ? 'income' : 'expense' };
  history.replaceState(null, '', location.pathname + (params.has('demo') ? '?demo' : ''));
}
hook('monthChange', () => {
  if (pendingPrefill && S.ready.cats && S.ready.rules && S.cats.length) { const p = pendingPrefill; pendingPrefill = null; go('money'); openTxSheet({ prefill: p }); }
});

const addDays = addDaysCore;
const findTx = (id) => S.tx.find((t) => t.id === id) || S.txCur.find((t) => t.id === id) || (S.all || []).find((t) => t.id === id);
// "ZABKA Z9925 K.2" -> "Zabka Z9925 K.2"; nazwy pisane wielkimi literami robią się czytelne
function prettyName(s) {
  if (!s || s !== s.toUpperCase() || s.length < 4) return s;
  return s.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}
async function resolveReview(id, same) {
  const pool = [...S.txCur, ...S.tx, ...(S.all || [])];
  const q = pool.find((x) => x.id === id); if (!q) return;
  const b = pool.find((x) => x.id === q.reviewWith);
  try {
    if (same && b) {
      const bank = b.importId ? b : q, other = b.importId ? q : b;
      const kids = other.splitTotal ? (S.all || []).filter((x) => x.splitOf === other.id) : []; // części podzielonego wpisu przechodzą do wpisu z banku
      if (kids.length) { await Promise.all(kids.map((k) => updateDoc(userDoc('transactions', k.id), { splitOf: bank.id, account: bank.account || null, bank: bank.bank || null }))); await updateDoc(userDoc('transactions', bank.id), { amount: Math.max(0, bank.amount - kids.reduce((s, k) => s + k.amount, 0)), splitTotal: bank.amount }); }
      await updateDoc(userDoc('transactions', bank.id), { categoryId: other.categoryId || bank.categoryId, ...(other.necessity ? { necessity: other.necessity, necessityNote: other.necessityNote || '' } : {}), note: bank.note || other.note || '', needsReview: false, reviewWith: null, mergedFrom: other.id, status: 'confirmed' });
      await deleteDoc(userDoc('transactions', other.id));
      toast('Merged with the bank entry');
    } else {
      await updateDoc(userDoc('transactions', q.id), { needsReview: false, reviewWith: null, reviewDone: true });
      if (b) await updateDoc(userDoc('transactions', b.id), { needsReview: false, reviewWith: null });
      toast('Kept as two payments');
    }
    S.allLoadedAt = 0; freshAll();
  } catch (e) { handleDbError(e); }
}
// --- Transakcja ---
const TX = { editing: null, type: 'expense', cat: null, merchant: '' };

const LAST_CAT = 'glow.lastCat.';
function renderTxCats() {
  const usage = new Map();
  [...S.tx, ...S.txCur].forEach((t) => { const r = rootId(t.categoryId); usage.set(r, (usage.get(r) || 0) + 1); });
  const curRoot = TX.cat ? rootId(TX.cat) : null;
  const list = S.cats.filter((c) => c.type === TX.type && !c.parentId && (!c.hidden || c.id === curRoot) && (!c.fixed || c.id === curRoot || TX.editing))
    .sort((a, b) => (usage.get(b.id) || 0) - (usage.get(a.id) || 0) || (a.order ?? 0) - (b.order ?? 0));
  $('#tx-cats').innerHTML = list.map((c) =>
    `<button class="cat-btn ${c.id === curRoot ? 'active' : ''}" data-id="${c.id}">${catTile(c.id, 'lg')}<span>${esc(c.name)}</span></button>`).join('');
  $('#tx-cats').querySelectorAll('.cat-btn').forEach((b) => b.addEventListener('click', () => {
    haptic();
    TX.cat = b.dataset.id;
    renderTxCats();
  }));
  const subs = curRoot ? subsOf(curRoot) : [];
  $('#tx-subs').innerHTML = subs.length ? `<button class="sub-chip ${TX.cat === curRoot ? 'active' : ''}" data-sid="${curRoot}">General</button>` + subs.map((s) =>
    `<button class="sub-chip ${s.id === TX.cat ? 'active' : ''}" data-sid="${s.id}">${esc(s.name)}</button>`).join('') : '';
  $('#tx-subs').classList.toggle('hidden', !subs.length);
  $('#tx-subs').querySelectorAll('[data-sid]').forEach((b) => b.addEventListener('click', () => { haptic(); TX.cat = b.dataset.sid; renderTxCats(); }));
  const date = $('#tx-date').value || todayISO();
  const trip = TX.type === 'expense' && tripOn(date);
  const tripTo = trip && TX.cat && !isTripCat(TX.cat) ? tripCategoryFor(TX.cat) : null;
  $('#tx-trip').textContent = trip ? `${trip.name || 'Wyjazd'}: ${tripTo ? `will be saved as ${catLabel(tripTo)}` : 'payments from these days go to Wyjazd'}` : '';
  $('#tx-trip').classList.toggle('hidden', !trip);
}
function setTxType(type) {
  TX.type = type;
  document.querySelectorAll('#tx-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  if (TX.cat && catById(TX.cat).type !== type) TX.cat = null;
  renderTxCats();
}
document.querySelectorAll('#tx-type button').forEach((b) => b.addEventListener('click', () => setTxType(b.dataset.type)));

function openTxSheet({ tx = null, prefill = null }) {
  TX.editing = tx;
  TX.merchant = tx?.merchant || prefill?.merchant || '';
  TX.cat = tx?.categoryId || prefill?.cat || null;
  if (!tx && TX.merchant) TX.cat = S.rules[merchantKey(TX.merchant)]?.categoryId || null;
  // nowy wpis: ostatnio użyta kategoria w tej sesji (wygodne przy kilku wydatkach pod rząd)
  if (!tx && !TX.cat) { try { const last = sessionStorage.getItem(LAST_CAT + (prefill?.type || 'expense')); if (last && S.cats.some((c) => c.id === last && !c.hidden)) TX.cat = last; } catch { /* brak */ } }
  $('#tx-amount').value = tx ? (tx.amount / 100).toFixed(2).replace('.', ',')
    : prefill?.amount ? (parseAmount(prefill.amount) / 100).toFixed(2).replace('.', ',') : '';
  $('#tx-date').value = tx?.date || todayISO();
  $('#tx-note').value = tx?.note || prefill?.note || '';
  const hint = $('#tx-merchant-hint');
  hint.textContent = TX.merchant ? prettyName(TX.merchant) + (prefill?.merchant ? ' · Apple Pay' : '') : '';
  hint.classList.toggle('hidden', !TX.merchant);
  $('#tx-delete').classList.toggle('hidden', !tx);
  const fixedR = tx && S.recurring.find((r) => recMatches(r, tx));
  const nf = $('#tx-notfixed');
  nf.classList.toggle('hidden', !fixedR && !tx?.notFixed);
  nf.textContent = tx?.notFixed ? 'Match With Subscriptions Again' : fixedR ? `Not “${fixedR.name}”` : '';
  setTxType(tx?.type === 'transfer' ? 'expense' : tx?.type || prefill?.type || 'expense');
  if (tx?.type === 'transfer') { hint.textContent = 'This was your own transfer or cash. Pick a category to count it as an expense or income.'; hint.classList.remove('hidden'); }
  sizeAmount();
  showSheet($('#tx-sheet'));
  if (!tx && !prefill?.amount) setTimeout(() => $('#tx-amount').focus(), 50);
}

$('#tx-cancel').addEventListener('click', hideSheets);
$('#tx-save').addEventListener('click', saveTx);
$('#tx-save2').addEventListener('click', saveTx);
$('#tx-date').addEventListener('change', () => renderTxCats());
$('#tx-amount').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveTx(); });
const sizeAmount = () => { const el = $('#tx-amount'); el.style.width = `${Math.max(4, (el.value || el.placeholder).length + 0.5)}ch`; };
$('#tx-amount').addEventListener('input', sizeAmount);

async function saveTx() {
  const amount = parseAmount($('#tx-amount').value);
  if (!amount) { toast('Enter an amount'); $('#tx-amount').focus(); return; }
  if (!TX.cat) { toast('Choose a category'); return; }
  const date = $('#tx-date').value || todayISO();
  try { sessionStorage.setItem(LAST_CAT + TX.type, TX.cat); } catch { /* brak */ }
  // tryb wyjazdu: wydatek z dni wyjazdu idzie do kategorii „Wyjazd”
  let categoryId = TX.cat, tripExtra = {};
  const trip = TX.type === 'expense' && tripOn(date);
  if (trip && !isTripCat(TX.cat)) { const to = tripCategoryFor(TX.cat); if (to) { tripExtra = { origCategoryId: TX.cat, tripId: trip.id }; categoryId = to; } }
  const data = {
    type: TX.type,
    amount,
    categoryId,
    ...tripExtra,
    date,
    note: $('#tx-note').value.trim(),
    merchant: TX.merchant || '',
    updatedAt: serverTimestamp(),
  };
  if (TX.editing?.type === 'transfer') data.kind = null;
  hideSheets();
  try {
    if (TX.editing) {
      await updateDoc(userDoc('transactions', TX.editing.id), data);
      toast('Saved');
    } else {
      // zapis bez czekania na serwer (działa też offline)
      addDoc(userCol('transactions'), { ...data, source: TX.merchant ? 'applepay' : 'manual', status: 'quick', createdAt: serverTimestamp() }).catch(handleDbError);
      toast(`Added ${TX.type === 'income' ? '+' : '−'}${money(amount)}`);
    }
    if (TX.merchant) {
      const key = merchantKey(TX.merchant);
      if (key && !tripExtra.tripId) setDoc(userDoc('rules', key), { merchant: TX.merchant, categoryId: TX.cat }).catch(() => {});
    }
    // przeskocz do miesiąca transakcji, jeśli jest inny niż oglądany
    const [ty, tm] = date.split('-').map(Number);
    setMonth(ty, tm - 1);
  } catch (e) { handleDbError(e); }
}

$('#tx-notfixed').addEventListener('click', async () => {
  const t = TX.editing; if (!t) return;
  const notFixed = !t.notFixed;
  hideSheets();
  try { await updateDoc(userDoc('transactions', t.id), { notFixed, fixedOf: null }); t.notFixed = notFixed; S.allLoadedAt = 0; freshAll(); toast(notFixed ? 'Counted as an everyday expense' : 'Matched again'); render(); } catch (e) { handleDbError(e); }
});
/** Usuwa dokument i przez kilka sekund pozwala to cofnąć. */
export async function removeDoc(path, data, label = 'Deleted') {
  const { id, ...rest } = data, ref = userDoc(path, id);
  try { await deleteDoc(ref); toast(label, 6000, () => setDoc(ref, rest).then(() => toast('It’s back')).catch(handleDbError)); } catch (e) { handleDbError(e); }
}
async function deleteTx(id) { const t = findTx(id); if (t) await removeDoc('transactions', t); }
$('#tx-delete').addEventListener('click', async () => {
  if (!TX.editing) return;
  if (!await ask('Delete this payment?', 'Delete Payment')) return;
  hideSheets(); leave('payment', TX.editing.id);
  removeDoc('transactions', TX.editing);
});

// --- Kategoria ---
const CAT = { editing: null, type: 'expense', color: COLORS[5] };

function renderColors() {
  $('#cat-colors').innerHTML = COLORS.map((c) => `<button class="color-dot ${c === CAT.color ? 'active' : ''}" style="background:${c}" data-c="${c}"></button>`).join('');
  $('#cat-colors').querySelectorAll('.color-dot').forEach((b) => b.addEventListener('click', () => { CAT.color = b.dataset.c; renderColors(); renderIcons(); }));
}
const PICK = ['cart', 'food', 'star', 'game', 'shirt', 'laptop', 'box', 'people', 'gift', 'cross', 'gym', 'tooth', 'pill', 'scissors', 'car', 'fuel', 'train', 'wrench', 'house', 'phone', 'drop', 'cap', 'book', 'loop', 'play', 'music', 'spark', 'cloud', 'plane', 'bed', 'ticket', 'bag', 'work', 'bank', 'cash', 'tag'];
function renderIcons() {
  $('#cat-icons').innerHTML = PICK.map((k) => `<button class="ic-pick ${k === CAT.icon ? 'active' : ''}" data-k="${k}" aria-label="${k}" style="--c:${CAT.color}">${svg(k, 22, 2)}</button>`).join('');
  $('#cat-icons').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { CAT.icon = b.dataset.k; CAT.picked = true; renderIcons(); }));
}
function setCatType(type) {
  CAT.type = type;
  document.querySelectorAll('#cat-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  if ($('#cat-limit-row')) syncCatLimit();
}
document.querySelectorAll('#cat-type button').forEach((b) => b.addEventListener('click', () => setCatType(b.dataset.type)));

function openCatSheet(cat, type = 'expense') {
  CAT.editing = cat;
  CAT.color = cat ? COLORS.find((c) => c === catColor(cat.id).toLowerCase()) || cat.color : COLORS[Math.floor(Math.random() * COLORS.length)];
  $('#cat-sheet-title').textContent = cat ? 'Edit Category' : 'New Category';
  $('#cat-emoji').value = cat?.emoji || '';
  $('#cat-name').value = cat?.name || '';
  setCatType(cat?.type || type);
  CAT.icon = cat ? catIcon(cat.id) : 'tag'; CAT.picked = false;
  renderColors(); renderIcons();
  const roots = S.cats.filter((c) => !c.parentId && c.id !== cat?.id && !c.hidden);
  $('#cat-parent').innerHTML = `<option value="">None (main category)</option>` + roots.filter((c) => c.type === (cat?.type || type)).map((c) => `<option value="${c.id}" ${cat?.parentId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  $('#cat-parent').disabled = !!(cat && subsOf(cat.id).length);
  const del = $('#cat-delete');
  del.classList.toggle('hidden', !cat);
  del.textContent = cat?.hidden ? 'Show Category' : 'Hide Category';
  $('#cat-remove').classList.toggle('hidden', !cat || cat.name === 'Inne');
  const lim = cat ? S.plan.targets?.[cat.id] : null;
  $('#cat-limit').value = lim != null && !(S.plan.off || []).includes(cat?.id) ? moneyNum(lim).replace(/\s/g, '') : '';
  syncCatLimit();
  showSheet($('#cat-sheet'));
}
const syncCatLimit = () => $('#cat-limit-row').classList.toggle('hidden', CAT.type !== 'expense' || !!$('#cat-parent').value || !!CAT.editing?.fixed);
$('#cat-parent').addEventListener('change', syncCatLimit);
$('#cat-cancel').addEventListener('click', hideSheets);
$('#cat-save').addEventListener('click', async () => {
  const name = $('#cat-name').value.trim();
  if (!name) { toast('Enter a name'); return; }
  const parentId = $('#cat-parent').value || null;
  const data = { name, emoji: $('#cat-emoji').value.trim() || '🏷️', color: CAT.color, type: CAT.type, parentId, ...(CAT.picked ? { icon: CAT.icon } : {}) };
  hideSheets();
  try {
    let id = CAT.editing?.id;
    if (CAT.editing) await updateDoc(userDoc('categories', id), data);
    else id = (await addDoc(userCol('categories'), { ...data, order: S.cats.length, hidden: false })).id;
    // limit z formularza (tylko kategoria główna wydatków); puste pole = bez limitu
    if (CAT.type === 'expense' && !parentId && !CAT.editing?.fixed) {
      const raw = $('#cat-limit').value.trim();
      const g = raw ? parseAmount(raw) : null;
      S.plan.targets = { ...(S.plan.targets || {}), [id]: g };
      S.plan.off = (S.plan.off || []).filter((x) => x !== id);
      if (g == null && CAT.editing) S.plan.off.push(id);
      await savePlan();
    }
    toast('Saved');
  } catch (e) { handleDbError(e); }
});
$('#cat-delete').addEventListener('click', async () => {
  if (!CAT.editing) return;
  const hidden = !CAT.editing.hidden;
  hideSheets();
  try {
    await updateDoc(userDoc('categories', CAT.editing.id), { hidden });
    toast(hidden ? 'Hidden, the data stays' : 'Category is back');
  } catch (e) { handleDbError(e); }
});

// Usuń kategorię na zawsze: operacje przechodzą do kategorii nadrzędnej (podkategoria) albo do „Inne”,
// podkategorie razem z nią, znikają też reguły sklepów i limit.
$('#cat-remove').addEventListener('click', async () => {
  const cat = CAT.editing; if (!cat) return;
  const ids = [cat.id, ...subsOf(cat.id).map((c) => c.id)];
  const target = cat.parentId || S.cats.find((c) => !c.parentId && c.name === 'Inne' && c.type === cat.type)?.id || null;
  const targetName = target ? catById(target).name : 'no category';
  let txs;
  try { txs = (await getDocs(query(userCol('transactions'), where('categoryId', 'in', ids.slice(0, 30))))).docs; } catch (e) { handleDbError(e); return; }
  const subN = ids.length - 1;
  if (!await ask(`Delete “${cat.name}”?`, 'Delete Category', `${n1(txs.length, 'payment')} will move to ${targetName}${subN ? `, ${n1(subN, 'subcategory', 'subcategories')} will be deleted too` : ''}. This can’t be undone.`)) return;
  hideSheets(); leave('category', cat.id);
  try {
    const ops = [];
    txs.forEach((d) => ops.push(['update', d.ref, { categoryId: target, updatedAt: serverTimestamp() }]));
    Object.entries(S.rules || {}).forEach(([k, r]) => { if (ids.includes(r.categoryId)) ops.push(['delete', userDoc('rules', k)]); });
    ids.forEach((id) => ops.push(['delete', userDoc('categories', id)]));
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db);
      ops.slice(i, i + 400).forEach(([op, ref, data]) => (op === 'update' ? b.update(ref, data) : b.delete(ref)));
      await b.commit();
    }
    if (S.plan.targets && ids.some((id) => id in S.plan.targets)) {
      const targets = { ...S.plan.targets }; ids.forEach((id) => { targets[id] = null; }); // null = brak limitu (merge w Firestore nie usuwa kluczy)
      S.plan.targets = targets; if (S.plan.next?.targets) S.plan.next = { ...S.plan.next, targets: { ...S.plan.next.targets, ...Object.fromEntries(ids.map((id) => [id, null])) } }; await savePlan();
    }
    S.allLoadedAt = 0; freshAll();
    toast(`Deleted. ${n1(txs.length, 'payment')} moved to ${targetName}`);
  } catch (e) { handleDbError(e); }
});

// ---------- Majątek ----------
const assetSort = (a, b) => (a.kind === b.kind ? (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name) : a.kind === 'account' ? -1 : 1);
const pctFmt = (x) => (Math.round(x * 1000) / 10).toFixed(1).replace('.', ',');
// ---------- Salda na bieżąco ----------
// Saldo z ostatniego wyciągu + wszystko, co wydarzyło się po nim. Operacje bez konta (szybkie wpisy z Apple Pay,
// Discorda, ręczne) trafiają na konto „główne”, a stałe opłaty na konto wskazane przy opłacie (domyślnie „subskrypcje”).
const ROLE_LABEL = { main: 'Everyday', subs: 'Subscriptions', save: 'Savings' };
export function liveAccounts(withDue = true) {
  const accs = S.assets.filter((a) => a.kind === 'account' && a.value != null);
  const main = accs.find((a) => a.role === 'main') || null;
  const subs = accs.find((a) => a.role === 'subs') || main;
  const byName = new Map(accs.map((a) => [a.name, a]));
  const per = new Map(accs.map((a) => [a.id, { a, start: a.value, asOf: (a.asOf || todayISO()).slice(0, 10), delta: 0, n: 0, due: 0, txs: [], dueList: [] }]));
  for (const t of S.all || S.txCur || []) {
    let acc = t.account ? byName.get(t.account) : null;
    if (t.account && !acc) continue; // konto, którego nie śledzisz (np. walutowe)
    if (!acc) {
      if (t.type === 'transfer') continue;
      const rec = t.type === 'expense' ? recOf(t) : null;
      acc = (rec?.accountId && per.get(rec.accountId)?.a) || (t.type === 'expense' && (rec || isFixedCat(t.categoryId)) ? subs : main);
    }
    if (!acc) continue;
    const p = per.get(acc.id);
    if (t.date <= p.asOf) continue; // to już jest w saldzie z wyciągu
    const sign = t.type === 'income' ? 1 : t.type === 'expense' ? -1 : t.amountSign === '+' ? 1 : -1;
    p.delta += sign * (t.amount || 0); p.n++; p.txs.push(t);
  }
  // stałe opłaty, które jeszcze zejdą w tym miesiącu: „prawie wydane”
  if (withDue) {
    fixedNow().items.filter((x) => !x.paid).forEach((x) => {
      const acc = (x.r?.accountId && per.get(x.r.accountId)?.a) || (x.r ? subs : main);
      if (acc) { const p = per.get(acc.id); p.due += x.amount; p.dueList.push(x); }
    });
  }
  const list = [...per.values()].map((p) => ({ ...p, now: p.start + p.delta, after: p.start + p.delta - p.due }));
  return { list, total: list.reduce((s, p) => s + p.now, 0), due: list.reduce((s, p) => s + p.due, 0), main, subs };
}

// ---------- Inwestycje dzień po dniu (serwer zapisuje wycenę raz dziennie w assets/{id}/history) ----------
const INV = {}; // feed → { open, key, state, days, items }
const TOP_SKINS = 10;
/** 10 najdroższych sztuk z danego dnia; reszta ekwipunku się nie liczy (tak samo liczy serwer). */
export function topOfDay(items) {
  const out = []; let left = TOP_SKINS;
  for (const i of [...(items || [])].filter((x) => x.v > 0 && x.n > 0).sort((a, b) => b.v / b.n - a.v / a.n)) {
    if (left <= 0) break;
    const n = Math.min(i.n, left); left -= n;
    out.push({ ...i, n, v: Math.round((i.v / i.n) * n) });
  }
  return out;
}
/** Wartość całości na każdy dzień. Skiny: tylko dni z zapisanymi pozycjami, żeby stare sumy całego ekwipunku nie udawały spadku. */
export function investDays(feed, docs, since = null) {
  // XTB: ręczne wpisy sprzed codziennej wyceny (bez listy pozycji) nie wchodzą na wykres, w bazie zostają
  return docs.filter((d) => d.items?.length || !since || d.date >= since).map((d) => (feed === 'steam' ? { date: d.date, v: topOfDay(d.items).reduce((s, i) => s + i.v, 0), items: topOfDay(d.items) } : { date: d.date, v: d.value, items: d.items || [] }))
    .filter((d) => d.v > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
}
/** Punkty każdej pozycji: cena jednej sztuki, tylko dni z tym samym źródłem ceny co ostatni (inne źródło ma inny przelicznik). */
export function itemSeries(days) {
  const by = new Map(), lastDay = [...days].reverse().find((d) => d.items.length)?.date;
  for (const d of days) for (const i of d.items) {
    if (i.v == null || !(i.n > 0)) continue;
    if (!by.has(i.k)) by.set(i.k, []);
    by.get(i.k).push({ date: d.date, unit: i.v / i.n, value: i.v, n: i.n, src: i.src });
  }
  return [...by].map(([name, all]) => { const last = all[all.length - 1]; return { name, last, pts: all.filter((p) => p.src === last.src) }; })
    .filter((x) => x.last.date === lastDay).sort((a, b) => b.last.value - a.last.value);
}
async function loadInv(a) {
  const st = INV[a.feed], key = `${a.id}|${a.feedAt || a.asOf}|${S.networth[0]?.date || ''}`;
  if (st.key === key) return;
  st.key = key; if (!st.days) st.state = 'loading';
  try {
    const s = await getDocs(query(userCol('assets', a.id, 'history'), where('date', '>=', addDays(todayISO(), -400))));
    st.days = investDays(a.feed, s.docs.map((d) => d.data()), S.networth[0]?.date); st.items = itemSeries(st.days); st.state = 'ok';
  } catch { st.state = 'error'; }
  render();
}
const ICON_URL = (ic) => `https://community.cloudflare.steamstatic.com/economy/image/${encodeURIComponent(ic)}/128fx128f`;
// Przypomnienie o wyciągu: od 1. dnia miesiąca, dopóki saldo PKO jest sprzed końca poprzedniego miesiąca
export function statementDue() {
  const pko = S.assets.filter((a) => a.kind === 'account' && a.auto && a.bank === 'PKO BP');
  const n = new Date(), prevEnd = isoDate(new Date(n.getFullYear(), n.getMonth(), 0));
  const never = !S.assets.some((a) => a.auto), stale = pko.some((a) => (a.asOf || '') < prevEnd);
  return never || stale ? { never, month: new Date(n.getFullYear(), n.getMonth() - 1, 1).getMonth() } : null;
}

const ASSET = { editing: null, kind: 'investment' };
function setAssetKind(k) {
  ASSET.kind = k;
  document.querySelectorAll('#asset-kind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === k));
  $('#asset-role-row').classList.toggle('hidden', k !== 'account');
}
document.querySelectorAll('#asset-kind button').forEach((b) => b.addEventListener('click', () => setAssetKind(b.dataset.kind)));
function openAssetSheet(a, kind = 'investment') {
  ASSET.editing = a || null;
  $('#asset-title').textContent = a ? 'Edit' : 'New Account or Investment';
  $('#asset-emoji').value = a?.emoji || '';
  $('#asset-name').value = a?.name || '';
  $('#asset-value').value = a?.coin ? String(a.units).replace('.', ',') : a?.value != null ? (a.value / 100).toFixed(2).replace('.', ',') : '';
  $('#asset-value-label').textContent = a?.coin ? `Amount (${a.symbol || 'units'})` : 'Value (zł)';
  $('#asset-hint').textContent = a?.auto ? 'Updates by itself with every bank statement. You can also correct it here.' : 'Enter the current value in złoty.';
  $('#asset-delete').classList.toggle('hidden', !a);
  $('#asset-role').value = a?.role || '';
  setAssetKind(a?.kind || kind);
  showSheet($('#asset-sheet'));
  if (!a) setTimeout(() => $('#asset-name').focus(), 50);
}
$('#asset-cancel').addEventListener('click', hideSheets);
$('#asset-save').addEventListener('click', async () => {
  const name = $('#asset-name').value.trim();
  if (!name) { toast('Enter a name'); return; }
  const raw = $('#asset-value').value.trim();
  const data = { name, emoji: $('#asset-emoji').value.trim() || '💰', kind: ASSET.kind, asOf: todayISO() };
  if (ASSET.kind === 'account') data.role = $('#asset-role').value || null;
  // saldo przepisane ręcznie = nowy punkt startowy; jeśli zmieniasz tylko rolę/nazwę, zostaw datę salda
  if (ASSET.editing && ASSET.editing.value != null && parseAmount($('#asset-value').value.trim()) === ASSET.editing.value) data.asOf = ASSET.editing.asOf || todayISO();
  if (ASSET.editing?.coin) data.units = parseFloat(raw.replace(',', '.')) || 0;
  else data.value = raw ? parseAmount(raw) : null;
  hideSheets();
  try {
    const inv = ASSET.kind !== 'account' && data.value != null;
    const prev = ASSET.editing?.value;
    if (inv && (ASSET.editing?.baseValue == null)) { data.baseValue = data.value; data.baseDate = todayISO(); }
    if (data.role === 'main' || data.role === 'subs') {
      for (const o of S.assets.filter((x) => x.role === data.role && x.id !== ASSET.editing?.id)) await updateDoc(userDoc('assets', o.id), { role: null });
    }
    let id = ASSET.editing?.id;
    if (ASSET.editing) await updateDoc(userDoc('assets', id), data);
    else id = (await addDoc(userCol('assets'), { ...data, order: S.assets.length, auto: false })).id;
    if (inv) {
      await setDoc(userDoc('assets', id, 'history', todayISO()), { date: todayISO(), value: data.value });
      const base = data.baseValue ?? ASSET.editing?.baseValue;
      const s = (g) => `${g < 0 ? '−' : '+'}${moneyNum(Math.abs(g))} zł`;
      const parts = [];
      if (prev != null && prev !== data.value) parts.push(`${s(data.value - prev)} since last time`);
      if (base != null && base !== data.value) parts.push(`${s(data.value - base)} (${data.value - base < 0 ? '−' : '+'}${pctFmt(Math.abs(data.value - base) / base)}%) in total`);
      toast(parts.length ? `${name}: ${parts.join(', ')}` : 'Saved', 5000);
    } else toast('Saved');
  } catch (e) { handleDbError(e); }
});
$('#asset-delete').addEventListener('click', async () => {
  if (!ASSET.editing || !await ask(`Delete “${ASSET.editing.name}”?`, 'Delete')) return;
  hideSheets(); leave('account', ASSET.editing.id); leave('asset', ASSET.editing.id);
  try { await deleteDoc(userDoc('assets', ASSET.editing.id)); toast('Deleted'); } catch (e) { handleDbError(e); }
});

// ---------- Plan: prognoza, podpowiedzi, perspektywa ----------
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthsLeft = (endsOn) => {
  if (!endsOn) return null;
  const n = new Date();
  const [ey, em] = endsOn.split('-').map(Number);
  return Math.max(0, (ey - n.getFullYear()) * 12 + (em - 1 - n.getMonth()));
};
const recMonthly = (r) => Math.round(r.amount / (r.every || 1));
const recActive = (r, m) => (r.every || 0) > 0 && (!r.startsOn || m >= r.startsOn) && (!r.endsOn || m <= r.endsOn);
const isIncome = (r) => r.type === 'income';
const limitOff = () => new Set(S.plan.off || []);
/** Subskrypcje pogrupowane wg podkategorii Subskrypcji (Filmy i seriale, Muzyka, AI i narzędzia…) – po nazwie, słownikiem. */
function subGroups(list) {
  const map = new Map();
  for (const r of list) {
    const path = guessPathTree(r.name, 'expense') || '';
    const g = path.startsWith('Subskrypcje/') ? path.slice(12) : path ? path.split('/')[0] : 'Inne';
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(r);
  }
  return [...map.entries()].sort((a, b) => b[1].reduce((s, r) => s + recMonthly(r), 0) - a[1].reduce((s, r) => s + recMonthly(r), 0));
}
const ESSENTIAL_CATS = ['Jedzenie', 'Transport', 'Zdrowie', 'Dom i rachunki', 'Studia i nauka'];
const ESSENTIAL_REC = (r) => r.debt || /^rachunki|ortodont/i.test(r.name);
const cashNow = () => liveAccounts(false).total;
const investNow = () => S.assets.filter((a) => a.kind !== 'account').reduce((t, a) => t + (assetValue(a) || 0), 0);
/** Podstawa celów „z gotówki”: gotówka, a po włączeniu przełącznika także inwestycje (XTB, skiny). */
const goalBase = () => cashNow() + (S.goalsInvest ? investNow() : 0);

// ---------- Budżet: wspólny silnik z serwerem (budget.js), wynik zapamiętany do zmiany danych ----------
const BM = { sig: [], map: new Map(), rev: 0 };
/** Po zmianie pojedynczego wydatku w pamięci (zanim przyjdzie z bazy). */
export const budgetDirty = () => { BM.rev++; };
function memo(key, fn) {
  const sig = [S.all, S.cats, S.recurring, S.plan, S.plan.targets, S.plan.off, S.plan.cancel, S.plan.skipUsual, S.plan.next, S.plan.subs, S.plan.roll, S.work, S.assets, S.payRate, S.hoursPlan, S.spendK, todayISO(), BM.rev];
  if (sig.some((x, i) => x !== BM.sig[i])) { BM.sig = sig; BM.map.clear(); }
  if (!BM.map.has(key)) BM.map.set(key, fn());
  return BM.map.get(key);
}
const kindsOf = (month) => memo('k' + month, () => makeBudget({ tx: S.all || [], cats: S.cats, recs: S.recurring, plan: {}, today: todayISO(), month, keyOf: merchantKey }));
/** Budżet miesiąca (domyślnie bieżącego): koperty limitów, grupy wydatków, kwota na dziś. */
export function budgetFor(month = todayISO().slice(0, 7)) {
  if (!S.all || !S.ready.cats) return null;
  return memo('b' + month, () => {
    const has = Object.values(S.plan.targets || {}).some((x) => x > 0), avg = has ? null : Object.fromEntries(variableAverages().rows.map((r) => [r.id, r.avg]));
    return makeBudget({ tx: S.all, cats: S.cats, recs: S.recurring, plan: S.plan, today: todayISO(), month, avg, keyOf: merchantKey });
  });
}
/** Grupa wydatku: daily | large | planned | trip */
export const kindOf = (t) => (t.type === 'expense' ? kindsOf(t.date.slice(0, 7)).kinds.get(t.id) || 'daily' : null);
const isFixedTx = (t) => kindOf(t) === 'planned';
/** W którym limicie liczy się wydatek: id kategorii albo null. „Inne” zbiera kategorie bez własnego limitu. */
export const envIdOf = (t) => (t.type === 'expense' ? budgetFor(t.date.slice(0, 7))?.envOf.get(t.id) || null : null);
/** Limit, z którego zejdzie zakup w tej kategorii. */
export const envFor = (rootIdOf, b = budgetFor()) => b?.env.find((e) => e.id === rootIdOf) || (catById(rootIdOf).name !== 'Dom i rachunki' && b?.env.find((e) => e.id === b.other)) || null;

/** Średnie z 6 pełnych miesięcy: tylko to, co liczy się w limitach (bez zaplanowanych, wyjazdów i zakupów ponad 1000 zł). */
function variableAverages() { return memo('avg', averagesNow); }
function averagesNow() {
  const n = new Date();
  const months = [];
  for (let i = 6; i >= 1; i--) months.push(ym(new Date(n.getFullYear(), n.getMonth() - i, 1)));
  const set = new Set(months), byCat = new Map();
  (S.all || []).forEach((t) => {
    if (t.type !== 'expense' || !set.has(t.date.slice(0, 7)) || cost(t) > 100000) return;
    const k = kindOf(t); if (k !== 'daily' && k !== 'large') return;
    const rid = rootId(t.categoryId); byCat.set(rid, (byCat.get(rid) || 0) + cost(t));
  });
  // gdy historia jest krótsza niż 6 miesięcy, dziel przez tyle miesięcy, ile jest danych
  const have = Math.max(1, months.filter((m) => (S.all || []).some((t) => t.type === 'expense' && t.date.startsWith(m))).length);
  const rows = [...byCat.entries()].map(([id, sum]) => {
    const cat = catById(id), avg = Math.round(sum / have), essential = ESSENTIAL_CATS.includes(cat.name);
    return { cat, id, avg, essential, suggested: Math.round((essential ? avg : avg / 2) / 1000) * 1000 };
  }).filter((r) => !r.cat.none && (r.avg >= 500 || S.plan.targets?.[r.id] > 0)).sort((a, b) => b.avg - a.avg);
  S.cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP && S.plan.targets?.[c.id] > 0 && !rows.some((r) => r.id === c.id))
    .forEach((cat) => rows.push({ cat, id: cat.id, avg: 0, essential: ESSENTIAL_CATS.includes(cat.name), suggested: S.plan.targets[cat.id] }));
  const inc = (S.all || []).filter((t) => t.type === 'income' && set.has(t.date.slice(0, 7)));
  return { months, rows, total: rows.reduce((s, r) => s + r.avg, 0), income: Math.round(inc.reduce((s, t) => s + cost(t), 0) / have) };
}

// ---------- Prognoza gotówki: wspólny silnik z serwerem (cash.js) ----------
/** Do kiedy wyciąg konta głównego pokazuje wpływy i przelewy. */
const seenTo = () => S.assets.find((a) => a.kind === 'account' && a.role === 'main')?.asOf?.slice(0, 10) || null;
/** Cała prognoza: { usual, limits, daily, hours, typical, home }. moves – próba przesunięcia wydatku, nic nie zapisuje. */
export function cashNowPlan(moves = null) {
  const base = memo('cash', () => cashPlan({
    today: todayISO(), cash: cashNow(), tx: netTx(S.all || [], S.cats), cats: S.cats, recs: S.recurring, shifts: workShifts(), offs: (S.work || []).flatMap((w) => w.off || []), payRate: S.payRate || 3150, hoursPlan: S.hoursPlan, months: 24,
    cancel: S.plan.cancel || [], budget: budgetFor(), nextBudget: budgetFor(ymAdd(todayISO().slice(0, 7), 1)), keyOf: merchantKey, fallbackPay: variableAverages().income, skipUsual: S.plan.skipUsual || [], k: S.spendK || 1, seen: seenTo(),
  }));
  return moves ? { ...base, ...base.withMoves(moves) } : base; // próba przesunięcia nie liczy średnich od nowa, więc kilkadziesiąt wariantów idzie od razu
}
/**
 * „Naprawdę wolne”: gotówka po stałych opłatach. Na początku miesiąca opłaty bywają większe od konta, bo wypłata przychodzi dopiero ok. 10.,
 * więc wtedy liczymy ją razem i mówimy o tym wprost.
 */
export function freeCash(v) {
  const pay = v < 0 ? (cashNowPlan().usual[0]?.items || []).filter((x) => x.kind === 'pay').reduce((s, x) => s + x.amount, 0) : 0;
  return pay ? { t: 'After your pay', v: v + pay, pay } : { t: 'Really yours', v, pay: 0 };
}
/** Symulacja w kształcie, którego używają cele, plan i rok: B – jak zwykle, P – z limitami i wyłączonymi subskrypcjami. */
function simulate() {
  const c = cashNowPlan();
  const rows = c.usual.slice(1).map((b, i) => { const p = c.limits[i + 1]; return { m: b.m, inc: b.inc, fixedB: b.bills, fixedP: p.bills, once: b.once, outB: b.bills + b.once + b.daily, outP: p.bills + p.once + p.daily, resP: p.net, cashB: b.end, cashP: p.end }; });
  return { rows, dailyBase: c.daily.usual, dailyPlan: c.daily.limits };
}

/** Co się zmieniło w planie względem bazy. Zapis całego planu z pamięci telefonu przywracał limity usunięte w międzyczasie gdzie indziej (bot, drugi telefon). */
export function planDiff(now, was) {
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), out = {};
  for (const [k, v] of Object.entries(now || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) { const d = Object.entries(v).filter(([i, x]) => !same(x, was?.[k]?.[i])); if (d.length) out[k] = Object.fromEntries(d); }
    else if (!same(v, was?.[k])) out[k] = v;
  }
  return out;
}
async function savePlan() {
  const plan = planDiff(S.plan, S.planDb); if (!Object.keys(plan).length) return;
  S.planDb = JSON.parse(JSON.stringify(S.plan));
  try { await setDoc(userDoc('meta', 'settings'), { plan }, { merge: true }); } catch (e) { handleDbError(e); }
}

const REC = { editing: null, every: 1, type: 'expense' };
function setRecEvery(e) {
  REC.every = e;
  document.querySelectorAll('#rec-every button').forEach((b) => b.classList.toggle('active', +b.dataset.every === e));
  $('#rec-start-label').textContent = e === 0 ? 'Month' : 'From';
  $('#rec-ends-wrap').classList.toggle('hidden', e === 0);
}
function setRecType(t) {
  REC.type = t;
  document.querySelectorAll('#rec-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === t));
}
document.querySelectorAll('#rec-every button').forEach((b) => b.addEventListener('click', () => setRecEvery(+b.dataset.every)));
document.querySelectorAll('#rec-type button').forEach((b) => b.addEventListener('click', () => setRecType(b.dataset.type)));
function openRecSheet(r, pre = {}) {
  REC.editing = r || null;
  $('#rec-title').textContent = r ? 'Edit' : 'New Payment';
  $('#rec-emoji').value = r?.emoji || '';
  $('#rec-name').value = r?.name || '';
  $('#rec-amount').value = r ? (r.amount / 100).toFixed(2).replace('.', ',') : '';
  $('#rec-start').value = r?.startsOn || '';
  $('#rec-ends').value = r?.endsOn || '';
  $('#rec-day').value = r?.day || '';
  $('#rec-delete').classList.toggle('hidden', !r);
  const accs = S.assets.filter((x) => x.kind === 'account');
  $('#rec-account').innerHTML = `<option value="">Default</option>${accs.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}`;
  $('#rec-account').value = r?.accountId || '';
  setRecType(r?.type || pre.type || 'expense');
  setRecEvery(r ? (r.every ?? 1) : pre.every ?? 1);
  showSheet($('#rec-sheet'));
}
$('#rec-cancel').addEventListener('click', hideSheets);
$('#rec-save').addEventListener('click', async () => {
  const name = $('#rec-name').value.trim();
  const amount = parseAmount($('#rec-amount').value);
  if (!name || !amount) { toast('Enter a name and an amount'); return; }
  if (REC.every === 0 && !$('#rec-start').value) { toast('Choose a month'); return; }
  const day = $('#rec-day').value.trim();
  if (day && !(/^\d{1,2}$/.test(day) && +day >= 1 && +day <= 31)) { toast('Payment day is a number from 1 to 31'); return; }
  const data = { name, day: day ? +day : null, emoji: $('#rec-emoji').value.trim() || (REC.type === 'income' ? '💰' : '📌'), amount, every: REC.every, type: REC.type,
    startsOn: $('#rec-start').value || null, endsOn: REC.every === 0 ? null : ($('#rec-ends').value || null), accountId: $('#rec-account').value || null };
  hideSheets();
  try {
    if (REC.editing) await updateDoc(userDoc('recurring', REC.editing.id), { ...data, approx: false });
    else await addDoc(userCol('recurring'), { ...data, match: REC.type === 'expense' && REC.every ? (merchantKey(name) || null) : null, order: S.recurring.length });
    toast('Saved');
  } catch (e) { handleDbError(e); }
});
$('#rec-delete').addEventListener('click', async () => {
  if (!REC.editing || !await ask(`Delete “${REC.editing.name}”?`, 'Delete', 'Past payments stay in your history.')) return;
  hideSheets(); leave('recurring', REC.editing.id);
  removeDoc('recurring', REC.editing);
});

// ---------- Kurs krypto (CoinGecko) – dla pozycji z polem coin ----------
async function loadPrices() {
  const coins = [...new Set(S.assets.filter((a) => a.coin).map((a) => a.coin))];
  if (!coins.length || (S.pricesAt && Date.now() - S.pricesAt < 10 * 60000)) return;
  try {
    const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coins.join(',')}&vs_currencies=pln`);
    const j = await r.json();
    coins.forEach((c) => { if (j[c]?.pln) S.prices[c] = j[c].pln; });
    S.pricesAt = Date.now();
    render();
  } catch { /* zostaje ostatnia wartość */ }
}
const assetValue = (a) => (a.coin && S.prices[a.coin] ? Math.round(a.units * S.prices[a.coin] * 100) : a.value);

// ---------- Limity na bieżąco ----------
const isCurrentMonth = () => { const n = new Date(); return S.month.y === n.getFullYear() && S.month.m === n.getMonth(); };
/** Czy operacja to płatność za stałą opłatę r? Sklep musi pasować ORAZ kwota być podobna (±40%, albo dowolna przy kwocie orientacyjnej). */
function recMatches(r, t) {
  if (!r || !t || t.type !== 'expense' || t.notFixed || isIncome(r)) return false;
  if (t.fixedOf) return t.fixedOf === r.id;
  const byName = (r.match && merchantKey(t.merchant || '').includes(r.match)) || t.note === r.name || t.merchant === r.name || (r.categoryId && t.categoryId === r.categoryId);
  if (!byName) return false;
  if (r.approx || !r.amount) return true;
  return t.amount >= r.amount * 0.6 && t.amount <= r.amount * 1.4;
}
/** Która stała opłata to jest: najpierw dopasowana po nazwie, potem najbliższa kwotą (sama kategoria pasuje czasem do kilku). */
function recOf(t) {
  const hits = S.recurring.filter((r) => recMatches(r, t));
  const named = hits.filter((r) => t.fixedOf === r.id || !(r.categoryId && t.categoryId === r.categoryId) || (r.match && merchantKey(t.merchant || '')?.includes(r.match)));
  return (named.length ? named : hits).sort((a, b) => Math.abs((a.amount || 0) - t.amount) - Math.abs((b.amount || 0) - t.amount))[0] || null;
}

// ---------- Nadchodzące płatności ----------
const CAT_FOR_REC = (r) => {
  if (r.categoryId) return r.categoryId;
  const name = /rata|telefon|mam|rachunk/i.test(r.name) ? 'Dom i rachunki' : /ortodont|aparat|zęb|higien|fryz|siłown/i.test(r.name) ? 'Zdrowie' : 'Subskrypcje';
  return S.cats.find((c) => c.name === name && c.type === 'expense')?.id || null;
};
/** Stałe opłaty miesiąca (domyślnie bieżącego): co zapłacone, a co jest „prawie wydane”. Liczy cash.js, tak samo bot. */
export const fixedNow = (month = todayISO().slice(0, 7)) => memo(`fix${month}`, () => fixedMonth({ today: todayISO(), month, tx: netTx(S.all || [], S.cats), cats: S.cats, recs: S.recurring, keyOf: merchantKey, skipUsual: S.plan.skipUsual || [], seen: seenTo() }));
/** Opłaty oglądanego miesiąca z planu (bez podpowiedzianych przelewów do domu). */
const upcomingList = () => fixedNow(`${S.month.y}-${pad(S.month.m + 1)}`).items.filter((x) => x.r).map((x) => ({ r: x.r, amount: x.r.amount, paid: x.paid, paidTx: x.tx, day: x.day }));
/** Opłaty z ustalonym albo zwykłym dniem, które wypadają danego dnia i nie są jeszcze zapłacone: [{ r, day }]. Do kalendarza. */
export function dueOn(date) {
  const m = date.slice(0, 7), d = +date.slice(8, 10), dim = daysInMonth(+m.slice(0, 4), +m.slice(5, 7) - 1); if (date < todayISO()) return [];
  return memo(`due${date}`, () => S.recurring.filter((r) => !isIncome(r) && (((r.every || 0) === 1 && recActive(r, m)) || (!r.every && r.startsOn === m && r.day))).map((r) => {
    const last = r.day ? null : (S.all || []).filter((t) => t.date < `${m}-01` && recMatches(r, t)).sort((a, b) => (a.date < b.date ? 1 : -1))[0], day = Math.min(r.day || +(last?.date.slice(8, 10) || 0), dim);
    return { r, day };
  }).filter((x) => x.day === d && !(S.all || []).some((t) => t.date.startsWith(m) && recMatches(x.r, t))));
}
// ---------- Wykrywanie nowych subskrypcji ----------
const SUB_WORDS = /\b(one|prime|premium|plus|pro|subscription|abonament|membership|pass|music|tv|cloud)\b/i;
function detectSubs() {
  if (!S.all) return [];
  const ignored = new Set(S.ignoredSubs || []);
  const n = new Date();
  const since = isoDate(new Date(n.getFullYear(), n.getMonth() - 4, 1));
  const groups = new Map();
  for (const t of S.all) {
    if (t.type !== 'expense' || t.amount > 30000 || t.date < since || !t.merchant || S.recurring.some((r) => recMatches(r, t))) continue;
    const k = merchantKey(t.merchant);
    if (!k || ignored.has(k)) continue;
    const g = groups.get(k) || { key: k, name: t.merchant, list: [] };
    g.list.push(t); groups.set(k, g);
  }
  const out = [];
  for (const g of groups.values()) {
    const months = new Set(g.list.map((t) => t.date.slice(0, 7)));
    const amounts = g.list.map((t) => t.amount).sort((a, b) => a - b);
    const med = amounts[Math.floor(amounts.length / 2)];
    const steady = amounts.filter((a) => Math.abs(a - med) <= med * 0.12).length;
    const last = g.list.map((t) => t.date).sort().pop();
    const recent = last >= isoDate(new Date(n.getFullYear(), n.getMonth() - 1, n.getDate()));
    const cat = catById(g.list[0].categoryId).name;
    const regular = months.size >= 3 && steady >= Math.max(3, months.size - 1) && g.list.length <= months.size + 1 && !/spożywcze|jedzenie|transport/i.test(cat);
    const named = SUB_WORDS.test(g.name) && recent;
    if ((regular && recent) || named) out.push({ ...g, amount: med, months: months.size, last });
  }
  return out.sort((a, b) => b.amount - a.amount).slice(0, 5);
}
const GOAL_PRESETS = [['🚗', 'Auto'], ['🏠', 'Mieszkanie – wkład własny'], ['🚛', 'Prawo jazdy C+E'], ['🛟', 'Poduszka bezpieczeństwa']];
function goalPresets() {
  const have = S.goals.map((g) => (g.name || '').toLowerCase());
  const SYN = { auto: /auto|samoch/, mieszkanie: /mieszka|wkład/, prawo: /c\+e|prawo jazdy|ciężar/, poduszka: /poduszk|awaryj/ };
  return GOAL_PRESETS.filter(([, n]) => { const re = SYN[n.toLowerCase().split(' ')[0]]; return !have.some((h) => re.test(h)); });
}
/** Średnio miesięcznie na Przyjemności (3 pełne miesiące) – do „szybciej, gdyby…”. */
function funMonthly() {
  const n = new Date(), keys = [1, 2, 3].map((i) => ym(new Date(n.getFullYear(), n.getMonth() - i, 1)));
  const tot = (S.all || []).filter((t) => t.type === 'expense' && keys.includes(t.date.slice(0, 7)) && rootCat(t.categoryId).name === 'Przyjemności').reduce((a, t) => a + cost(t), 0);
  return tot / 3;
}
/** Krótko na Przeglądzie: postęp celów (szczegóły i terminy w Planie). */
const GOAL = { editing: null, kind: 'manual' };
function setGoalKind(k) {
  GOAL.kind = k;
  document.querySelectorAll('#goal-kind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === k));
  $('#goal-saved-wrap').classList.toggle('hidden', k === 'cash');
}
document.querySelectorAll('#goal-kind button').forEach((b) => b.addEventListener('click', () => setGoalKind(b.dataset.kind)));
function openGoalSheet(g, pre = {}) {
  GOAL.editing = g || null;
  $('#goal-title').textContent = g ? 'Edit Goal' : 'New Goal';
  $('#goal-emoji').value = g?.emoji || pre.emoji || '';
  $('#goal-name').value = g?.name || pre.name || '';
  $('#goal-target').value = g?.target ? (g.target / 100).toFixed(0) : '';
  $('#goal-saved').value = g?.saved ? (g.saved / 100).toFixed(0) : '';
  $('#goal-deadline').value = g?.deadline || '';
  $('#goal-delete').classList.toggle('hidden', !g);
  setGoalKind(g?.kind || 'manual');
  showSheet($('#goal-sheet'));
}
$('#goal-cancel').addEventListener('click', hideSheets);
$('#goal-save').addEventListener('click', async () => {
  const name = $('#goal-name').value.trim();
  if (!name) { toast('Enter a name'); return; }
  const data = { name, emoji: $('#goal-emoji').value.trim() || '🎯', kind: GOAL.kind, target: parseAmount($('#goal-target').value) || null,
    saved: GOAL.kind === 'cash' ? null : parseAmount($('#goal-saved').value) || 0, deadline: $('#goal-deadline').value || null };
  hideSheets();
  try {
    if (GOAL.editing) await updateDoc(userDoc('goals', GOAL.editing.id), data);
    else await addDoc(userCol('goals'), { ...data, order: S.goals.length });
    toast('Saved');
  } catch (e) { handleDbError(e); }
});
$('#goal-delete').addEventListener('click', async () => {
  if (!GOAL.editing || !await ask(`Delete “${GOAL.editing.name}”?`, 'Delete Goal')) return;
  hideSheets(); leave('goal', GOAL.editing.id);
  removeDoc('goals', GOAL.editing);
});

// ---------- Edycja średnich wpływów ----------
function mainIncome() {
  const inc = S.recurring.filter((r) => isIncome(r) && (r.every || 0) > 0);
  return inc.find((r) => r.id === 'wyplata') || inc.sort((a, b) => b.amount - a.amount)[0] || null;
}
async function saveIncome(amount) {
  const w = mainIncome();
  if (!w || !amount || amount === w.amount) return;
  try {
    await updateDoc(userDoc('recurring', w.id), { amount, approx: false, note: `ok. ${Math.round(amount / (S.payRate || 3150))} h × ${((S.payRate || 3150) / 100).toFixed(2).replace('.', ',')} zł` });
    toast(`Pay in your plan: ${money(amount)}`);
  } catch (e) { handleDbError(e); }
}
function summaryPeriods() {
  const months = [...new Set((S.all || []).filter((t) => t.type !== 'transfer').map((t) => t.date.slice(0, 7)))].sort();
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const n = new Date(), today = todayISO();
  const curMonth = `${n.getFullYear()}-${pad(n.getMonth() + 1)}`;
  const full = months.filter((m) => m < curMonth);
  // pomiń miesiące sprzed momentu, od którego mamy dane ze wszystkich kont (np. wyciąg zaczęty w połowie miesiąca)
  const firstByAcc = {};
  S.all.forEach((t) => { if (t.account && (!firstByAcc[t.account] || t.date < firstByAcc[t.account])) firstByAcc[t.account] = t.date; });
  const cover = Object.values(firstByAcc).sort().pop();
  if (cover) {
    const startM = cover.endsWith('-01') ? cover.slice(0, 7) : isoDate(new Date(+cover.slice(0, 4), +cover.slice(5, 7), 1)).slice(0, 7);
    while (full.length && full[0] < startM) full.shift();
  }
  const last12 = full.slice(-12);
  const pm = isoDate(new Date(n.getFullYear(), n.getMonth() - 1, 1)).slice(0, 7);
  const end = (ym) => `${ym}-${pad(daysInMonth(+ym.slice(0, 4), +ym.slice(5, 7) - 1))}`;
  const opts = [
    { key: 'thisMonth', label: 'This Month', from: curMonth + '-01', to: today },
    { key: 'lastMonth', label: 'Last Month', from: pm + '-01', to: end(pm) },
    { key: 'last30', label: 'Last 30 Days', from: addDays(today, -29), to: today },
    { key: 'last90', label: 'Last 90 Days', from: addDays(today, -89), to: today },
  ];
  if (last12.length) opts.push({ key: 'last12', label: `Last ${last12.length} Full Months`, from: last12[0] + '-01', to: end(last12.at(-1)), byMonth: true });
  years.forEach((y) => opts.push({ key: y, label: `Year ${y}`, from: `${y}-01-01`, to: y === String(n.getFullYear()) ? today : `${y}-12-31`, byMonth: true }));
  const r = S.sumRange || {};
  opts.push({ key: 'custom', label: 'Custom Range', from: r.from || curMonth + '-01', to: r.to || today });
  return opts.map((o) => ({ ...o, months: [...new Set(months.filter((m) => m >= o.from.slice(0, 7) && m <= o.to.slice(0, 7)))] }));
}

// ---------- Import z banku ----------
const dayDiff = (a, b) => Math.abs((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 86400000);

/** Kwota z banku: płatność podzielona na kategorie trzyma całość w splitTotal. */
const whole = (t) => t.splitTotal || t.amount;
async function startImport(files) {
  if (!files.length) return;
  try {
    toast('Reading files…');
    const all = new Map();
    const accounts = new Set();
    const balances = [];
    for (const f of files) {
      const res = parseBankFile(await f.arrayBuffer(), S.ownName);
      accounts.add(res.account);
      res.rows.forEach((r) => all.set(r.importId, r));
      (res.balances || []).forEach((b) => balances.push(b));
    }
    const rows = [...all.values()].filter((r) => r.kind !== 'pending');
    if (!rows.length) { toast('No payments in this file'); return; }
    const dates = rows.map((r) => r.date).sort();
    const from = dates[0], to = dates[dates.length - 1];
    const snap = await getDocs(query(userCol('transactions'), where('date', '>=', addDays(from, -3)), where('date', '<=', addDays(to, 3))));
    const existing = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const known = new Set(existing.flatMap((t) => [t.id, t.importId].filter(Boolean)));
    const manual = existing.filter((t) => !t.importId && t.type !== 'transfer');
    const used = new Set();

    const plan = { from, to, balances, accounts: [...accounts], already: 0, matched: [], groups: new Map(), transfers: [] };
    for (const r of rows.sort((a, b) => a.date.localeCompare(b.date))) {
      if (known.has(r.importId)) { plan.already++; continue; }
      if (r.kind === 'own' || r.kind === 'cash') { plan.transfers.push(r); continue; }
      const m = manual.filter((t) => !used.has(t.id) && t.type === r.type && whole(t) === r.amount && dayDiff(t.date, r.date) <= 2)
        .sort((a, b) => dayDiff(a.date, r.date) - dayDiff(b.date, r.date))[0];
      if (m) { used.add(m.id); plan.matched.push({ row: r, tx: m }); continue; }
      // niepewne: ta sama kwota, ale 3–5 dni różnicy, albo prawie ta sama kwota (napiwek, przewalutowanie) – import z prośbą o potwierdzenie
      const near = manual.find((t) => !used.has(t.id) && t.type === r.type && ((whole(t) === r.amount && dayDiff(t.date, r.date) <= 5) || (Math.abs(whole(t) - r.amount) <= Math.max(100, whole(t) * 0.05) && dayDiff(t.date, r.date) <= 2)));
      if (near) { used.add(near.id); r.review = near.id; }
      const gk = r.type + ':' + r.key;
      let g = plan.groups.get(gk);
      if (!g) {
        const ruleCat = S.rules[r.key]?.categoryId;
        const cat = ruleCat && S.cats.some((c) => c.id === ruleCat && c.type === r.type) ? ruleCat : guessCategory(r, S.cats);
        g = { gk, key: r.key, type: r.type, name: r.merchant, rows: [], cat, include: true, fromRule: !!ruleCat };
        plan.groups.set(gk, g);
      }
      g.rows.push(r);
    }
    plan.groupList = [...plan.groups.values()].sort((a, b) => (!!a.cat - !!b.cat) || b.rows.length - a.rows.length);
    S.imp = plan;
    openPage('import'); render();
  } catch (e) {
    console.error(e);
    toast(e.message || 'Could not read the file');
  }
}

async function runImport() {
  const p = S.imp;
  const firstMissing = p.groupList.findIndex((g) => g.include && !g.cat);
  if (firstMissing >= 0) {
    document.querySelector(`[data-gc="${firstMissing}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Choose categories or untick the groups');
    return;
  }
  const ops = [];
  const base = (r) => ({ amount: r.amount, date: r.date, merchant: r.merchant, note: r.title || '', account: r.account, bank: r.bank, importId: r.importId, bankType: r.bankType, source: 'import', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  for (const g of p.groupList) {
    if (!g.include) continue;
    g.rows.forEach((r) => {
      let categoryId = g.cat, extra = {};
      const trip = r.type === 'expense' && tripOn(r.date);
      if (trip && !isTripCat(g.cat)) { const to = tripCategoryFor(g.cat); if (to) { extra = { origCategoryId: g.cat, tripId: trip.id }; categoryId = to; } }
      if (r.review) { extra.needsReview = true; extra.reviewWith = r.review; ops.push(['update', userDoc('transactions', r.review), { needsReview: true, reviewWith: r.importId }]); }
      ops.push(['set', userDoc('transactions', r.importId), { ...base(r), type: r.type, categoryId, status: 'confirmed', ...extra }]);
    });
    if (g.key) ops.push(['set', userDoc('rules', g.key), { merchant: g.name, categoryId: g.cat }]);
  }
  p.transfers.forEach((r) => ops.push(['set', userDoc('transactions', r.importId), { ...base(r), type: 'transfer', kind: r.kind, categoryId: null, amountSign: r.type === 'income' ? '+' : '-' }]));
  for (const b of p.balances || []) {
    const id = 'acc_' + b.account.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const ex = S.assets.find((a) => a.id === id);
    if (ex && (ex.asOf || '') > b.asOf) continue;
    ops.push(['set', userDoc('assets', id), { name: b.account, emoji: b.bank === 'Revolut' ? '💳' : '🏦', kind: 'account', value: b.amount, asOf: b.asOf, bank: b.bank, auto: true, order: ex?.order ?? 0 }]);
  }
  p.matched.forEach(({ row, tx }) => ops.push(['update', userDoc('transactions', tx.id), { importId: row.importId, account: row.account, bank: row.bank, bankMerchant: row.merchant, status: 'confirmed', confirmedAt: serverTimestamp() }]));
  try {
    const btn = document.querySelector('#imp-go');
    if (btn) { btn.disabled = true; btn.textContent = 'Importing…'; }
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach(([op, ref, data]) => (op === 'set' ? batch.set(ref, data) : batch.update(ref, data)));
      await batch.commit();
    }
    const added = ops.filter(([op, ref]) => op === 'set' && ref.path.includes('/transactions/')).length;
    S.imp = null;
    S.allLoadedAt = 0;
    loadAll();
    toast(`Imported ${n1(added, 'payment')}`);
    go('money');
  } catch (e) { handleDbError(e); }
}

// ---------- Eksport ----------
export {
  isFixedCat as isFixedCatM, findTx, deleteTx, prettyName, resolveReview, openTxSheet, openCatSheet, openAssetSheet, openRecSheet, openGoalSheet, assetSort, ROLE_LABEL, assetValue, cashNow, investNow, goalBase,
  INV, loadInv, ICON_URL, TOP_SKINS, pctFmt, ym, monthsLeft, recMonthly, recActive, isIncome, limitOff, subGroups, ESSENTIAL_REC, ESSENTIAL_CATS, variableAverages, simulate, savePlan,
  recMatches, isFixedTx, recOf, CAT_FOR_REC, upcomingList, detectSubs, GOAL_PRESETS, goalPresets, funMonthly, mainIncome, saveIncome, summaryPeriods, dayDiff, startImport, runImport, loadPrices, isCurrentMonth,
};
