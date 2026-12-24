// ===== Glow – przepływ pieniędzy: ile można odłożyć, na ile starczy, nietypowe wydatki, dni bez wydatków, kalkulatory (czyste liczenie) =====
import { plus } from './life.js';
import { annuity } from './car.js';

export const median = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return !n ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/**
 * Ile można dziś spokojnie odłożyć: najniższy stan gotówki w ciągu najbliższych miesięcy (prognoza z limitami) minus zapas, którego nie ruszamy.
 * rows – miesiące prognozy [{ m, end }], cash – gotówka po stałych opłatach tego miesiąca. Zwraca { v, low, m }: m = miesiąc, który ogranicza.
 */
export function putAside({ rows, cash, keep = 50000, months = 6 }) {
  const l = rows.slice(0, months).reduce((a, r) => (r.end < a.v ? { v: r.end, m: r.m } : a), { v: cash, m: null });
  return { v: Math.max(0, Math.floor((l.v - keep) / 1000) * 1000), low: l.v, m: l.m };
}
/** Na ile miesięcy wystarczy pieniędzy, gdyby wypłata się skończyła. */
export const runway = (have, monthly) => (monthly > 0 ? Math.max(0, Math.round((have / monthly) * 10) / 10) : null);

/**
 * Co w tym miesiącu odstaje. tx – wydatki po zwrotach { id, date, amount, cat, place } (cat – kategoria główna, bez stałych i wyjazdów).
 * Kategorie: wydane do dziś co najmniej 1,5 raza tyle, co zwykle do tego dnia (mediana 3 miesięcy), i różnica ponad 100 zł.
 * Płatności: co najmniej 2,5 raza droższe niż zwykle w tym miejscu (min. 4 wcześniejsze) i różnica ponad 50 zł.
 */
export function unusual(tx, today) {
  const m = today.slice(0, 7), dd = today.slice(8), back = (k) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 - k, 1)); return d.toISOString().slice(0, 7); }, prev = [1, 2, 3].map(back), first = tx.reduce((a, t) => (t.date < a ? t.date : a), today).slice(0, 7);
  const use = prev.filter((x) => x >= first), C = new Map(), out = [];
  tx.forEach((t) => { const k = t.date.slice(0, 7), i = k === m ? 0 : use.indexOf(k) + 1; if (t.date > today || (!i && k !== m) || (i && t.date.slice(8) > dd)) return; const a = C.get(t.cat) || Array(use.length + 1).fill(0); a[i] += t.amount; C.set(t.cat, a); });
  if (use.length >= 2 && +dd >= 5) C.forEach(([now, ...was], id) => { const u = median(was); if (now >= u * 1.5 && now - u >= 10000) out.push({ kind: 'cat', id, now, usual: Math.round(u), more: now - u }); });
  const P = new Map(); tx.forEach((t) => { if (t.place) P.set(t.place, [...(P.get(t.place) || []), t]); });
  tx.filter((t) => t.date.slice(0, 7) === m && t.date <= today && t.place).forEach((t) => { const was = P.get(t.place).filter((x) => x.date < t.date).map((x) => x.amount); if (was.length < 4) return; const u = median(was); if (t.amount >= u * 2.5 && t.amount - u >= 5000) out.push({ kind: 'pay', id: t.id, now: t.amount, usual: Math.round(u), more: t.amount - u }); });
  return out.sort((a, b) => b.more - a.more);
}

/** Dni bez codziennych wydatków. by – { data: grosze }, from – od kiedy są dane. */
export function noSpend(by, from, today) {
  const L = []; for (let d = from; d <= today; d = plus(d, 1)) L.push({ d, z: !(by[d] > 0) });
  let best = 0, run = 0; L.forEach((x) => { run = x.z ? run + 1 : 0; best = Math.max(best, run); }); const m = L.filter((x) => x.d.startsWith(today.slice(0, 7)));
  return { list: L, row: run, best, month: m.filter((x) => x.z).length, of: m.length };
}

// ---------- Kalkulatory ----------
/** Stawki na 2027 r.: podatek Belki 19%, limit wpłat IKE 30 099 zł, OKI bez Belki do 100 000 zł, od nadwyżki 0,85% rocznie. */
export const TAX = { year: 2027, belka: 0.19, ike: 3009900, okiFree: 10000000, oki: 0.0085 };
/** Oszczędzanie co miesiąc. rate w procentach rocznie. Zwraca lata [{ y, in, v }], wynik po podatku i podatek. */
export function grow({ start = 0, monthly = 0, years = 10, rate = 7, how = 'belka' }) {
  const q = (1 + rate / 100) ** (1 / 12); let v = start, put = start, tax = 0; const list = [{ y: 0, in: start, v: start }];
  for (let y = 1; y <= years; y++) {
    let avg = 0; for (let i = 0; i < 12; i++) { v = v * q + monthly; put += monthly; avg += v / 12; }
    if (how === 'oki') { const t = Math.max(0, avg - TAX.okiFree) * TAX.oki; v -= t; tax += t; }
    list.push({ y, in: Math.round(put), v: Math.round(v) });
  }
  if (how === 'belka') { tax = Math.max(0, v - put) * TAX.belka; v -= tax; }
  return { end: Math.round(v), put: Math.round(put), gain: Math.round(v - put), tax: Math.round(tax), list, overIke: how === 'ike' && (monthly * 12 > TAX.ike || start > TAX.ike) };
}
/** Rata kredytu (równe raty). */
export function loan(amount, rate, years) { const n = Math.max(1, Math.round(years * 12)), pay = annuity(amount, rate, n); return { pay, total: pay * n, interest: Math.max(0, pay * n - amount) }; }
/** Mieszkanie: wkład, koszty przy zakupie, rata i kiedy uzbierasz. */
export function flat({ price, down = 20, rate = 7, years = 30, fees = 2, saved = 0, monthly = 0 }) {
  const own = Math.round((price * down) / 100), extra = Math.round((price * fees) / 100), need = own + extra, L = loan(price - own, rate, years), left = Math.max(0, need - saved);
  return { own, extra, need, left, loan: price - own, ...L, months: !left ? 0 : monthly > 0 ? Math.ceil(left / monthly) : null, income: Math.round(L.pay / 0.4) };
}
