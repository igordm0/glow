// ===== Glow – statystyka bez zgadywania: czy różnica między grupami dni to coś więcej niż przypadek =====
const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
function seeded(key) { // stały „los” dla tych samych danych, żeby wnioski nie migały przy każdym otwarciu
  let h = 2166136261;
  for (const c of String(key)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Pojedynczy bardzo drogi dzień nie może sam zrobić „zależności” – wartości ponad 95. centyl są do niego przycięte. */
export function clip95(xs) {
  const s = [...xs].sort((a, b) => a - b), cap = s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
  return xs.map((x) => Math.min(x, cap));
}
/**
 * Test permutacyjny. groups: lista grup liczb. Zwraca p = jak często losowe przetasowanie dni daje różnicę co najmniej tak dużą.
 * 2 grupy: |różnica średnich|; więcej grup: o ile najwyższa średnia odstaje od ogólnej.
 */
export function permTest(groups, key = '', iters = 2000) {
  const cut = clip95(groups.flat());
  // wydatki mają długi ogon (parę drogich dni) – pierwiastek go spłaszcza i test częściej widzi prawdziwe różnice
  const all = cut.every((x) => x >= 0) ? cut.map(Math.sqrt) : cut, sizes = groups.map((g) => g.length), rnd = seeded(key + all.length), mean = avg(all);
  const stat = (v) => {
    let i = 0; const m = sizes.map((n) => { let s = 0; for (let k = 0; k < n; k++) s += v[i++]; return s / n; });
    return sizes.length === 2 ? Math.abs(m[0] - m[1]) : Math.max(...m) - mean;
  };
  const real = stat(all) - 1e-9, v = [...all];
  let hit = 0;
  for (let t = 0; t < iters; t++) {
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    if (stat(v) >= real) hit++;
  }
  return (hit + 1) / (iters + 1);
}
/** Poprawka Holma: im więcej rzeczy sprawdzamy naraz, tym mocniejszy musi być każdy dowód. */
export function holm(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), out = [];
  let run = 0;
  order.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, p * (ps.length - k))); out[i] = run; });
  return out;
}
