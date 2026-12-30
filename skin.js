// ===== Glow – wspólny silnik pielęgnacji: co nałożyć rano i wieczorem =====
// Ten sam plik działa na stronie (repo glow) i na serwerze (repo glow-server). Zmieniasz tutaj? Skopiuj do drugiego repozytorium.
//
// Plan leży w bazie (meta/skin), nie w kodzie:
//   { start: 'RRRR-MM-DD' | null, products: [{ id, name, short, why, dose, uses, step, calm, main, slow, optAm, optNote }],
//     stages: [{ week, am: [id], pm: [id], every: { id: 2 }, ask }], extra: { [tydzień]: dni }, twice, mode: 'dry' | 'burn' | null, modeFrom, packs: { id: data }, photos: [nr dnia] }
// Odhaczenia leżą w dniu: glowup_days/{data}.skin = { am: [id], pm: [id] }.
// Dzień 1 to pierwszy WIECZÓR, więc jego rano jeszcze nic nie ma.
const DAY = 864e5, dd = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const plusDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const WHEN = ['am', 'pm'];

/** Który to dzień planu (1 = pierwszy wieczór); 0, gdy plan jeszcze nie ruszył. */
export const dayNo = (p, date) => (p?.start && date >= p.start ? dd(p.start, date) + 1 : 0);
/** Etapy z numerami dni. extra[tydzień] = o ile dni Igor przedłużył ten etap; kolejne przesuwają się o tyle samo. */
export function stages(p) {
  let add = 0;
  return (p?.stages || []).map((s, i, l) => { const from = (s.week - 1) * 7 + 1 + add; add += p.extra?.[s.week] || 0; return { ...s, i, from, to: l[i + 1] ? (l[i + 1].week - 1) * 7 + add : null }; });
}
export const stageAt = (p, date) => { const n = dayNo(p, date); return n ? stages(p).filter((s) => s.from <= n).pop() || null : null; };
/** Następny etap: { stage, date, days } albo null, gdy to już ostatni. */
export function nextStage(p, date) { const s = stageAt(p, date), n = s && stages(p)[s.i + 1]; if (!n) return null; const on = plusDays(p.start, n.from - 1); return { stage: n, date: on, days: dd(date, on) }; }
export const modeOn = (p, date) => (p?.mode && date >= (p.modeFrom || '') ? p.mode : null);

export const ticked = (days, date, when) => days?.[date]?.skin?.[when] || [];
const used = (days, date, id) => WHEN.some((w) => ticked(days, date, w).includes(id));
/** Produkty etapu bez patrzenia na historię. ask = druga porcja dziennie dopiero, gdy Igor potwierdzi, że skóra dobrze znosi krem. */
const base = (p, s, when) => (s.ask && !p.twice && s.i ? stages(p)[s.i - 1][when] : s[when]) || [];

/** Co nałożyć tego dnia o tej porze, w kolejności: [{ ...produkt, opt }]. */
export function todo(p, date, when, days = {}) {
  const n = dayNo(p, date), s = stageAt(p, date); if (!s || (n === 1 && when === 'am')) return [];
  const by = new Map(p.products.map((x) => [x.id, x])), mode = modeOn(p, date), water = p.products.find((x) => x.step)?.id, have = ticked(days, date, when);
  let ids = [...base(p, s, when)];
  if (mode === 'burn') ids = [water, ...ids.filter((id) => by.get(id)?.calm)];
  else {
    if (mode === 'dry' && when === 'am') ids = ids.filter((id) => !by.get(id)?.slow).map((id) => (by.get(id)?.main ? water : id));
    ids = ids.filter((id) => { const x = by.get(id); if (!x?.slow || have.includes(id)) return true; const every = (s.every?.[id] || 1) + (mode === 'dry' ? 1 : 0); for (let k = 1; k < every; k++) if (used(days, plusDays(date, -k), id)) return false; return true; });
  }
  ids = [...new Set(ids.filter((id) => by.has(id)))]; const extra = have.filter((id) => by.has(id) && !ids.includes(id)); // już nałożone zostaje na liście, choć plan się zmienił
  const order = p.products.map((x) => x.id); return [...ids, ...extra].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => ({ ...by.get(id), opt: when === 'am' && mode !== 'burn' && !!by.get(id).optAm }));
}
/** Gotowe, gdy odhaczone jest wszystko poza krokami, które wolno pominąć. */
export function done(p, date, when, days) { const l = todo(p, date, when, days), t = ticked(days, date, when); return l.length > 0 && l.every((x) => x.opt || t.includes(x.id)); }
/** Ile razy w ostatnich n dniach (z dziś, jeśli ta pora już jest odhaczona) pielęgnacja była zrobiona: { done, of }. */
export function rate(p, date, days, n = 7) {
  let d = 0, of = 0;
  for (let k = 0; k < n; k++) { const x = plusDays(date, -k); for (const w of WHEN) { if (!todo(p, x, w, days).length) continue; const ok = done(p, x, w, days); if (!k && !ok) continue; of++; if (ok) d++; } }
  return { done: d, of };
}
/** Ile porcji zostało w opakowaniu (tylko produkty z „uses”); packs[id] = dzień otwarcia nowego. */
export function left(p, id, days) {
  const x = p.products.find((q) => q.id === id); if (!x?.uses) return null; const from = p.packs?.[id] || '0000-00-00';
  let n = 0; for (const [d, v] of Object.entries(days || {})) if (d >= from) for (const w of WHEN) if ((v?.skin?.[w] || []).includes(id)) n++;
  return Math.max(0, x.uses - n);
}
/** Pierwszy dzień, w którym produktu już zabraknie, gdy wszystko idzie zgodnie z planem (najdalej za 240 dni); null, gdy nie wiadomo. */
export function runsOut(p, id, days, date) {
  let l = left(p, id, days); if (l == null || !p.start) return null; const D = { ...days }, from = date < p.start ? p.start : date;
  for (let k = 0; k < 240; k++) for (const w of WHEN) {
    const x = plusDays(from, k); if (ticked(D, x, w).length) continue; const t = todo(p, x, w, D).map((q) => q.id); if (!t.length) continue;
    D[x] = { ...D[x], skin: { ...(D[x]?.skin || {}), [w]: t } }; if (t.includes(id) && l-- <= 0) return x;
  }
  return null;
}
/** Zdjęcia: [{ day, date, id, due }], id = dokument w glowup_photos. due przez dwa tygodnie od terminu. */
export const photoPlan = (p, date) => (p?.start ? (p.photos || []).map((n) => { const on = plusDays(p.start, n - 1); return { day: n, date: on, id: `skin-${p.start}-${n}`, due: date >= on && dd(on, date) < 14 }; }) : []);
/** Zmiana planu po stuknięciu; zwraca tylko pola do zapisania. */
export function patch(p, what, date) {
  const s = stageAt(p, date);
  if (what === 'start') return { start: date, extra: {}, twice: false, mode: null, modeFrom: null };
  if (what === 'longer') return s ? { extra: { ...(p.extra || {}), [s.week]: (p.extra?.[s.week] || 0) + 7 } } : {};
  if (what === 'twice') return { twice: true }; if (what === 'once') return { twice: false };
  if (what === 'dry' || what === 'burn') return { mode: what, modeFrom: date };
  // po mocnym podrażnieniu wracamy od początku: najpierw żel, potem reszta
  if (what === 'fine') return p.mode === 'burn' ? patch(p, 'start', date) : { mode: null, modeFrom: null };
  return {};
}
