// ===== Glow – zdjęcie sylwetki raz w miesiącu =====
// Zdjęcie jest zmniejszane w telefonie (ok. 100–200 KB) i zapisywane w Firestore: users/{uid}/glowup_photos/{RRRR-MM}.
// Widzisz je tylko Ty (reguły bazy). Wczytywane dopiero po wejściu w Formę – nie zużywa odczytów przy każdym otwarciu.
import { S, esc, todayISO, fmt1, userCol, userDoc, toast, handleDbError, render, DEMO } from './core.js';
import { getDocs, setDoc, deleteDoc } from './fs.js';

const MONTH_NOM = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const label = (ym) => `${MONTH_NOM[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const P = { list: null, loading: false, base: null };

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
  const k = Object.keys(S.days).filter((d) => d <= todayISO() && S.days[d]?.weightKg).sort().at(-1);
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

const figure = (p, cap) => `<figure class="ph-fig"><img src="${p.img}" alt="Zdjęcie: ${esc(label(p.id))}"><figcaption><b>${esc(cap || label(p.id))}</b>${p.weightKg ? `<span>${fmt1(p.weightKg)} kg${p.bodyFat ? ` · ${fmt1(p.bodyFat)}%` : ''}</span>` : ''}</figcaption></figure>`;

export function photoCardHTML() {
  const ym = todayISO().slice(0, 7);
  if (P.list === null && DEMO) P.list = [];
  if (P.list === null) { load(); return `<section class="card ph-card"><div class="card-head"><h2>Zdjęcie sylwetki</h2></div><p class="quiet">Wczytuję…</p></section>`; }
  const list = P.list || [];
  const cur = list.find((p) => p.id === ym);
  const others = list.filter((p) => p.id !== ym);
  const base = others.find((p) => p.id === P.base) || others[0] || null; // domyślnie najstarsze – widać całą drogę
  const input = `<input type="file" accept="image/*" id="ph-file" hidden>`;
  let body;
  if (cur && base) {
    body = `<div class="ph-compare">${figure(base)}${figure(cur, 'teraz')}</div>
      ${others.length > 1 ? `<div class="ph-chips">${others.map((p) => `<button class="chip ${p.id === base.id ? 'active' : ''}" data-phbase="${p.id}">${esc(label(p.id))}</button>`).join('')}</div>` : ''}`;
  } else if (cur) {
    body = `<div class="ph-single">${figure(cur)}</div><p class="quiet small">Pierwsze zdjęcie zrobione. W przyszłym miesiącu zobaczysz je obok nowego.</p>`;
  } else {
    body = `${base ? `<div class="ph-single">${figure(list.at(-1))}</div>` : ''}
      <button class="ph-add" data-phadd>📷 Dodaj zdjęcie za ${esc(MONTH_NOM[+ym.slice(5) - 1])}</button>
      <p class="quiet small">Zawsze w tym samym miejscu i świetle, rano. Widzisz je tylko Ty.</p>`;
  }
  return `<section class="card ph-card"><div class="card-head"><h2>Zdjęcie sylwetki</h2>${cur ? `<button class="text-btn" data-phadd>Zmień</button>` : '<span class="quiet small">raz w miesiącu</span>'}</div>
    ${body}${input}${cur ? `<button class="text-btn danger ph-del" data-phdel="${cur.id}">Usuń zdjęcie za ${esc(label(cur.id))}</button>` : ''}</section>`;
}

export function bindPhotos(v) {
  const file = v.querySelector('#ph-file');
  v.querySelectorAll('[data-phadd]').forEach((b) => b.addEventListener('click', () => file?.click()));
  file?.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    const ym = todayISO().slice(0, 7);
    toast('Zapisuję zdjęcie…');
    try {
      const img = await compress(f);
      const doc = { img, at: new Date().toISOString(), ...latestBody() };
      if (DEMO) { P.list = [...(P.list || []).filter((p) => p.id !== ym), { id: ym, ...doc }].sort((a, b) => (a.id < b.id ? -1 : 1)); render(); toast('Zapisane (demo)'); return; }
      await setDoc(userDoc('glowup_photos', ym), doc);
      P.list = [...(P.list || []).filter((p) => p.id !== ym), { id: ym, ...doc }].sort((a, b) => (a.id < b.id ? -1 : 1));
      toast('Zdjęcie zapisane'); render();
    } catch (e) { handleDbError(e); }
  });
  v.querySelectorAll('[data-phbase]').forEach((b) => b.addEventListener('click', () => { P.base = b.dataset.phbase; render(); }));
  v.querySelectorAll('[data-phdel]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Usunąć to zdjęcie na zawsze?')) return;
    try { if (!DEMO) await deleteDoc(userDoc('glowup_photos', b.dataset.phdel)); P.list = (P.list || []).filter((p) => p.id !== b.dataset.phdel); render(); } catch (e) { handleDbError(e); }
  }));
}

/** Czy w tym miesiącu brakuje zdjęcia (tylko jeśli już wczytane). */
export const photoMissing = () => P.list !== null && !(P.list || []).some((p) => p.id === todayISO().slice(0, 7));
