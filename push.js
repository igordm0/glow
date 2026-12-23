// ===== Glow – Notifications: powiadomienia prosto z Glow na iPhone'a i skrzynka wiadomości (wysyła serwer, push.js w glow-server) =====
import { S, esc, todayISO, dayName, registerPage, renderNow, openPage, back, onAction, toast, handleDbError, userDoc, hook, isoDate, pad, hideSheets } from './core.js';
import { setDoc, DEMO } from './fs.js';
import { openLink } from './search.js';
import { COL, tile, to, act, row, card, list, sec, note, pill, wide, empty, onChange } from './ui.js';

const KINDS = [
  ['work', 'Work', 'An hour before your shift', 'work', COL.indigo, true], ['tasks', 'Tasks', 'Tasks with a time', 'check', COL.orange, true], ['limits', 'Limits', 'At 80% and when you go over', 'plan', COL.green, true],
  ['pay', 'Payments', 'After every Apple Pay payment', 'card', COL.dark, true], ['day', 'Daily and weekly reports', 'Morning, evening, Sunday and the 1st', 'chart', COL.blue, true], ['body', 'Body', 'Sleep, weight, gym', 'body', COL.pink, false], ['server', 'Server', 'Only when something breaks', 'cloud', COL.gray, false],
];
let SUB = null, ready = false;
const can = () => DEMO || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const idOf = (url) => { let h = 2166136261, g = 5381; for (const c of url) { h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; g = (Math.imul(g, 33) ^ c.charCodeAt(0)) >>> 0; } return `d${h.toString(36)}${g.toString(36)}`; };
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const device = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Mac/.test(navigator.platform) ? 'Mac' : /Win/.test(navigator.platform) ? 'Windows' : 'Browser');
const write = (up) => setDoc(userDoc('meta', 'push'), up, { merge: true });
/** Czy to urządzenie dostaje powiadomienia. */
export const pushOn = () => (DEMO ? !!S.push?.demo : !!(SUB && S.push?.subs?.[idOf(SUB.endpoint)]));

async function subscribe() {
  const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
  if (s && s.options?.applicationServerKey && b64(s.options.applicationServerKey) !== S.push.key) { await s.unsubscribe(); s = null; } // serwer ma nowy klucz
  SUB = s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(S.push.key) });
  const j = SUB.toJSON(); await write({ subs: { [idOf(SUB.endpoint)]: { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth }, name: device(), at: new Date().toISOString() } } });
}
onAction('pushOn', async () => {
  if (DEMO) { write({ demo: true }); return; }
  try {
    // zgoda musi paść od razu po stuknięciu, inaczej iOS nie pokaże pytania
    const p = await Notification.requestPermission(); if (p !== 'granted') { renderNow(); if (p === 'denied') toast('Notifications are blocked for Glow', 4000); return; }
    await subscribe(); renderNow(); toast('Notifications are on');
  } catch (e) { console.error(e); toast(`Could not turn them on: ${e.message || e}`, 5000); }
});
onAction('pushOff', async () => { try { if (DEMO) { write({ demo: false }); return; } const id = SUB && idOf(SUB.endpoint); await SUB?.unsubscribe(); SUB = null; if (id) await write({ subs: { [id]: null } }); renderNow(); toast('Notifications are off'); } catch (e) { handleDbError(e); } });
let testAt = 0;
onAction('pushTest', () => { testAt = Date.now(); write({ test: testAt }).catch(handleDbError); toast('Sent. It should arrive in a few seconds.', 4000); setTimeout(() => { if (S.user && !DEMO && !(S.push?.tested?.at >= testAt)) toast('The server did not answer. Check that the bot is running.', 5000); }, 15000); });
onChange('pushKind', (on, el) => { write({ kinds: { [el.dataset.k]: on } }).catch(handleDbError); });
onChange('pushSet', (on, el) => { write({ [el.dataset.k]: on }).catch(handleDbError); });

const sw = (name, k, t, sub, on, lead = '') => `<label class="row">${lead}<span class="row-in"><span class="row-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="switch" data-change="${name}" data-k="${k}" ${on ? 'checked' : ''}></span></label>`;
const steps = (l) => card(`<ol class="howto">${l.map((x) => `<li>${x}</li>`).join('')}</ol>`);
registerPage('push', {
  title: 'Notifications',
  render() {
    const P = S.push || {}, on = pushOn(), others = Object.entries(P.subs || {}).filter(([k, s]) => s && !(SUB && k === idOf(SUB.endpoint))).map(([, s]) => s.name || 'Browser'), inbox = S.inbox.length ? list([row({ t: 'Messages', sub: esc(S.inbox[0].title), lead: tile('bell', COL.red), attrs: to('inbox') })]) : '';
    if (!on) {
      const top = empty('bell', 'Glow on Your Lock Screen', 'Shifts, limits, tasks and daily numbers, straight from Glow. No Discord needed.');
      if (!DEMO && isIos() && !installed()) return `${top}${sec('First, Add Glow to the Home Screen')}${steps(['Open this page in <b>Safari</b> and tap <b>Share</b>.', 'Choose <b>Add to Home Screen</b> and keep <b>Open as Web App</b> on.', 'Open Glow from the new icon and come back here.'])}${note('iOS allows notifications only for apps on the Home Screen.')}${inbox}`;
      if (!can()) return `${top}${note('This browser does not support notifications.')}${inbox}`;
      if (!DEMO && Notification.permission === 'denied') return `${top}${steps(['Open <b>Settings</b> on your iPhone.', 'Go to <b>Notifications</b>, then <b>Glow</b>.', 'Turn on <b>Allow Notifications</b> and come back here.'])}${note('Notifications are blocked for Glow right now.')}${inbox}`;
      if (!DEMO && !P.key) return `${top}${note('The server has not introduced itself yet. Update the bot, then open this page again.')}${inbox}`;
      return `${top}${wide('Turn On', act('pushOn'), 'is-fill')}${others.length ? note(`Already on: ${others.map(esc).join(', ')}.`) : ''}${inbox}`;
    }
    return `${inbox}
      ${sec('Tell Me About')}${list(KINDS.map(([k, t, s, ic, c, d]) => sw('pushKind', k, t, s, P.kinds?.[k] ?? d, tile(ic, c))))}
      ${sec('How')}${list([sw('pushSet', 'only', 'Only here, not on Discord', 'Questions and charts still go to Discord', !!P.only), sw('pushSet', 'hide', 'Hide amounts', 'On the Lock Screen', !!P.hide)])}
      ${wide('Send a Test', act('pushTest'))}
      ${wide('Turn Off on This Device', act('pushOff'), 'is-danger')}
      ${others.length ? note(`Also on: ${others.map(esc).join(', ')}.`) : ''}`;
  },
});

// ---------- Skrzynka: pełna treść tego, co przyszło ----------
const IC = Object.fromEntries(KINDS.map(([k, , , ic, c]) => [k, [ic, c]])), when = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
registerPage('inbox', {
  title: 'Messages',
  right: () => pill('Options', to('push')),
  render() {
    const by = new Map(); S.inbox.forEach((m) => { const d = isoDate(new Date(m.at)); by.set(d, [...(by.get(d) || []), m]); });
    return by.size ? [...by].map(([d, l]) => sec(dayName(d)) + list(l.map((m) => { const [ic, c] = IC[m.kind] || ['bell', COL.gray]; return row({ t: esc(m.title), sub: esc(body(m).map(plain).join(', ').slice(0, 90)), v: when(m.at), lead: tile(ic, c), attrs: to('message', { id: m.id }) }); }))).join('') + note('The last 40 messages.') : empty('bell', 'No Messages', 'What Glow sends you will wait here.');
  },
});
const body = (m) => { const l = String(m.text || '').split('\n').filter((x) => x.trim()); return l.length > 1 && plain(l[0]).trim() === plain(m.title).trim() ? l.slice(1) : l; }; // tytuł jest już w nagłówku
const plain = (t) => String(t || '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+\s?/gu, '');
const rich = (m) => body(m).map(esc).map((l) => `<p>${l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/^#+\s*/, '')}</p>`).join('');
registerPage('message', {
  title: '',
  render({ id }) { const m = S.inbox.find((x) => x.id === id); if (!m) return empty('bell', 'Not here anymore', 'Only the last 40 messages are kept.'); const [ic, c] = IC[m.kind] || ['bell', COL.gray]; return `<div class="pay-hero">${tile(ic, c, 'xl')}<h2>${esc(m.title)}</h2><p>${dayName(isoDate(new Date(m.at)))}, ${when(m.at)}</p></div>${card(`<div class="pad msg">${rich(m)}</div>`)}`; },
});

// po zalogowaniu: czy ten telefon jest zapisany, i odnowienie, gdy serwer zmienił klucz albo wpis zniknął
hook('afterLogin', async () => {
  if (ready || DEMO || !can() || !navigator.serviceWorker.controller && !(await navigator.serviceWorker.getRegistration())) return; ready = true;
  try { const reg = await navigator.serviceWorker.ready; SUB = await reg.pushManager?.getSubscription() || null; if (S.user) renderNow(); } catch (e) { console.error('Powiadomienia:', e); }
  if (SUB) setTimeout(() => { if (S.push?.key && Notification.permission === 'granted' && (!pushOn() || (SUB.options?.applicationServerKey && b64(SUB.options.applicationServerKey) !== S.push.key))) subscribe().catch((e) => console.error('Powiadomienia:', e)); }, 5000);
});
if (can() && 'serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.open && S.user) { hideSheets(); openLink(e.data.open); } });
