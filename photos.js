// ===== Glow – zdjęcie sylwetki raz w miesiącu =====
// Zdjęcie jest zmniejszane w telefonie (ok. 100–200 KB) i zapisywane w Firestore: users/{uid}/glowup_photos/{RRRR-MM}.
// Widzisz je tylko Ty (reguły bazy). Wczytywane dopiero po wejściu w Formę – nie zużywa odczytów przy każdym otwarciu.
import { S, esc, todayISO, fmt1, MONTHS, userCol, userDoc, toast, handleDbError, render, DEMO, ask, okWeight } from './core.js';
import { empty } from './ui.js';
import { getDocs, setDoc, deleteDoc } from './fs.js';

const label = (ym) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const P = { list: null, loading: false, base: null }, MONTHLY = /^\d{4}-\d{2}$/; // „skin-…” to zdjęcia twarzy (skin-ui.js)

async function load() {
  if (P.loading) return;
  P.loading = true;
  try {
    const s = await getDocs(userCol('glowup_photos'));
    P.list = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.img).sort((a, b) => (a.id < b.id ? -1 : 1));
  } catch (e) { P.list = []; handleDbError(e); }
  P.loading = false;
  render();
}

function latestBody() {
  const k = Object.keys(S.days).filter((d) => d <= todayISO() && okWeight(S.days[d])).sort().at(-1);
  return k ? { weightKg: S.days[k].weightKg, bodyFat: S.days[k].bodyFat || null } : {};
}

async function compress(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const src = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  let max = 1000, q = 0.75, out = '';
  for (let k = 0; k < 5; k++) {
    const sc = Math.min(1, max / Math.max(src.width, src.height));
    const c = document.createElement('canvas'); c.width = Math.round(src.width * sc); c.height = Math.round(src.height * sc);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length < 650_000) break; // limit dokumentu Firestore to 1 MB
    max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.08);
  }
  return out;
}

const figure = (p, cap) => `<figure class="ph-fig"><img src="${p.img}" alt="Photo from ${esc(label(p.id))}"><figcaption><b>${esc(cap || label(p.id))}</b>${p.weightKg ? `<span>${fmt1(p.weightKg)} kg${p.bodyFat ? ` · ${fmt1(p.bodyFat)}%` : ''}</span>` : ''}</figcaption></figure>`;

export function photosPage() {
  const ym = todayISO().slice(0, 7);
  if (P.list === null && DEMO) P.list = [];
  if (P.list === null) { load(); return '<p class="ch-empty">Loading…</p>'; }
  const list = P.list.filter((p) => MONTHLY.test(p.id)), cur = list.find((p) => p.id === ym), others = list.filter((p) => p.id !== ym);
  const base = others.find((p) => p.id === P.base) || others[0] || null; // domyślnie najstarsze – widać całą drogę
  const month = MONTHS[+ym.slice(5) - 1];
  return `<input type="file" accept="image/*" id="ph-file" hidden>
    ${cur && base ? `<div class="ph-compare">${figure(base)}${figure(cur, 'Now')}</div>${others.length > 1 ? `<div class="ph-chips">${others.map((p) => `<button class="${p.id === base.id ? 'on' : ''}" data-phbase="${p.id}">${esc(label(p.id))}</button>`).join('')}</div>` : ''}`
      : list.length ? `<div class="ph-single">${figure(cur || list[list.length - 1])}</div>` : empty('camera', 'One Photo a Month', 'Same place, same light, in the morning. Only you can see it.')}
    <button class="wide-btn ${cur ? '' : 'is-fill'}" data-phadd>${cur ? `Replace Photo: ${month}` : `Add Photo: ${month}`}</button>
    ${cur ? `<button class="wide-btn is-danger" data-phdel="${cur.id}">Delete Photo: ${month}</button>` : ''}`;
}

/** Zmniejsza i zapisuje jedno zdjęcie pod podanym id. */
export async function savePhoto(id, file, extra = {}) {
  toast('Saving…');
  try {
    const doc = { img: await compress(file), at: new Date().toISOString(), ...extra };
    if (!DEMO) await setDoc(userDoc('glowup_photos', id), doc);
    P.list = [...(P.list || []).filter((p) => p.id !== id), { id, ...doc }].sort((a, b) => (a.id < b.id ? -1 : 1)); toast('Saved'); render();
  } catch (e) { handleDbError(e); }
}
export async function deletePhoto(id) {
  if (!await ask('Delete this photo?', 'Delete Photo', 'This can’t be undone.')) return;
  try { if (!DEMO) await deleteDoc(userDoc('glowup_photos', id)); P.list = (P.list || []).filter((p) => p.id !== id); render(); } catch (e) { handleDbError(e); }
}
/** Zdjęcia twarzy; null, dopóki się wczytują. */
export function skinPhotos() { if (P.list === null) { if (DEMO) P.list = []; else { load(); return null; } } return P.list.filter((p) => p.id.startsWith('skin-')); }

export function bindPhotos(v) {
  const file = v.querySelector('#ph-file');
  v.querySelectorAll('[data-phadd]').forEach((b) => b.addEventListener('click', () => file?.click()));
  file?.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    await savePhoto(todayISO().slice(0, 7), f, latestBody());
  });
  v.querySelectorAll('[data-phbase]').forEach((b) => b.addEventListener('click', () => { P.base = b.dataset.phbase; render(); }));
  v.querySelectorAll('[data-phdel]').forEach((b) => b.addEventListener('click', () => deletePhoto(b.dataset.phdel)));
}
