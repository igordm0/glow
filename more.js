// ===== Glow – Ustawienia, kategorie, import =====
import { S, $, esc, fmt, pageHead, registerView, go, userDoc, userCol, toast, handleDbError, APP_VERSION, ICON, DEMO, parseAmount, startDate, isLive, todayISO, showSheet, hideSheets, fmtDay, rootCat, isTripCat, initials } from './core.js';
import { setDoc, addDoc, updateDoc, deleteDoc, getDocs, query, where, writeBatch, db, serverTimestamp } from './fs.js';
import { renderCategories, renderImport } from './money.js';

const back = () => `<button class="back-btn" data-go="more" data-sub="settings">${ICON.chevL}<span>Ustawienia</span></button>`;

registerView('more', {
  title: () => (S.more === 'categories' ? 'Kategorie' : S.more === 'import' ? 'Import' : 'Ustawienia'),
  render() {
    if (S.more === 'categories') return `<div class="page">${back()}${pageHead('Kategorie')}${renderCategories()}</div>`;
    if (S.more === 'import') return `<div class="page">${back()}${pageHead('Import z banku')}${S.imp ? renderImport() : '<p class="quiet">Wybierz pliki w Ustawieniach.</p>'}</div>`;
    const base = location.origin + location.pathname;
    const row = (ic, color, title, sub, right = ICON.chevR, attrs = '') => `<button class="set-row" ${attrs}><span class="set-ic" style="--c:${color}">${ic}</span><span class="set-main"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="set-right">${right}</span></button>`;
    return `<div class="page page-more">
      ${pageHead('Ustawienia')}
      <section class="card profile-card">
        <span class="monogram profile-img">${initials()}</span>
        <div><b>${esc(S.user.displayName || 'Użytkownik')}</b><small>${esc(S.user.email || '')}</small></div>
        <button class="btn btn-small" id="btn-logout">${DEMO ? 'Wyjdź z demo' : 'Wyloguj'}</button>
      </section>

      <p class="group-label">Pieniądze</p>
      <section class="card list-card">
        ${row('🏷️', '#ff9500', 'Kategorie', 'Nazwy, ikony i kolory', ICON.chevR, 'data-go="more" data-sub="categories"')}
        ${row('🏦', '#34c759', 'Import z banku', 'PKO BP i Revolut, pliki CSV', ICON.chevR, 'id="btn-import"')}
        <input type="file" id="import-file" accept=".csv,text/csv" multiple hidden>
        <label class="set-row set-input"><span class="set-ic" style="--c:#5856d6">👤</span><span class="set-main"><b>Imię i nazwisko</b><small>po nim rozpoznaję przelewy między Twoimi kontami</small></span>
          <input type="text" id="own-name" value="${esc(S.ownName)}" placeholder="Imię Nazwisko"></label>
        <label class="set-row set-input"><span class="set-ic" style="--c:#5856d6">💼</span><span class="set-main"><b>Stawka w DSC</b><small>wspólna z botem, liczy wypłatę z grafiku</small></span>
          <span class="inline-input"><input type="text" id="pay-rate" inputmode="decimal" value="${fmt((S.payRate || 3150) / 100, 2)}"><i>zł/h</i></span></label>
      </section>

      <p class="group-label">Wyjazdy</p>
      <section class="card list-card">
        ${S.trips.slice(0, 6).map((t) => row('✈️', '#32ade6', esc(t.name || 'Wyjazd'), `${fmtDay(t.from)} – ${t.to ? fmtDay(t.to) : 'trwa'}`, ICON.chevR, `data-trip="${t.id}"`)).join('')}
        ${row('＋', '#32ade6', 'Dodaj wyjazd', 'albo napisz botowi „jadę do Krakowa 20–22.12”', ICON.chevR, 'data-newtrip')}
      </section>

      <p class="group-label">Dziennik i kontekst</p>
      <section class="card list-card">
        ${S.context.slice(0, 5).map((c) => row('📓', '#ff9500', esc(c.text), `${fmtDay(c.date)}${c.to ? ` – ${fmtDay(c.to)}` : ''}${c.source === 'bot' ? ' · od bota' : ''}`, '×', `data-ctxdel="${c.id}"`)).join('')}
        ${row('＋', '#ff9500', 'Dodaj wpis', 'sesja, projekt, wyjazd, choroba – bot weźmie to pod uwagę', ICON.chevR, 'data-newctx')}
      </section>

      <p class="group-label">Widżet na iPhone'a</p>
      <section class="card widget-setup">
        <ol class="steps-mini">
          <li>Zainstaluj darmową aplikację <b>Scriptable</b> z App Store.</li>
          <li>Stuknij <b>Kopiuj kod widżetu</b>, w Scriptable dodaj nowy skrypt (＋), wklej i nazwij go „Glow”.</li>
          <li>Uruchom go raz (▶︎) i wklej token. Weź go z serwera: <span class="code-inline">grep IPHONE_TOKEN /opt/glow/secrets/.env</span></li>
          <li>Na ekranie głównym przytrzymaj → Edit → Add Widget → Scriptable (średni) → Edit Widget → Script: <b>Glow</b>, When Interacting: Run Script.</li>
        </ol>
        <button class="btn btn-block" id="btn-widget-copy">Kopiuj kod widżetu</button>
      </section>

      <p class="group-label">Apple Pay → wydatek</p>
      <section class="card">
        <p class="quiet small">Bot zapisuje płatności z automatyzacji PŁATNOŚĆ i ocenia je. Jeśli wolisz dopisywać ręcznie, w Skrótach ustaw akcję <b>Otwórz URL</b>:</p>
        <div class="code">${esc(base)}?amount=<b>[Kwota]</b>&amp;merchant=<b>[Sprzedawca]</b></div>
      </section>

      <p class="group-label">Glow up</p>
      <section class="card list-card">
        ${row('🚀', '#ff2d55', 'Start liczenia', isLive() ? `od ${new Date(startDate() + 'T12:00:00').toLocaleDateString('pl-PL')}` : `beta, start ${new Date(startDate() + 'T12:00:00').toLocaleDateString('pl-PL')}`, '')}
        ${row('🤖', '#5865f2', 'Bot glow na Discordzie', 'Pisz mu o jedzeniu, treningu, wydatkach i zadaniach. Wszystko trafia tutaj.', '')}
      </section>

      <p class="group-label">Dane</p>
      <section class="card list-card">
        ${row('💾', '#007aff', 'Kopia zapasowa finansów', 'Wszystkie operacje w pliku JSON', ICON.chevR, 'id="btn-export"')}
        ${row('🔗', '#8e8e93', 'Stara strona finansów', 'igordm0.github.io/finanse', ICON.chevR, 'data-link="https://igordm0.github.io/finanse/"')}
        ${row('🔗', '#8e8e93', 'Stara strona Glow Up', 'igordm0.github.io/glowup', ICON.chevR, 'data-link="https://igordm0.github.io/glowup/"')}
        ${row('ℹ️', '#8e8e93', 'Wersja', `Glow ${APP_VERSION}${DEMO ? ' · tryb demo' : ''}`, '')}
      </section>
      <p class="foot-note">Dane z banku, bota i strony leżą w jednej bazie. Widzisz je tylko Ty.</p>
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-newtrip]').forEach((b) => b.addEventListener('click', () => openTrip(null)));
    v.querySelectorAll('[data-trip]').forEach((b) => b.addEventListener('click', () => openTrip(S.trips.find((t) => t.id === b.dataset.trip))));
    v.querySelectorAll('[data-newctx]').forEach((b) => b.addEventListener('click', openCtx));
    v.querySelectorAll('[data-ctxdel]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Usunąć wpis z dziennika?')) return; try { await deleteDoc(userDoc('glowup_context', b.dataset.ctxdel)); } catch (e) { handleDbError(e); } }));
    v.querySelectorAll('[data-link]').forEach((b) => b.addEventListener('click', () => window.open(b.dataset.link, '_blank')));
    v.querySelector('#btn-widget-copy')?.addEventListener('click', async () => {
      try {
        const code = await (await fetch('widget-scriptable.js', { cache: 'no-store' })).text();
        await navigator.clipboard.writeText(code);
        toast('Skopiowane – wklej w Scriptable');
      } catch { window.open('widget-scriptable.js', '_blank'); }
    });
    v.querySelector('#pay-rate')?.addEventListener('change', async (e) => {
      const g = parseAmount(e.target.value);
      if (!g || g < 1000 || g > 30000) { toast('Podaj stawkę w zł za godzinę'); return; }
      S.payRate = g;
      try { await setDoc(userDoc('meta', 'settings'), { payRate: g }, { merge: true }); toast(`Stawka: ${fmt(g / 100, 2)} zł/h`); } catch (err) { handleDbError(err); }
    });
  },
});

// ---------- Wyjazd ----------
let tripEditing = null;
function openTrip(t) {
  tripEditing = t;
  $('#trip-name').value = t?.name || '';
  $('#trip-from').value = t?.from || todayISO();
  $('#trip-to').value = t?.to || '';
  $('#trip-delete').classList.toggle('hidden', !t);
  showSheet($('#trip-sheet'));
}
$('#trip-cancel').addEventListener('click', hideSheets);
$('#trip-save').addEventListener('click', async () => {
  const data = { name: $('#trip-name').value.trim() || 'Wyjazd', from: $('#trip-from').value || todayISO(), to: $('#trip-to').value || null };
  if (data.to && data.to < data.from) { toast('Data końca jest przed początkiem'); return; }
  hideSheets();
  try {
    if (tripEditing) await updateDoc(userDoc('trips', tripEditing.id), data);
    else await addDoc(userCol('trips'), { ...data, createdAt: serverTimestamp(), source: 'web' });
    toast('Zapisano wyjazd ✈️ Bot przypisze wydatki z tych dni do kategorii Wyjazd.');
  } catch (e) { handleDbError(e); }
});
$('#trip-delete').addEventListener('click', async () => {
  const t = tripEditing; if (!t || !confirm(`Usunąć wyjazd „${t.name}” i przywrócić kategorie wydatków?`)) return;
  hideSheets();
  try {
    const snap = await getDocs(query(userCol('transactions'), where('tripId', '==', t.id)));
    const b = writeBatch(db);
    snap.docs.forEach((d) => { const x = d.data(); if (x.origCategoryId) b.update(d.ref, { categoryId: x.origCategoryId, origCategoryId: null, tripId: null }); });
    b.update(userDoc('trips', t.id), { cancelled: true });
    await b.commit();
    toast(`Usunięto wyjazd, przywrócono ${snap.size} wpisów`);
  } catch (e) { handleDbError(e); }
});

// ---------- Dziennik ----------
function openCtx() { $('#ctx-text').value = ''; $('#ctx-from').value = todayISO(); $('#ctx-to').value = ''; showSheet($('#ctx-sheet')); setTimeout(() => $('#ctx-text').focus(), 60); }
$('#ctx-cancel').addEventListener('click', hideSheets);
$('#ctx-save').addEventListener('click', async () => {
  const text = $('#ctx-text').value.trim();
  if (!text) { toast('Napisz, co się dzieje'); return; }
  hideSheets();
  try { await addDoc(userCol('glowup_context'), { text, date: $('#ctx-from').value || todayISO(), ...($('#ctx-to').value ? { to: $('#ctx-to').value } : {}), tags: [], source: 'web', createdAt: serverTimestamp() }); toast('Zapisano w dzienniku'); } catch (e) { handleDbError(e); }
});
