// Testy kategorii „Wyjazd” (node --test). Dane wymyślone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guessPath, pickTrip } from './cattree.js';

test('bilety dalekobieżne i noclegi to zawsze Wyjazd, dojazdy na co dzień to Transport', () => {
  for (const s of ['INTERCITY.PL WARSZAWA', 'PKP INTERCITY SPOL', 'WWW BILET INTERCITY', 'Polregio', 'KOLEO.PL', 'FlixBus', 'Ryanair', 'BlaBlaCar']) assert.equal(guessPath(s), 'Wyjazd/Transport na wyjeździe', s);
  for (const s of ['Booking.com', 'AIRBNB', 'Hostel Centrum']) assert.equal(guessPath(s), 'Wyjazd/Nocleg', s);
  for (const s of ['Jakdojade', 'BOLT.EU', 'Uber', 'MPK Lublin', 'ZTM']) assert.equal(guessPath(s), 'Transport/Komunikacja i taxi', s);
  assert.equal(guessPath('LOTOS Stacja 12'), 'Transport/Paliwo'); assert.equal(guessPath('Uber One'), 'Subskrypcje/Dostawy i premium');
});
test('płatność trafia do właściwego wyjazdu', () => {
  const a = { id: 'a', from: '2027-01-10', to: '2027-01-12' }, b = { id: 'b', from: '2027-02-20', to: '2027-02-22' }, T = [a, b], id = (d, s) => pickTrip(d, s, T)?.id || null;
  assert.equal(id('2027-01-11', 'Jedzenie na wyjeździe'), 'a'); // w trakcie
  assert.equal(id('2026-12-28', 'Transport na wyjeździe'), 'a'); assert.equal(id('2026-10-01', 'Transport na wyjeździe'), null); // bilet wcześniej, ale nie pół roku
  assert.equal(id('2027-01-08', 'Jedzenie na wyjeździe'), 'a'); assert.equal(id('2027-01-03', 'Jedzenie na wyjeździe'), null); // jedzenie najwyżej 3 dni przed
  assert.equal(id('2027-01-14', 'Inne na wyjeździe'), 'a'); assert.equal(id('2027-01-20', 'Inne na wyjeździe'), null); // zaksięgowane po powrocie
  assert.equal(id('2027-01-14', 'Nocleg'), 'b'); // nocleg kupiony po powrocie to już następny wyjazd
  assert.equal(pickTrip('2027-03-05', 'Jedzenie na wyjeździe', [{ from: '2027-03-01' }]).from, '2027-03-01'); // wyjazd bez daty powrotu
});
