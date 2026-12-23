// Małe reguły wyświetlania, bez przeglądarki: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const grab = (file, name) => { const s = readFileSync(new URL(file, import.meta.url), 'utf8'), a = s.indexOf(`export function ${name}(`); let d = 0, i = s.indexOf(') {', a) + 2; for (const st = i; i < s.length; i++) { if (s[i] === '{') d++; if (s[i] === '}' && --d === 0) return new Function(`${s.slice(a, i + 1).replace('export ', '')}; return ${name};`)(st); } };
test('termin płatności z nazwy trafia do podpisu', () => {
  const f = grab('./core.js', 'tidyRec');
  assert.deepEqual(f({ name: 'Rata za telefon (Bank) – płatna 27. dnia miesiąca' }), { name: 'Rata za telefon (Bank)', day: 27 });
  assert.deepEqual(f({ name: 'Czynsz - płatny do 10', day: 5 }), { name: 'Czynsz', day: 5 });
  for (const name of ['Netflix', 'Plan 50+ – płatna 45. dnia', 'Apple (iCloud)']) assert.deepEqual(f({ name }), { name });
});
