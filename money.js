// ===== Glow – Pieniądze (przeniesiony tracker finansów 2.0) =====
import {
  S, $, $$, pad, isoDate, todayISO, addDays as addDaysCore, daysInMonth, esc, moneyNum, money, splitMoney, parseAmount,
  MONTH_LOC, MONTH_SHORT, MONTH_GEN, MONTH_NOM, catById, userCol, userDoc, toast, handleDbError, showSheet, hideSheets,
  registerView, render, renderNow, go, pageHead, onCommon, hook, setMonth, changeMonth, loadAll, freshAll, totals, byCategory,
  workShifts, hrs, hFmt, COLORS, APP_VERSION, haptic, ICON,
  rootId, rootCat, subsOf, catLabel, isFixedCat, isTripCat, tripOn, tripCategoryFor, dayDiff as dayDiffCore,
} from './core.js';
import {
  db, addDoc, setDoc, updateDoc, deleteDoc, getDocs, query, where, serverTimestamp, writeBatch, signOutUser,
} from './fs.js';
import { parseBankFile, guessCategory, merchantKey, cleanNote } from './importer.js';
import { TRIP, guessPath as guessPathTree } from './cattree.js';

export { merchantKey };
const signOut = () => signOutUser();
const auth = null;

/** Przejścia z dawnej nawigacji trackera. */
export function goMoney(to) {
  if (['settings', 'categories', 'import'].includes(to)) return go('more', to);
  go('money', to === 'home' ? 'overview' : to);
}

// Dane z Apple Pay / skrótu iOS: ?amount=12,99&merchant=Żabka
const params = new URLSearchParams(location.search);
let pendingPrefill = null;
if (params.has('amount') || params.has('add')) {
  pendingPrefill = { amount: params.get('amount') || '', merchant: (params.get('merchant') || '').trim(), type: params.get('type') === 'income' ? 'income' : 'expense' };
  history.replaceState(null, '', location.pathname + (params.has('demo') ? '?demo' : ''));
}
hook('monthChange', () => {
  if (pendingPrefill && S.ready.cats && S.ready.rules && S.cats.length) { const p = pendingPrefill; pendingPrefill = null; go('money', 'overview'); openTxSheet({ prefill: p }); }
});

// ---------- Widok ----------
const MONEY_TABS = [['overview', 'Przegląd'], ['history', 'Historia'], ['plan', 'Plan'], ['summary', 'Raport']];
export function segmented(items, cur, attr) {
  const i = Math.max(0, items.findIndex(([k]) => k === cur));
  return `<div class="segmented" style="--n:${items.length};--i:${i}" role="tablist"><span class="seg-thumb"></span>${items.map(([k, l]) => `<button role="tab" class="${k === cur ? 'on' : ''}" ${attr}="${k}">${l}</button>`).join('')}</div>`;
}
function monthSwitcher() {
  const n = new Date();
  const cur = S.month.y === n.getFullYear() && S.month.m === n.getMonth();
  return `<div class="month-switch">
    <button class="ms-btn" data-mprev aria-label="Poprzedni miesiąc">${ICON.chevL}</button>
    <button class="ms-label" data-mnow>${MONTH_NOM[S.month.m]} ${S.month.y}${cur ? '' : '<small>wróć do dziś</small>'}</button>
    <button class="ms-btn" data-mnext aria-label="Następny miesiąc">${ICON.chevR}</button>
  </div>`;
}
registerView('money', {
  title: () => 'Pieniądze',
  render() {
    const body = S.money === 'history' ? renderHistory() : S.money === 'plan' ? renderPlan() : S.money === 'summary' ? renderSummary() : renderHome();
    const showMonth = S.money === 'overview' || S.money === 'history';
    return `<div class="page page-money">${pageHead('Pieniądze')}
      <div class="sticky-sub">${segmented(MONEY_TABS, S.money, 'data-msub')}</div>
      ${showMonth ? monthSwitcher() : ''}
      <div class="money-body m-${S.money}">${body}</div></div>`;
  },
  bind(v) {
    bindInvest(v);
    if (S.money === 'history') renderHistoryList();
    v.querySelectorAll('[data-msub]').forEach((b) => b.addEventListener('click', () => { haptic(); go('money', b.dataset.msub); }));
    v.querySelector('[data-mprev]')?.addEventListener('click', () => changeMonth(-1));
    v.querySelector('[data-mnext]')?.addEventListener('click', () => changeMonth(1));
    v.querySelector('[data-mnow]')?.addEventListener('click', () => { const n = new Date(); setMonth(n.getFullYear(), n.getMonth()); });
  },
});
onCommon((v) => bindViewEvents(v));
const addDays = addDaysCore;
const findTx = (id) => S.tx.find((t) => t.id === id) || S.txCur.find((t) => t.id === id) || (S.all || []).find((t) => t.id === id);
function txRow(t) {
  if (t.type === 'transfer') {
    const cash = t.kind === 'cash';
    return `<button class="tx is-transfer" data-tx="${t.id}">
      <span class="tx-ic">${cash ? '💵' : '⇄'}</span>
      <span class="tx-body"><span class="tx-title">${cash ? esc(t.merchant || 'Gotówka') : 'Przelew własny'}</span>
        <span class="tx-sub">${esc(cash ? (t.account || '') : t.merchant || '')}</span></span>
      <span class="tx-amt">${t.amountSign === '+' ? '+' : '−'}${moneyNum(t.amount)}</span>
    </button>`;
  }
  const c = rootCat(t.categoryId);
  const sc = catById(t.categoryId);
  const title = t.merchant || t.note || c.name;
  const note = t.source === 'import' ? cleanNote(t.note) : t.note;
  const cl = catLabel(t.categoryId);
  const sub = t.merchant && note && note !== t.merchant ? `${cl} — ${prettyName(note)}` : cl;
  const src = t.source === 'applepay' ? 'Apple Pay' : t.source === 'bot' ? 'Bot' : t.source === 'manual' ? 'Ręcznie' : (t.account || 'Bank');
  const tag = t.needsReview ? '❓ sprawdź' : t.importId ? `✓ ${t.account || 'bank'}` : `◌ ${src}`;
  const tagCls = t.needsReview ? 'is-review' : t.importId ? 'is-ok' : 'is-quick';
  const NEC = { 5: ['🟢', 'konieczny'], 4: ['🟢', 'potrzebny'], 3: ['🟡', 'w porządku'], 2: ['🟠', 'zachcianka'], 1: ['🔴', 'zbędny'] };
  const nec = t.type === 'expense' && NEC[t.necessity] ? `<span class="tx-nec" title="${esc(NEC[t.necessity][1] + (t.necessityNote ? ' – ' + t.necessityNote : ''))}">${NEC[t.necessity][0]}</span>` : '';
  return `<button class="tx" data-tx="${t.id}">
    <span class="tx-ic" style="--c:${c.color}">${sc.emoji || c.emoji}</span>
    <span class="tx-body"><span class="tx-title">${t.tripId ? '✈️ ' : ''}${nec}${esc(prettyName(title))}</span><span class="tx-sub">${esc(t.necessityNote && t.necessity <= 2 ? `${NEC[t.necessity][1]} · ${t.necessityNote}` : sub)}</span></span>
    <span class="tx-amt ${t.type === 'income' ? 'is-in' : ''}">${t.type === 'income' ? '+' : '−'}${moneyNum(t.amount)}<span class="tx-tag ${tagCls}" title="${t.needsReview ? 'Możliwy duplikat – potwierdź' : t.importId ? 'Potwierdzone wyciągiem z banku' : 'Wpis szybki – potwierdzi go wyciąg z banku'}">${esc(tag)}</span></span>
  </button>`;
}

// "ZABKA Z9925 K.2" -> "Zabka Z9925 K.2"; nazwy pisane wielkimi literami robią się czytelne
function prettyName(s) {
  if (!s || s !== s.toUpperCase() || s.length < 4) return s;
  return s.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}

function trendHTML() {
  const data = S.trend || [];
  if (!data.length) return '<p class="quiet">Ładuję…</p>';
  const max = Math.max(...data.map((d) => d.exp), 1);
  const withExp = data.filter((d) => d.exp);
  const avg = withExp.length ? withExp.reduce((s, d) => s + d.exp, 0) / withExp.length : 0;
  const top = data.reduce((a, d) => (d.exp > a.exp ? d : a), data[0]);
  const cur = data.find((d) => d.y === S.month.y && d.m === S.month.m);
  const k = (g) => (g >= 100000 ? `${(g / 100000).toFixed(1).replace('.', ',')}k` : `${Math.round(g / 100)}`);
  return `<div class="trend-facts">
      ${cur ? `<div><small>${MONTH_NOM[cur.m]}</small><b>${moneyNum(cur.exp)}</b></div>` : ''}
      <div><small>Średnio</small><b>${moneyNum(Math.round(avg))}</b></div>
      <div><small>Najwięcej (${MONTH_SHORT[top.m]})</small><b>${moneyNum(top.exp)}</b></div>
    </div>
    <div class="trend2">
      ${avg ? `<span class="trend2-avg" style="bottom:calc(20px + 154px * ${(avg / max).toFixed(4)})"><i>śr.</i></span>` : ''}
      ${data.map((d) => {
        const on = d.y === S.month.y && d.m === S.month.m;
        return `<button class="trend2-col ${on ? 'is-cur' : ''} ${d.exp > avg * 1.15 ? 'is-high' : ''}" data-month="${d.y}-${d.m}" aria-label="${MONTH_NOM[d.m]} ${d.y}: ${money(d.exp)}">
          <span class="trend2-v">${d.exp ? k(d.exp) : ''}</span>
          <span class="trend2-bar" style="height:${Math.max(2, (d.exp / max) * 100)}%"></span>
          <span class="trend2-l">${MONTH_SHORT[d.m]}</span>
        </button>`;
      }).join('')}
    </div>
    <p class="quiet small">Kwoty w zł (k = tysiące). Ciemniejsze słupki: miesiące powyżej średniej. Kliknij słupek, żeby przejść do miesiąca.</p>`;
}

// ---------- Do potwierdzenia (możliwe duplikaty) i tryb wyjazdu ----------
function reviewHTML() {
  const list = [...S.txCur, ...S.tx].filter((t, i, a) => t.needsReview && !t.importId && a.findIndex((x) => x.id === t.id) === i);
  if (!list.length) return '';
  const pool = [...S.txCur, ...S.tx, ...(S.all || [])];
  return `<section class="panel panel-review">
    <div class="panel-head"><h2>❓ Do potwierdzenia<small class="h-note">czy to ta sama płatność co z banku?</small></h2></div>
    ${list.slice(0, 5).map((q) => { const b = pool.find((x) => x.id === q.reviewWith); return `<div class="rv-row">
      <div class="rv-pair"><span><small>Twój wpis</small><b>${moneyNum(q.amount)} zł</b> ${esc(prettyName(q.merchant || q.note || catLabel(q.categoryId)))} · ${fmtDay(q.date)}</span>
      ${b ? `<span><small>Z banku</small><b>${moneyNum(b.amount)} zł</b> ${esc(prettyName(b.merchant || b.note || ''))} · ${fmtDay(b.date)}</span>` : ''}</div>
      <div class="rv-actions"><button class="btn btn-small btn-primary" data-rvsame="${q.id}">Ta sama</button><button class="btn btn-small" data-rvsep="${q.id}">Osobne</button></div>
    </div>`; }).join('')}
  </section>`;
}
async function resolveReview(id, same) {
  const pool = [...S.txCur, ...S.tx, ...(S.all || [])];
  const q = pool.find((x) => x.id === id); if (!q) return;
  const b = pool.find((x) => x.id === q.reviewWith);
  try {
    if (same && b) {
      const bank = b.importId ? b : q, other = b.importId ? q : b;
      await updateDoc(userDoc('transactions', bank.id), { categoryId: other.categoryId || bank.categoryId, ...(other.necessity ? { necessity: other.necessity, necessityNote: other.necessityNote || '' } : {}), note: bank.note || other.note || '', needsReview: false, reviewWith: null, mergedFrom: other.id, status: 'confirmed' });
      await deleteDoc(userDoc('transactions', other.id));
      toast('Scalone – zostaje wpis z banku ✓');
    } else {
      await updateDoc(userDoc('transactions', q.id), { needsReview: false, reviewWith: null, reviewDone: true });
      if (b) await updateDoc(userDoc('transactions', b.id), { needsReview: false, reviewWith: null });
      toast('Zostają dwie osobne płatności');
    }
    S.allLoadedAt = 0; freshAll();
  } catch (e) { handleDbError(e); }
}
function tripBannerHTML() {
  const t = tripOn(todayISO()) || S.trips.find((x) => x.from > todayISO() && dayDiffCore(todayISO(), x.from) <= 7);
  if (!t) return '';
  const now = t.from <= todayISO();
  const spent = [...S.txCur, ...S.tx].filter((x, i, a) => x.tripId === t.id && a.findIndex((y) => y.id === x.id) === i).reduce((s, x) => s + x.amount, 0);
  return `<section class="trip-banner"><span class="trip-ic">✈️</span><div><b>${now ? 'Tryb wyjazdu' : 'Wkrótce wyjazd'}: ${esc(t.name || 'Wyjazd')}</b>
    <small>${fmtDay(t.from)} – ${t.to ? fmtDay(t.to) : 'do odwołania'}${now ? ` · na wyjeździe ${moneyNum(spent)} zł · wydatki z tych dni idą do kategorii Wyjazd` : ''}</small></div></section>`;
}

function renderHome() {
  const { exp, inc, bal } = totals(S.tx);
  const n = new Date();
  const isCurrent = S.month.y === n.getFullYear() && S.month.m === n.getMonth();
  // bieżący miesiąc porównujemy z tym samym okresem poprzedniego
  const prev = totals(isCurrent ? S.prevTx.filter((t) => +t.date.slice(8, 10) <= n.getDate()) : S.prevTx);
  const days = isCurrent ? n.getDate() : daysInMonth(S.month.y, S.month.m);
  const pm = (S.month.m + 11) % 12;
  let delta = '';
  if (prev.exp > 0 && exp > 0) {
    const pct = Math.round(((exp - prev.exp) / prev.exp) * 100);
    delta = pct === 0 ? `Tyle samo co w ${MONTH_LOC[pm]}${isCurrent ? ' do tego dnia' : ''}`
      : `O ${Math.abs(pct)}% ${pct > 0 ? 'więcej' : 'mniej'} niż w ${MONTH_LOC[pm]}${isCurrent ? ` do ${n.getDate()}. dnia` : ''}`;
  }
  const cats = byCategory(S.tx);
  const strip = cats.map(({ cat, sum, id }) => `<span class="strip-seg" data-fcatgo="${id}" style="flex:${sum};--c:${cat.color}" title="${esc(cat.name)}: ${money(sum)}"></span>`).join('');
  const catRows = cats.map(({ cat, sum, id }) => `
    <button class="cat-row" data-fcatgo="${id}">
      <span class="dot" style="--c:${cat.color}"></span>
      <span class="cat-row-name">${cat.emoji} ${esc(cat.name)}</span>
      <span class="cat-row-pct">${Math.max(1, Math.round((sum / (exp || 1)) * 100))}%</span>
      <span class="cat-row-amt">${moneyNum(sum)}</span>
    </button>`).join('');
  const recent = S.tx.filter((t) => t.type !== 'transfer').slice(0, 5);

  return `<div class="home"><div class="home-col">
    ${reminderHTML()}
    <section class="hero">
      <p class="hero-label">Wydane w ${MONTH_LOC[S.month.m]}</p>
      <p class="hero-amount">${splitMoney(exp)}<span class="cur">zł</span></p>
      ${delta ? `<p class="hero-delta ${exp > prev.exp ? 'is-up' : 'is-down'}">${delta}</p>` : ''}
      <dl class="hero-stats">
        <div><dt>Wpływy</dt><dd class="is-in">${moneyNum(inc)}</dd></div>
        <div><dt>Bilans miesiąca</dt><dd class="${bal >= 0 ? 'is-in' : 'is-warn'}">${bal < 0 ? '−' : '+'}${moneyNum(Math.abs(bal))}</dd></div>
        <div><dt>Średnio dziennie</dt><dd>${moneyNum(Math.round(exp / days))}</dd></div>
      </dl>
    </section>
    ${reviewHTML()}
    ${tripBannerHTML()}
    ${limitsHTML()}
    ${upcomingHTML()}
    ${goalsMiniHTML()}
    ${assetsHTML()}
    ${investHTML()}
    ${networthHTML()}
    </div><div class="home-col">
    <section class="panel panel-cats">
      <h2>Na co poszło</h2>
      ${cats.length ? `<div class="strip">${strip}</div><div class="cat-rows">${catRows}</div>`
        : '<p class="quiet">W tym miesiącu nie ma jeszcze wydatków. Dodaj pierwszy przyciskiem „Dodaj”.</p>'}
    </section>
    <section class="panel panel-recent">
      <div class="panel-head"><h2>Ostatnie operacje</h2>${S.tx.length > 5 ? '<button class="text-btn" data-goto="history">Wszystkie</button>' : ''}</div>
      ${recent.length ? `<div class="tx-list">${recent.map(txRow).join('')}</div>`
        : '<p class="quiet">Brak operacji w tym miesiącu.</p>'}
    </section>
    ${detectedSubsHTML()}
  </div></div>`;
}

function renderHistory() {
  const ids = [...new Set(S.tx.filter((t) => t.type !== 'transfer').map((t) => rootId(t.categoryId)))];
  const usedCats = ids.map(catById);
  return `<div class="page">
    <input class="search" id="h-search" type="search" placeholder="Szukaj sklepu, notatki, kategorii" value="${esc(S.filter.q)}">
    <div class="chips">
      ${[['all', 'Wszystko'], ['expense', 'Wydatki'], ['income', 'Wpływy'], ['transfer', 'Przelewy własne']].map(([k, l]) =>
        `<button class="chip ${S.filter.type === k ? 'is-on' : ''}" data-ftype="${k}">${l}</button>`).join('')}
    </div>
    ${ids.length > 1 ? `<div class="chips">
      <button class="chip ${!S.filter.cat ? 'is-on' : ''}" data-fcat="">Każda kategoria</button>
      ${ids.map((id, i) => `<button class="chip ${S.filter.cat === id ? 'is-on' : ''}" data-fcat="${id}">${usedCats[i].emoji} ${esc(usedCats[i].name)}</button>`).join('')}
    </div>` : ''}
    <div id="h-list"></div></div>`;
}

function renderHistoryList() {
  const box = $('#h-list');
  if (!box) return;
  const q = merchantKey(S.filter.q);
  const list = S.tx.filter((t) =>
    (S.filter.type === 'all' || t.type === S.filter.type) &&
    (!S.filter.cat || t.categoryId === S.filter.cat || rootId(t.categoryId) === S.filter.cat) &&
    (!q || merchantKey(`${t.note || ''} ${t.merchant || ''} ${catLabel(t.categoryId)}`).includes(q)));
  if (!list.length) {
    box.innerHTML = '<p class="quiet">Nic nie pasuje do filtrów. Zmień miesiąc albo wyczyść wyszukiwanie.</p>';
    return;
  }
  const { exp, inc } = totals(list);
  let html = `<p class="sum-line"><span>${list.length} operacji</span><span>wydatki <b>${moneyNum(exp)}</b></span>${inc ? `<span>wpływy <b class="is-in">${moneyNum(inc)}</b></span>` : ''}</p><div class="tx-list">`;
  let lastDate = null;
  for (const t of list) {
    if (t.date !== lastDate) {
      lastDate = t.date;
      const dayExp = list.filter((x) => x.date === t.date && x.type === 'expense').reduce((s, x) => s + x.amount, 0);
      const d = new Date(t.date + 'T12:00:00');
      const dl = t.date === todayISO() ? 'Dziś' : d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
      html += `<div class="day-head"><span>${dl}</span><span>${dayExp ? '−' + moneyNum(dayExp) : ''}</span></div>`;
    }
    html += txRow(t);
  }
  box.innerHTML = html + '</div>';
  box.querySelectorAll('[data-tx]').forEach((b) => b.addEventListener('click', () => openTxSheet({ tx: findTx(b.dataset.tx) })));
}

function renderCategories() {
  const sums = new Map();
  S.tx.forEach((t) => { sums.set(t.categoryId, (sums.get(t.categoryId) || 0) + t.amount); const r = rootId(t.categoryId); if (r !== t.categoryId) sums.set(r, (sums.get(r) || 0) + t.amount); });
  const block = (type, title) => {
    const roots = S.cats.filter((c) => c.type === type && !c.hidden && !c.parentId);
    const list = roots.flatMap((r) => [r, ...subsOf(r.id).map((s) => ({ ...s, isSub: true }))]);
    return `<section class="panel">
      <div class="panel-head"><h2>${title}</h2><button class="text-btn" data-newcat="${type}">Dodaj</button></div>
      <div class="cat-list">${list.map((c) => `
        <button class="cat-item ${c.isSub ? 'is-sub' : ''}" data-cat="${c.id}">
          <span class="tx-ic" style="--c:${c.color}">${c.emoji}</span>
          <span class="cat-item-name">${esc(c.name)}${c.fixed ? ' <small class="quiet">· stałe, poza limitami</small>' : ''}</span>
          <span class="cat-item-sum">${sums.get(c.id) ? moneyNum(sums.get(c.id)) : ''}</span>
        </button>`).join('')}</div></section>`;
  };
  const hidden = S.cats.filter((c) => c.hidden);
  return `<div class="page"><p class="quiet">Kwoty dotyczą miesiąca: ${MONTH_NOM[S.month.m].toLowerCase()} ${S.month.y}. Kliknij kategorię, żeby zmienić nazwę, ikonę, kolor albo kategorię nadrzędną. Podkategorie są wcięte.</p>
    <div class="two-col">${block('expense', 'Wydatki')}${block('income', 'Wpływy')}</div>
    ${hidden.length ? `<section class="panel"><h2>Ukryte</h2><div class="cat-list">${hidden.map((c) => `
      <button class="cat-item is-hidden" data-cat="${c.id}">
        <span class="tx-ic" style="--c:${c.color}">${c.emoji}</span><span class="cat-item-name">${esc(c.name)}</span><span class="cat-item-sum">Przywróć</span>
      </button>`).join('')}</div></section>` : ''}</div>`;
}

function bindViewEvents(v) {
  v.querySelectorAll('[data-tx]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openTxSheet({ tx: findTx(b.dataset.tx) }); }));
  v.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => goMoney(b.dataset.goto)));
  v.querySelectorAll('[data-ftype]').forEach((b) => b.addEventListener('click', () => { S.filter.type = b.dataset.ftype; render(); }));
  v.querySelectorAll('[data-fcatgo]').forEach((b) => b.addEventListener('click', () => {
    S.filter = { type: 'all', cat: b.dataset.fcatgo, q: '' };
    goMoney('history');
  }));
  v.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => {
    const [yy, mm] = b.dataset.month.split('-').map(Number);
    if (yy === S.month.y && mm === S.month.m) return;
    setMonth(yy, mm);
  }));
  v.querySelectorAll('[data-fcat]').forEach((b) => b.addEventListener('click', () => { S.filter.cat = b.dataset.fcat || null; render(); }));
  const s = v.querySelector('#h-search');
  if (s) s.addEventListener('input', () => { S.filter.q = s.value; renderHistoryList(); });
  v.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => openCatSheet(S.cats.find((c) => c.id === b.dataset.cat))));
  v.querySelectorAll('[data-newcat]').forEach((b) => b.addEventListener('click', () => openCatSheet(null, b.dataset.newcat)));
  v.querySelector('#btn-logout')?.addEventListener('click', () => signOut(auth));
  v.querySelector('#btn-export')?.addEventListener('click', exportData);
  v.querySelector('#btn-import')?.addEventListener('click', () => v.querySelector('#import-file').click());
  v.querySelector('#import-file')?.addEventListener('change', (e) => startImport([...e.target.files]));
  v.querySelector('#own-name')?.addEventListener('change', (e) => {
    S.ownName = e.target.value.trim();
    setDoc(userDoc('meta', 'settings'), { ownName: S.ownName }, { merge: true }).catch(handleDbError);
  });
  if (S.tab === 'more' && S.more === 'import') bindImport(v);
  if (S.tab === 'money' && S.money === 'plan') bindPlan(v);
  bindExtras(v);
  v.querySelectorAll('[data-rvsame]').forEach((b) => b.addEventListener('click', () => resolveReview(b.dataset.rvsame, true)));
  v.querySelectorAll('[data-rvsep]').forEach((b) => b.addEventListener('click', () => resolveReview(b.dataset.rvsep, false)));
  v.querySelector('#sum-from')?.addEventListener('change', (e) => { S.sumRange = { ...(S.sumRange || {}), from: e.target.value }; render(); });
  v.querySelector('#sum-to')?.addEventListener('change', (e) => { S.sumRange = { ...(S.sumRange || {}), to: e.target.value }; render(); });
  v.querySelectorAll('[data-gosum]').forEach((b) => b.addEventListener('click', () => goMoney('summary')));
  v.querySelectorAll('[data-asset]').forEach((b) => b.addEventListener('click', () => openAssetSheet(S.assets.find((a) => a.id === b.dataset.asset))));
  v.querySelectorAll('[data-rec]').forEach((b) => b.addEventListener('click', (e) => { if (e.target.closest('[data-tx],[data-paynow]')) return; openRecSheet(S.recurring.find((r) => r.id === b.dataset.rec)); }));
  v.querySelectorAll('[data-newrec]').forEach((b) => b.addEventListener('click', () => openRecSheet(null)));
  v.querySelectorAll('[data-newasset]').forEach((b) => b.addEventListener('click', () => openAssetSheet(null)));
  v.querySelectorAll('[data-goimport]').forEach((b) => b.addEventListener('click', () => { goMoney('settings'); setTimeout(() => $('#import-file')?.click(), 50); }));
  v.querySelectorAll('[data-period]').forEach((b) => b.addEventListener('click', () => { S.sumPeriod = b.dataset.period; render(); }));
  v.querySelectorAll('[data-gocats]').forEach((b) => b.addEventListener('click', () => goMoney('categories')));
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
    `<button class="cat-btn ${c.id === curRoot ? 'active' : ''}" data-id="${c.id}"><span class="e">${c.emoji}</span>${esc(c.name)}</button>`).join('');
  $('#tx-cats').querySelectorAll('.cat-btn').forEach((b) => b.addEventListener('click', () => {
    haptic();
    TX.cat = b.dataset.id;
    renderTxCats();
  }));
  const subs = curRoot ? subsOf(curRoot) : [];
  $('#tx-subs').innerHTML = subs.length ? `<button class="sub-chip ${TX.cat === curRoot ? 'active' : ''}" data-sid="${curRoot}">Ogólnie</button>` + subs.map((s) =>
    `<button class="sub-chip ${s.id === TX.cat ? 'active' : ''}" data-sid="${s.id}">${s.emoji} ${esc(s.name)}</button>`).join('') : '';
  $('#tx-subs').classList.toggle('hidden', !subs.length);
  $('#tx-subs').querySelectorAll('[data-sid]').forEach((b) => b.addEventListener('click', () => { haptic(); TX.cat = b.dataset.sid; renderTxCats(); }));
  const date = $('#tx-date').value || todayISO();
  const trip = TX.type === 'expense' && tripOn(date);
  const tripTo = trip && TX.cat && !isTripCat(TX.cat) ? tripCategoryFor(TX.cat) : null;
  $('#tx-trip').textContent = trip ? `✈️ ${trip.name || 'Wyjazd'}: ${tripTo ? `zapiszę jako ${catLabel(tripTo)}` : 'wydatki z tych dni trafiają do kategorii Wyjazd'}` : '';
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
  hint.textContent = TX.merchant ? `📍 ${TX.merchant}` + (prefill?.merchant ? ', z Apple Pay' : '') : '';
  hint.classList.toggle('hidden', !TX.merchant);
  $('#tx-delete').classList.toggle('hidden', !tx);
  const fixedR = tx && S.recurring.find((r) => recMatches(r, tx));
  const nf = $('#tx-notfixed');
  nf.classList.toggle('hidden', !fixedR && !tx?.notFixed);
  nf.textContent = tx?.notFixed ? 'Przywróć dopasowanie do stałych opłat' : fixedR ? `To nie jest „${fixedR.name}” (nie stała opłata)` : '';
  setTxType(tx?.type === 'transfer' ? 'expense' : tx?.type || prefill?.type || 'expense');
  if (tx?.type === 'transfer') { hint.textContent = '⇄ To był przelew własny / gotówka. Wybierz kategorię, żeby liczyć go jako wydatek lub przychód.'; hint.classList.remove('hidden'); }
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
  if (!amount) { toast('Wpisz kwotę'); $('#tx-amount').focus(); return; }
  if (!TX.cat) { toast('Wybierz kategorię'); return; }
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
      toast('Zaktualizowano ✓');
    } else {
      // zapis bez czekania na serwer (działa też offline)
      addDoc(userCol('transactions'), { ...data, source: TX.merchant ? 'applepay' : 'manual', status: 'quick', createdAt: serverTimestamp() }).catch(handleDbError);
      toast(`Dodano ${TX.type === 'income' ? '+' : '−'}${money(amount)} ✓`);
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
  try { await updateDoc(userDoc('transactions', t.id), { notFixed, fixedOf: null }); t.notFixed = notFixed; S.allLoadedAt = 0; freshAll(); toast(notFixed ? 'Odpięte od stałych opłat – liczy się jako zwykły wydatek' : 'Przywrócone'); render(); } catch (e) { handleDbError(e); }
});
$('#tx-delete').addEventListener('click', async () => {
  if (!TX.editing) return;
  if (!confirm('Usunąć tę transakcję?')) return;
  hideSheets();
  try { await deleteDoc(userDoc('transactions', TX.editing.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
});

// --- Kategoria ---
const CAT = { editing: null, type: 'expense', color: COLORS[5] };

function renderColors() {
  $('#cat-colors').innerHTML = COLORS.map((c) => `<button class="color-dot ${c === CAT.color ? 'active' : ''}" style="background:${c}" data-c="${c}"></button>`).join('');
  $('#cat-colors').querySelectorAll('.color-dot').forEach((b) => b.addEventListener('click', () => { CAT.color = b.dataset.c; renderColors(); }));
}
function setCatType(type) {
  CAT.type = type;
  document.querySelectorAll('#cat-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  if ($('#cat-limit-row')) syncCatLimit();
}
document.querySelectorAll('#cat-type button').forEach((b) => b.addEventListener('click', () => setCatType(b.dataset.type)));

function openCatSheet(cat, type = 'expense') {
  CAT.editing = cat;
  CAT.color = cat?.color || COLORS[Math.floor(Math.random() * COLORS.length)];
  $('#cat-sheet-title').textContent = cat ? 'Edytuj kategorię' : 'Nowa kategoria';
  $('#cat-emoji').value = cat?.emoji || '';
  $('#cat-name').value = cat?.name || '';
  setCatType(cat?.type || type);
  renderColors();
  const roots = S.cats.filter((c) => !c.parentId && c.id !== cat?.id && !c.hidden);
  $('#cat-parent').innerHTML = `<option value="">— brak (kategoria główna) —</option>` + roots.filter((c) => c.type === (cat?.type || type)).map((c) => `<option value="${c.id}" ${cat?.parentId === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('');
  $('#cat-parent').disabled = !!(cat && subsOf(cat.id).length);
  const del = $('#cat-delete');
  del.classList.toggle('hidden', !cat);
  del.textContent = cat?.hidden ? 'Przywróć' : 'Ukryj (dane zostają)';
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
  if (!name) { toast('Podaj nazwę'); return; }
  const parentId = $('#cat-parent').value || null;
  const data = { name, emoji: $('#cat-emoji').value.trim() || '🏷️', color: CAT.color, type: CAT.type, parentId };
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
    toast('Zapisano kategorię ✓');
  } catch (e) { handleDbError(e); }
});
$('#cat-delete').addEventListener('click', async () => {
  if (!CAT.editing) return;
  const hidden = !CAT.editing.hidden;
  hideSheets();
  try {
    await updateDoc(userDoc('categories', CAT.editing.id), { hidden });
    toast(hidden ? 'Kategoria ukryta (dane zostają)' : 'Kategoria przywrócona');
  } catch (e) { handleDbError(e); }
});

// Usuń kategorię na zawsze: operacje przechodzą do kategorii nadrzędnej (podkategoria) albo do „Inne”,
// podkategorie razem z nią, znikają też reguły sklepów i limit.
$('#cat-remove').addEventListener('click', async () => {
  const cat = CAT.editing; if (!cat) return;
  const ids = [cat.id, ...subsOf(cat.id).map((c) => c.id)];
  const target = cat.parentId || S.cats.find((c) => !c.parentId && c.name === 'Inne' && c.type === cat.type)?.id || null;
  const targetName = target ? catById(target).name : 'bez kategorii';
  let txs;
  try { txs = (await getDocs(query(userCol('transactions'), where('categoryId', 'in', ids.slice(0, 30))))).docs; } catch (e) { handleDbError(e); return; }
  const subN = ids.length - 1;
  if (!confirm(`Usunąć kategorię „${cat.name}”${subN ? ` razem z ${subN} podkategoriami` : ''}?\n\n${txs.length} operacji przejdzie do „${targetName}”. Tego nie da się cofnąć.`)) return;
  hideSheets();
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
      S.plan.targets = targets; await savePlan();
    }
    S.allLoadedAt = 0; freshAll();
    toast(`Usunięto „${cat.name}” · ${txs.length} operacji → ${targetName}`);
  } catch (e) { handleDbError(e); }
});

// ---------- Majątek ----------
const assetSort = (a, b) => (a.kind === b.kind ? (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name) : a.kind === 'account' ? -1 : 1);
const fmtDay = (iso) => iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }) : '';

const pctFmt = (x) => (Math.round(x * 1000) / 10).toFixed(1).replace('.', ',');
function invDiffHTML(diff, base) {
  if (diff == null) return '';
  const cls = diff > 0 ? 'is-in' : diff < 0 ? 'is-warn' : 'quiet';
  return `<span class="${cls}">${diff < 0 ? '−' : '+'}${moneyNum(Math.abs(diff))} zł${base ? ` (${diff < 0 ? '−' : '+'}${pctFmt(Math.abs(diff) / base)}%)` : ''}</span>`;
}
// ---------- Salda na bieżąco ----------
// Saldo z ostatniego wyciągu + wszystko, co wydarzyło się po nim. Operacje bez konta (szybkie wpisy z Apple Pay,
// Discorda, ręczne) trafiają na konto „główne”, a stałe opłaty na konto wskazane przy opłacie (domyślnie „subskrypcje”).
const ROLE_LABEL = { main: 'główne', subs: 'subskrypcje', save: 'oszczędności' };
export function liveAccounts() {
  const accs = S.assets.filter((a) => a.kind === 'account' && a.value != null);
  const main = accs.find((a) => a.role === 'main') || null;
  const subs = accs.find((a) => a.role === 'subs') || main;
  const byName = new Map(accs.map((a) => [a.name, a]));
  const per = new Map(accs.map((a) => [a.id, { a, start: a.value, asOf: (a.asOf || todayISO()).slice(0, 10), delta: 0, n: 0, due: 0 }]));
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
    p.delta += sign * (t.amount || 0); p.n++;
  }
  // stałe opłaty, które jeszcze zejdą w tym miesiącu
  const n = new Date();
  if (S.month.y === n.getFullYear() && S.month.m === n.getMonth()) {
    upcomingList().filter((x) => !x.paid).forEach((x) => {
      const acc = (x.r.accountId && per.get(x.r.accountId)?.a) || subs;
      if (acc) per.get(acc.id).due += x.amount;
    });
  }
  const list = [...per.values()].map((p) => ({ ...p, now: p.start + p.delta, after: p.start + p.delta - p.due }));
  return { list, total: list.reduce((s, p) => s + p.now, 0), due: list.reduce((s, p) => s + p.due, 0), main, subs };
}

function assetsHTML() {
  const accounts = S.assets.filter((a) => a.kind === 'account').sort(assetSort);
  const inv = S.assets.filter((a) => a.kind !== 'account').sort(assetSort);
  const live = liveAccounts();
  const liveOf = new Map(live.list.map((p) => [p.a.id, p]));
  const cash = live.total;
  const invSum = inv.reduce((s, a) => s + (assetValue(a) || 0), 0);
  const accRow = (a) => {
    const p = liveOf.get(a.id);
    if (!p) return `<button class="asset-row" data-asset="${a.id}"><span class="asset-ic">${a.emoji || '🏦'}</span><span class="tx-body"><span class="tx-title">${esc(a.name)}</span><span class="tx-sub">Kliknij, żeby wpisać saldo</span></span><span class="asset-val">—</span></button>`;
    const src = `${a.auto ? 'wyciąg' : 'wpisane'} ${fmtDay(p.asOf)}: ${moneyNum(p.start)}`;
    return `<button class="asset-row acc-row" data-asset="${a.id}">
      <span class="asset-ic">${a.emoji || '🏦'}</span>
      <span class="tx-body"><span class="tx-title">${esc(a.name)}${a.role ? `<em class="acc-role">${ROLE_LABEL[a.role]}</em>` : ''}</span>
        ${p.due && p.after < 0 ? `<span class="tx-sub acc-due is-warn">brakuje ${moneyNum(-p.after)} zł na stałe opłaty – dorzuć</span>` : p.due ? `<span class="tx-sub">po opłatach zostanie ${moneyNum(p.after)}</span>` : `<span class="tx-sub" title="${esc(src)}">${fmtDay(p.asOf)}${p.n ? ` + ${p.n} wpisy` : ''}</span>`}</span>
      <span class="asset-val">${p.now < 0 ? '−' : ''}${moneyNum(Math.abs(p.now))}</span></button>`;
  };
  return `<section class="panel panel-assets">
    <div class="panel-head"><h2>Na kontach</h2><button class="text-btn" data-newasset>Dodaj</button></div>
    <p class="assets-total">${splitMoney(cash)}<span class="cur">zł</span></p>
    ${live.main ? '' : '<p class="quiet small acc-note">Ustaw konto główne (kliknij konto → Rola).</p>'}
    ${accounts.map(accRow).join('') || '<p class="quiet">Zaimportuj wyciąg albo dodaj konto ręcznie.</p>'}
    ${inv.length ? `<div class="networth"><span>Razem z inwestycjami</span><b>${moneyNum(cash + invSum)} zł</b></div>` : ''}
  </section>`;
}

// ---------- Majątek netto w czasie (wycena serwera raz dziennie: glowup_networth) ----------
function networthHTML() {
  const H = S.networth || [];
  if (!H.length) return '';
  const last = H[H.length - 1];
  const at = (days) => { const iso = addDays(last.date, -days); return [...H].reverse().find((h) => h.date <= iso && h.date < last.date) || null; };
  const ch = (days) => { const p = at(days); return p?.total ? last.total - p.total : null; };
  const chip = (d, l) => (d == null ? '' : `<span class="${d >= 0 ? 'is-in' : 'is-warn'}">${l} ${d < 0 ? '−' : '+'}${moneyNum(Math.abs(d))}</span>`);
  const pts = H.slice(-120);
  const W = 640, Ht = 150, P = { l: 6, r: 6, t: 10, b: 20 };
  const vals = pts.map((h) => h.total), min = Math.min(...vals), max = Math.max(...vals);
  const x = (i) => P.l + (pts.length < 2 ? 0.5 : i / (pts.length - 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - min) / (max - min || 1)) * (Ht - P.t - P.b);
  const line = pts.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.total).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts.length - 1).toFixed(1)} ${Ht - P.b} L${x(0).toFixed(1)} ${Ht - P.b} Z`;
  const fd = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
  const parts = [['💵 Gotówka', last.cash], ['📈 XTB', last.parts?.xtb], ['🔫 Skiny CS2', last.parts?.steam],
    ...Object.entries(last.parts || {}).filter(([k]) => !['xtb', 'steam'].includes(k)).map(([k, v]) => [k, v])].filter(([, v]) => v != null);
  return `<section class="panel panel-networth">
    <div class="panel-head"><h2>Majątek netto</h2><span class="quiet small">wycena ${fd(last.date)}</span></div>
    <p class="assets-total">${splitMoney(last.total)}<span class="cur">zł</span></p>
    <p class="nw-chg small">${[chip(ch(1), '1 d'), chip(ch(7), '7 d'), chip(ch(30), '30 d'), chip(ch(365), 'rok')].filter(Boolean).join(' · ') || '<span class="quiet">zmiany pojawią się od jutra</span>'}</p>
    ${pts.length > 1 ? `<svg class="nw-chart" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Majątek netto w czasie">
      <path d="${area}" class="nw-area"/><path d="${line}" class="nw-line"/>
      <circle cx="${x(pts.length - 1)}" cy="${y(last.total)}" r="4" class="nw-dot"/>
      <text x="${P.l}" y="${Ht - 5}">${fd(pts[0].date)}</text><text x="${W - P.r}" y="${Ht - 5}" text-anchor="end">${fd(last.date)}</text>
    </svg>` : ''}
    <div class="nw-parts">${parts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${moneyNum(v)}</b><i style="width:${last.total > 0 ? Math.max(0, Math.min(100, (v / last.total) * 100)) : 0}%"></i></div>`).join('')}</div>
  </section>`;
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
export function investDays(feed, docs) {
  return docs.map((d) => (feed === 'steam' ? { date: d.date, v: topOfDay(d.items).reduce((s, i) => s + i.v, 0), items: topOfDay(d.items) } : { date: d.date, v: d.value, items: d.items || [] }))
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
  const st = INV[a.feed], key = `${a.id}|${a.feedAt || a.asOf}`;
  if (st.key === key) return;
  st.key = key; if (!st.days) st.state = 'loading';
  try {
    const s = await getDocs(query(userCol('assets', a.id, 'history'), where('date', '>=', addDays(todayISO(), -400))));
    st.days = investDays(a.feed, s.docs.map((d) => d.data())); st.items = itemSeries(st.days); st.state = 'ok';
  } catch { st.state = 'error'; }
  render();
}
const signed = (d, p) => `<span class="${d >= 0 ? 'is-in' : 'is-warn'}">${d < 0 ? '−' : '+'}${moneyNum(Math.round(Math.abs(d)))}${p == null ? '' : ` (${d < 0 ? '−' : '+'}${pctFmt(Math.abs(p))}%)`}</span>`;
function spark(pts) {
  if (pts.length < 2) return '<span class="inv-spark"></span>';
  const v = pts.slice(-120).map((p) => p.unit), min = Math.min(...v), max = Math.max(...v), W = 60, H = 26;
  const d = v.map((y, i) => `${i ? 'L' : 'M'}${(2 + (i / (v.length - 1)) * (W - 4)).toFixed(1)} ${(max === min ? H / 2 : 3 + (1 - (y - min) / (max - min)) * (H - 6)).toFixed(1)}`).join(' ');
  return `<svg class="inv-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}" class="nw-line"/></svg>`;
}
const CH = { W: 640, H: 190, l: 8, r: 8, t: 26, b: 28 };
function invChart(days, feed) {
  const pts = days.slice(-120), last = pts[pts.length - 1];
  if (pts.length < 2) return '<p class="quiet small inv-wait">Wykres pojawi się po drugiej dziennej wycenie.</p>';
  const v = pts.map((d) => d.v), min = Math.min(...v), max = Math.max(...v);
  const x = (i) => CH.l + (i / (pts.length - 1)) * (CH.W - CH.l - CH.r), y = (n) => (max === min ? CH.H / 2 : CH.t + (1 - (n - min) / (max - min)) * (CH.H - CH.t - CH.b));
  const line = pts.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.v).toFixed(1)}`).join(' ');
  const dots = pts.length <= 31 ? pts.slice(0, -1).map((d, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(d.v).toFixed(1)}" r="3" class="nw-dot"/>`).join('') : '';
  return `<div class="inv-chart" data-invchart="${feed}"><p class="inv-tip small" aria-live="polite">${invTip(pts, pts.length - 1)}</p>
    <svg class="nw-chart" viewBox="0 0 ${CH.W} ${CH.H}" role="img" aria-label="Wartość dzień po dniu, od ${moneyNum(min)} do ${moneyNum(max)} zł">
      <path d="${line} L${x(pts.length - 1).toFixed(1)} ${CH.H - CH.b} L${x(0).toFixed(1)} ${CH.H - CH.b} Z" class="nw-area"/><path d="${line}" class="nw-line"/>${dots}
      <line class="inv-cur" x1="-9" x2="-9" y1="${CH.t}" y2="${CH.H - CH.b}"/><circle cx="${x(pts.length - 1).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="5" class="nw-dot inv-dot"/>
      <text x="${CH.l}" y="${CH.H - 5}">${fmtDay(pts[0].date)}</text><text x="${CH.W - CH.r}" y="${CH.H - 5}" text-anchor="end">${fmtDay(last.date)}</text>
    </svg></div>`;
}
function invTip(pts, i) {
  const p = pts[i], prev = pts[i - 1];
  return `<b>${fmtDay(p.date)}</b> · ${moneyNum(p.v)} zł${prev ? ` · ${signed(p.v - prev.v, prev.v ? (p.v - prev.v) / prev.v : null)}` : ''}`;
}
/** Palec albo mysz po wykresie pokazuje wartość i zmianę z danego dnia. */
function bindInvest(v) {
  v.querySelectorAll('[data-inv]').forEach((b) => b.addEventListener('click', () => { const st = INV[b.dataset.inv]; st.open = !st.open; render(); }));
  v.querySelectorAll('[data-invchart]').forEach((box) => {
    const pts = INV[box.dataset.invchart].days.slice(-120), svg = box.querySelector('svg'), tip = box.querySelector('.inv-tip'), dot = box.querySelector('.inv-dot'), cur = box.querySelector('.inv-cur');
    const vals = pts.map((d) => d.v), min = Math.min(...vals), max = Math.max(...vals);
    const show = (e) => {
      const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * CH.W;
      const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - CH.l) / (CH.W - CH.l - CH.r)) * (pts.length - 1))));
      const x = CH.l + (i / (pts.length - 1)) * (CH.W - CH.l - CH.r), y = max === min ? CH.H / 2 : CH.t + (1 - (pts[i].v - min) / (max - min)) * (CH.H - CH.t - CH.b);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y); cur.setAttribute('x1', x); cur.setAttribute('x2', x); tip.innerHTML = invTip(pts, i);
    };
    svg.addEventListener('pointerdown', show); svg.addEventListener('pointermove', show);
  });
}
const ICON_URL = (ic) => `https://community.cloudflare.steamstatic.com/economy/image/${encodeURIComponent(ic)}/128fx128f`;
function investHTML() {
  const list = S.assets.filter((a) => a.kind !== 'account').sort(assetSort);
  if (!list.length) return '';
  const sum = list.reduce((s, a) => s + (assetValue(a) || 0), 0);
  const manual = (a) => { const val = assetValue(a), diff = a.baseValue != null && val != null ? val - a.baseValue : null;
    return `<button class="asset-row" data-asset="${a.id}"><span class="asset-ic">${a.emoji || '📈'}</span><span class="tx-body"><span class="tx-title">${esc(a.name)}</span><span class="tx-sub">${val == null ? 'Kliknij, żeby wpisać wartość' : diff != null ? `${invDiffHTML(diff, a.baseValue)} od ${fmtDay(a.baseDate)}` : `wpisane ${fmtDay(a.asOf)}`}</span></span><span class="asset-val">${val == null ? '—' : moneyNum(val)}</span></button>`; };
  const auto = (a) => {
    const st = (INV[a.feed] ||= { open: false, key: '', state: 'idle', days: null, items: null });
    loadInv(a);
    const D = st.days || [], last = D[D.length - 1], prev = D[D.length - 2], steam = a.feed === 'steam', val = assetValue(a);
    const detail = new Map((a.detail || []).map((d) => [d.k, d]));
    const row = (x) => {
      const f = x.pts[0], d = x.last.unit - f.unit, ic = detail.get(x.name), n = x.last.n;
      const img = steam ? `<span class="skin-ic"${ic?.col ? ` style="--rar:#${esc(ic.col)}"` : ''}>${ic?.ic ? `<img src="${ICON_URL(ic.ic)}" alt="" loading="lazy" onerror="this.remove()">` : '🔫'}</span>` : `<span class="skin-ic skin-let">${esc(x.name.slice(0, 1))}</span>`;
      const [, base, wear] = x.name.replace(/^★\s*/, '').match(/^(.*?)(?:\s*\(([^)]*)\))?$/) || [null, x.name];
      const short = { 'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS' };
      const sub = [steam ? short[wear] || wear : `${String(+n.toFixed(2)).replace('.', ',')} szt.`, steam && n > 1 ? `${n} szt.` : null, x.pts.length < 2 ? null : f.unit ? `<span class="${d >= 0 ? 'is-in' : 'is-warn'}">${d < 0 ? '−' : '+'}${pctFmt(Math.abs(d / f.unit))}%</span>` : null].filter(Boolean).join(' · ');
      return `<div class="inv-item">${img}<span class="tx-body"><span class="tx-title">${esc(base)}</span><span class="tx-sub">${sub}</span></span>${spark(x.pts)}<span class="asset-val">${moneyNum(x.last.value)}</span></div>`;
    };
    const chip = (n, l) => { const iso = last && addDays(last.date, -n), p = last && [...D].reverse().find((d) => d.date <= iso); return p && p.date < last.date ? `<span>${l} ${signed(last.v - p.v, p.v ? (last.v - p.v) / p.v : null)}</span>` : ''; };
    const body = !st.open ? '' : `<div class="inv-body">${st.state === 'error' ? '<p class="quiet small">Nie udało się wczytać historii. Odśwież stronę.</p>' : st.state !== 'ok' ? '<p class="quiet small">Wczytuję…</p>'
      : `${invChart(D, a.feed)}<p class="nw-chg small">${[chip(7, '7 dni'), chip(30, '30 dni'), chip(365, 'rok')].join('')}</p>${(st.items || []).map(row).join('') || '<p class="quiet small">Pozycje pojawią się po następnej wycenie.</p>'}`}
      <p class="inv-foot"><span class="quiet small">${steam ? `${TOP_SKINS} najdroższych. Najtańsza oferta na CSFloat minus 2% prowizji.` : 'Kurs z giełdy przeliczony na złote.'}</span><button class="text-btn" data-asset="${a.id}">Edytuj</button></p></div>`;
    return `<div class="inv ${st.open ? 'is-open' : ''}"><button class="asset-row" data-inv="${a.feed}" aria-expanded="${st.open}"><span class="asset-ic">${steam ? '🔫' : '📈'}</span>
      <span class="tx-body"><span class="tx-title">${steam ? 'Skiny CS2' : esc(a.name)}</span><span class="tx-sub">${last && prev ? `${signed(last.v - prev.v, prev.v ? (last.v - prev.v) / prev.v : null)} od ${fmtDay(prev.date)}` : `wycena ${fmtDay(a.asOf || todayISO())}`}</span></span>
      <span class="asset-val">${val == null ? '—' : moneyNum(val)}<span class="pay-chev">${ICON.chevR}</span></span></button>${body}</div>`;
  };
  return `<section class="panel panel-invest"><div class="panel-head"><h2>Inwestycje</h2></div><p class="assets-total">${splitMoney(sum)}<span class="cur">zł</span></p>
    ${list.map((a) => (['xtb', 'steam'].includes(a.feed) ? auto(a) : manual(a))).join('')}</section>`;
}

// Przypomnienie o wyciągu: od 1. dnia miesiąca, dopóki saldo PKO jest sprzed końca poprzedniego miesiąca
function reminderHTML() {
  const pko = S.assets.filter((a) => a.kind === 'account' && a.auto && a.bank === 'PKO BP');
  const n = new Date();
  const prevEnd = isoDate(new Date(n.getFullYear(), n.getMonth(), 0));
  const stale = pko.length ? pko.filter((a) => (a.asOf || '') < prevEnd) : [];
  const neverImported = !S.assets.some((a) => a.auto);
  if (!stale.length && !neverImported) return '';
  const pm = new Date(n.getFullYear(), n.getMonth() - 1, 1);
  return `<section class="reminder">
    <div><p class="reminder-title">${neverImported ? 'Wgraj pierwszy wyciąg' : `Czas na wyciąg za ${MONTH_NOM[pm.getMonth()].toLowerCase()}`}</p>
    <p class="reminder-text">W PKO: Historia, zakres dat od ostatniego importu, Pobierz jako CSV. Dorzuć też wyciąg z Revoluta. Pliki wgrywasz razem, duplikaty zostaną pominięte.</p></div>
    <button class="btn btn-primary" data-goimport>Wgraj wyciągi</button>
  </section>`;
}

const ASSET = { editing: null, kind: 'investment' };
function setAssetKind(k) {
  ASSET.kind = k;
  document.querySelectorAll('#asset-kind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === k));
  $('#asset-role-row').classList.toggle('hidden', k !== 'account');
}
document.querySelectorAll('#asset-kind button').forEach((b) => b.addEventListener('click', () => setAssetKind(b.dataset.kind)));
function openAssetSheet(a) {
  ASSET.editing = a || null;
  $('#asset-title').textContent = a ? 'Edytuj pozycję' : 'Nowa pozycja majątku';
  $('#asset-emoji').value = a?.emoji || '';
  $('#asset-name').value = a?.name || '';
  $('#asset-value').value = a?.coin ? String(a.units).replace('.', ',') : a?.value != null ? (a.value / 100).toFixed(2).replace('.', ',') : '';
  $('#asset-value-label').textContent = a?.coin ? `Ilość (${a.symbol || 'szt.'}), wartość liczy się z kursu` : 'Aktualna wartość (zł)';
  $('#asset-hint').textContent = a?.auto ? 'Saldo aktualizuje się samo przy imporcie wyciągu. Możesz je też poprawić ręcznie.' : 'Wpisz aktualną wartość w złotówkach, np. z aplikacji XTB albo z wyceny ekwipunku Steam.';
  $('#asset-delete').classList.toggle('hidden', !a);
  $('#asset-role').value = a?.role || '';
  setAssetKind(a?.kind || 'investment');
  showSheet($('#asset-sheet'));
  setTimeout(() => $('#asset-value').focus(), 50);
}
$('#asset-cancel').addEventListener('click', hideSheets);
$('#asset-save').addEventListener('click', async () => {
  const name = $('#asset-name').value.trim();
  if (!name) { toast('Podaj nazwę'); return; }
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
      if (prev != null && prev !== data.value) parts.push(`${s(data.value - prev)} od ostatniego zapisu`);
      if (base != null && base !== data.value) parts.push(`łącznie ${s(data.value - base)} (${data.value - base < 0 ? '−' : '+'}${pctFmt(Math.abs(data.value - base) / base)}%)`);
      toast(parts.length ? `${name}: ${parts.join(', ')}` : 'Zapisano', 5000);
    } else toast('Zapisano');
  } catch (e) { handleDbError(e); }
});
$('#asset-delete').addEventListener('click', async () => {
  if (!ASSET.editing || !confirm(`Usunąć „${ASSET.editing.name}” z majątku?`)) return;
  hideSheets();
  try { await deleteDoc(userDoc('assets', ASSET.editing.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
});

// ---------- Plan: prognoza, podpowiedzi, perspektywa ----------
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const ymLabel = (s) => `${MONTH_NOM[+s.slice(5) - 1].toLowerCase()} ${s.slice(0, 4)}`;
const ymGen = (s) => `${MONTH_GEN[+s.slice(5) - 1]} ${s.slice(0, 4)}`;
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
    const g = path.startsWith('Subskrypcje/') ? path.slice(12) : path ? path.split('/')[0] : 'Inne opłaty';
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(r);
  }
  return [...map.entries()].sort((a, b) => b[1].reduce((s, r) => s + recMonthly(r), 0) - a[1].reduce((s, r) => s + recMonthly(r), 0));
}
const ESSENTIAL_CATS = ['Jedzenie', 'Transport', 'Zdrowie', 'Dom i rachunki', 'Studia i nauka'];
const ESSENTIAL_REC = (r) => r.debt || /^rachunki|ortodont/i.test(r.name);
const cashNow = () => liveAccounts().total;
const investNow = () => S.assets.filter((a) => a.kind !== 'account').reduce((t, a) => t + (assetValue(a) || 0), 0);
/** Podstawa celów „z gotówki”: gotówka, a po włączeniu przełącznika także inwestycje (XTB, skiny). */
const goalBase = () => cashNow() + (S.goalsInvest ? investNow() : 0);

function variableAverages() {
  const n = new Date();
  const months = [];
  for (let i = 6; i >= 1; i--) months.push(ym(new Date(n.getFullYear(), n.getMonth() - i, 1)));
  const set = new Set(months);
  const exp = (S.all || []).filter((t) => t.type === 'expense' && set.has(t.date.slice(0, 7)) && !isFixedTx(t) && !isFixedCat(t.categoryId) && !isTripCat(t.categoryId) && t.amount <= 100000);
  const byCat = new Map();
  exp.forEach((t) => {
    const rid = rootId(t.categoryId);
    const c = byCat.get(rid) || { sum: 0, merch: new Map() };
    c.sum += t.amount;
    const k = prettyName((t.merchant || t.note || '').replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\/.*$/, '').replace(/\s+[A-Z]?\d[\w.]*$/, '').replace(/\*.*$/, '').replace(/\s+(S\.?A\.?|Sp\..*|GmbH|Payments.*)$/i, '').trim());
    if (k) c.merch.set(k, (c.merch.get(k) || 0) + t.amount);
    byCat.set(rid, c);
  });
  const rows = [...byCat.entries()].map(([id, c]) => {
    const cat = catById(id);
    const avg = Math.round(c.sum / 6);
    const essential = ESSENTIAL_CATS.includes(cat.name);
    return { cat, id, avg, essential, top: [...c.merch.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k),
      suggested: essential ? avg : Math.round(avg / 2 / 1000) * 1000 };
  }).filter((r) => r.avg >= 500 || S.plan.targets?.[r.id] != null).sort((a, b) => b.avg - a.avg);
  // kategorie bez wydatków w ostatnich 6 mies., ale z ustawionym limitem
  S.cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP && S.plan.targets?.[c.id] != null && !rows.some((r) => r.id === c.id))
    .forEach((cat) => rows.push({ cat, id: cat.id, avg: 0, essential: ESSENTIAL_CATS.includes(cat.name), top: [], suggested: S.plan.targets[cat.id] }));
  const inc = (S.all || []).filter((t) => t.type === 'income' && set.has(t.date.slice(0, 7)));
  return { months, rows, total: rows.reduce((s, r) => s + r.avg, 0), income: Math.round(inc.reduce((s, t) => s + t.amount, 0) / 6) };
}

// Symulacja gotówki: scenariusz bazowy (jak dotąd) i z Twoimi cięciami
function simulate(horizon, v) {
  const n = new Date();
  const expRec = S.recurring.filter((r) => !isIncome(r) && (r.every || 0) > 0);
  const incRec = S.recurring.filter((r) => isIncome(r) && (r.every || 0) > 0);
  const oneOff = S.recurring.filter((r) => !r.every);
  const cancelled = new Set(S.plan.cancel || []);
  const targetOf = (row) => S.plan.targets?.[row.id] ?? row.avg;
  const dailyBase = v.total;
  const dailyPlan = v.rows.reduce((s, r) => s + Math.min(targetOf(r), r.avg), 0);
  let cashB = cashNow(), cashP = cashNow();
  const rows = [];
  for (let i = 1; i <= horizon; i++) {
    const m = ym(new Date(n.getFullYear(), n.getMonth() + i, 1));
    const fixedB = expRec.filter((r) => recActive(r, m)).reduce((s, r) => s + recMonthly(r), 0);
    const fixedP = expRec.filter((r) => recActive(r, m) && !cancelled.has(r.id)).reduce((s, r) => s + recMonthly(r), 0);
    const once = oneOff.filter((r) => r.startsOn === m).reduce((s, r) => s + r.amount, 0);
    const inc = incRec.length ? incRec.filter((r) => recActive(r, m)).reduce((s, r) => s + recMonthly(r), 0) : v.income;
    cashB += inc - fixedB - once - dailyBase;
    cashP += inc - fixedP - once - dailyPlan;
    rows.push({ m, inc, fixedB, fixedP, once, outB: fixedB + once + dailyBase, outP: fixedP + once + dailyPlan, resP: inc - fixedP - once - dailyPlan, cashB, cashP });
  }
  return { rows, dailyBase, dailyPlan };
}

function cashChart(rows) {
  const W = 640, H = 220, P = { l: 8, r: 8, t: 16, b: 26 };
  const vals = rows.flatMap((r) => [r.cashB, r.cashP]).concat([0, cashNow()]);
  const min = Math.min(...vals), max = Math.max(...vals);
  const x = (i) => P.l + (i / rows.length) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - min) / (max - min || 1)) * (H - P.t - P.b);
  const line = (key) => [`M${x(0).toFixed(1)} ${y(cashNow()).toFixed(1)}`, ...rows.map((r, i) => `L${x(i + 1).toFixed(1)} ${y(r[key]).toFixed(1)}`)].join(' ');
  const ticks = rows.map((r, i) => (i % 3 === 2 ? `<text x="${x(i + 1)}" y="${H - 6}" text-anchor="middle">${MONTH_SHORT[+r.m.slice(5) - 1]}${r.m.endsWith('-01') ? ' ' + r.m.slice(2, 4) : ''}</text>` : '')).join('');
  const last = rows[rows.length - 1];
  return `<svg class="cash-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gotówka w czasie">
    <line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" class="zero"/>
    <path d="${line('cashB')}" class="ln-base"/>
    <path d="${line('cashP')}" class="ln-plan"/>
    <circle cx="${x(rows.length)}" cy="${y(last.cashP)}" r="4" class="dot-plan"/>
    ${ticks}
  </svg>`;
}

const MAIN_ORDER = (r) => { const i = ['Jedzenie', 'Przyjemności', 'Zdrowie'].indexOf(r.cat.name); return i < 0 ? 9 : i; };
function renderPlan() {
  freshAll();
  if (!S.all) return '<div class="page"><p class="quiet">Liczę…</p></div>';
  const v = variableAverages();
  const sim = simulate(24, v);
  const rows = sim.rows;
  const at = (k) => rows[k - 1];
  const n = new Date();
  const nextYm = ym(new Date(n.getFullYear(), n.getMonth() + 1, 1));
  const r1 = rows[0];
  const monthlyBase = r1.inc - r1.fixedB - sim.dailyBase;
  const monthlyPlan = r1.inc - r1.fixedP - sim.dailyPlan;
  const gain = monthlyPlan - monthlyBase;
  const cancelled = new Set(S.plan.cancel || []);
  const sign = (g) => `${g < 0 ? '−' : '+'}${moneyNum(Math.abs(g))}`;
  const subs = S.recurring.filter((r) => !isIncome(r) && (r.every || 0) > 0 && !ESSENTIAL_REC(r)).sort((a, b) => recMonthly(b) - recMonthly(a));
  const minP = rows.slice(0, 12).reduce((a, r) => (r.cashP < a.cashP ? r : a), rows[0]);

  return `<div class="page page-wide">

    <section class="plan-hero">
      <div class="plan-big">
        <p class="hero-label">Co miesiąc zostanie Ci</p>
        <p class="hero-amount ${monthlyPlan < 0 ? 'is-warn' : ''}">${monthlyPlan < 0 ? '−' : ''}${splitMoney(Math.abs(monthlyPlan))}<span class="cur">zł</span></p>
        <p class="quiet">${gain > 0 ? `Jak dotąd byłoby ${sign(monthlyBase)} zł. Twoje zmiany dają <b class="is-in">${sign(gain)} zł miesięcznie</b>, czyli ${sign(gain * 12)} zł rocznie.` : `Tyle zostaje przy wydatkach jak dotąd. Przesuń suwaki niżej, żeby zobaczyć, ile zyskasz.`}</p>
      </div>
      <dl class="hero-stats plan-stats">
        ${[6, 12, 24].map((k) => `<div><dt>Za ${k} mies.<span class="dt-sub">${ymLabel(at(k).m)}</span></dt><dd class="${at(k).cashP < 0 ? 'is-warn' : ''}">${at(k).cashP < 0 ? '−' : ''}${moneyNum(Math.abs(at(k).cashP))}</dd><dd class="was">jak dotąd ${at(k).cashB < 0 ? '−' : ''}${moneyNum(Math.abs(at(k).cashB))}</dd></div>`).join('')}
      </dl>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Limity na kategorie</h2><button class="text-btn" data-newcat>Nowa kategoria</button></div>
      <p class="quiet small">Wpisz kwotę albo przesuń suwak. Kliknij nazwę, żeby ją zmienić lub usunąć.</p>
      <div class="cuts">${v.rows.filter((r) => !limitOff().has(r.id)).sort((a, b) => MAIN_ORDER(a) - MAIN_ORDER(b)).map((r) => {
        const own = S.plan.targets?.[r.id];
        const t = own ?? r.avg;
        const max = Math.max(r.avg * 2, t * 1.5, 30000);
        const diff = r.avg - t;
        return `<div class="cut ${r.essential ? 'is-essential' : ''}">
          <div class="cut-head"><button class="cut-name" data-editcat="${r.id}">${r.cat.emoji} ${esc(r.cat.name)}${subsOf(r.id).length ? `<small>${subsOf(r.id).length} podkat.</small>` : ''}</button>
            <label class="cut-input"><input type="text" inputmode="decimal" value="${moneyNum(t).replace(/\s/g, '')}" data-cutin="${r.id}" aria-label="Limit: ${esc(r.cat.name)}"><span>zł</span></label></div>
          <input type="range" min="0" max="${max}" step="500" value="${t}" data-cut="${r.id}" aria-label="Limit: ${esc(r.cat.name)}" style="--c:${r.cat.color}">
          <div class="cut-foot"><span class="quiet small">średnio ${moneyNum(r.avg)} zł${r.top.length ? ' · ' + esc(r.top.join(', ')) : ''}</span>
            <span class="small ${diff > 0 ? 'is-in' : diff < 0 ? 'is-warn' : 'quiet'}" data-cutsave="${r.id}">${diff > 0 ? `oszczędzasz ${moneyNum(diff)}` : diff < 0 ? `+${moneyNum(-diff)} ponad średnią` : 'jak średnio'}</span>
            <span class="cut-acts">${own != null && r.avg ? `<button class="text-btn small" data-cutreset="${r.id}">Średnia</button>` : ''}<button class="text-btn small is-warn" data-cutoff="${r.id}">Bez limitu</button></span></div>
        </div>`;
      }).join('')}</div>
      ${(() => {
        const off = limitOff();
        const free = S.cats.filter((c) => !c.parentId && !c.hidden && (c.type || 'expense') === 'expense' && !c.fixed && c.name !== TRIP && (off.has(c.id) || !v.rows.some((r) => r.id === c.id)));
        return free.length ? `<label class="cut-add"><span>Dodaj limit dla kategorii</span><select class="form-select" data-cutadd><option value="">wybierz…</option>${free.map((c) => `<option value="${c.id}">${c.emoji} ${esc(c.name)}</option>`).join('')}</select></label>` : '';
      })()}

      ${(S.plan.cancel?.length || Object.values(S.plan.targets || {}).filter((x) => x != null).length || S.plan.off?.length) ? '<p class="plan-reset"><button class="text-btn small" data-planreset>Wyczyść wszystkie zmiany w planie</button></p>' : '<p class="plan-reset"><button class="text-btn small" data-plansuggest>Ustaw proponowane limity</button></p>'}
    </section>
    <section class="panel fold"><details>
      <summary class="fold-sum"><span class="fold-main"><b>Subskrypcje i stałe opłaty</b><small>${subs.length} pozycji · zaznacz, z czego rezygnujesz</small></span><span class="fold-val"><b>${moneyNum(subs.reduce((a, r) => a + recMonthly(r), 0))}</b><small>miesięcznie</small></span><span class="pay-chev">${ICON.chevR}</span></summary>
      <p class="fold-foot"><span></span><button class="text-btn" data-newrec>Dodaj</button></p>
      ${subGroups(subs).map(([g, list]) => `<p class="sub-group">${esc(g)}</p><div class="subs">${list.map((r) => `<div class="sub-row ${cancelled.has(r.id) ? 'is-off' : ''}">
        <label class="sub-check"><input type="checkbox" data-cancel="${r.id}" ${cancelled.has(r.id) ? 'checked' : ''} aria-label="Rezygnuję: ${esc(r.name)}"></label>
        <span class="asset-ic">${r.emoji || '📌'}</span>
        <button class="tx-body" data-editrec="${r.id}"><span class="tx-title">${esc(r.name)}</span><span class="tx-sub">${cancelled.has(r.id) ? `rezygnuję: +${moneyNum(recMonthly(r) * 12)} zł rocznie` : `${moneyNum(recMonthly(r) * 12)} zł rocznie · zmień / usuń`}</span></button>
        <span class="num strong">${moneyNum(recMonthly(r))}</span></div>`).join('')}</div>`).join('')}
      <p class="quiet small">Kwadracik = sprawdź, ile zaoszczędzisz po rezygnacji. Nazwa = zmień albo usuń.</p>
    </details></section>

    ${goalsHTML(sim, monthlyPlan)}
    <section class="panel fold"><details><summary class="fold-sum"><span class="fold-main"><b>Prognoza na 2 lata</b><small>wykres i miesiąc po miesiącu</small></span><span></span><span class="pay-chev">${ICON.chevR}</span></summary>
      <div class="panel-head"><span></span><span class="legend quiet"><i class="lg-plan"></i> z Twoimi zmianami <i class="lg-base"></i> jak dotąd</span></div>
      ${cashChart(rows)}
      <p class="quiet small">Dziś: ${money(cashNow())}. Najniższy stan w najbliższym roku: ${money(minP.cashP)} (${ymLabel(minP.m)})${minP.once ? ', miesiąc z dużym wydatkiem jednorazowym' : ''}.</p>
    


      <h3 class="sub-h">Miesiąc po miesiącu</h3>
      <div class="fc2">${rows.slice(0, 12).map((r) => `<div class="fc2-row ${r.once ? 'has-once' : ''} ${r.cashP < 0 ? 'is-neg' : ''}">
          <span class="fc2-m">${MONTH_NOM[+r.m.slice(5) - 1]} <i>${r.m.slice(0, 4)}</i></span>
          <span class="fc2-cash num">${r.cashP < 0 ? '−' : ''}${moneyNum(Math.abs(r.cashP))}</span>
          <span class="fc2-sub"><span class="is-in">+${moneyNum(r.inc)}</span><span>−${moneyNum(r.outP)}</span><span class="${r.resP >= 0 ? 'is-in' : 'is-warn'}">= ${sign(r.resP)}</span></span>
          ${r.once ? `<span class="fc2-once">w tym jednorazowe ${moneyNum(r.once)} zł</span>` : ''}
        </div>`).join('')}</div>
      <p class="quiet small">Wpływy, wydatki i wynik miesiąca; po prawej gotówka na koniec.</p>
    </details></section>
    <section class="panel fold"><details><summary class="fold-sum"><span class="fold-main"><b>Wpływy i założenia</b><small>wypłata, renta, wydatki jednorazowe</small></span><span></span><span class="pay-chev">${ICON.chevR}</span></summary>
    ${incomeEditorHTML()}

    ${planItemsHTML(v)}
    </details></section>
  </div>`;
}

function planItemsHTML(v) {
  const expRec = S.recurring.filter((r) => !isIncome(r) && (r.every || 0) > 0).sort((a, b) => recMonthly(b) - recMonthly(a));
  const incRec = S.recurring.filter((r) => isIncome(r) && (r.every || 0) > 0).sort((a, b) => b.amount - a.amount);
  const oneOff = S.recurring.filter((r) => !r.every).sort((a, b) => (a.startsOn || '').localeCompare(b.startsOn || ''));
  const sub = (r) => {
    const parts = [];
    if (r.every === 12) parts.push(`${moneyNum(r.amount)} zł raz w roku`);
    if (r.startsOn && r.every) parts.push(`od ${ymGen(r.startsOn)}`);
    if (r.endsOn) parts.push(r.debt ? `do ${ymGen(r.endsOn)} (zostało ${monthsLeft(r.endsOn)} rat)` : `do ${ymGen(r.endsOn)}`);
    if (!r.every && r.startsOn) parts.unshift(ymLabel(r.startsOn));
    if (r.approx) parts.push('kwota orientacyjna');
    if (r.note) parts.push(r.note);
    return parts.join(', ') || (isIncome(r) ? 'co miesiąc' : 'bez końca');
  };
  const row = (r, val) => `<button class="fc-row" data-rec="${r.id}">
      <span class="asset-ic">${r.emoji || '📌'}</span>
      <span class="tx-body"><span class="tx-title">${esc(r.name)}</span><span class="tx-sub">${esc(sub(r))}</span></span>
      <span class="num strong ${isIncome(r) ? 'is-in' : ''}">${val}</span></button>`;
  return `<section class="panel">
    <div class="panel-head"><h2>Założenia planu</h2><button class="text-btn" data-newrec>Dodaj pozycję</button></div>
    <div class="two-col fc-cols">
      <div>
        <h3 class="sub-h">Wpływy</h3>
        <div class="fc-list">${incRec.map((r) => row(r, '+' + moneyNum(recMonthly(r)))).join('') || `<p class="quiet">Brak, liczę średnią z 6 miesięcy (${moneyNum(v.income)} zł).</p>`}</div>
        <h3 class="sub-h">Wydatki jednorazowe</h3>
        <div class="fc-list">${oneOff.map((r) => row(r, moneyNum(r.amount))).join('') || '<p class="quiet">Brak zaplanowanych.</p>'}</div>
      </div>
      <div>
        <h3 class="sub-h">Koszty stałe i subskrypcje</h3>
        <div class="fc-list">${expRec.map((r) => row(r, moneyNum(recMonthly(r)))).join('')}</div>
      </div>
    </div>
    <p class="quiet small">Kliknij pozycję, żeby zmienić kwotę albo daty. Wydatki codzienne liczą się same z Twoich wyciągów.</p>
  </section>`;
}

async function savePlan() {
  try { await setDoc(userDoc('meta', 'settings'), { plan: S.plan }, { merge: true }); } catch (e) { handleDbError(e); }
}

function bindPlan(v) {
  v.querySelectorAll('[data-cut]').forEach((el) => {
    el.addEventListener('input', () => { const box = v.querySelector(`[data-cutin="${el.dataset.cut}"]`); if (box) box.value = moneyNum(+el.value).replace(/\s/g, ''); });
    el.addEventListener('change', () => setLimit(el.dataset.cut, +el.value));
  });
  const setLimit = (id, val) => {
    S.plan.targets = { ...(S.plan.targets || {}), [id]: val };
    const y = window.scrollY; renderNow(); window.scrollTo({ top: y }); savePlan();
  };
  v.querySelectorAll('[data-cutin]').forEach((el) => {
    el.addEventListener('focus', () => el.select());
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
    el.addEventListener('change', () => { const g = parseAmount(el.value); if (g == null || g < 0) { toast('Wpisz kwotę, np. 400'); return; } setLimit(el.dataset.cutin, g); });
  });
  v.querySelectorAll('[data-cutreset]').forEach((b) => b.addEventListener('click', () => setLimit(b.dataset.cutreset, null)));
  v.querySelectorAll('[data-cutoff]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.cutoff;
    S.plan.off = [...new Set([...(S.plan.off || []), id])];
    S.plan.targets = { ...(S.plan.targets || {}), [id]: null };
    const y = window.scrollY; renderNow(); window.scrollTo({ top: y }); savePlan();
    toast(`${catById(id).name}: bez limitu`);
  }));
  v.querySelector('[data-cutadd]')?.addEventListener('change', (e) => {
    const id = e.target.value; if (!id) return;
    S.plan.off = (S.plan.off || []).filter((x) => x !== id);
    const avg = variableAverages().rows.find((r) => r.id === id)?.avg;
    setLimit(id, avg || 20000);
  });
  v.querySelectorAll('[data-editcat]').forEach((b) => b.addEventListener('click', () => openCatSheet(catById(b.dataset.editcat))));
  v.querySelector('[data-newcat]')?.addEventListener('click', () => openCatSheet(null, 'expense'));
  v.querySelectorAll('[data-editrec]').forEach((b) => b.addEventListener('click', () => openRecSheet(S.recurring.find((r) => r.id === b.dataset.editrec))));
  v.querySelectorAll('[data-cancel]').forEach((el) => el.addEventListener('change', () => {
    const set = new Set(S.plan.cancel || []);
    el.checked ? set.add(el.dataset.cancel) : set.delete(el.dataset.cancel);
    S.plan.cancel = [...set];
    const y = window.scrollY; renderNow(); window.scrollTo({ top: y }); savePlan();
  }));
  v.querySelector('[data-planreset]')?.addEventListener('click', () => {
    const targets = Object.fromEntries(Object.keys(S.plan.targets || {}).map((k) => [k, null])); // null = usuń (merge nie kasuje kluczy)
    S.plan = { targets, cancel: [], off: [] }; render(); savePlan();
  });
  v.querySelector('[data-plansuggest]')?.addEventListener('click', () => {
    const t = {};
    variableAverages().rows.filter((r) => !r.essential).forEach((r) => { t[r.id] = r.suggested; });
    S.plan = { ...S.plan, targets: t };
    const y = window.scrollY; renderNow(); window.scrollTo({ top: y }); savePlan();
  });
}

const REC = { editing: null, every: 1, type: 'expense' };
function setRecEvery(e) {
  REC.every = e;
  document.querySelectorAll('#rec-every button').forEach((b) => b.classList.toggle('active', +b.dataset.every === e));
  $('#rec-start-label').textContent = e === 0 ? 'Miesiąc płatności' : 'Od (opcjonalnie)';
  $('#rec-ends-wrap').classList.toggle('hidden', e === 0);
}
function setRecType(t) {
  REC.type = t;
  document.querySelectorAll('#rec-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === t));
}
document.querySelectorAll('#rec-every button').forEach((b) => b.addEventListener('click', () => setRecEvery(+b.dataset.every)));
document.querySelectorAll('#rec-type button').forEach((b) => b.addEventListener('click', () => setRecType(b.dataset.type)));
function openRecSheet(r) {
  REC.editing = r || null;
  $('#rec-title').textContent = r ? 'Edytuj pozycję planu' : 'Nowa pozycja planu';
  $('#rec-emoji').value = r?.emoji || '';
  $('#rec-name').value = r?.name || '';
  $('#rec-amount').value = r ? (r.amount / 100).toFixed(2).replace('.', ',') : '';
  $('#rec-start').value = r?.startsOn || '';
  $('#rec-ends').value = r?.endsOn || '';
  $('#rec-delete').classList.toggle('hidden', !r);
  const accs = S.assets.filter((x) => x.kind === 'account');
  $('#rec-account').innerHTML = `<option value="">konto na subskrypcje (domyślnie)</option>${accs.map((x) => `<option value="${x.id}">${esc(x.emoji || '🏦')} ${esc(x.name)}</option>`).join('')}`;
  $('#rec-account').value = r?.accountId || '';
  setRecType(r?.type || 'expense');
  setRecEvery(r ? (r.every ?? 1) : 1);
  showSheet($('#rec-sheet'));
}
$('#rec-cancel').addEventListener('click', hideSheets);
$('#rec-save').addEventListener('click', async () => {
  const name = $('#rec-name').value.trim();
  const amount = parseAmount($('#rec-amount').value);
  if (!name || !amount) { toast('Podaj nazwę i kwotę'); return; }
  if (REC.every === 0 && !$('#rec-start').value) { toast('Wybierz miesiąc płatności'); return; }
  const data = { name, emoji: $('#rec-emoji').value.trim() || (REC.type === 'income' ? '💰' : '📌'), amount, every: REC.every, type: REC.type,
    startsOn: $('#rec-start').value || null, endsOn: REC.every === 0 ? null : ($('#rec-ends').value || null), accountId: $('#rec-account').value || null };
  hideSheets();
  try {
    if (REC.editing) await updateDoc(userDoc('recurring', REC.editing.id), { ...data, approx: false });
    else await addDoc(userCol('recurring'), { ...data, match: REC.type === 'expense' && REC.every ? (merchantKey(name) || null) : null, order: S.recurring.length });
    toast('Zapisano');
  } catch (e) { handleDbError(e); }
});
$('#rec-delete').addEventListener('click', async () => {
  if (!REC.editing || !confirm(`Usunąć „${REC.editing.name}” z planu?`)) return;
  hideSheets();
  try { await deleteDoc(userDoc('recurring', REC.editing.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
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
const isFixedTx = (t) => S.recurring.some((r) => recMatches(r, t));
/** Która stała opłata to jest: najpierw dopasowana po nazwie, potem najbliższa kwotą (sama kategoria pasuje czasem do kilku). */
function recOf(t) {
  const hits = S.recurring.filter((r) => recMatches(r, t));
  const named = hits.filter((r) => t.fixedOf === r.id || !(r.categoryId && t.categoryId === r.categoryId) || (r.match && merchantKey(t.merchant || '')?.includes(r.match)));
  return (named.length ? named : hits).sort((a, b) => Math.abs((a.amount || 0) - t.amount) - Math.abs((b.amount || 0) - t.amount))[0] || null;
}

function limitsHTML() {
  if (!S.all) return '';
  const v = variableAverages();
  if (!v.rows.length) return '';
  const n = new Date();
  const cur = isCurrentMonth();
  const dim = daysInMonth(S.month.y, S.month.m);
  const day = cur ? n.getDate() : dim;
  const pace = day / dim;
  const spentBy = new Map();
  S.tx.filter((t) => t.type === 'expense' && !isFixedTx(t) && !isFixedCat(t.categoryId) && !isTripCat(t.categoryId)).forEach((t) => { const r = rootId(t.categoryId); spentBy.set(r, (spentBy.get(r) || 0) + t.amount); });
  const off = limitOff();
  const rows = v.rows.filter((r) => !off.has(r.id)).map((r) => {
    const limit = S.plan.targets?.[r.id] ?? r.avg;
    const spent = spentBy.get(r.id) || 0;
    return { ...r, limit, spent, ratio: limit ? spent / limit : 0, custom: S.plan.targets?.[r.id] != null };
  });
  const totalLimit = rows.reduce((s, r) => s + r.limit, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
  const left = totalLimit - totalSpent;
  const daysLeft = cur ? dim - day + 1 : 0;
  const status = (ratio) => (ratio > 1 ? 'is-over' : ratio > pace + 0.1 ? 'is-fast' : 'is-ok');
  const MAIN3 = ['Jedzenie', 'Przyjemności', 'Zdrowie'];
  const shown = MAIN3.map((nm) => rows.find((r) => r.cat.name === nm)).filter(Boolean);
  const rest = rows.filter((r) => !MAIN3.includes(r.cat.name));
  if (rest.length) {
    const lim = rest.reduce((a, r) => a + r.limit, 0), sp = rest.reduce((a, r) => a + r.spent, 0);
    shown.push({ id: '', cat: { emoji: '•', name: 'Pozostałe', color: 'var(--gray)' }, limit: lim, spent: sp, ratio: lim ? sp / lim : 0, rest: true });
  }
  const hasPlan = Object.values(S.plan.targets || {}).filter((x) => x != null).length > 0;
  return `<section class="panel panel-limits">
    <div class="panel-head"><h2>Limity ${cur ? 'w tym miesiącu' : `w ${MONTH_LOC[S.month.m]}`}</h2><button class="text-btn" data-goto="plan">${hasPlan ? 'Zmień limity' : 'Ustaw limity'}</button></div>
    <div class="limit-total ${status(totalLimit ? totalSpent / totalLimit : 0)}">
      <div class="limit-total-top">
        <p class="limit-big">${left >= 0 ? splitMoney(left) : '−' + splitMoney(-left)}<span class="cur">zł</span></p>
        <p class="limit-sub">${left >= 0 ? (cur ? `zostało na codzienne wydatki, czyli <b>${moneyNum(Math.round(left / daysLeft))} zł dziennie</b> do końca miesiąca` : 'zostało z limitu') : 'ponad limit na codzienne wydatki'}</p>
      </div>
      <div class="meter"><i style="width:${Math.min(100, (totalSpent / (totalLimit || 1)) * 100)}%"></i>${cur ? `<b class="pace" style="left:${pace * 100}%" title="Dzisiejsze tempo"></b>` : ''}</div>
      <p class="limit-meta quiet"><span>Wydane ${moneyNum(totalSpent)} z ${moneyNum(totalLimit)} zł</span>${cur ? `<span>dzień ${day} z ${dim}</span>` : ''}</p>
    </div>
    ${shown.length ? `<div class="limit-rows">${shown.map((r) => `<button class="limit-row ${status(r.ratio)}" ${r.rest ? 'data-goto="plan"' : `data-fcatgo="${r.id}"`}>
      <span class="limit-name">${r.cat.emoji} ${esc(r.cat.name)}</span>
      <span class="limit-nums"><b>${moneyNum(r.spent)}</b> / ${moneyNum(r.limit)}</span>
      <span class="meter thin"><i style="width:${Math.min(100, r.ratio * 100)}%;--c:${r.cat.color}"></i>${cur ? `<b class="pace" style="left:${pace * 100}%"></b>` : ''}</span>
    </button>`).join('')}</div>` : ''}
    ${!hasPlan ? '<p class="quiet small">Limity to na razie Twoje średnie z ostatnich 6 miesięcy. Ustaw niższe w zakładce Plan, żeby oszczędzać.</p>' : ''}
  </section>`;
}

// ---------- Nadchodzące płatności ----------
const CAT_FOR_REC = (r) => {
  if (r.categoryId) return r.categoryId;
  const name = /rata|telefon|mam|rachunk/i.test(r.name) ? 'Dom i rachunki' : /ortodont|aparat|zęb|higien|fryz|siłown/i.test(r.name) ? 'Zdrowie' : 'Subskrypcje';
  return S.cats.find((c) => c.name === name && c.type === 'expense')?.id || null;
};
function upcomingList() {
  const n = new Date();
  const m = `${S.month.y}-${pad(S.month.m + 1)}`;
  const items = [];
  for (const r of S.recurring) {
    if (isIncome(r)) continue;
    const monthly = (r.every || 0) === 1 && recActive(r, m);
    const yearly = r.every === 12 && r.match && S.all?.some((t) => recMatches(r, t) && +t.date.slice(5, 7) === S.month.m + 1);
    const once = !r.every && r.startsOn === m;
    if (!monthly && !yearly && !once) continue;
    const paidTx = S.tx.filter((t) => recMatches(r, t)).sort((a, b) => Math.abs(a.amount - r.amount) - Math.abs(b.amount - r.amount))[0];
    const prevTx = [...(S.all || [])].filter((t) => recMatches(r, t) && t.date < `${m}-01`).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
    const day = paidTx ? +paidTx.date.slice(8, 10) : r.day ? Math.min(r.day, daysInMonth(S.month.y, S.month.m)) : prevTx ? Math.min(+prevTx.date.slice(8, 10), daysInMonth(S.month.y, S.month.m)) : null;
    items.push({ r, amount: r.every === 12 || !r.every ? r.amount : r.amount, paid: !!paidTx, paidTx, day });
  }
  return items.sort((a, b) => (a.paid - b.paid) || (a.day ?? 99) - (b.day ?? 99));
}
function upcomingHTML() {
  const items = upcomingList();
  if (!items.length) return '';
  const toPay = items.filter((x) => !x.paid);
  const sumLeft = toPay.reduce((s, x) => s + x.amount, 0);
  const sumAll = items.reduce((s, x) => s + (x.paid ? x.paidTx.amount : x.amount), 0);
  const today = isCurrentMonth() ? new Date().getDate() : 99;
  return `<section class="panel panel-upcoming fold"><details>
    <summary class="fold-sum"><span class="fold-main"><b>Subskrypcje i stałe opłaty</b><small>${moneyNum(sumAll)} zł w miesiącu · ${items.length} pozycji</small></span>
      <span class="fold-val"><b>${moneyNum(sumLeft)}</b><small>${toPay.length ? 'do zapłaty' : 'zapłacone ✓'}</small></span><span class="pay-chev">${ICON.chevR}</span></summary>
    <div class="up-list">${items.map((x) => `<div class="up-row ${x.paid ? 'is-paid' : x.day && x.day < today ? 'is-late' : ''}" data-rec="${x.r.id}" role="button" tabindex="0">
      <span class="up-day">${x.day ? `<b>${x.day}</b><i>${MONTH_SHORT[S.month.m]}</i>` : '<b>—</b>'}</span>
      <span class="tx-body"><span class="tx-title">${x.r.emoji || '📌'} ${esc(x.r.name)}</span><span class="tx-sub">${x.paid ? `zapłacone ${fmtDay(x.paidTx.date)}` : x.day && x.day < today ? 'zwykle już po terminie, sprawdź' : x.day ? 'spodziewane' : 'termin nieznany'}${x.r.approx ? ', kwota orientacyjna' : ''}</span></span>
      ${x.paid ? `<button class="num up-amt up-tx" data-tx="${x.paidTx.id}" title="Pokaż płatność">${moneyNum(x.paidTx.amount)}</button><span class="up-check" aria-label="Zapłacone">✓</span>`
        : `<span class="num up-amt">${moneyNum(x.amount)}</span><button class="btn btn-small" data-paynow="${x.r.id}">Zapłacone</button>`}
    </div>`).join('')}</div>
    <p class="fold-foot"><span class="quiet small">Kliknij pozycję, żeby ją zmienić albo usunąć.</span><button class="text-btn" data-newrec>Dodaj</button></p>
  </details></section>`;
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
    if (t.type !== 'expense' || t.amount > 30000 || t.date < since || !t.merchant || isFixedTx(t)) continue;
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
function detectedSubsHTML() {
  const subs = detectSubs();
  if (!subs.length) return '';
  return `<section class="panel panel-detect">
    <div class="panel-head"><h2>Wykryte subskrypcje</h2><span class="quiet small">nie ma ich w kosztach stałych</span></div>
    ${subs.map((s) => `<div class="det-row">
      <span class="tx-body"><span class="tx-title">${esc(prettyName(s.name))}</span><span class="tx-sub">ok. ${moneyNum(s.amount)} zł, ${s.months > 1 ? `w ${s.months} z ostatnich miesięcy` : `ostatnio ${fmtDay(s.last)}`}</span></span>
      <span class="det-actions"><button class="btn btn-small" data-subadd="${esc(s.key)}" data-subname="${esc(prettyName(s.name))}" data-subamt="${s.amount}">Dodaj do stałych</button><button class="text-btn small" data-subignore="${esc(s.key)}">To nie subskrypcja</button></span>
    </div>`).join('')}
  </section>`;
}

// ---------- Bufor ----------
function bufferInfo() {
  if (!S.all) return null;
  const v = variableAverages();
  const nextYm = ym(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1));
  const cancelled = new Set(S.plan.cancel || []);
  const fixed = S.recurring.filter((r) => !isIncome(r) && (r.every || 0) > 0 && recActive(r, nextYm) && !cancelled.has(r.id)).reduce((s, r) => s + recMonthly(r), 0);
  const daily = v.rows.reduce((s, r) => s + (S.plan.targets?.[r.id] ?? r.avg), 0);
  const monthly = fixed + daily;
  if (!monthly) return null;
  return { days: Math.max(0, Math.floor((cashNow() / monthly) * 30)), monthly };
}

// ---------- Cele ----------
function goalsHTML(sim, monthlyPlan) {
  const goals = [...S.goals].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const n = new Date();
  const row = (g) => {
    const saved = g.kind === 'cash' ? goalBase() : (g.saved || 0);
    const target = g.target || 0;
    const pct = target ? Math.min(1, saved / target) : 0;
    let eta = '';
    if (target && saved >= target) eta = 'Osiągnięty!';
    else if (target && g.kind === 'cash') {
      const inv = S.goalsInvest ? investNow() : 0;
      const hit = sim.rows.find((r) => r.cashP + inv >= target);
      eta = hit ? `według planu: ${ymLabel(hit.m)}` : 'według planu: nie w ciągu 2 lat';
    } else if (target && monthlyPlan > 0) {
      const k = Math.ceil((target - saved) / monthlyPlan);
      eta = `${ymLabel(ym(new Date(n.getFullYear(), n.getMonth() + k, 1)))}, jeśli całą nadwyżkę odłożysz tutaj`;
    }
    let faster = '';
    const fun = funMonthly();
    if (target && saved < target && monthlyPlan > 0 && fun > 0) {
      const extra = Math.round(fun * 0.2), rem = target - saved;
      const k1 = Math.ceil(rem / monthlyPlan), k2 = Math.ceil(rem / (monthlyPlan + extra));
      if (k1 - k2 >= 1) faster = `−20% na Przyjemnościach (≈${moneyNum(extra)} zł/mies.) = <b>${k1 - k2} ${k1 - k2 === 1 ? 'miesiąc' : k1 - k2 < 5 ? 'miesiące' : 'miesięcy'} szybciej</b>`;
    }
    let need = '';
    if (target && g.deadline && saved < target) {
      const [dy, dm] = g.deadline.split('-').map(Number);
      const months = Math.max(1, (dy - n.getFullYear()) * 12 + (dm - 1 - n.getMonth()));
      need = `Do ${ymGen(g.deadline)} odkładaj ${moneyNum(Math.ceil((target - saved) / months))} zł miesięcznie.`;
    }
    return `<button class="goal" data-goal="${g.id}">
      <span class="goal-ic">${g.emoji || '🎯'}</span>
      <span class="goal-body">
        <span class="goal-top"><span class="tx-title">${esc(g.name)}</span><span class="goal-nums"><b>${moneyNum(saved)}</b>${target ? ` / ${moneyNum(target)} zł` : ' zł, ustaw kwotę'}</span></span>
        <span class="meter"><i style="width:${pct * 100}%"></i></span>
        <span class="tx-sub">${g.kind === 'cash' ? (S.goalsInvest ? 'liczone z gotówki i inwestycji' : 'liczone z gotówki na kontach') : 'odłożone, wpisujesz ręcznie'}${eta ? ` · ${eta}` : ''}${need ? `<br>${need}` : ''}${faster ? `<br>${faster}` : ''}</span>
      </span>
    </button>`;
  };
  return `<section class="panel panel-goals">
    <div class="panel-head"><h2>Cele</h2><button class="text-btn" data-newgoal>Dodaj cel</button></div>
    ${S.goals.some((g) => g.kind === 'cash') && investNow() ? `<div class="chips goals-inv"><button class="chip ${S.goalsInvest ? 'is-on' : ''}" data-goalsinv>📈 Licz też inwestycje (${moneyNum(investNow())} zł)</button></div>` : ''}
    <div class="goals">${goals.map(row).join('') || '<p class="quiet">Dodaj cel, np. samochód albo poduszkę bezpieczeństwa.</p>'}</div>
    ${goalPresetsHTML()}
  </section>`;
}

const GOAL_PRESETS = [['🚗', 'Auto'], ['🏠', 'Mieszkanie – wkład własny'], ['🚛', 'Prawo jazdy C+E'], ['🛟', 'Poduszka bezpieczeństwa']];
function goalPresetsHTML() {
  const have = new Set(S.goals.map((g) => (g.name || '').toLowerCase()));
  const SYN = { auto: /auto|samoch/, mieszkanie: /mieszka|wkład/, prawo: /c\+e|prawo jazdy|ciężar/, poduszka: /poduszk|awaryj/ };
  const left = GOAL_PRESETS.filter(([, n]) => { const re = SYN[n.toLowerCase().split(' ')[0]]; return ![...have].some((h) => re.test(h)); });
  return left.length ? `<div class="ph-chips goal-presets">${left.map(([e, n]) => `<button class="chip" data-goalpreset="${e}|${esc(n)}">${e} ${esc(n)}</button>`).join('')}</div>` : '';
}
/** Średnio miesięcznie na Przyjemności (3 pełne miesiące) – do „szybciej, gdyby…”. */
function funMonthly() {
  const n = new Date(), keys = [1, 2, 3].map((i) => ym(new Date(n.getFullYear(), n.getMonth() - i, 1)));
  const tot = (S.all || []).filter((t) => t.type === 'expense' && keys.includes(t.date.slice(0, 7)) && rootCat(t.categoryId).name === 'Przyjemności').reduce((a, t) => a + (t.amount || 0), 0);
  return tot / 3;
}
/** Krótko na Przeglądzie: postęp celów (szczegóły i terminy w Planie). */
function goalsMiniHTML() {
  const goals = [...S.goals].filter((g) => g.target).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (!goals.length) return '';
  const val = (g) => (g.kind === 'cash' ? goalBase() : (g.saved || 0));
  return `<section class="panel fold"><details>
    <summary class="fold-sum"><span class="fold-main"><b>Cele</b><small>${goals.slice(0, 3).map((g) => `${g.emoji || '🎯'} ${Math.min(100, Math.round((val(g) / g.target) * 100))}%`).join(' · ')}</small></span><span></span><span class="pay-chev">${ICON.chevR}</span></summary>
    <div class="goals-mini">${goals.map((g) => `<button class="goal-mini" data-goal="${g.id}"><span>${g.emoji || '🎯'} ${esc(g.name)}</span><b>${moneyNum(val(g))} / ${moneyNum(g.target)} zł</b><span class="meter"><i style="width:${Math.min(100, (val(g) / g.target) * 100)}%"></i></span></button>`).join('')}</div>
    <p class="fold-foot"><span class="quiet small">Terminy i tempo w Planie</span><button class="text-btn" data-goto="plan">Plan</button></p>
  </details></section>`;
}

const GOAL = { editing: null, kind: 'manual' };
function setGoalKind(k) {
  GOAL.kind = k;
  document.querySelectorAll('#goal-kind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === k));
  $('#goal-saved-wrap').classList.toggle('hidden', k === 'cash');
}
document.querySelectorAll('#goal-kind button').forEach((b) => b.addEventListener('click', () => setGoalKind(b.dataset.kind)));
function openGoalSheet(g) {
  GOAL.editing = g || null;
  $('#goal-title').textContent = g ? 'Edytuj cel' : 'Nowy cel';
  $('#goal-emoji').value = g?.emoji || '';
  $('#goal-name').value = g?.name || '';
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
  if (!name) { toast('Podaj nazwę celu'); return; }
  const data = { name, emoji: $('#goal-emoji').value.trim() || '🎯', kind: GOAL.kind, target: parseAmount($('#goal-target').value) || null,
    saved: GOAL.kind === 'cash' ? null : parseAmount($('#goal-saved').value) || 0, deadline: $('#goal-deadline').value || null };
  hideSheets();
  try {
    if (GOAL.editing) await updateDoc(userDoc('goals', GOAL.editing.id), data);
    else await addDoc(userCol('goals'), { ...data, order: S.goals.length });
    toast('Zapisano cel');
  } catch (e) { handleDbError(e); }
});
$('#goal-delete').addEventListener('click', async () => {
  if (!GOAL.editing || !confirm(`Usunąć cel „${GOAL.editing.name}”?`)) return;
  hideSheets();
  try { await deleteDoc(userDoc('goals', GOAL.editing.id)); toast('Usunięto'); } catch (e) { handleDbError(e); }
});

// ---------- Edycja średnich wpływów ----------
function mainIncome() {
  const inc = S.recurring.filter((r) => isIncome(r) && (r.every || 0) > 0);
  return inc.find((r) => r.id === 'wyplata') || inc.sort((a, b) => b.amount - a.amount)[0] || null;
}
function incomeEditorHTML() {
  const w = mainIncome();
  if (!w) return '';
  const rate = S.payRate || 3150;
  const hours = Math.round(w.amount / rate);
  const others = S.recurring.filter((r) => isIncome(r) && (r.every || 0) > 0 && r.id !== w.id);
  return `<section class="panel panel-income">
    <div class="panel-head"><h2>Średnie wpływy</h2><span class="quiet small">zmiana przelicza cały plan</span></div>
    <div class="inc-grid">
      <label class="field"><span>Wypłata miesięcznie (zł)</span>
        <div class="stepper"><button class="btn" data-incstep="-25000" aria-label="Mniej o 250 zł">−</button><input type="text" id="inc-amount" inputmode="decimal" value="${(w.amount / 100).toFixed(0)}"><button class="btn" data-incstep="25000" aria-label="Więcej o 250 zł">+</button></div></label>
      <div class="inc-or">albo</div>
      <div class="row2">
        <label class="field grow"><span>Godziny w miesiącu</span><input type="text" id="inc-hours" inputmode="numeric" value="${hours}"></label>
        <label class="field grow"><span>Stawka (zł/h)</span><input type="text" id="inc-rate" inputmode="decimal" value="${(rate / 100).toFixed(2).replace('.', ',')}"></label>
      </div>
    </div>
    <p class="quiet small">Razem z ${others.map((r) => `${esc(r.name.toLowerCase())} (${moneyNum(recMonthly(r))} zł${r.startsOn ? ` od ${ymGen(r.startsOn)}` : ''})`).join(', ') || 'innymi wpływami'}: <b class="paper">${moneyNum(w.amount + others.filter((r) => recActive(r, ym(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)))).reduce((s, r) => s + recMonthly(r), 0))} zł</b> miesięcznie.</p>
  </section>`;
}
async function saveIncome(amount) {
  const w = mainIncome();
  if (!w || !amount || amount === w.amount) return;
  try {
    await updateDoc(userDoc('recurring', w.id), { amount, approx: false, note: `ok. ${Math.round(amount / (S.payRate || 3150))} h × ${((S.payRate || 3150) / 100).toFixed(2).replace('.', ',')} zł` });
    toast(`Wypłata w planie: ${money(amount)}`);
  } catch (e) { handleDbError(e); }
}
function bindExtras(v) {
  v.querySelectorAll('[data-paynow]').forEach((b) => b.addEventListener('click', () => {
    const r = S.recurring.find((x) => x.id === b.dataset.paynow);
    if (r) openTxSheet({ prefill: { amount: (r.amount / 100).toFixed(2), note: r.name, cat: CAT_FOR_REC(r) } });
  }));
  v.querySelectorAll('[data-subadd]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await addDoc(userCol('recurring'), { name: b.dataset.subname, emoji: '🔁', amount: +b.dataset.subamt, every: 1, type: 'expense', startsOn: null, endsOn: null, match: b.dataset.subadd, order: S.recurring.length });
      toast('Dodane do kosztów stałych');
    } catch (e) { handleDbError(e); }
  }));
  v.querySelectorAll('[data-subignore]').forEach((b) => b.addEventListener('click', () => {
    S.ignoredSubs = [...new Set([...(S.ignoredSubs || []), b.dataset.subignore])];
    setDoc(userDoc('meta', 'settings'), { ignoredSubs: S.ignoredSubs }, { merge: true }).catch(handleDbError);
    render();
  }));
  v.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => openGoalSheet(S.goals.find((g) => g.id === b.dataset.goal))));
  v.querySelectorAll('[data-newgoal]').forEach((b) => b.addEventListener('click', () => openGoalSheet(null)));
  v.querySelectorAll('[data-goalsinv]').forEach((b) => b.addEventListener('click', () => {
    S.goalsInvest = !S.goalsInvest; render();
    setDoc(userDoc('meta', 'settings'), { goalsInvest: S.goalsInvest }, { merge: true }).catch(handleDbError);
  }));
  v.querySelectorAll('[data-goalpreset]').forEach((b) => b.addEventListener('click', () => {
    const [e, n] = b.dataset.goalpreset.split('|');
    openGoalSheet(null); $('#goal-emoji').value = e; $('#goal-name').value = n; $('#goal-target').focus();
  }));
  const amt = v.querySelector('#inc-amount');
  if (amt) {
    amt.addEventListener('change', () => saveIncome(parseAmount(amt.value)));
    v.querySelectorAll('[data-incstep]').forEach((b) => b.addEventListener('click', () => {
      const val = Math.max(0, parseAmount(amt.value) + +b.dataset.incstep);
      amt.value = (val / 100).toFixed(0); saveIncome(val);
    }));
    const fromHours = () => {
      const h = parseFloat(v.querySelector('#inc-hours').value.replace(',', '.')) || 0;
      const rate = parseAmount(v.querySelector('#inc-rate').value) || 3150;
      if (rate !== S.payRate) { S.payRate = rate; setDoc(userDoc('meta', 'settings'), { payRate: rate }, { merge: true }).catch(() => {}); }
      const val = Math.round(h * rate);
      amt.value = (val / 100).toFixed(0); saveIncome(val);
    };
    v.querySelector('#inc-hours').addEventListener('change', fromHours);
    v.querySelector('#inc-rate').addEventListener('change', fromHours);
  }
}

// ---------- Podsumowanie ----------
function workSummaryHTML(months, income) {
  const rate = S.payRate || 3150;
  const rows = months.map((m) => ({ m, h: hrs(workShifts(m)) })).filter((x) => x.h > 0);
  if (!rows.length) return '';
  const H = Math.round(rows.reduce((s, x) => s + x.h, 0) * 10) / 10, P = Math.round(H * rate);
  return `<section class="panel">
      <h2>💼 Praca w DSC</h2>
      <div class="rank">${rows.map((x) => `<div class="rank-row"><span class="rank-name">${MONTH_NOM[+x.m.slice(5, 7) - 1]} ${x.m.slice(0, 4)}</span><span class="quiet">${hFmt(x.h)}</span><span class="num strong">${moneyNum(Math.round(x.h * rate))}</span></div>`).join('')}</div>
      <p class="quiet small work-note">Razem <b class="paper">${hFmt(H)}</b> pracy, czyli ok. <b class="paper">${money(P)}</b> przy ${(rate / 100).toFixed(2).replace('.', ',')} zł/h${income ? `. To ${Math.round((P / income) * 100)}% wpływów z tego okresu` : ''}. Liczone z grafików wysłanych botowi.</p>
    </section>`;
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
    { key: 'thisMonth', label: 'Ten miesiąc', from: curMonth + '-01', to: today },
    { key: 'lastMonth', label: 'Poprzedni miesiąc', from: pm + '-01', to: end(pm) },
    { key: 'last30', label: 'Ostatnie 30 dni', from: addDays(today, -29), to: today },
    { key: 'last90', label: 'Ostatnie 90 dni', from: addDays(today, -89), to: today },
  ];
  if (last12.length) opts.push({ key: 'last12', label: `Ostatnie ${last12.length} pełnych mies.`, from: last12[0] + '-01', to: end(last12.at(-1)), byMonth: true });
  years.forEach((y) => opts.push({ key: y, label: `Rok ${y}`, from: `${y}-01-01`, to: y === String(n.getFullYear()) ? today : `${y}-12-31`, byMonth: true }));
  const r = S.sumRange || {};
  opts.push({ key: 'custom', label: 'Własny zakres', from: r.from || curMonth + '-01', to: r.to || today });
  return opts.map((o) => ({ ...o, months: [...new Set(months.filter((m) => m >= o.from.slice(0, 7) && m <= o.to.slice(0, 7)))] }));
}

function renderSummary() {
  freshAll();
  if (!S.all) return '<div class="page"><p class="quiet">Liczę…</p></div>';
  const periods = summaryPeriods();
  const per = periods.find((p) => p.key === S.sumPeriod) || periods.find((p) => p.key === 'last12') || periods[0];
  const chips = `<div class="chips">${periods.map((p) => `<button class="chip ${p.key === per.key ? 'is-on' : ''}" data-period="${p.key}">${p.label}</button>`).join('')}</div>
    ${per.key === 'custom' ? `<div class="range-row"><label>Od <input type="date" id="sum-from" value="${per.from}"></label><label>Do <input type="date" id="sum-to" value="${per.to}"></label></div>` : ''}`;
  if (!per || !per.months.length) return `<div class="page">${chips}<p class="quiet">Brak operacji w tym okresie.</p></div>`;
  const W = S.all.filter((t) => t.date >= per.from && t.date <= per.to);
  const periodDays = dayDiff(per.from, per.to) + 1;
  const M = per.byMonth ? Math.max(1, per.months.length) : Math.max(periodDays / 30.44, 1 / 30.44);
  const exp = W.filter((t) => t.type === 'expense');
  const inc = W.filter((t) => t.type === 'income');
  const sum = (a) => a.reduce((s, t) => s + t.amount, 0);
  const E = sum(exp), I = sum(inc);
  const saved = I - E;
  const BIG = 100000; // jednorazowe > 1000 zł
  const regular = sum(exp.filter((t) => t.amount <= BIG));
  const days = periodDays;

  // kategorie
  const cats = new Map();
  for (const t of exp) {
    const rid = rootId(t.categoryId);
    const c = cats.get(rid) || { sum: 0, n: 0, months: {}, subs: new Map() };
    c.sum += t.amount; c.n++; const mo = t.date.slice(0, 7); c.months[mo] = (c.months[mo] || 0) + t.amount;
    if (rid !== t.categoryId) c.subs.set(t.categoryId, (c.subs.get(t.categoryId) || 0) + t.amount);
    cats.set(rid, c);
  }
  const catList = [...cats.entries()].map(([id, c]) => ({ cat: catById(id), id, ...c, top: Object.entries(c.months).sort((a, b) => b[1] - a[1])[0], active: Object.keys(c.months).length })).sort((a, b) => b.sum - a.sum);
  const maxCat = catList[0]?.sum || 1;

  // miesiące
  const months = per.months.map((m) => ({ m, e: sum(exp.filter((t) => t.date.startsWith(m))), i: sum(inc.filter((t) => t.date.startsWith(m))) }));
  const maxM = Math.max(1, ...months.map((x) => Math.max(x.e, x.i)));
  const mName = (m) => `${MONTH_NOM[+m.slice(5, 7) - 1]}`;

  // sklepy
  const NICE = { zabka: 'Żabka', bolt: 'Bolt', glovo: 'Glovo', 'glovo prime': 'Glovo Prime', apple: 'Apple (App Store, iCloud)', amazon: 'Amazon', 'amazon prime': 'Amazon Prime', xkom: 'x-kom', mediaexpert: 'Media Expert', mcdonalds: "McDonald's", lidl: 'Lidl', biedronka: 'Biedronka', netflix: 'Netflix', youtube: 'YouTube Premium', spotify: 'Spotify', steam: 'Steam', csfloat: 'CSFloat', csgofloat: 'CSFloat', 'uber eats': 'Uber Eats', 'uber one': 'Uber One', uber: 'Uber', disney: 'Disney+', anthropic: 'Claude (Anthropic)', allegro: 'Allegro', zalando: 'Zalando', rossmann: 'Rossmann', carrefour: 'Carrefour', intercity: 'PKP Intercity', betclic: 'Betclic', inpost: 'InPost' };
  const mk = (t) => prettyName((t.merchant || t.note || catById(t.categoryId).name).replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\s+[A-Z]?\d[\w.]*$/, '').replace(/\*.*$/, '').trim());
  const merch = new Map();
  for (const t of exp) {
    const raw = mk(t);
    let k = merchantKey(t.merchant || raw) || raw;
    if (k === 'csgofloat') k = 'csfloat';
    const m = merch.get(k) || { name: NICE[k] || raw, sum: 0, n: 0 };
    m.sum += t.amount; m.n++; merch.set(k, m);
  }
  const bySum = [...merch.values()].sort((a, b) => b.sum - a.sum).slice(0, 10);
  const byCount = [...merch.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  const biggest = [...exp].sort((a, b) => b.amount - a.amount).slice(0, 6);
  const small = exp.filter((t) => t.amount < 3000);
  const wd = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
  const byWd = [0, 0, 0, 0, 0, 0, 0];
  exp.filter((t) => t.amount <= BIG).forEach((t) => { byWd[(new Date(t.date + 'T12:00:00').getDay() + 6) % 7] += t.amount; });
  const topWd = byWd.indexOf(Math.max(...byWd));
  const subs = catList.find((c) => c.cat.fixed || c.cat.name === 'Subskrypcje');
  const food = catList.filter((c) => /jedzenie|spożywcze/i.test(c.cat.name)).reduce((s, c) => s + c.sum, 0);
  const incCats = new Map();
  inc.forEach((t) => incCats.set(t.categoryId, (incCats.get(t.categoryId) || 0) + t.amount));

  return `<div class="page page-wide">
    ${chips}
    <p class="quiet">Okres: ${fmtDay(per.from)} ${per.from.slice(0, 4)} – ${fmtDay(per.to)} ${per.to.slice(0, 4)} (${periodDays} dni). Przelewy własne, doładowania i przewalutowania nie są liczone.</p>

    <section class="sum-hero">
      <div class="sum-big"><p class="hero-label">${per.byMonth ? 'Średnio wydajesz miesięcznie' : `Wydane w okresie (${periodDays} dni)`}</p><p class="hero-amount">${splitMoney(per.byMonth ? Math.round(E / M) : E)}<span class="cur">zł</span></p>
        ${(() => { const fx = sum(exp.filter((t) => isFixedCat(t.categoryId))), tr = sum(exp.filter((t) => isTripCat(t.categoryId))); return `<p class="quiet">Codzienne <b class="paper">${money(E - fx - tr)}</b> · stałe opłaty <b class="paper">${money(fx)}</b>${tr ? ` · wyjazdy <b class="paper">${money(tr)}</b>` : ''}</p>`; })()}
        <p class="quiet">Bez jednorazowych zakupów powyżej 1000 zł: <b class="paper">${money(Math.round(regular / M))}</b> miesięcznie, czyli ${money(Math.round(regular / days))} dziennie.</p></div>
      <dl class="hero-stats sum-stats">
        <div><dt>Wydatki w okresie</dt><dd>${moneyNum(E)}</dd></div>
        <div><dt>Wpływy w okresie</dt><dd class="is-in">${moneyNum(I)}</dd></div>
        <div><dt>${saved >= 0 ? 'Zostało na plusie' : 'Wydałeś więcej o'}</dt><dd class="${saved >= 0 ? 'is-in' : 'is-warn'}">${moneyNum(Math.abs(saved))}</dd></div>
        <div><dt>Stopa oszczędzania</dt><dd>${I ? Math.round((saved / I) * 100) : 0}%</dd></div>
      </dl>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Na co idzie najwięcej<small class="h-note">${per.byMonth ? 'razem w okresie · średnio na miesiąc · udział' : 'razem w okresie · udział w wydatkach'}</small></h2></div>
      <div class="mrows">${catList.map((c) => `<div class="mrow-wrap"><button class="mrow" data-fcatgo="${c.id}">
          <span class="mrow-name">${c.cat.emoji} ${esc(c.cat.name)}${c.cat.fixed ? '<em>stałe</em>' : ''}</span>
          <span class="mrow-val">${moneyNum(c.sum)}</span>
          <span class="mbar"><i style="width:${(c.sum / maxCat) * 100}%;--c:${c.cat.color}"></i></span>
          <span class="mrow-sub">${Math.max(1, Math.round((c.sum / E) * 100))}% wydatków${per.byMonth ? ` · śr. ${moneyNum(Math.round(c.sum / M))} / mies.` : ''}${per.byMonth && c.active > 1 ? ` · najwięcej w ${MONTH_LOC[+c.top[0].slice(5, 7) - 1]}` : ''}</span>
        </button>${c.subs.size ? `<div class="sum-subs">${[...c.subs.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => `<span>${catById(id).emoji} ${esc(catById(id).name)} <b>${moneyNum(v)}</b></span>`).join('')}</div>` : ''}</div>`).join('')}</div>
    </section>

    <div class="two-col">
      <section class="panel">
        <h2>${per.months.length > 1 ? 'Miesiąc po miesiącu' : 'Wydatki i wpływy'}</h2>
        <div class="mm2">${months.map((x) => `<button class="mm2-row" data-month="${+x.m.slice(0, 4)}-${+x.m.slice(5, 7) - 1}">
          <span class="mm2-head"><b>${mName(x.m)}${x.m.slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + x.m.slice(0, 4) : ''}</b><span class="${x.i - x.e >= 0 ? 'is-in' : 'is-warn'}">${x.i - x.e >= 0 ? '+' : '−'}${moneyNum(Math.abs(x.i - x.e))}</span></span>
          <span class="mm2-line"><span>wydatki</span><span class="mbar"><i style="width:${(x.e / maxM) * 100}%;--c:var(--orange)"></i></span><b>${moneyNum(x.e)}</b></span>
          <span class="mm2-line"><span>wpływy</span><span class="mbar"><i style="width:${(x.i / maxM) * 100}%;--c:var(--green)"></i></span><b>${moneyNum(x.i)}</b></span>
        </button>`).join('')}</div>
        <p class="quiet small">Kwota przy nazwie miesiąca to wynik: wpływy minus wydatki.</p>
      </section>

      <section class="panel panel-trend">
        <h2>Ostatnie 12 miesięcy</h2>
        ${trendHTML()}
      </section>

      <section class="panel">
        <h2>Gdzie zostawiasz najwięcej</h2>
        <div class="rank">${bySum.map((m, i) => `<div class="rank-row"><span class="rank-n">${i + 1}</span><span class="rank-name">${esc(m.name)}</span><span class="quiet">${m.n}×</span><span class="num strong">${moneyNum(m.sum)}</span></div>`).join('')}</div>
      </section>
    </div>

    <div class="two-col">
      <section class="panel">
        <h2>Najczęstsze zakupy</h2>
        <div class="rank">${byCount.map((m) => `<div class="rank-row"><span class="rank-name">${esc(m.name)}</span><span class="quiet">${m.n}× po ok. ${moneyNum(Math.round(m.sum / m.n))}</span><span class="num strong">${moneyNum(m.sum)}</span></div>`).join('')}</div>
      </section>
      <section class="panel">
        <h2>Największe pojedyncze wydatki</h2>
        <div class="rank">${biggest.map((t) => `<div class="rank-row"><span class="rank-name">${esc(mk(t))}<span class="quiet small"> ${fmtDay(t.date)}, ${esc(catById(t.categoryId).name)}</span></span><span class="num strong">${moneyNum(t.amount)}</span></div>`).join('')}</div>
      </section>
    </div>

    ${workSummaryHTML(per.months, I)}

    <section class="panel">
      <h2>Warto wiedzieć</h2>
      <ul class="facts">
        <li><b>${small.length} drobnych zakupów</b> poniżej 30 zł dało razem <b>${money(sum(small))}</b>, czyli ${money(Math.round(sum(small) / M))} miesięcznie.</li>
        ${subs ? `<li>Subskrypcje kosztują Cię <b>${money(Math.round(subs.sum / M))}</b> miesięcznie, w skali roku to około <b>${money(Math.round((subs.sum / M) * 12))}</b>.</li>` : ''}
        ${food ? `<li>Jedzenie (sklepy i na mieście) to <b>${money(Math.round(food / M))}</b> miesięcznie, ${money(Math.round(food / days))} dziennie.</li>` : ''}
        <li>Najwięcej codziennych wydatków robisz w <b>${wd[topWd]}</b> (${money(byWd[topWd])} w okresie, bez dużych jednorazowych).</li>
        <li>Najdroższy miesiąc to <b>${(() => { const x = [...months].sort((a, b) => b.e - a.e)[0]; return `${mName(x.m).toLowerCase()} (${money(x.e)})`; })()}</b>, najtańszy to <b>${(() => { const x = [...months].filter((a) => a.e).sort((a, b) => a.e - b.e)[0]; return x ? `${mName(x.m).toLowerCase()} (${money(x.e)})` : '—'; })()}</b>.</li>
        ${[...incCats.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => `<li>Wpływy z kategorii <b>${esc(catById(id).name)}</b>: ${money(v)}, średnio ${money(Math.round(v / M))} miesięcznie.</li>`).join('')}
      </ul>
    </section>
  </div>`;
}

// ---------- Import z banku ----------
const dayDiff = (a, b) => Math.abs((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 86400000);

async function startImport(files) {
  if (!files.length) return;
  try {
    toast('Wczytuję pliki…');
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
    if (!rows.length) { toast('Brak operacji w pliku'); return; }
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
      const m = manual.filter((t) => !used.has(t.id) && t.type === r.type && t.amount === r.amount && dayDiff(t.date, r.date) <= 2)
        .sort((a, b) => dayDiff(a.date, r.date) - dayDiff(b.date, r.date))[0];
      if (m) { used.add(m.id); plan.matched.push({ row: r, tx: m }); continue; }
      // niepewne: ta sama kwota, ale 3–5 dni różnicy, albo prawie ta sama kwota (napiwek, przewalutowanie) – import z prośbą o potwierdzenie
      const near = manual.find((t) => !used.has(t.id) && t.type === r.type && ((t.amount === r.amount && dayDiff(t.date, r.date) <= 5) || (Math.abs(t.amount - r.amount) <= Math.max(100, t.amount * 0.05) && dayDiff(t.date, r.date) <= 2)));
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
    go('more', 'import');
    window.scrollTo({ top: 0 });
  } catch (e) {
    console.error(e);
    toast(e.message || 'Nie udało się wczytać pliku');
  }
}

function renderImport() {
  const p = S.imp;
  if (!p) return '';
  const nNew = p.groupList.reduce((s, g) => s + g.rows.length, 0);
  const missing = p.groupList.filter((g) => g.include && !g.cat).length;
  const opts = (type, sel) => `<option value="">— wybierz kategorię —</option>` + S.cats.filter((c) => c.type === type && !c.hidden && !c.parentId)
    .flatMap((r) => [r, ...subsOf(r.id)]).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.parentId ? '\u00a0\u00a0\u00a0↳ ' : ''}${c.emoji} ${esc(c.name)}</option>`).join('');
  const fmtD = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pl-PL');
  const sumOf = (rows) => rows.reduce((s, r) => s + r.amount, 0);
  const total = p.groupList.filter((g) => g.include).reduce((s, g) => s + g.rows.length, 0) + p.transfers.length + p.matched.length;
  return `<div class="page">
    <section class="panel">
      <div class="panel-head"><h2>Import: ${esc(p.accounts.join(', '))}</h2><button class="text-btn" id="imp-cancel">Anuluj</button></div>
      <div class="quiet" style="font-size:13px;margin-top:6px">${fmtD(p.from)} – ${fmtD(p.to)}</div>
      <div class="stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat"><div class="k">Nowe do dodania</div><div class="v">${nNew}</div></div>
        <div class="stat"><div class="k">Pasują do Twoich wpisów</div><div class="v is-in">${p.matched.length}</div></div>
        <div class="stat"><div class="k">Przelewy własne / gotówka</div><div class="v quiet">${p.transfers.length}</div></div>
        <div class="stat"><div class="k">Już zaimportowane</div><div class="v quiet">${p.already}</div></div>
      </div>
    </section>
    ${p.groupList.length ? `<section class="panel">
      <h2>Sklepy i odbiorcy (${p.groupList.length})</h2>
      <p class="quiet" style="margin:-4px 0 10px;font-size:13px">Kategorię wybierasz raz dla całej grupy i zapamiętuje się na przyszłość. Odznacz, czego nie chcesz importować. Grupy bez kategorii są na górze.</p>
      ${p.groupList.map((g, i) => `
        <div class="imp-row ${g.include ? '' : 'off'}">
          <input type="checkbox" data-gi="${i}" ${g.include ? 'checked' : ''}>
          <div class="imp-main">
            <div class="imp-name">${esc(g.name)}</div>
            <div class="imp-meta">${g.rows.length}× · <span class="${g.type === 'income' ? 'is-in' : ''}">${g.type === 'income' ? '+' : '−'}${money(sumOf(g.rows))}</span>${g.fromRule ? ' · zapamiętane' : ''}</div>
            <select data-gc="${i}" class="imp-select ${g.cat ? '' : 'need'}">${opts(g.type, g.cat)}</select>
          </div>
        </div>`).join('')}
    </section>` : ''}
    ${p.transfers.length ? `<section class="panel">
      <h2>Przelewy własne, doładowania i gotówka</h2>
      <p class="quiet" style="margin:-4px 0 6px;font-size:13px">Zapiszą się w historii, ale <b>nie liczą się</b> do wydatków ani przychodów (np. PKO ↔ Revolut, przewalutowania, bankomat). Każdą możesz potem otworzyć i zamienić na wydatek.</p>
      <div class="quiet" style="font-size:13px">${p.transfers.length} operacji</div>
    </section>` : ''}
    <div class="imp-bar">
      <button class="btn btn-primary btn-block" id="imp-go">${missing ? `Wybierz kategorię dla ${missing} grup` : `Importuj ${total} operacji`}</button>
    </div></div>`;
}

function bindImport(v) {
  const p = S.imp;
  v.querySelector('#imp-cancel')?.addEventListener('click', () => { S.imp = null; goMoney('settings'); });
  v.querySelectorAll('[data-gi]').forEach((el) => el.addEventListener('change', () => { p.groupList[+el.dataset.gi].include = el.checked; render(); }));
  v.querySelectorAll('[data-gc]').forEach((el) => el.addEventListener('change', () => {
    p.groupList[+el.dataset.gc].cat = el.value || null;
    const y = window.scrollY;
    renderNow();
    window.scrollTo({ top: y });
  }));
  v.querySelector('#imp-go')?.addEventListener('click', runImport);
}

async function runImport() {
  const p = S.imp;
  const firstMissing = p.groupList.findIndex((g) => g.include && !g.cat);
  if (firstMissing >= 0) {
    document.querySelector(`[data-gc="${firstMissing}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Wybierz kategorie albo odznacz grupy');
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
    if (btn) { btn.disabled = true; btn.textContent = 'Importuję…'; }
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach(([op, ref, data]) => (op === 'set' ? batch.set(ref, data) : batch.update(ref, data)));
      await batch.commit();
    }
    const added = ops.filter(([op, ref]) => op === 'set' && ref.path.includes('/transactions/')).length;
    S.imp = null;
    S.allLoadedAt = 0;
    loadAll();
    toast(`Zaimportowano ${added} operacji ✓`);
    goMoney('home');
  } catch (e) { handleDbError(e); }
}

// ---------- Eksport ----------
async function exportData() {
  try {
    toast('Przygotowuję kopię…');
    const [txs, cats, rules] = await Promise.all([getDocs(userCol('transactions')), getDocs(userCol('categories')), getDocs(userCol('rules'))]);
    const plain = (snap) => snap.docs.map((d) => {
      const o = { id: d.id, ...d.data() };
      for (const k of ['createdAt', 'updatedAt']) if (o[k]?.toDate) o[k] = o[k].toDate().toISOString();
      return o;
    });
    const data = { exportedAt: new Date().toISOString(), version: APP_VERSION, categories: plain(cats), rules: plain(rules), transactions: plain(txs) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `finanse-kopia-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { handleDbError(e); }
}


/** Dzienny budżet na codzienne wydatki: suma limitów (albo średnich) / dni miesiąca – do kolorów w kalendarzu. */
function dailyBudget(y, m) {
  const off = limitOff();
  const v = variableAverages();
  const total = v.rows.filter((r) => !off.has(r.id)).reduce((s, r) => s + (S.plan.targets?.[r.id] ?? r.avg), 0);
  return total ? total / daysInMonth(y, m) : 0;
}
export { dailyBudget, isFixedCat as isFixedCatM };
export { txRow, openTxSheet, openCatSheet, renderCategories, renderImport, variableAverages, isFixedTx, upcomingList, assetValue, cashNow, prettyName, exportData, startImport, recMonthly, isIncome, mainIncome };
