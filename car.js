// ===== Glow – auto: co naprawdę kosztuje i kiedy na nie stać. Sam rachunek, bez ekranu (testy: test-car.mjs) =====
// Kwoty w groszach. Punkty startowe (każdy do zmiany na ekranie), sprawdzone 23.12.2026: OC to średnia dla kierowców 18–25 lat (porównywarki, czerwiec 2026),
// paliwo to średnia Pb95 z 22.12.2026, PCC 2% od auta od osoby prywatnej, rejestracja 160 zł, badanie techniczne 149 zł. Serwis i opony to szacunek.
export const CAR0 = { price: 1500000, priv: true, km: 600, l100: 6.5, fuel: 590, oc: 160000, service: 200000, buffer: 300000, loan: false, down: 500000, rate: 10, months: 36 };
export const REG = 16000, INSPECTION = 14900;

/** Rata równa: sum – pożyczone, rate – % rocznie, n – liczba rat. */
export function annuity(sum, rate, n) {
  if (!(sum > 0) || !(n > 0)) return 0;
  const i = rate / 1200; return Math.round(i ? (sum * i) / (1 - (1 + i) ** -n) : sum / n);
}
export function carCost(c) {
  const tax = c.priv && c.price > 100000 ? Math.round(c.price * 0.02) : 0, fees = tax + REG, borrowed = c.loan ? Math.max(0, c.price - (c.down || 0)) : 0, rata = annuity(borrowed, c.rate, c.months);
  const fuel = Math.round((c.km / 100) * c.l100 * c.fuel), oc = Math.round(c.oc / 12), service = Math.round((c.service + INSPECTION) / 12), run = fuel + oc + service, interest = Math.max(0, rata * c.months - borrowed);
  return { tax, fees, borrowed, rata: borrowed ? rata : 0, interest: borrowed ? interest : 0, fuel, oc, service, run, monthly: run + (borrowed ? rata : 0), upfront: c.price - borrowed + fees, start: c.price - borrowed + fees + c.oc, perKm: c.km > 0 ? run / c.km : 0, years3: c.price + fees + run * 36 + (borrowed ? interest : 0) };
}
/** Ile gotówki schodzi w j-tym miesiącu z autem (0 = miesiąc zakupu). OC płatne z góry na rok. */
export function carFlow(c, j, x = carCost(c)) { return (j ? 0 : x.upfront) + (j % 12 ? 0 : c.oc) + x.fuel + x.service + (j >= 1 && j <= c.months ? x.rata : 0); }
/** Gotówka na koniec miesięcy, gdy auto kupione w k-tym wierszu prognozy. */
export function withCar(rows, c, k) { const x = carCost(c); let out = 0; return rows.map((r, i) => { if (i >= k) out += carFlow(c, i - k, x); return r.end - out; }); }
/** Najniższa gotówka od zakupu przez rok (albo do końca prognozy). */
export const lowAfter = (rows, c, k, span = 12) => Math.min(...withCar(rows, c, k).slice(k, k + span + 1));
/** Pierwszy miesiąc, w którym po zakupie przez rok zostaje co najmniej poduszka; null – w tej prognozie nie. Wiersz 0 to bieżący miesiąc, więc zaczynamy od 1. */
export function carWhen(rows, c, { from = 1, search = 36 } = {}) { for (let k = from; k <= Math.min(search, rows.length - 1); k++) if (lowAfter(rows, c, k) >= c.buffer) return { m: rows[k].m, k }; return null; }
/** Najdroższe auto, na które stać przy zakupie w k-tym miesiącu, z dokładnością do 100 zł. */
export function maxPrice(rows, c, k) {
  const ok = (price) => lowAfter(rows, { ...c, price, down: Math.min(c.down || 0, price) }, k) >= c.buffer;
  if (!ok(0)) return 0;
  let a = 0, b = 3000; // w setkach złotych, do 300 tys.
  while (a < b) { const m = Math.ceil((a + b) / 2); if (ok(m * 10000)) a = m; else b = m - 1; }
  return a * 10000;
}
