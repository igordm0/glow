// ===== Glow – Ustawienia, kategorie, import =====
import { S, esc, fmt, pageHead, registerView, go, userDoc, toast, handleDbError, APP_VERSION, ICON, DEMO, parseAmount, startDate, isLive } from './core.js';
import { setDoc } from './fs.js';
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
        <img src="avatar.jpg" alt="" class="profile-img">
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
    v.querySelectorAll('[data-link]').forEach((b) => b.addEventListener('click', () => window.open(b.dataset.link, '_blank')));
    v.querySelector('#pay-rate')?.addEventListener('change', async (e) => {
      const g = parseAmount(e.target.value);
      if (!g || g < 1000 || g > 30000) { toast('Podaj stawkę w zł za godzinę'); return; }
      S.payRate = g;
      try { await setDoc(userDoc('meta', 'settings'), { payRate: g }, { merge: true }); toast(`Stawka: ${fmt(g / 100, 2)} zł/h`); } catch (err) { handleDbError(err); }
    });
  },
});
