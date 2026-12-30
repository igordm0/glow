// ===== Glow – start aplikacji =====
import { initFs, DEMO } from './fs.js';

try {
  await initFs();
  if (DEMO) { const { seedDemo } = await import('./demo.js'); seedDemo(); document.body.classList.add('is-demo'); }
  const core = await import('./core.js');
  await Promise.all([import('./money.js'), import('./money-ui.js'), import('./body.js'), import('./week.js')]);
  await Promise.all([import('./today.js'), import('./more.js'), import('./add.js'), import('./cash-ui.js'), import('./daily.js'), import('./search.js'), import('./car-ui.js'), import('./study-ui.js'), import('./push.js'), import('./flow-ui.js'), import('./train-ui.js'), import('./life-ui.js'), import('./dates-ui.js'), import('./skin-ui.js'), import('./trip-ui.js'), import('./screens.js')]);
  // przełączanie zakładek
  // kliknięcie zakładki zawsze wraca do „teraz”: bieżący tydzień / bieżący miesiąc / dzisiejszy dzień
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    core.haptic();
    const t = b.dataset.tab, n = new Date();
    if (t === 'week') { core.S.calDay = null; core.S.calMonth = { y: n.getFullYear(), m: n.getMonth() }; }
    if (t === 'money') core.setMonth(n.getFullYear(), n.getMonth());
    if (t === core.S.tab && !core.S.stack.length) { core.renderNow(); window.scrollTo({ top: 0, behavior: 'smooth' }); } else core.go(t);
  }));
  document.getElementById('backdrop').addEventListener('click', core.hideSheets);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('sheet-open')) { e.stopImmediatePropagation(); core.hideSheets(); } }, true);
  // ?tab=money itp. (np. z ikony na ekranie głównym)
  const p = new URLSearchParams(location.search).get('tab');
  if (['today', 'money', 'body', 'week'].includes(p)) core.S.tab = p;
  core.startAuth();
  // odświeżaj widok co minutę (godzina zmiany, tempo wody, budżet dnia)
  setInterval(() => { if (!document.body.classList.contains('sheet-open')) core.render(); }, 60000);
  // powrót do aplikacji po przerwie: od razu dzisiejszy dzień, a nie dopiero po minucie
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.body.classList.contains('sheet-open')) core.render(); });
} catch (e) {
  console.error(e);
  document.getElementById('splash').classList.add('hidden');
  document.getElementById('login').classList.remove('hidden');
  const el = document.getElementById('login-error');
  el.textContent = 'Glow could not start: ' + (e.message || e);
  el.classList.remove('hidden');
}

if ('serviceWorker' in navigator && location.protocol === 'https:' && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
