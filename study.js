// ===== Glow – sesja i obrona: plan nauki wokół zmian w pracy. Jeden rachunek dla strony i bota (testy: test-study.mjs) =====
// Termin: { id, name, kind: 'exam'|'project'|'thesis'|'defence', date, time?, hours, log: { 'RRRR-MM-DD': h }, done?, grade? }, zapisane w meta/study → items.
const addD = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysTo = (from, to) => Math.round((new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 864e5);
const half = (x) => Math.round(x * 2) / 2;
export const logged = (it) => half(Object.values(it.log || {}).reduce((s, h) => s + (+h || 0), 0));
export const hoursLeft = (it) => Math.max(0, half((+it.hours || 0) - logged(it)));
/** Terminy przed nami, najbliższe pierwsze. */
export const ahead = (items, today) => (items || []).filter((x) => x.date && !x.done && x.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
/** Ile godzin nauki zmieści dzień: wolny – max, z krótką zmianą połowa, z długą godzina. busy – godziny pracy i zajęć. */
export const dayCap = (busy, max = 4) => (busy >= 6 ? Math.min(1, max) : busy >= 3 ? Math.max(1, half(max / 2)) : max);
/**
 * Rozkłada brakujące godziny po dniach od dziś do dnia przed terminem. Najpierw najbliższy termin, zawsze tam, gdzie dzień jest najmniej zajęty względem swoich możliwości.
 * busy(date) → godziny pracy i zajęć; skip – dni bez nauki; nowHour – godzina teraz (po południu dziś mieści mniej).
 * { days: [{ date, cap, load, blocks: [{ id, h }] }], short: { id: brakujące h }, need, ok }
 */
export function studyPlan({ items, today, busy = () => 0, max = 4, skip = [], nowHour = 0 }) {
  const list = ahead(items, today), last = list.at(-1)?.date, off = new Set(skip), days = [];
  for (let d = today; last && d < last && days.length < 400; d = addD(d, 1)) {
    let cap = off.has(d) ? 0 : dayCap(busy(d) || 0, max);
    if (d === today) cap = Math.max(0, Math.min(cap - half((items || []).reduce((s, x) => s + (+x.log?.[today] || 0), 0)), Math.floor(Math.max(0, 23 - nowHour) / 2)));
    days.push({ date: d, cap, load: 0, blocks: [] });
  }
  const short = {};
  for (const it of list) {
    let left = hoursLeft(it); const win = days.filter((d) => d.date < it.date);
    while (left > 0) {
      const step = Math.min(1, left), free = win.filter((d) => d.cap - d.load >= step - 1e-9); if (!free.length) { if (step > 0.5 && win.some((d) => d.cap - d.load >= 0.5)) { const d = win.find((x) => x.cap - x.load >= 0.5); put(d, it.id, 0.5); left -= 0.5; continue; } break; }
      put(free.reduce((a, d) => ((d.load + step) / d.cap < (a.load + step) / a.cap - 1e-9 ? d : a)), it.id, step); left -= step;
    }
    if (left > 0) short[it.id] = half(left);
  }
  return { days, short, need: half(list.reduce((s, x) => s + hoursLeft(x), 0)), ok: !Object.keys(short).length };
}
const put = (d, id, h) => { const b = d.blocks.find((x) => x.id === id); if (b) b.h += h; else d.blocks.push({ id, h }); d.load += h; };
/** O której usiąść: przed popołudniową zmianą, po porannej, a w wolny dzień o 10:00. shift: { start, end } albo null. */
export function studyStart(shift, h) {
  const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3), hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  if (!shift?.start) return '10:00';
  const s = min(shift.start), e = min(shift.end || shift.start), len = h * 60;
  if (s - 60 - len >= 480) return hm(Math.floor(Math.min(600, s - 60 - len) / 30) * 30);
  return e > s && e + 60 + len <= 1410 ? hm(Math.ceil((e + 60) / 30) * 30) : null;
}
