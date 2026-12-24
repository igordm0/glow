// ===== Glow – silnik życia: powtarzane zadania, ważne daty, sen, trend wagi, wyzwania (ten sam plik na stronie i w bocie) =====
const D = (iso) => new Date(`${iso}T12:00:00Z`);
export const plus = (iso, n) => { const d = D(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const between = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const dimOf = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const p2 = (n) => String(n).padStart(2, '0');
/** Ten sam dzień k miesięcy później; 31. → ostatni dzień krótszego miesiąca. dom – dzień, do którego wracamy (31 po lutym znów jest 31). */
export function plusMonths(iso, k, dom = +iso.slice(8)) { const i = +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1 + k, y = Math.floor(i / 12), m = (i % 12) + 1; return `${y}-${p2(m)}-${p2(Math.min(dom, dimOf(y, m)))}`; }

// ---------- Powtarzane zadania ----------
export const REPEAT = { day: 'codziennie', work: 'w dni robocze', week: 'co tydzień', week2: 'co 2 tygodnie', month: 'co miesiąc', year: 'co rok' };
/** Następny termin po odhaczeniu: zawsze po dzisiejszym dniu, w rytmie od pierwotnego terminu (nie od dnia odhaczenia). */
export function nextDue(repeat, due, today, dom) {
  if (!REPEAT[repeat]) return null; const from = due || today; let d = from;
  if (repeat === 'day') return from > today ? plus(from, 1) : plus(today, 1);
  if (repeat === 'work') { d = from > today ? from : today; do d = plus(d, 1); while ([0, 6].includes(D(d).getUTCDay())); return d; }
  if (repeat === 'week' || repeat === 'week2') { const s = repeat === 'week' ? 7 : 14; do d = plus(d, s); while (d <= today); return d; }
  const s = repeat === 'month' ? 1 : 12; let k = 0; do { k += s; d = plusMonths(from, k, dom || +from.slice(8)); } while (d <= today); return d;
}
/** Nowe zadanie po odhaczeniu powtarzanego: kroki od zera. null, gdy się nie powtarza. */
export function repeatTask(t, today) {
  const due = nextDue(t.repeat, t.due, today, t.repeatDay); if (!due) return null;
  return { title: t.title, priority: t.priority || 'średni', area: t.area || 'inne', due, time: t.time || null, steps: (t.steps || []).map((s) => ({ text: s.text, done: false })), repeat: t.repeat, ...(t.repeat === 'month' || t.repeat === 'year' ? { repeatDay: t.repeatDay || +(t.due || today).slice(8) } : {}), status: 'open', postponed: 0 };
}

// ---------- Ważne daty (meta/dates → items: { id, name, kind, date, yearly, remind: [dni], note }) ----------
export const DATE_KIND = { birthday: 'urodziny', document: 'dokument', warranty: 'gwarancja', return: 'zwrot do sklepu', visit: 'wizyta', other: 'inne' };
export const REMIND = { birthday: [7, 1, 0], document: [60, 14, 1], warranty: [30, 7], return: [4, 1], visit: [2, 1, 0], other: [7, 1, 0] };
/** Najbliższy termin: coroczne przechodzą na następny rok, 29 lutego w zwykłym roku to 28. */
export function nextDate(it, today) {
  if (!it.yearly) return it.date; const y = +today.slice(0, 4), at = (yy) => `${yy}-${it.date.slice(5, 7)}-${p2(Math.min(+it.date.slice(8), dimOf(yy, +it.date.slice(5, 7))))}`;
  if (it.date > today) return it.date; return at(y) >= today ? at(y) : at(y + 1);
}
export const turns = (it, on) => (it.kind === 'birthday' && it.yearly && !it.noYear ? +on.slice(0, 4) - +it.date.slice(0, 4) || null : null);
/** Wszystko, co przed nami: [{ ...it, on, days, age }] od najbliższego. */
export const datesAhead = (items, today, max = 4000) => (items || []).filter((x) => x.date).map((x) => { const on = nextDate(x, today); return { ...x, on, days: between(today, on), age: turns(x, on) }; }).filter((x) => x.days >= 0 && x.days <= max).sort((a, b) => a.days - b.days || (a.name < b.name ? -1 : 1));
/** O czym przypomnieć dziś rano. */
export const datesToday = (items, today) => datesAhead(items, today, 400).filter((x) => (x.remind || REMIND[x.kind] || REMIND.other).includes(x.days));

// ---------- Sen ----------
const toMin = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
export const toHm = (m) => { const r = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${p2(Math.floor(r / 60))}:${p2(r % 60)}`; };
/** Dług snu z ostatnich 14 nocy: ile godzin brakuje do celu (dłuższe noce oddają dług). null, gdy zmierzonych nocy jest mniej niż 7. */
export function sleepDebt(days, today, goal) {
  const h = Array.from({ length: 14 }, (_, i) => days?.[plus(today, -i)]?.sleepH).filter((x) => x > 0); if (h.length < 7) return null;
  return { h: Math.max(0, Math.round(h.reduce((s, x) => s + goal - x, 0) * 10) / 10), nights: h.length };
}
/** O której spać: pobudka 90 min przed zmianą (jeśli zmiana jest rano) albo zwykła pora, minus sen i kwadrans na zaśnięcie; przy długu do 45 min wcześniej. */
export function bedtime({ shift = null, goal, usual = null, debt = 0, before = 90 }) {
  const s = shift ? toMin(shift.start) - before : null, u = usual ? toMin(usual) : null, wake = s != null && (u == null || s < u) ? s : u; if (wake == null) return null;
  const extra = debt >= 5 ? 45 : debt >= 2 ? 20 : 0;
  return { wake: toHm(wake), bed: toHm(wake - goal * 60 - 15 - extra), extra, shift: s != null && wake === s };
}
/** Zwykła pora pobudki z ostatnich 14 nocy (środkowa wartość). */
export function usualWake(days, today) { const l = Array.from({ length: 14 }, (_, i) => days?.[plus(today, -i)]?.sleepEnd).filter(Boolean).map(toMin).sort((a, b) => a - b); return l.length >= 4 ? toHm(l[Math.floor(l.length / 2)]) : null; }
/** Prosta gotowość do treningu ze snu i ostatnich treningów (bez zegarka i tętna). null bez dzisiejszego snu. */
export function readiness(days, today, goal) {
  const s = days?.[today]?.sleepH; if (!(s > 0)) return null; const hard = (d) => !!(days?.[d]?.workouts?.some((w) => w.type !== 'spacer') || days?.[d]?.gymVisits?.length), debt = sleepDebt(days, today, goal);
  let row = 0; while (row < 7 && hard(plus(today, -1 - row))) row++;
  const why = []; let p = 100;
  if (s < goal) { p -= Math.min(45, ((goal - s) / goal) * 130); if (s < goal - 0.75) why.push('sleep'); }
  if (debt?.h >= 5) { p -= Math.min(20, debt.h * 2); why.push('debt'); }
  if (row >= 2) { p -= (row - 1) * 12; why.push('row'); }
  p = Math.max(5, Math.round(p)); return { p, v: p >= 75 ? 'go' : p >= 50 ? 'ok' : 'easy', why, row };
}

// ---------- Trend wagi ----------
/** pts: [{ date, v }] rosnąco. Wygładzona linia (ważona średnia, dzień 10%) i tempo tygodniowe z 28 dni (prosta najmniejszych kwadratów). */
export function weightTrend(pts, today) {
  const p = pts.filter((x) => x.v > 0); if (!p.length) return null; let t = p[0].v, last = p[0].date; const line = p.map((x) => { const k = 1 - 0.9 ** Math.max(1, between(last, x.date)); t += k * (x.v - t); last = x.date; return { date: x.date, v: Math.round(t * 100) / 100 }; });
  const w = p.filter((x) => between(x.date, today) <= 28), span = w.length ? between(w[0].date, w[w.length - 1].date) : 0; let week = null;
  if (w.length >= 4 && span >= 10) { const X = w.map((x) => between(w[0].date, x.date)), mx = X.reduce((s, x) => s + x, 0) / X.length, my = w.reduce((s, x) => s + x.v, 0) / w.length, den = X.reduce((s, x) => s + (x - mx) ** 2, 0); week = Math.round(((X.reduce((s, x, i) => s + (x - mx) * (w[i].v - my), 0) / den) * 7) * 100) / 100; }
  return { line, now: line[line.length - 1].v, week };
}
/** Kiedy waga dojdzie do celu przy obecnym tempie: liczba dni albo null (zła strona, za wolno, ponad 2 lata). */
export function goalIn(now, goal, week) { const d = goal - now; if (Math.abs(d) < 0.1) return 0; if (!week || Math.sign(d) !== Math.sign(week) || Math.abs(week) < 0.05) return null; const n = Math.round((d / week) * 7); return n <= 730 ? n : null; }

// ---------- Długie wyzwanie (profil → long: { id, title, start, days, rules: [{ id, text, auto }] }; odhaczenia w dniu → long: { idZasady: true }) ----------
export const AUTO = { sleep: (d, g) => d?.sleepH >= g.sleep - 0.25, steps: (d, g) => d?.steps >= g.steps, gym: (d) => !!(d?.workouts?.length || d?.gymVisits?.length), journal: (d) => !!d?.journal, closed: (d) => !!d?.closedAt };
export const ruleDone = (r, d, goals) => !!(d?.long?.[r.id] || (r.auto && AUTO[r.auto]?.(d, goals)));
/** Stan wyzwania: dzień, ile pełnych dni, ile z rzędu, lista dni ('full' | 'part' | 'miss' | 'now' | 'next'). */
export function longState(c, days, today, goals) {
  if (!c?.start || !c.rules?.length) return null; const n = c.days || 30, day = between(c.start, today) + 1, L = [];
  for (let i = 0; i < n; i++) { const iso = plus(c.start, i), k = c.rules.filter((r) => ruleDone(r, days?.[iso], goals)).length; L.push({ iso, k, s: iso > today ? 'next' : k === c.rules.length ? 'full' : iso === today ? 'now' : k ? 'part' : 'miss' }); }
  const past = L.filter((x) => x.iso < today || (x.iso === today && x.s === 'full')), full = past.filter((x) => x.s === 'full').length; let row = 0; for (let i = past.length - 1; i >= 0 && past[i].s === 'full'; i--) row++;
  return { day: Math.max(0, Math.min(n, day)), n, left: Math.max(0, n - day + 1), full, row, pct: past.length ? full / past.length : 0, list: L, over: day > n, soon: day < 1 ? 1 - day : 0, doneToday: L.find((x) => x.iso === today)?.k ?? 0 };
}
