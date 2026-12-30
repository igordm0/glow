// ===== Glow – wyszukiwanie wszystkiego, szybkie dodawanie tekstem, skróty klawiszowe, ukrywanie kwot, eksport =====
import { S, $, esc, todayISO, addDays, dowOf, longDay, dayName, n1, norm, catById, rootCat, registerPage, renderNow, openPage, go, back, onAction, toast, handleDbError, userCol, userDoc, APP_VERSION, cost, hook, afterRender, topPage, showSheet, hideSheets, parseAmount, render, shiftOn } from './core.js';
import { getDocs, getDoc } from './fs.js';
import { openTxSheet, prettyName, merchantKey } from './money.js';
import { payRow } from './money-ui.js';
import { openTaskSheet, taskRow, saveShift } from './week.js';
import { parseShift } from './shift.js';
import { openBuy } from './budget-ui.js';
import { quick } from './add.js';
import { COL, tile, catTile, recTile, goalTile, zl, zr, to, act, row, list, sec, note, wide, empty, svg, onChange } from './ui.js';

// ---------- Ekrany i akcje, po angielsku i po polsku ----------
const W = [
  ['Cash Ahead', 'trend', COL.blue, to('forecast'), 'prognoza gotowka przyszlosc forecast month by month'], ['Can I Buy It?', 'bag', COL.pink, act('buyNew'), 'czy kupic zakup kupno'], ['Budget', 'card', COL.green, to('budget'), 'budzet na dzis limity today'], ['Limits', 'plan', COL.indigo, to('limits'), 'limity'], ['Set New Limits', 'plan', COL.indigo, to('newlimits'), 'nowe limity propozycja'],
  ['Payments', 'card', COL.gray, to('payments'), 'wydatki platnosci historia transakcje'], ['Accounts', 'bank', COL.gray, to('accounts'), 'konta saldo bank'], ['Investments', 'trend', COL.blue, to('investments'), 'inwestycje xtb skiny'], ['Net Worth', 'trend', COL.blue, to('networth'), 'majatek'], ['Fixed Payments', 'lock', COL.gray, to('subscriptions'), 'subskrypcje subscriptions stale oplaty rachunki raty fryzjer dentysta prawie wydane almost spent'],
  ['Income', 'in', COL.green, to('income'), 'wyplata przychod godziny pensja'], ['One-Time Expenses', 'bolt', '#F08C00', to('oneoffs'), 'jednorazowe aparat'], ['Goals', 'flag', COL.orange, to('goals'), 'cele oszczednosci auto mieszkanie'], ['Plan', 'plan', COL.indigo, to('plan'), 'plan'], ['Reports', 'chart', COL.green, to('reports'), 'raporty statystyki'], ['Year', 'target', COL.green, to('year'), 'rok 2027 cel roku'],
  ['Money Owed', 'people', '#F08C00', to('owed'), 'dlugi kto wisi pozyczka oddac'], ['Waiting List', 'clock', '#F08C00', to('wishes'), 'lista zachcianek poczekaj'], ['Rate Payments', 'star', '#F0AD00', to('rateall'), 'ocen wydatki ocenianie'], ['Bank Statements', 'down', COL.green, to('statements'), 'wyciagi import csv'], ['Categories', 'tag', COL.orange, to('categories'), 'kategorie'],
  ['Sleep', 'moon', COL.teal, to('sleep'), 'sen spanie'], ['Weight', 'scale', COL.purple, to('weight'), 'waga'], ['Body Fat', 'scale', COL.orange, to('fat'), 'tluszcz'], ['Steps', 'walk', COL.orange, to('steps'), 'kroki'], ['Gym', 'gym', COL.pink, to('gym'), 'silownia trening'], ['Patterns', 'spark', COL.indigo, to('patterns'), 'zaleznosci'], ['Body Photos', 'camera', COL.gray, to('photos'), 'zdjecia'], ['Skin Care', 'drop', '#32ADE6', to('skin'), 'pielegnacja cera twarz krem zel spf skincare poradnik rutyna'], ['Face Photos', 'camera', COL.gray, to('skinphotos'), 'zdjecia twarzy cera'],
  ['Close the Day', 'moon', COL.indigo, to('close'), 'zamknij dzien wieczor podsumowanie nastroj'], ['Habits', 'check', COL.green, to('habits'), 'nawyki'], ['Year Goals', 'flag', COL.blue, to('ygoals'), 'cele na rok postanowienia'], ['Day by Day', 'cal', COL.blue, to('yearmap'), 'rok w kratkach mapa heatmap'], ['Tasks', 'check', COL.orange, to('tasks'), 'zadania'], ['Work', 'work', COL.indigo, to('work'), 'praca grafik dsc'],
  ['Car', 'car', COL.blue, to('car'), 'auto samochod oc paliwo rata kredyt ile kosztuje'], ['Exams', 'cap', COL.purple, to('study'), 'egzamin egzaminy sesja kolokwium obrona praca inzynierska projekt nauka studia plan nauki deadline'], ['Notifications', 'bell', COL.red, to('push'), 'powiadomienia push iphone'], ['Messages', 'bell', COL.gray, to('inbox'), 'wiadomosci skrzynka od bota'],
  ['Trips', 'plane', '#32ADE6', to('trips'), 'wyjazdy podroz'], ['Data Sources', 'cloud', COL.blue, to('sources'), 'zrodla danych swiezosc'], ['Export', 'doc', COL.blue, to('export'), 'eksport kopia backup csv json'], ['Settings', 'gear', COL.gray, to('settings'), 'ustawienia'], ['What’s New', 'spark', COL.indigo, to('news'), 'nowosci'], ['Shortcuts', 'phone', COL.dark, to('keys'), 'skroty klawiatura'],
  ['Put Aside', 'in', COL.green, to('aside'), 'ile odlozyc oszczedzanie wyplata zainwestowac'], ['Cash Flow', 'swap', COL.green, to('flow'), 'przeplywy bilans stopa oszczednosci na ile starczy poduszka runway'], ['Worth a Look', 'alert', '#F08C00', to('odd'), 'nietypowe wydatki alerty'], ['No-Spend Days', 'cal', COL.green, to('quiet'), 'dni bez wydatkow'],
  ['Investing Calculator', 'chart', COL.indigo, to('calc', { k: 'grow' }), 'kalkulator procent skladany ike ikze belka inwestowanie'], ['Flat Calculator', 'house', COL.teal, to('calc', { k: 'flat' }), 'mieszkanie kredyt hipoteka rata wklad'], ['Store Rules', 'bag', '#F08C00', to('rules'), 'reguly sklepy kategoria automatyczna'],
  ['Start a Workout', 'gym', COL.pink, to('train'), 'trening zapis serie zacznij przerwa stoper'], ['Workout Plan', 'list', COL.pink, to('routines'), 'plan treningowy fbw push pull legs'], ['Records', 'star', '#F0AD00', to('records'), 'rekordy zyciowki pr'], ['Sets per Muscle', 'body', COL.indigo, to('muscles'), 'partie miesnie objetosc serie'], ['Plates and Max', 'scale', COL.gray, to('plates'), 'talerze sztanga 1rm maksymalny ciezar'],
  ['Food', 'food', COL.orange, to('food'), 'jedzenie kalorie bialko posilek dieta makro woda'], ['Measurements', 'body', COL.purple, to('measures'), 'wymiary obwod pas klatka'], ['Body Goals', 'target', COL.purple, to('bodygoals'), 'cele ciala sen kroki kalorie bialko'], ['Mood', 'spark', COL.green, to('mood'), 'nastroj energia samopoczucie'], ['Journal', 'book', COL.orange, to('journal'), 'dziennik pamietnik wpisy'],
  ['Challenge', 'flag', COL.red, to('challenge'), 'wyzwanie 30 75 dni glow up'], ['Focus', 'clock', COL.purple, to('focus'), 'skupienie pomodoro timer nauka'], ['Dates', 'gift', '#AF52DE', to('dates'), 'urodziny gwarancja dowod paszport zwrot rocznica wazne daty'], ['Days Without', 'shield', COL.green, to('without'), 'dni bez nalog fast food rzucam'], ['Week Review', 'cal', COL.indigo, to('review'), 'przeglad tygodnia podsumowanie priorytety'], ['Ready for the New Year', 'flag', COL.blue, to('ready'), 'start 2027 lista przygotowania'],
  ['Hide Amounts', 'shield', COL.gray, act('hideMoney'), 'ukryj kwoty prywatnosc'],
];

// ---------- „35 żabka”, „jutro 18:00 oddać projekt” ----------
const DAYS_PL = ['niedziel', 'poniedzial', 'wtor', 'srod', 'czwart', 'piat', 'sobot'];
/** Zwraca { kind: 'expense', amount, text } | { kind: 'task', title, due, time } | { kind: 'shift', date, start, end | off } | null. */
export function parseQuick(q, today = todayISO()) {
  const s = q.trim().replace(/\s+/g, ' '); if (s.length < 3) return null;
  const sh = parseShift(s);
  const a = /^(?:[-−]?\s*)(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:zł|zl|pln)?\s+(.{2,})$/i.exec(s) || null, b = !a && /^(.{2,}?)\s+(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:zł|zl|pln)?$/i.exec(s);
  const when = (t) => {
    let due = null, time = null, rest = ` ${t} `; const cut = (re) => { const m = re.exec(rest); if (m) rest = rest.replace(m[0], ' '); return m; };
    const tm = cut(/\s(?:o\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)\s/); if (tm) time = `${tm[1].padStart(2, '0')}:${tm[2]}`;
    if (cut(/\s(?:dzisiaj|dziś|dzis|today)\s/i)) due = today; else if (cut(/\s(?:pojutrze)\s/i)) due = addDays(today, 2); else if (cut(/\s(?:jutro|tomorrow)\s/i)) due = addDays(today, 1);
    else { const d = cut(/\s(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s/); if (d && +d[2] >= 1 && +d[2] <= 12 && +d[1] <= 31) { const y = d[3] || today.slice(0, 4); due = `${y}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`; if (!d[3] && due < today) due = `${+y + 1}${due.slice(4)}`; } else { const w = rest.split(' ').map((x) => [x, DAYS_PL.findIndex((k) => norm(x).startsWith(k))]).find(([, i]) => i >= 0); if (w) { rest = rest.replace(new RegExp(`\\s(?:we?\\s+)?${w[0]}\\s`), ' '); due = addDays(today, ((w[1] - dowOf(today) + 7) % 7) || 7); } } }
    return { due: due || (time ? today : null), time, title: rest.trim().replace(/\s+/g, ' ') };
  };
  if (sh) { const { rest, ...h } = sh; return { kind: 'shift', date: when(rest || 'dziś').due || today, ...h }; }
  const t = when(s); if (t.due && t.title.length > 1) return { kind: 'task', ...t, title: t.title[0].toUpperCase() + t.title.slice(1) };
  const amount = parseAmount(a ? a[1] : b ? b[2] : ''), text = (a ? a[2] : b ? b[1] : '').trim(); if (amount && text && !/^\d+$/.test(text)) return { kind: 'expense', amount, text: text[0].toUpperCase() + text.slice(1) };
  return null;
}
onAction('quickAdd', (x) => { if (x.kind === 'shift') { const { kind, ...a } = x; saveShift(a); renderNow(); } else if (x.kind === 'task') openTaskSheet(null, { due: x.due, time: x.time, title: x.title }); else openTxSheet({ prefill: { type: 'expense', amount: String(x.amount / 100).replace('.', ','), merchant: '', note: x.text, cat: S.rules[merchantKey(x.text)]?.categoryId || null } }); });

// ---------- Ekran wyszukiwania ----------
const Q = { q: '' };
function results() {
  const raw = Q.q.trim(), q = norm(raw); if (!q) return `${sec('Try')}${list([['35 żabka', 'Adds an expense'], ['jutro 18:00 oddać projekt', 'Adds a task'], ['praca 9-20', 'Changes your work hours'], ['lidl', 'Every payment there'], ['prognoza', 'Opens a screen']].map(([t, s]) => row({ t, sub: s, attrs: act('tryQ', { t }), lead: tile('search', COL.gray), chev: false })))}`;
  const out = [], hit = (s) => { const n = norm(s); return q.split(' ').every((w) => n.includes(w)); }, p = parseQuick(raw), amt = /^\d+([.,]\d{1,2})?$/.test(raw) ? parseAmount(raw) : 0;
  if (p) out.push(list([p.kind === 'shift' ? row({ t: p.off ? `Day off: ${dayName(p.date)}` : `Work ${p.start} – ${p.end}`, sub: `${dayName(p.date)}${shiftOn(p.date) ? `, instead of ${shiftOn(p.date).start} – ${shiftOn(p.date).end}` : ''}`, lead: tile('work', COL.indigo), attrs: act('quickAdd', p), chev: true }) : p.kind === 'expense' ? row({ t: `Add ${zl(p.amount)}`, sub: esc(p.text), lead: tile('card', COL.orange), attrs: act('quickAdd', p), chev: true }) : row({ t: `Add task: ${esc(p.title)}`, sub: `${dayName(p.due)}${p.time ? `, ${p.time}` : ''}`, lead: tile('check', COL.orange), attrs: act('quickAdd', p), chev: true })]));
  const scr = W.filter((x) => hit(`${x[0]} ${x[4]}`)).slice(0, 5); if (scr.length) out.push(list(scr.map(([t, ic, c, attrs]) => row({ t, lead: tile(ic, c), attrs, chev: true }))));
  const cats = S.cats.filter((c) => !c.hidden && hit(c.name)).slice(0, 4), recs = S.recurring.filter((r) => hit(r.name)).slice(0, 4), goals = S.goals.filter((g) => hit(g.name)).slice(0, 3);
  if (cats.length || recs.length || goals.length) out.push(sec('In Your Plan') + list([...recs.map((r) => row({ t: esc(r.name), sub: r.every ? (r.type === 'income' ? 'Income' : 'Bill') : 'One time', v: zr(r.amount), lead: recTile(r), attrs: to('recurring', { id: r.id }) })), ...goals.map((g) => row({ t: esc(g.name), sub: 'Goal', lead: goalTile(g), attrs: to('goal', { id: g.id }) })), ...cats.map((c) => row({ t: esc(c.name), sub: 'Category', lead: catTile(c.id), attrs: to('category', { id: c.id }) }))]));
  const tk = S.tasks.filter((t) => hit(t.title)).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)).slice(0, 5); if (tk.length) out.push(sec('Tasks') + list(tk.map((t) => taskRow(t))));
  const ev = S.events.filter((e) => hit(`${e.title} ${e.note || ''}`)).reverse().slice(0, 5); if (ev.length) out.push(sec('Calendar') + list(ev.map((e) => row({ t: esc(e.title), sub: longDay(e.date), v: e.start || '', lead: tile('cal', COL.green), attrs: to('day', { date: e.date }) }))));
  const tx = (S.all || []).filter((t) => (amt ? t.amount === amt || cost(t) === amt : hit(`${t.merchant || ''} ${t.note || ''} ${catById(t.categoryId).none ? '' : `${catById(t.categoryId).name} ${rootCat(t.categoryId).name}`}`))).sort((a, b) => (a.date < b.date ? 1 : -1)), S1 = tx.filter((t) => t.type === 'expense').reduce((a, t) => a + cost(t), 0);
  if (tx.length) out.push(sec('Payments', `<span class="sec-v">${tx.length > 1 ? `${tx.length}, ` : ''}${zr(S1)}</span>`) + list(tx.slice(0, 12).map((t) => payRow(t, 'date'))) + (tx.length > 12 ? wide('Show All Payments', act('payFind', { q: raw })) : ''));
  const jr = Object.values(S.days).filter((d) => d?.journal && hit(d.journal)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6); if (jr.length) out.push(sec('Journal') + list(jr.map((d) => row({ t: longDay(d.date), sub: esc(d.journal), lead: tile('book', COL.orange), attrs: to('day', { date: d.date }), cls: 'long' }))));
  return out.join('') || empty('search', 'No Results', `Nothing for “${esc(raw)}”.`);
}
registerPage('find', {
  title: 'Search',
  enter: (p) => { Q.q = p.q || ''; },
  render: () => `<label class="search">${svg('search', 17, 2.4)}<input id="find-q" type="search" placeholder="Search or add: 35 żabka" value="${esc(Q.q)}" autocomplete="off" autocapitalize="off" enterkeyhint="search"></label><div id="find-out">${results()}</div>`,
  bind(v) {
    const i = v.querySelector('#find-q'), draw = () => { v.querySelector('#find-out').innerHTML = results(); mask(v); };
    i.addEventListener('input', () => { Q.q = i.value; draw(); });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = v.querySelector('#find-out button.row'); if (Q.q.trim() && b) { i.blur(); b.click(); } } if (e.key === 'ArrowDown') { e.preventDefault(); v.querySelector('#find-out button')?.focus(); } });
    if (!Q.q) setTimeout(() => i.focus({ preventScroll: true }), 60);
  },
});
onAction('tryQ', ({ t }) => { Q.q = t; renderNow(); });
onAction('payFind', ({ q }) => { openPage('payments', { type: 'all' }); setTimeout(() => { const i = $('#pay-q'); if (i) { i.value = q; i.dispatchEvent(new Event('input')); } }, 60); });
onAction('find', () => {
  // iPhone otwiera klawiaturę tylko w chwili stuknięcia, a pole pojawia się po animacji: najpierw niewidoczne pole, potem to właściwe
  const i = document.createElement('input'); i.style.cssText = 'position:fixed;top:0;opacity:0;height:0;font-size:17px'; document.body.appendChild(i); i.focus({ preventScroll: true }); setTimeout(() => i.remove(), 1200);
  openPage('find', {});
});

// ---------- Skróty klawiszowe (Mac i Windows) ----------
const KEYS = [['Cmd K, Ctrl K or /', 'Search and quick add'], ['1 2 3 4', 'Summary, Money, Body, Calendar'], ['N', 'Add something'], ['E', 'New expense'], ['T', 'New task'], ['B', 'Can I Buy It?'], ['C', 'Cash Ahead'], ['D', 'Close the Day'], ['H', 'Hide or show amounts'], ['Esc', 'Close or go back']];
registerPage('keys', {
  title: 'Shortcuts',
  render: () => `${sec('Keyboard')}${list(KEYS.map(([k, t]) => row({ t, v: `<kbd>${k}</kbd>` })))}
    ${sec('Links')}${list([['Search', '?open=find'], ['Can I Buy It?', '?open=buy'], ['Close the Day', '?open=close'], ['Add an expense', '?quick=35 żabka'], ['Add a task', '?quick=jutro oddać projekt']].map(([t, u]) => row({ t, sub: `<code class="u">${esc(u)}</code>`, after: `<span class="mini-btn">Copy</span>`, attrs: act('copyUrl', { u }), chev: false })))}
    ${note('Paste a link into Shortcuts on your iPhone with the Open URL action, then put it on the Home Screen or the Action button. Links open in Safari, so sign in there once.')}`,
});
onAction('copyUrl', async ({ u }) => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}${u.replace(/ /g, '%20')}`); toast('Link copied'); } catch { toast('Could not copy'); } });
document.addEventListener('keydown', (e) => {
  if (!S.user || e.altKey || e.isComposing) return;
  const a = document.activeElement, typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable), k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'k') { e.preventDefault(); hideSheets(); if (topPage()?.name === 'find') $('#find-q')?.focus(); else openPage('find', {}); return; }
  if (e.metaKey || e.ctrlKey) return;
  const busy = document.body.classList.contains('sheet-open') || $('.as-wrap') || $('#wr-overlay');
  if (e.key === 'Escape' && !busy && S.stack.length) { if (typing) a.blur(); else back(); return; }
  if (typing || busy) return;
  const run = { '/': () => openPage('find', {}), 1: () => go('today'), 2: () => go('money'), 3: () => go('body'), 4: () => go('week'), n: () => showSheet($('#add-sheet')), e: () => quick('expense'), t: () => quick('task'), b: () => openBuy(), c: () => openPage('forecast', {}), d: () => openPage('close', {}), h: () => setHide(!S.hide), '?': () => openPage('keys', {}) }[k];
  if (run) { e.preventDefault(); run(); }
});

// ---------- Ukryte kwoty: rozmycie wszystkiego, co jest pieniędzmi ----------
try { S.hide = localStorage.getItem('glow.hide') === '1'; } catch { S.hide = false; }
export function setHide(on) { S.hide = on; try { localStorage.setItem('glow.hide', on ? '1' : '0'); } catch { /* brak */ } render(); toast(on ? 'Amounts are hidden' : 'Amounts are back'); }
onAction('hideMoney', () => setHide(!S.hide));
onChange('hide', (on) => setHide(on));
const MONEY = /\d\s?zł|^zł(\s|$)|^[+−]\d[\d\s]*, −\d/;
export function mask(root) {
  document.body.classList.toggle('hide-money', !!S.hide); if (!S.hide || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { if (!MONEY.test(n.nodeValue.trim())) continue; const el = n.parentElement?.closest('.big, .row-v, small, b, .sub, .ro-s, .sec-v, .lim-v, .num-wrap, .note, p, span'); if (el && !el.classList.contains('mpick')) el.classList.add('mk'); }
  root.querySelectorAll('.chart').forEach((c) => { if (/zł/.test(c.querySelector('.ro')?.textContent || '')) c.classList.add('mk-c'); }); root.querySelectorAll('.lim small').forEach((x) => x.classList.add('mk'));
}
afterRender(mask);

// ---------- Eksport ----------
const plainDoc = (d) => { const o = { id: d.id, ...d.data() }; for (const [k, v] of Object.entries(o)) if (v?.toDate) o[k] = v.toDate().toISOString(); return o; };
const save = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const COLS = ['transactions', 'categories', 'rules', 'recurring', 'goals', 'assets', 'trips', 'glowup_days', 'glowup_tasks', 'glowup_events', 'glowup_work', 'glowup_networth', 'glowup_context'];
onAction('exportAll', async () => {
  try {
    toast('Preparing your data…', 8000); const out = { exportedAt: new Date().toISOString(), version: APP_VERSION };
    for (const c of COLS) out[c] = (await getDocs(userCol(c))).docs.map(plainDoc);
    for (const [k, p] of [['settings', ['meta', 'settings']], ['ui', ['meta', 'ui']], ['wishlist', ['meta', 'wishlist']], ['owed', ['meta', 'owed']], ['study', ['meta', 'study']], ['dates', ['meta', 'dates']], ['gym', ['meta', 'gym']], ['profile', ['glowup_meta', 'profile']]]) { const d = await getDoc(userDoc(...p)); if (d.exists()) out[k] = d.data(); }
    save(`glow-${todayISO()}.json`, JSON.stringify(out, null, 1), 'application/json'); toast(`${n1(COLS.reduce((s, c) => s + out[c].length, 0), 'record')} exported`);
  } catch (e) { handleDbError(e); }
});
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV pod polskiego Excela: średniki, przecinek w kwotach, BOM. */
export function paymentsCsv(tx) {
  const NEC = { 5: 'Konieczny', 4: 'Potrzebny', 3: 'W porządku', 2: 'Zachcianka', 1: 'Zbędny' }, z = (g) => (g / 100).toFixed(2).replace('.', ',');
  return '\ufeff' + [['Data', 'Typ', 'Kwota', 'Po zwrotach', 'Sklep', 'Notatka', 'Kategoria', 'Podkategoria', 'Konto', 'Ocena'], ...[...tx].sort((a, b) => (a.date < b.date ? 1 : -1)).map((t) => { const c = catById(t.categoryId), r = rootCat(t.categoryId), sg = t.type === 'income' || t.amountSign === '+' ? 1 : -1; return [t.date, { expense: 'Wydatek', income: 'Wpływ', transfer: 'Przelew własny' }[t.type] || t.type, z(sg * t.amount), z(sg * cost(t)), prettyName(t.merchant || ''), t.note || '', c.none ? '' : r.name, c.parentId ? c.name : '', t.account || '', NEC[t.necessity] || '']; })].map((r) => r.map(cell).join(';')).join('\r\n');
}
onAction('exportCsv', () => { if (!S.all) return; save(`glow-platnosci-${todayISO()}.csv`, paymentsCsv(S.all), 'text/csv;charset=utf-8'); toast(`${n1(S.all.length, 'payment')} exported`); });
registerPage('export', {
  title: 'Export',
  render: () => `${list([row({ t: 'Everything', sub: 'Money, body, tasks, calendar, journal. One JSON file.', lead: tile('doc', COL.blue), attrs: act('exportAll'), chev: true }), row({ t: 'Payments for Excel', sub: 'One CSV file, opens in Excel and Numbers', lead: tile('chart', COL.green), attrs: act('exportCsv'), chev: true })])}
    ${note('Body photos are not included. Your server also makes a full backup every night and keeps an encrypted copy on GitHub.')}`,
});

// ---------- Co nowego ----------
export const NEWS = { v: '2.6', items: [
  ['drop', '#32ADE6', 'Skin Care', 'Your steps for this morning and evening, what changes next and when a cream runs out.', to('skin')],
  ['gym', COL.pink, 'Workouts', 'Pick a plan and tick your sets. Glow suggests the weight, counts the rest and spots records.', to('train')],
  ['in', COL.green, 'Put Aside', 'How much you can safely put aside today, without running out in the months ahead.', to('aside')],
  ['swap', COL.green, 'Cash Flow', 'What stays each month, your saving rate and how long your money would last.', to('flow')],
  ['plan', COL.indigo, 'Limits Inside Limits', 'For example 200 zł for eating out inside Jedzenie. Unspent money can move to the next month.', to('budget')],
  ['moon', COL.teal, 'When to Go to Bed', 'Counted from tomorrow’s shift and the sleep you are missing.', to('sleep')],
  ['food', COL.orange, 'Food', 'Calories and protein, with one tap for what you eat often.', to('food')],
  ['flag', COL.red, 'Challenge', '30, 60 or 75 days with a few rules of your own.', to('challenge')],
  ['gift', '#AF52DE', 'Dates', 'Birthdays, warranties, last days to return things. A reminder comes in time.', to('dates')],
  ['clock', COL.purple, 'Focus', 'A timer that adds the time to your exam plan.', to('focus')],
  ['cal', COL.indigo, 'Week Review', 'Five minutes on Sunday: money, body, next week and three priorities.', to('review')],
  ['spark', COL.green, 'Mood', 'What goes with your good and bad days.', to('mood')],
  ['chart', COL.indigo, 'Calculators', 'Investing on IKE or a normal account, and what a flat really needs.', to('calc', { k: 'grow' })],
  ['bell', COL.red, 'Notifications', 'Glow can now write to your iPhone by itself, without Discord. You choose what about.', to('push')],
  ['cap', COL.purple, 'Exams', 'Exams, projects and your defence with a countdown, and a study plan that fits around your shifts.', to('study')],
  ['car', COL.blue, 'Car', 'What a car really takes each month, and the first month you can afford it.', to('car')],
  ['work', COL.indigo, 'Change One Work Day', 'Tap a shift and change its hours, or type praca 9-20 in search.', to('work')],
  ['plan', COL.indigo, 'Limits From the 1st', 'New limits for next month wait for its first day. Until then the old ones stay.', to('limits')],
  ['lock', COL.gray, 'Fixed Payments', 'Things you have to pay are split from subscriptions you could cancel. What has not been paid yet counts as almost spent.', to('subscriptions')],
  ['trend', COL.blue, 'Cash Ahead', 'Your cash for the next 12 months, counted from your real schedule. Move a big cost or split it and see the effect.', to('forecast')],
  ['moon', COL.indigo, 'Close the Day', 'Half a minute in the evening: mood, journal, habits, tomorrow.', to('close')],
  ['search', COL.gray, 'Search and Quick Add', 'Type 35 żabka or jutro oddać projekt. On a computer press Cmd K or Ctrl K.', to('find')],
] };
export const newsUnseen = () => { try { return localStorage.getItem('glow.news') !== NEWS.v; } catch { return false; } };
registerPage('news', {
  title: 'What’s New',
  enter: () => { try { localStorage.setItem('glow.news', NEWS.v); } catch { /* brak */ } },
  render: () => `<p class="under-date">Glow ${NEWS.v}</p>${list(NEWS.items.map(([ic, c, t, s, attrs]) => row({ t: `<b>${t}</b>`, sub: s, lead: tile(ic, c), attrs, cls: 'news' })))}`,
});

// ---------- Linki: ?open=find, ?quick=35 żabka ----------
const OPEN = { find: 'find', buy: 'buy', close: 'close', cash: 'forecast', budget: 'budget', habits: 'habits', owed: 'owed', rate: 'rateall', limits: 'newlimits', year: 'yearmap', goals: 'ygoals', sources: 'sources', study: 'study', car: 'car', push: 'push', inbox: 'inbox', tasks: 'tasks', work: 'work', payments: 'payments', bills: 'subscriptions', weight: 'weight', sleep: 'sleep', gym: 'gym', train: 'train', food: 'food', focus: 'focus', dates: 'dates', review: 'review', aside: 'aside', flow: 'flow', challenge: 'challenge', mood: 'mood', ready: 'ready', skin: 'skin' };
/** Otwiera ekran z linku (?open=…, z powiadomienia także ?open=inbox&id=…). Zwraca true, gdy był co otworzyć. */
export function openLink(url) {
  const p = new URL(url, location.href).searchParams, o = OPEN[p.get('open')], q = p.get('quick'), id = p.get('id');
  if (q) openPage('find', { q }); else if (o === 'inbox' && id) openPage('message', { id }); else if (o) openPage(o, {});
  return !!(q || o);
}
hook('afterLogin', () => { if (openLink(location.href)) { const u = new URL(location.href); ['open', 'quick', 'id'].forEach((k) => u.searchParams.delete(k)); try { history.replaceState(history.state, '', u); } catch { /* brak */ } } });
