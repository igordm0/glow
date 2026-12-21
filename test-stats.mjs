// Testy statystyki z „Co działa”. Uruchom: node --test (robi to też agent !dev przed oddaniem zmiany).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { permTest, holm, clip95 } = await import(process.env.STATS || './stats.js');
let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const day = () => (rnd() < 0.25 ? 0 : Math.exp(1.2 * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())) * 9000);

test('na losowych wydatkach prawie nigdy nie ma wniosku', () => {
  let any = 0; const R = 150;
  for (let r = 0; r < R; r++) {
    const d = Array.from({ length: 60 }, day);
    const ps = [0.25, 0.35, 0.45, 0.3, 0.5].map((q, k) => { const g = d.map(() => rnd() < q); return permTest([d.filter((_, i) => g[i]), d.filter((_, i) => !g[i])], `${r}-${k}`, 400); });
    if (holm(ps).some((p) => p < 0.05)) any++;
  }
  assert.ok(any / R < 0.1, `fałszywe wnioski w ${any} z ${R} prób`);
});
test('prawdziwą, dużą różnicę wykrywa', () => {
  let hit = 0;
  for (let r = 0; r < 60; r++) { const a = Array.from({ length: 30 }, () => day() + 12000), b = Array.from({ length: 30 }, day); if (permTest([a, b], 'x' + r, 400) < 0.01) hit++; }
  assert.ok(hit > 45, `wykryte ${hit}/60`);
});
test('ten sam wynik przy każdym otwarciu', () => { const a = [1, 5, 3, 8, 2, 9, 4, 4], b = [2, 6, 7, 1, 9, 3, 5, 5]; assert.equal(permTest([a, b], 'k'), permTest([a, b], 'k')); });
test('poprawka Holma i przycinanie', () => { assert.deepEqual(holm([0.01, 0.04, 0.03]).map((x) => +x.toFixed(2)), [0.03, 0.06, 0.06]); assert.equal(Math.max(...clip95([...Array(39).fill(1), 1000, 1])), 1); });
