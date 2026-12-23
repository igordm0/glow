// ===== Glow – zmiana jednego dnia w grafiku DSC, bez wklejania całego tygodnia. Wspólne dla strony, bota i konektora (testy: test-shift.mjs) =====
const pad2 = (n) => String(n).padStart(2, '0'), addD = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Tydzień ISO dnia: { id: 'RRRR-Wnn', year, week, monday }. */
export function weekOf(iso) {
  const d = new Date(`${iso}T12:00:00Z`), dow = (d.getUTCDay() + 6) % 7, monday = addD(iso, -dow); d.setUTCDate(d.getUTCDate() - dow + 3);
  const year = d.getUTCFullYear(), week = Math.floor((d - Date.UTC(year, 0, 1)) / 6048e5) + 1; return { id: `${year}-W${pad2(week)}`, year, week, monday };
}
/** „9”, „9:30”, „09.30” → „09:30” albo null. */
export function hourOf(s) { const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(String(s ?? '').trim()); return m && +m[1] <= 24 && +(m[2] || 0) < 60 && (+m[1] < 24 || !+(m[2] || 0)) ? `${pad2(+m[1] % 24)}:${m[2] || '00'}` : null; }
const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
export const hoursOf = (start, end) => { let e = min(end); const s = min(start); if (e <= s) e += 1440; return Math.round((e - s) / 6) / 10; }; // zmiana przez północ też się liczy
/**
 * Dokument tygodnia po zmianie jednego dnia; reszta tygodnia zostaje bez zmian.
 * start albo end można pominąć, gdy zmiana tego dnia już jest („zaczynam o 9”). off – dzień wolny. Zwraca { data, was, now } albo { error }.
 */
export function withShift(doc, { date, start, end, off = false }) {
  const w = weekOf(date), shifts = doc?.shifts || [], was = shifts.find((s) => s.date === date) || null, rest = shifts.filter((s) => s.date !== date), offs = (doc?.off || []).filter((d) => d !== date); let now = null;
  if (!off) {
    const a = start ? hourOf(start) : was?.start, b = end ? hourOf(end) : was?.end; if (!a || !b) return { error: start && !hourOf(start) || end && !hourOf(end) ? 'Godziny w postaci 9 albo 9:30' : 'Tego dnia nie ma jeszcze zmiany, podaj początek i koniec' };
    if (a === b) return { error: 'Początek i koniec są takie same' };
    now = { ...(was?.day ? { day: was.day } : {}), date, start: a, end: b, hours: hoursOf(a, b) };
  }
  const next = [...rest, ...(now ? [now] : [])].sort((x, y) => (x.date < y.date ? -1 : 1));
  return { data: { year: w.year, week: w.week, monday: w.monday, shifts: next, off: off ? [...offs, date].sort() : offs, totalHours: Math.round(next.reduce((s, x) => s + (x.hours || 0), 0) * 10) / 10 }, was, now, wasOff: (doc?.off || []).includes(date) };
}
/** „praca 9-20”, „zmiana 9:30–17” → { start, end, rest }, „praca wolne” → { off, rest }; inaczej null. rest – tekst bez godzin i słowa o pracy, do odczytania dnia. */
export function parseShift(text) {
  let s = ` ${String(text || '').trim()} `; if (!/\s(praca|pracę|prace|pracuję|pracuje|zmiana|zmianę|zmiane|dsc|work)\s/i.test(s)) return null;
  s = s.replace(/\s(praca|pracę|prace|pracuję|pracuje|zmiana|zmianę|zmiane|dsc|work|mam|w dsc|z \d{1,2}(?:[:.]\d{2})?\s*[-–]\s*\d{1,2}(?:[:.]\d{2})?\s+na)(?=\s)/gi, ' ');
  const r = /\s(?:od\s+)?(\d{1,2}(?:[:.]\d{2})?)\s*(?:[-–]|do)\s*(\d{1,2}(?:[:.]\d{2})?)\s/i.exec(s); if (r && hourOf(r[1]) && hourOf(r[2])) return { start: hourOf(r[1]), end: hourOf(r[2]), rest: s.replace(r[0], ' ').trim() };
  const o = /\s(wolne|wolny|off)\s/i.exec(s); return o ? { off: true, rest: s.replace(o[0], ' ').trim() } : null;
}
