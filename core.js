// ===== Glow – rdzeń: stan, pomocnicze, nawigacja, arkusze, subskrypcje =====
import {
  DEMO, db, collection, doc, setDoc, addDoc, getDoc, getDocs, onSnapshot, query, where, orderBy, writeBatch, serverTimestamp, onUser, signIn,
} from './fs.js';
import { TREE, INCOME_TREE, TREE_VERSION, TRIP, tripSubName, plain, guessPath, MIGRATE_V5 } from './cattree.js';

export const APP_VERSION = '1.11.1';

// ---------- Stan ----------
const now = new Date();
export const S = {
  ui: {}, // wygląd z meta/ui (ustawiany też przez bota): kolejność i ukryte karty, kolor, zakładka startowa
  user: null,
  tab: 'today',
  money: 'overview',          // przegląd | history | plan | summary
  more: 'settings',           // settings | categories | import
  // finanse
  cats: [], rules: {}, tx: [], prevTx: [], txCur: [],
  month: { y: now.getFullYear(), m: now.getMonth() },
  filter: { type: 'all', cat: null, q: '' },
  ownName: '', imp: null, assets: [], recurring: [], prices: {}, networth: [], goalsInvest: false,
  plan: { targets: {}, cancel: [] }, goals: [], ignoredSubs: [], payRate: 3150,
  all: null, sumPeriod: 'last12', trend: null,
  // forma (glow up)
  days: {}, profile: {}, bodyDate: null, range: 30, charts: {},
  // tydzień
  tasks: [], events: [], work: [], trips: [], context: [], weekOffset: 0, calMonth: { y: now.getFullYear(), m: now.getMonth() }, taskFilter: 'open',
  ready: { cats: false, days: false, profile: false },
};
export { DEMO };

// ---------- Pomocnicze ----------
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => isoDate(new Date());
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
export const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
export const monthRange = (y, m) => [`${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-31`];
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
export const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const moneyNum = (g) => {
  const v = Math.abs(Math.round(g || 0));
  const int = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${(g || 0) < 0 ? '−' : ''}${int},${String(v % 100).padStart(2, '0')}`;
};
export const money = (g) => `${moneyNum(g)} zł`;
/** Kwota bez groszy, gdy są zerowe: 1 250 zł */
export const moneyShort = (g) => { const s = moneyNum(g); return s.endsWith(',00') ? s.slice(0, -3) : s; };
export const splitMoney = (g) => { const [int, dec] = moneyNum(g).split(','); return `${int}<span class="dec">,${dec}</span>`; };
export const fmt = (n, dec = 0) => (n ?? 0).toLocaleString('pl-PL', { maximumFractionDigits: dec, minimumFractionDigits: dec });
export const fmt1 = (n) => fmt(n, 1).replace(/,0$/, '');
export function parseAmount(str) {
  let s = String(str || '').replace(/\s| /g, '').replace(/[^\d,.\-]/g, '');
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const v = Math.round(Math.abs(parseFloat(s)) * 100);
  return Number.isFinite(v) ? v : 0;
}
export const MONTH_LOC = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
export const MONTH_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
export const MONTH_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const MONTH_NOM = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
export const WD_SHORT = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
export const WD_LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
export const fmtDay = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }) : '');
export const shortDate = (s) => new Date(s + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
export const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
export const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');

// Kategorie
export const catById = (id) => S.cats.find((c) => c.id === id) || { name: 'Bez kategorii', emoji: '❔', color: '#8e8e93' };
/** Kategoria główna dla podkategorii (albo ona sama). */
export const rootId = (id) => S.cats.find((c) => c.id === id)?.parentId || id;
export const rootCat = (id) => catById(rootId(id));
export const subsOf = (id) => S.cats.filter((c) => c.parentId === id && !c.hidden).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const catLabel = (id) => { const c = catById(id); return c.parentId ? `${catById(c.parentId).name} › ${c.name}` : c.name; };
export const isFixedCat = (id) => !!rootCat(id).fixed;
export const isTripCat = (id) => rootCat(id).name === TRIP;
// Wyjazdy: daty od–do; wydatki z tego okresu trafiają do kategorii „Wyjazd”
export const tripOn = (date) => S.trips.find((t) => t.from <= date && date <= (t.to || '9999-12-31') && !t.cancelled) || null;
export function tripCategoryFor(catId) {
  const root = rootCat(catId);
  if (root.name === TRIP) return catId;
  const subName = tripSubName(root.name);
  if (!subName) return null;
  const tripRoot = S.cats.find((c) => !c.parentId && c.name === TRIP);
  if (!tripRoot) return null;
  return S.cats.find((c) => c.parentId === tripRoot.id && c.name === subName)?.id || tripRoot.id;
}
export const userCol = (...p) => collection(db, 'users', S.user.uid, ...p);
export const userDoc = (...p) => doc(db, 'users', S.user.uid, ...p);

// ---------- Toast ----------
let toastTimer;
export function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.classList.add('hidden'), 250); }, ms);
}
export function handleDbError(e) {
  console.error(e);
  if (e?.code === 'permission-denied') toast('To konto nie ma dostępu do danych.');
  else toast('Błąd: ' + (e?.message || e?.code || e));
}
export const haptic = () => { try { navigator.vibrate?.(8); } catch { /* brak */ } };

// ---------- Arkusze (bottom sheet) ----------
let openSheet = null;
export function showSheet(el) {
  if (openSheet && openSheet !== el) openSheet.classList.remove('open');
  openSheet = el;
  $('#backdrop').classList.add('open');
  el.classList.remove('hidden');
  requestAnimationFrame(() => el.classList.add('open'));
  document.body.classList.add('sheet-open');
}
export function hideSheets() {
  $('#backdrop').classList.remove('open');
  $$('.sheet.open').forEach((s) => { s.classList.remove('open'); setTimeout(() => { if (!s.classList.contains('open')) s.classList.add('hidden'); }, 300); });
  openSheet = null;
  document.body.classList.remove('sheet-open');
}

// ---------- Widoki ----------
const VIEWS = {};
export function registerView(tab, def) { VIEWS[tab] = def; }
const TITLES = { today: 'Dziś', money: 'Pieniądze', body: 'Forma', week: 'Kalendarz', more: 'Ustawienia' };

let renderQueued = false;
export function render() {
  if (!S.user || renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderNow(); });
}
export function renderNow() {
  if (!S.user) return;
  const v = $('#view');
  const def = VIEWS[S.tab];
  document.body.dataset.tab = S.tab;
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab));
  $$('.side-sub').forEach((b) => b.classList.toggle('active', S.tab === 'money' && b.dataset.money === S.money));
  $('#nav-title').textContent = def?.title?.() || TITLES[S.tab] || '';
  if (!def) return;
  v.innerHTML = def.render();
  def.bind?.(v);
  bindCommon(v);
}

export function go(tab, sub) {
  if (tab === 'more' && !sub) sub = 'settings';
  const changed = tab !== S.tab || (sub && ((tab === 'money' && sub !== S.money) || (tab === 'more' && sub !== S.more)));
  S.tab = tab;
  if (tab === 'money' && sub) S.money = sub;
  if (tab === 'more' && sub) S.more = sub;
  if (changed) { renderNow(); window.scrollTo({ top: 0 }); onScroll(); } else render();
}

/** Nagłówek strony w stylu iOS: duży tytuł + awatar. */
export function initials() {
  const n = (S.user?.displayName || 'Glow').trim().split(/\s+/);
  return esc(((n[0]?.[0] || '') + (n.length > 1 ? n.at(-1)[0] : '')).toUpperCase() || 'G');
}
export function pageHead(title, { sub = '', right = '' } = {}) {
  return `<header class="large-head">
    <div class="lh-text">${sub ? `<p class="lh-sub">${sub}</p>` : ''}<h1 class="large-title">${title}</h1></div>
    <div class="lh-right">${right}<button class="avatar-btn" data-go="more" aria-label="Ustawienia"><span class="monogram">${initials()}</span></button></div>
  </header>`;
}

/** Wspólne akcje w każdym widoku (data-atrybuty). */
const COMMON = [];
export function onCommon(fn) { COMMON.push(fn); }
function bindCommon(v) {
  v.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { haptic(); go(b.dataset.go, b.dataset.sub); }));
  COMMON.forEach((fn) => fn(v));
}

// Kompaktowy pasek przy przewijaniu (jak w iOS)
function onScroll() { document.body.classList.toggle('scrolled', window.scrollY > 44); }
window.addEventListener('scroll', onScroll, { passive: true });

// ---------- Logowanie i subskrypcje ----------
let unsub = [];
const HOOKS = { afterLogin: [], monthChange: [] };
export function hook(name, fn) { HOOKS[name].push(fn); }

export function startAuth() {
  $('#btn-login').addEventListener('click', async () => {
    $('#login-error').classList.add('hidden');
    try { await signIn(); } catch (e) { showLoginError('Nie udało się zalogować: ' + (e.message || e.code)); }
  });
  onUser(async (user) => {
    unsub.forEach((u) => u()); unsub = [];
    if (S.unsubTx) S.unsubTx();
    S.user = user;
    $('#splash').classList.add('hidden');
    if (!user) { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); return; }
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    try { await ensureSeed(); } catch (e) { handleDbError(e); return; }
    subscribeAll();
    renderNow();
    HOOKS.afterLogin.forEach((fn) => fn());
  });
}
export function showLoginError(msg) { const el = $('#login-error'); el.textContent = msg; el.classList.remove('hidden'); }

const PALETTE = ['#ff9500', '#34c759', '#5856d6', '#ff3b30', '#30b0c7', '#af52de', '#ffcc00', '#ff2d55', '#a2845e', '#00c7be', '#007aff', '#8e8e93'];
export const COLORS = PALETTE;
const DEFAULT_CATS = [
  ['expense', '🛒', 'Zakupy spożywcze'], ['expense', '🍔', 'Jedzenie na mieście'], ['expense', '🚗', 'Transport i paliwo'], ['expense', '🏠', 'Dom i opłaty'],
  ['expense', '📱', 'Telefon i raty'], ['expense', '🔄', 'Subskrypcje'], ['expense', '🎮', 'Gry i rozrywka'], ['expense', '👕', 'Ubrania'],
  ['expense', '🧴', 'Higiena i kosmetyki'], ['expense', '💊', 'Zdrowie'], ['expense', '🎓', 'Studia'], ['expense', '📦', 'Inne'],
  ['income', '💼', 'Wypłata'], ['income', '💸', 'Inne wpływy'], ['income', '↩️', 'Zwroty i sprzedaż'],
];

async function ensureSeed() {
  const metaRef = userDoc('meta', 'settings');
  const meta = await getDoc(metaRef);
  applySettings(meta.exists() ? meta.data() : {});
  if (meta.exists() && meta.data().seeded) { if ((meta.data().catTree || 0) < TREE_VERSION) await ensureTree(); await ensureRoles(meta.data()); return; }
  const existing = await getDocs(userCol('categories'));
  const batch = writeBatch(db);
  if (existing.empty) DEFAULT_CATS.forEach(([type, emoji, name], i) => batch.set(doc(userCol('categories')), { type, emoji, name, color: PALETTE[i % PALETTE.length], order: i, hidden: false }));
  batch.set(metaRef, { seeded: true, palette: 2, createdAt: serverTimestamp() }, { merge: true });
  await batch.commit();
  await ensureTree();
}

/** Uzupełnia kategorie o drzewo z podkategoriami (raz, nie rusza Twoich nazw ani kolorów). */
async function ensureTree() {
  const snap = await getDocs(userCol('categories'));
  const cats = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const batch = writeBatch(db);
  let order = cats.length;
  const find = (name, type, parentId = null) => cats.find((c) => (c.type || 'expense') === type && (c.parentId || null) === parentId && plain(c.name) === plain(name));
  const add = (data) => { const ref = doc(userCol('categories')); batch.set(ref, { hidden: false, order: order++, ...data }); const c = { id: ref.id, ...data }; cats.push(c); return c; };
  TREE.forEach((r, ti) => {
    let root = find(r.name, 'expense');
    if (!root) root = add({ type: 'expense', name: r.name, emoji: r.emoji, color: r.color, ...(r.fixed ? { fixed: true } : {}), order: ti });
    else batch.update(doc(userCol('categories'), root.id), { order: ti, emoji: r.emoji, color: r.color, ...(r.fixed ? { fixed: true } : {}) });
    r.subs.forEach(([name, emoji], i) => { if (!find(name, 'expense', root.id)) add({ type: 'expense', name, emoji, color: r.color, parentId: root.id, order: i }); });
  });
  for (const r of INCOME_TREE) if (!find(r.name, 'income')) add({ type: 'income', name: r.name, emoji: r.emoji, color: r.color });
  batch.set(userDoc('meta', 'settings'), { catTree: TREE_VERSION }, { merge: true });
  await batch.commit();
  await migrateTree(cats);
}

// v5: proste kategorie. Stare kategorie (z dowolnej wcześniejszej wersji) → nowe wg MIGRATE_V5, operacje i reguły
// przechodzą razem z nimi, stare dokumenty kategorii znikają, limity sumują się w nowe grupy. Własne kategorie Igora zostają.
// Do tego: „Inne” i kategorie główne rozpisane do podkategorii wg słownika, fryzjer 100 zł/mies. w stałych opłatach.
async function migrateTree(cats) {
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const exp = (c) => (c.type || 'expense') === 'expense';
  const pathOf = (c) => (c.parentId ? `${byId[c.parentId]?.name}/${c.name}` : c.name);
  const findPath = (path) => {
    const [r, sub] = path.split('/');
    const root = cats.find((c) => !c.parentId && exp(c) && plain(c.name) === plain(r) && TREE.some((t) => t.name === c.name));
    if (!root || !sub) return root || null;
    return cats.find((c) => c.parentId === root.id && plain(c.name) === plain(sub)) || null;
  };
  // kategorie z drzewa v5 (te zostają)
  const keep = new Set();
  for (const t of TREE) { const r = findPath(t.name); if (!r) continue; keep.add(r.id); t.subs.forEach(([n]) => { const x = findPath(`${t.name}/${n}`); if (x) keep.add(x.id); }); }
  const moveFrom = new Map();
  for (const c of cats.filter((x) => exp(x) && !keep.has(x.id))) {
    const p = pathOf(c);
    const to = MIGRATE_V5[p] || (c.parentId ? MIGRATE_V5[`${byId[c.parentId]?.name}/*`] : null);
    const t = to && findPath(to);
    if (t) moveFrom.set(c.id, t.id);
  }
  const inne = findPath('Inne');
  const inneIds = inne ? [inne.id, ...subsOfList(cats, inne.id).map((x) => x.id).filter((id) => !moveFrom.has(id))] : [];
  const rootsWithSubs = TREE.filter((t) => t.subs.length && t.name !== TRIP && t.name !== 'Inne').map((t) => findPath(t.name)?.id).filter(Boolean);
  const ids = [...new Set([...moveFrom.keys(), ...inneIds, ...rootsWithSubs])];
  const ops = [];
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await getDocs(query(userCol('transactions'), where('categoryId', 'in', ids.slice(i, i + 30))));
    snap.docs.forEach((d) => {
      const t = d.data();
      let target = moveFrom.get(t.categoryId) || t.categoryId;
      const guess = guessPath(`${t.merchant || ''} ${t.note || ''}`, t.type || 'expense');
      const g = guess ? findPath(guess) : null;
      const tc = byId[target];
      if (g && tc) {
        if (!tc.parentId && g.parentId === tc.id) target = g.id;                       // grupa → jej podkategoria
        else if ((target === inne?.id || inneIds.includes(target)) && !guess.startsWith('Inne')) target = g.id; // z „Inne”, gdy słownik zna sklep
      }
      if (target !== t.categoryId) ops.push(['update', d.ref, { categoryId: target, updatedAt: serverTimestamp() }]);
    });
  }
  const rules = await getDocs(userCol('rules'));
  rules.docs.forEach((d) => { const cid = d.data().categoryId; if (moveFrom.has(cid)) ops.push(['update', d.ref, { categoryId: moveFrom.get(cid) }]); });
  const recs = await getDocs(userCol('recurring'));
  recs.docs.forEach((d) => { const cid = d.data().categoryId; if (moveFrom.has(cid)) ops.push(['update', d.ref, { categoryId: moveFrom.get(cid) }]); });
  moveFrom.forEach((_, id) => ops.push(['delete', doc(userCol('categories'), id)]));
  if (!recs.docs.some((d) => plain(d.data().name).startsWith('fryzjer'))) {
    const fr = findPath('Zdrowie/Higiena i fryzjer');
    ops.push(['set', doc(userCol('recurring')), { name: 'Fryzjer', emoji: '💈', amount: 10000, every: 1, type: 'expense', match: 'fryz', categoryId: fr?.id || null, approx: false, startsOn: null, endsOn: null, order: recs.size }]);
  }
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(([op, ref, data]) => (op === 'update' ? b.update(ref, data) : op === 'set' ? b.set(ref, data) : b.delete(ref)));
    await b.commit();
  }
  // limity: stare kategorie → suma w nowej grupie (Jedzenie, Przyjemności, Zdrowie…)
  const m = await getDoc(userDoc('meta', 'settings'));
  const targets = m.data()?.plan?.targets || {};
  const rootOf = (id) => byId[id]?.parentId || id;
  const t2 = {};
  for (const [id, v] of Object.entries(targets)) {
    if (!moveFrom.has(id)) continue;
    t2[id] = null;
    if (v != null) { const r = rootOf(moveFrom.get(id)); t2[r] = (t2[r] || targets[r] || 0) + v; }
  }
  if (Object.keys(t2).length) await setDoc(userDoc('meta', 'settings'), { plan: { targets: t2, off: [] } }, { merge: true });
  if (ops.length) console.info(`Glow: kategorie v5 – ${ops.length} zmian`);
}
const subsOfList = (cats, id) => cats.filter((c) => c.parentId === id);
// Role kont (wybrane przez Igora 15.12): PKO •3485 = główne, PKO •8064 = subskrypcje. Raz, tylko gdy żadne konto nie ma roli.
async function ensureRoles(meta) {
  if (meta.rolesSet || DEMO) return;
  const assets = await getDocs(userCol('assets'));
  const b = writeBatch(db);
  if (!assets.docs.some((d) => d.data().role)) assets.docs.forEach((d) => {
    const n = d.data().name || '';
    if (/3485/.test(n)) b.update(d.ref, { role: 'main' });
    else if (/8064/.test(n)) b.update(d.ref, { role: 'subs' });
  });
  b.set(userDoc('meta', 'settings'), { rolesSet: true }, { merge: true });
  await b.commit();
}
function applySettings(m) {
  S.ownName = m.ownName || S.user.displayName || '';
  if (m.plan) S.plan = { targets: {}, cancel: [], ...m.plan };
  if (m.ignoredSubs) S.ignoredSubs = m.ignoredSubs;
  if (m.payRate) S.payRate = m.payRate;
  S.goalsInvest = !!m.goalsInvest;
}

function subscribeAll() {
  const live = (ref, fn, quiet) => unsub.push(onSnapshot(ref, (snap) => { fn(snap); render(); }, quiet ? () => {} : handleDbError));
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  live(userCol('categories'), (s) => { S.cats = list(s).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); S.ready.cats = true; HOOKS.monthChange.forEach((f) => f('cats')); });
  live(userCol('goals'), (s) => { S.goals = list(s); });
  live(userCol('recurring'), (s) => { S.recurring = list(s); });
  live(userCol('assets'), (s) => { S.assets = list(s); HOOKS.monthChange.forEach((f) => f('assets')); });
  live(userCol('rules'), (s) => { S.rules = {}; s.docs.forEach((d) => { S.rules[d.id] = d.data(); }); S.ready.rules = true; HOOKS.monthChange.forEach((f) => f('rules')); });
  live(userDoc('meta', 'settings'), (s) => { if (s.exists()) applySettings(s.data()); });
  live(userDoc('meta', 'ui'), (s) => { applyUi(s.exists() ? s.data() : {}); });
  live(userCol('glowup_work'), (s) => { S.work = s.docs.map((d) => d.data()).sort((x, y) => ((x.savedAt || '') < (y.savedAt || '') ? -1 : 1)); }, true);
  live(query(userCol('glowup_days'), where('date', '>=', addDays(todayISO(), -400))), (s) => { S.days = {}; s.docs.forEach((d) => { S.days[d.id] = d.data(); }); S.ready.days = true; }, true);
  live(userDoc('glowup_meta', 'profile'), (s) => { S.profile = s.exists() ? s.data() : {}; S.ready.profile = true; }, true);
  live(query(userCol('glowup_networth'), where('date', '>=', addDays(todayISO(), -400))), (s) => { S.networth = s.docs.map((d) => d.data()).sort((a, b) => (a.date < b.date ? -1 : 1)); }, true);
  live(userCol('glowup_tasks'), (s) => { S.tasks = list(s); }, true);
  live(query(userCol('glowup_events'), where('date', '>=', addDays(todayISO(), -400))), (s) => { S.events = list(s).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))); }, true);
  live(userCol('trips'), (s) => { S.trips = list(s).sort((a, b) => (a.from < b.from ? 1 : -1)); }, true);
  live(query(userCol('glowup_context'), where('date', '>=', addDays(todayISO(), -120))), (s) => { S.context = list(s).sort((a, b) => (a.date < b.date ? 1 : -1)); }, true);
  // Wszystkie transakcje jednym nasłuchem: pełny odczyt raz na otwarcie aplikacji, potem tylko zmiany.
  // Miesiąc, poprzedni miesiąc, 12 miesięcy i „dziś” liczone lokalnie (bez osobnych zapytań = mniej odczytów).
  live(userCol('transactions'), (s) => { S.all = list(s); S.allLoadedAt = Date.now(); deriveTx(); });
}

function deriveTx() {
  const all = S.all || [];
  const { y, m } = S.month;
  const ym = (yy, mm) => `${yy}-${pad(mm + 1)}`;
  const n = new Date();
  const cur = ym(y, m), pd = new Date(y, m - 1, 1), prev = ym(pd.getFullYear(), pd.getMonth()), now = ym(n.getFullYear(), n.getMonth());
  S.tx = all.filter((t) => t.date?.startsWith(cur)).sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.createdAt?.seconds || Infinity) - (a.createdAt?.seconds || Infinity)));
  S.prevTx = all.filter((t) => t.date?.startsWith(prev));
  S.txCur = all.filter((t) => t.date?.startsWith(now));
  const months = [];
  for (let i = 0; i < 12; i++) { const d = new Date(y, m - 11 + i, 1); months.push({ y: d.getFullYear(), m: d.getMonth(), key: ym(d.getFullYear(), d.getMonth()), exp: 0, inc: 0 }); }
  const byKey = new Map(months.map((x) => [x.key, x]));
  for (const t of all) { const mo = byKey.get(t.date?.slice(0, 7)); if (mo) { if (t.type === 'expense') mo.exp += t.amount; else if (t.type === 'income') mo.inc += t.amount; } }
  S.trend = months;
}

export function subscribeMonth() {
  if (!S.user) return;
  deriveTx(); render();
}
export function setMonth(y, m) {
  if (y === S.month.y && m === S.month.m) return;
  S.month = { y, m };
  subscribeMonth();
}
export function changeMonth(delta) { const d = new Date(S.month.y, S.month.m + delta, 1); setMonth(d.getFullYear(), d.getMonth()); }

// Pełna historia przychodzi na żywo z nasłuchu (subscribeAll) – te funkcje zostały dla zgodności.
export async function loadAll() { return S.all; }
export function freshAll() { return S.all; }

export function totals(list) {
  let exp = 0, inc = 0;
  for (const t of list) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; }
  return { exp, inc, bal: inc - exp };
}
export function byCategory(list, type = 'expense') {
  const map = new Map();
  for (const t of list) if (t.type === type) { const r = rootId(t.categoryId); map.set(r, (map.get(r) || 0) + t.amount); }
  return [...map.entries()].map(([id, sum]) => ({ cat: catById(id), id, sum })).sort((a, b) => b.sum - a.sum);
}

// ---------- Glow: dni, profil ----------
export const startDate = () => S.profile.start_date || '2027-01-01';
export const isLive = () => todayISO() >= startDate();
export const dayNumber = (d = todayISO()) => dayDiff(startDate(), d) + 1;
export const counts = (d) => !isLive() || d >= startDate();
export const emptyDay = (date) => ({ date, waterMl: 0, meals: [], workouts: [], notes: [], kcal: 0, protein: 0, carbs: 0, fat: 0, workoutMin: 0 });
export function bodyGoals() {
  const p = S.profile;
  return { water: p.water_goal_ml || 2500, kcal: p.kcal_goal || null, protein: p.protein_goal_g || null, perWeek: p.workouts_per_week || 3, sleep: p.sleep_goal_h || 7.5, steps: p.steps_goal || 8000 };
}
export function score(d) {
  if (!d) return { total: 0, parts: [] };
  const g = bodyGoals();
  // woda nie liczy się do wyniku (Igor pije regularnie i jej nie zapisuje)
  const protein = g.protein ? Math.min(1, (d.protein || 0) / g.protein) * 35 : (d.protein ? 35 * Math.min(1, d.protein / 120) : 0);
  let kcal = 0;
  if (d.kcal > 0) kcal = g.kcal ? Math.max(0, 1 - Math.abs(d.kcal - g.kcal) / (g.kcal * 0.25)) * 25 : 25;
  const train = (d.workouts?.length || d.gymVisits?.length ? 25 : 0);
  const sleep = d.sleepH ? Math.min(1, d.sleepH / (g.sleep || 7.5)) * 15 : 0;
  const parts = [['🥩', 'Białko', protein, 35], ['🍽️', 'Kalorie', kcal, 25], ['🏋️', 'Trening', train, 25], ['😴', 'Sen', sleep, 15]];
  return { total: Math.round(protein + kcal + train + sleep), parts };
}

// ---------- Praca ----------
export function workShifts(prefix = '') {
  const byDate = new Map();
  (S.work || []).forEach((w) => (w.shifts || []).forEach((s) => byDate.set(s.date, s)));
  return [...byDate.values()].filter((s) => s.date.startsWith(prefix)).sort((x, y) => (x.date < y.date ? -1 : 1));
}
export const shiftOn = (date) => workShifts(date)[0] || null;
export const isOffDay = (date) => (S.work || []).some((w) => (w.off || []).includes(date)) && !shiftOn(date);
export const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const shiftEnded = (s, n = new Date()) => {
  const t = isoDate(n);
  if (s.date !== t) return s.date < t;
  const e = toMin(s.end), st = toMin(s.start);
  return e > st && n.getHours() * 60 + n.getMinutes() >= e;
};
export const hrs = (list) => Math.round(list.reduce((t, s) => t + (s.hours || 0), 0) * 10) / 10;
export const hFmt = (h) => `${String(h).replace('.', ',')} h`;
export const rateZl = () => (S.payRate || 3150) / 100;

// ---------- Ikony (SF Symbols-podobne, rysowane SVG) ----------
export const ICON = {
  today: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  money: '<svg viewBox="0 0 24 24"><rect x="2.8" y="6" width="18.4" height="13" rx="3"/><path d="M2.8 10h18.4"/><path d="M16 15h2"/><path d="M6 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></svg>',
  body: '<svg viewBox="0 0 24 24"><path d="M12 21c-4.4 0-7-2.8-7-6.6 0-3.9 3.2-5.6 3.9-9.4 2.4 1.4 3.3 3.6 3.3 5.4 1-.6 1.8-1.9 2-3.2 2.4 1.9 3.8 4.4 3.8 7.2 0 3.8-2.6 6.6-6 6.6z"/></svg>',
  week: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="3.2"/><path d="M3 9.5h18M8 2.8v3.4M16 2.8v3.4"/><path d="m8.6 15 2.2 2.2 4.6-4.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  chevL: '<svg viewBox="0 0 24 24"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>',
  chevR: '<svg viewBox="0 0 24 24"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z"/></svg>',
};

// ===== Wygląd ustawiany z bota (meta/ui) =====
let uiStarted = false;
export function applyUi(ui) {
  S.ui = ui || {};
  const root = document.documentElement;
  if (/^#[0-9a-f]{6}$/i.test(S.ui.accent || '')) root.style.setProperty('--blue', S.ui.accent); else root.style.removeProperty('--blue');
  root.classList.toggle('ui-compact', !!S.ui.compact);
  if (!uiStarted) {
    uiStarted = true;
    if (S.ui.startTab && S.ui.startTab !== 'today' && S.tab === 'today' && !location.hash) go(S.ui.startTab);
  }
  render();
}

// ===== Zgłaszanie błędów strony do bota (samonaprawa na serwerze) =====
// Każdy niepowtarzalny błąd najwyżej raz na dobę z tego urządzenia, max 5 na sesję. Bez danych osobowych – tylko treść błędu i ekran.
const errSent = new Set();
function reportError(err, src = '') {
  try {
    if (DEMO || !S.user) return;
    const msg = String(err?.message || err || '').slice(0, 400);
    if (!msg || /ResizeObserver|Script error|Load failed|NetworkError|Failed to fetch|quota|RESOURCE_EXHAUSTED|offline/i.test(msg)) return;
    const stack = String(err?.stack || src || '').split('\n').slice(0, 6).join('\n').replace(/https?:\/\/[^/\s]+\//g, '');
    const sig = (msg.replace(/\d+/g, 'N').slice(0, 120) + ' @ ' + ((stack.match(/([\w.-]+\.js):(\d+)/) || [])[0] || '')).trim();
    const day = new Date().toISOString().slice(0, 10);
    const key = 'glow.err.' + day + '.' + sig;
    if (errSent.has(sig) || errSent.size >= 5) return;
    errSent.add(sig);
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* brak */ }
    addDoc(userCol('glowup_errors'), { at: Date.now(), msg, stack, sig, page: `${S.tab}${S.money && S.tab === 'money' ? '/' + S.money : ''}`, version: APP_VERSION, ua: navigator.userAgent.slice(0, 120) }).catch(() => {});
  } catch { /* zgłaszanie nie może psuć aplikacji */ }
}
window.addEventListener('error', (e) => reportError(e.error || e.message, `${e.filename || ''}:${e.lineno || ''}`));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
