// ===== Glow – start aplikacji =====
import { initFs, DEMO } from './fs.js';

try {
  await initFs();
  if (DEMO) { const { seedDemo } = await import('./demo.js'); seedDemo(); document.body.classList.add('is-demo'); }
  const core = await import('./core.js');
  await Promise.all([import('./money.js'), import('./body.js'), import('./week.js')]);
  await Promise.all([import('./today.js'), import('./more.js'), import('./add.js')]);
  // przełączanie zakładek
  // kliknięcie zakładki zawsze wraca do „teraz”: bieżący tydzień / bieżący miesiąc / dzisiejszy dzień
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    core.haptic();
    const t = b.dataset.tab, n = new Date();
    if (t === 'week') { core.S.weekOffset = 0; core.S.weekDay = null; core.S.calMonth = { y: n.getFullYear(), m: n.getMonth() }; }
    if (t === 'money') core.setMonth(n.getFullYear(), n.getMonth());
    if (t === 'body') core.S.bodyDate = null;
    const same = core.S.tab === t && (!b.dataset.money || core.S.money === b.dataset.money);
    core.go(t, b.dataset.money);
    if (same) { core.renderNow(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }));
  document.getElementById('backdrop').addEventListener('click', core.hideSheets);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') core.hideSheets(); });
  // ?tab=money itp. (np. z ikony na ekranie głównym)
  const p = new URLSearchParams(location.search).get('tab');
  if (p) core.S.tab = p;
  core.startAuth();
  // odświeżaj widok co minutę (godzina zmiany, tempo wody, budżet dnia)
  setInterval(() => { if (!document.body.classList.contains('sheet-open')) core.render(); }, 60000);
} catch (e) {
  console.error(e);
  document.getElementById('splash').classList.add('hidden');
  document.getElementById('login').classList.remove('hidden');
  const el = document.getElementById('login-error');
  el.textContent = 'Nie udało się uruchomić aplikacji: ' + (e.message || e);
  el.classList.remove('hidden');
}

if ('serviceWorker' in navigator && location.protocol === 'https:' && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
