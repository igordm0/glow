// ===== Dane przykładowe dla trybu ?demo (nic nie trafia do prawdziwej bazy) =====
import { db } from './fs.js';
import { todayISO, addDays, pad } from './core.js';
import { weekOf } from './shift.js';
import { PLANS } from './training.js';

export function seedDemo() {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const U = 'users/demo/';
  const put = (col, id, data) => db.seed(U + col, id, data);
  const today = todayISO();

  // --- kategorie ---
  const cats = [
    ['groc', 'expense', '🛒', 'Zakupy spożywcze', '#34c759'], ['food', 'expense', '🍔', 'Jedzenie na mieście', '#ff9500'], ['trans', 'expense', '🚗', 'Transport i paliwo', '#007aff'],
    ['home', 'expense', '🏠', 'Dom i opłaty', '#30b0c7'], ['phone', 'expense', '📱', 'Telefon i raty', '#5856d6'], ['subs', 'expense', '🔄', 'Subskrypcje', '#af52de'],
    ['fun', 'expense', '🎮', 'Gry i rozrywka', '#ff2d55'], ['clothes', 'expense', '👕', 'Ubrania', '#ffcc00'], ['health', 'expense', '💊', 'Zdrowie', '#ff3b30'],
    ['friends', 'expense', '🍻', 'Znajomi', '#a2845e'], ['other', 'expense', '📦', 'Inne', '#8e8e93'],
    ['salary', 'income', '💼', 'Wypłata', '#34c759'], ['inc2', 'income', '💸', 'Inne wpływy', '#00c7be'], ['refund', 'income', '↩️', 'Zwroty i sprzedaż', '#5856d6'],
  ];
  cats.forEach(([id, type, emoji, name, color], i) => put('categories', id, { type, emoji, name, color, order: i, hidden: false }));
  // podkategorie i wyjazd (jak po migracji drzewa)
  const subs = [['groc', 'Supermarket', '🏬'], ['groc', 'Żabka i drobne', '🏪'], ['food', 'Dostawa', '🛵'], ['food', 'Fast food', '🍟'], ['food', 'Restauracje', '🍽️'], ['trans', 'Paliwo', '⛽'], ['trans', 'Taxi', '🚕'], ['fun', 'Gry', '🕹️'], ['fun', 'Skiny', '🔫']];
  subs.forEach(([p, name, emoji], i) => put('categories', `${p}_${i}`, { type: 'expense', name, emoji, color: '#8e8e93', parentId: p, order: i, hidden: false }));
  put('categories', 'subs', { type: 'expense', emoji: '🔄', name: 'Subskrypcje', color: '#af52de', order: 5, hidden: false, fixed: true });
  put('categories', 'trip', { type: 'expense', emoji: '✈️', name: 'Wyjazd', color: '#32ade6', order: 20, hidden: false });
  [['Nocleg', '🏨'], ['Jedzenie na wyjeździe', '🍽️'], ['Transport na wyjeździe', '🚆'], ['Atrakcje', '🎟️'], ['Inne na wyjeździe', '📦']].forEach(([name, emoji], i) => put('categories', 'trip_' + i, { type: 'expense', name, emoji, color: '#32ade6', parentId: 'trip', order: i, hidden: false }));
  put('trips', 'tr1', { name: 'Kraków', from: addDays(today, 5), to: addDays(today, 7) });
  put('glowup_context', 'c1', { date: addDays(today, -3), to: addDays(today, 10), text: 'Sesja zimowa – mniej czasu na gotowanie, więcej jedzenia na mieście', source: 'bot' });
  put('meta', 'settings', { seeded: true, catTree: 2, palette: 2, payRate: 3150, ownName: 'Igor Dmitrowicz', plan: { targets: { groc: 95000, food: 60000, fun: 50000, health: 25000, trans: 45000 }, cancel: [] } });

  // --- operacje: 7 miesięcy ---
  const shops = {
    groc: [['Biedronka', 2500, 9000], ['Lidl', 3000, 12000], ['Żabka', 800, 3500]],
    food: [['Glovo', 3500, 7000], ["McDonald's", 2500, 4500], ['Kebab u Ali', 2800, 3800]],
    trans: [['Orlen', 10000, 22000], ['Bolt', 1500, 4000]],
    fun: [['Steam', 2000, 12000], ['Cinema City', 3200, 6000]],
    clothes: [['Zalando', 9000, 25000]],
    friends: [['BLIK Kacper', 2000, 8000]],
    other: [['Allegro', 3000, 15000], ['Rossmann', 1500, 6000]],
  };
  let n = 0;
  const start = new Date(new Date().getFullYear(), new Date().getMonth() - 6, 1);
  for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate() + 1)) {
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const tx = (cat, merchant, amount, type = 'expense', extra = {}) => put('transactions', 't' + (n++), { type, amount, categoryId: cat, date, merchant, note: '', source: 'import', createdAt: { seconds: d.getTime() / 1000 + n }, ...extra });
    for (const [cat, list] of Object.entries(shops)) {
      const p = { groc: 0.55, food: 0.3, trans: 0.18, fun: 0.08, clothes: 0.02, friends: 0.06, other: 0.1 }[cat];
      if (rnd() < p) { const [m, a, b] = list[Math.floor(rnd() * list.length)]; tx(cat, m, Math.round((a + rnd() * (b - a)) / 10) * 10); }
    }
    const dom = d.getDate();
    if (dom === 10) tx('salary', 'DSC Communication Center', 380000 + Math.round(rnd() * 60000), 'income');
    if (dom === 5) tx('phone', 'Credit Agricole rata', 28800);
    if (dom === 12) tx('subs', 'Netflix', 5500);
    if (dom === 15) tx('subs', 'Spotify', 1500);
    if (dom === 18) tx('subs', 'Claude.ai', 8900);
    if (dom === 3) tx('health', 'Fabryka Ciała karnet', 13000);
    if (dom === 20) tx('health', 'Ostap ortodonta', 30000);
  }
  // dziś: kilka wydatków, w tym od bota z oceną
  const t = (id, cat, merchant, amount, extra = {}) => put('transactions', id, { type: 'expense', amount, categoryId: cat, date: today, merchant, note: '', createdAt: { seconds: Date.now() / 1000 - Math.random() * 9000 }, ...extra });
  t('today1', 'groc', 'Żabka', 1899, { source: 'bot', necessity: 3, necessityNote: 'woda i baton przed pracą' });
  t('today2', 'food_2', 'Glovo', 4650, { source: 'bot', necessity: 2, necessityNote: 'trzeci raz w tym tygodniu', needsReview: true, reviewWith: 'today3' });
  put('transactions', 'amz', { type: 'expense', amount: 18990, categoryId: 'fun', date: `${today.slice(0, 8)}05`, merchant: 'amazon.pl', source: 'import', importId: 'amz', account: 'PKO', createdAt: { seconds: 1 } });
  put('transactions', 'amzr', { type: 'income', amount: 11000, categoryId: 'refund', date: `${today.slice(0, 8)}08`, merchant: 'amazon.pl', source: 'import', importId: 'amzr', account: 'PKO', createdAt: { seconds: 1 } });
  put('transactions', 'big1', { type: 'expense', amount: 64900, categoryId: 'fun', date: `${today.slice(0, 8)}02`, merchant: 'CSFloat', note: '', source: 'import', importId: 'big1', account: 'Revolut', createdAt: { seconds: 1 } });
  put('transactions', 'scale1', { type: 'expense', amount: 14500, categoryId: 'health', date: `${today.slice(0, 8)}03`, merchant: 'Waga łazienkowa', note: '', source: 'bot', necessity: 4, createdAt: { seconds: 2 } });
  t('today3', 'food', 'GLOVO SP Z O O', 4650, { source: 'import', importId: 'today3', account: 'PKO •3485', needsReview: true, reviewWith: 'today2' });

  put('meta', 'wishlist', { items: [{ id: 'w1', name: 'Słuchawki Sony', price: 89900, cat: null, at: addDays(today, -8), until: addDays(today, -1), status: 'wait' }, { id: 'w2', name: 'Myszka', price: 24900, cat: null, at: addDays(today, -2), until: addDays(today, 5), status: 'wait' }, { id: 'w3', name: 'Skin AWP', price: 31000, cat: null, at: addDays(today, -20), until: null, status: 'skip', doneAt: addDays(today, -13) }] });

  // --- majątek netto: 60 dni wyceny ---
  for (let i = 60; i >= 0; i--) { const cash = 520000 - i * 1900 + Math.round(rnd() * 24000), xtb = 742000 + (60 - i) * 720 + Math.round(Math.sin(i / 6) * 15000), steam = 352000 + Math.round(Math.cos(i / 5) * 9000) + (60 - i) * 300; put('glowup_networth', addDays(today, -i), { date: addDays(today, -i), cash: cash - 120700, parts: { xtb, steam }, total: cash - 120700 + xtb + steam }); }

  // --- plan: koszty stałe i wpływy ---
  const rec = [
    ['wyplata', 'income', '💼', 'Wypłata DSC', 400000, 1, { note: 'ok. 127 h × 31,50 zł' }], ['renta', 'income', '🏛️', 'Renta rodzinna', 93000, 1, { startsOn: '2027-01', endsOn: '2028-09' }],
    ['rata', 'expense', '📱', 'Rata za telefon', 28800, 1, { endsOn: '2027-08', debt: true, match: 'credit agricole rata' }], ['mama', 'expense', '🏠', 'Rachunki dla mamy', 23000, 1, { startsOn: '2027-01' }],
    ['orto', 'expense', '🦷', 'Ortodonta', 30000, 1, { match: 'ostap' }], ['gym', 'expense', '🏋️', 'Siłownia', 13000, 1, { match: 'fabryka ciala' }],
    ['claude', 'expense', '🤖', 'Claude', 8900, 1, { match: 'claude' }], ['netflix', 'expense', '📺', 'Netflix', 5500, 1, { match: 'netflix' }], ['spotify', 'expense', '🎧', 'Spotify', 1500, 1, { match: 'spotify' }],
    ['aparat', 'expense', '🦷', 'Aparat dolny', 400000, 0, { startsOn: '2027-01', forYear: 2026 }],
  ];
  rec.forEach(([id, type, emoji, name, amount, every, extra], i) => put('recurring', id, { type, emoji, name, amount, every, order: i, startsOn: null, endsOn: null, ...extra }));
  const accs = [['acc_pko', 'PKO •3485', '🏦', 310646, 'PKO BP', true], ['acc_pko2', 'PKO •8064', '🏦', 30645, 'PKO BP', true], ['acc_rev', 'Revolut', '💳', 959, 'Revolut', true], ['acc_ca', 'Credit Agricole', '🏦', 86498, '', false]];
  accs.forEach(([id, name, emoji, value, bank, auto], i) => put('assets', id, { kind: 'account', name, emoji, value, bank, auto, asOf: addDays(today, -3), order: i, role: id === 'acc_pko' ? 'main' : id === 'acc_pko2' ? 'subs' : null }));
  put('assets', 'xtb', { kind: 'investment', name: 'XTB – ETF S&P 500', emoji: '📈', value: 782000, baseValue: 761000, baseDate: '2026-12-14', asOf: today, order: 5 });
  put('assets', 'steam', { kind: 'investment', name: 'Skiny Steam', emoji: '🎮', feed: 'steam', value: 388000, baseValue: 393100, baseDate: '2026-12-14', asOf: today, order: 6 });
  const skins = [['★ Karambit | Doppler (Factory New)', 1, 182000, 'eb4b4b'], ['★ Sport Gloves | Vice (Field-Tested)', 1, 86000, 'eb4b4b'], ['M4A1-S | Printstream (Battle-Scarred)', 1, 41000, 'eb4b4b'], ['AWP | Asiimov (Battle-Scarred)', 1, 32000, 'eb4b4b'], ['AK-47 | Redline (Field-Tested)', 1, 9000, 'd32ce6'], ['Skrzynia demo', 40, 1500, 'b0c3d9']];
  const wave = (k, i) => 1 + 0.05 * Math.sin((20 - k) / 3 + i) + (20 - k) * 0.002 * (i % 2 ? -1 : 1);
  const day = (k) => skins.map(([n, q, v], i) => ({ k: n, n: Math.min(q, 5), v: Math.round(v * Math.min(q, 5) * wave(k, i)), src: 'skinport' }));
  const xt = (k) => [['NVIDIA', 7, 56000], ['S&P 500 (VUAA)', 6.6213, 58000]].map(([n, q, v], i) => ({ k: n, n: q, v: Math.round(v * q * wave(k, i + 2)), src: 'kurs' }));
  const sum = (l) => l.reduce((s, x) => s + x.v, 0);
  for (let k = 20; k >= 0; k--) { const d = addDays(today, -k);
    db.seed('users/demo/assets/steam/history', d, { date: d, value: sum(day(k)), items: day(k) }); db.seed('users/demo/assets/xtb/history', d, { date: d, value: sum(xt(k)), items: xt(k) }); }
  db.seed('users/demo/assets', 'steam', { kind: 'investment', name: 'Skiny Steam', emoji: '🔫', feed: 'steam', value: sum(day(0)), asOf: today, order: 6, detail: day(0).map((x, i) => ({ k: x.k, n: x.n, v: x.v, col: skins[i][3] })) });
  db.seed('users/demo/assets', 'xtb', { kind: 'investment', name: 'XTB', emoji: '📈', feed: 'xtb', value: sum(xt(0)), asOf: today, order: 5 });
  put('goals', 'g1', { name: 'Poduszka bezpieczeństwa', emoji: '🛟', kind: 'cash', target: 1000000, deadline: '2027-06', order: 0 });
  put('goals', 'g2', { name: 'Samochód', emoji: '🚗', kind: 'manual', target: 2500000, saved: 150000, deadline: '2028-06', order: 1 });

  // --- forma ---
  const habits = [{ id: 'h1', name: 'Kreatyna', emoji: '💊' }, { id: 'h2', name: 'Skincare wieczorem', emoji: '🧴' }, { id: 'h3', name: '10 min rozciągania', emoji: '🧘' }, { id: 'h4', name: 'Bez słodyczy', emoji: '🍫' }];
  const mon = addDays(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7));
  put('glowup_meta', 'profile', {
    main_goal: 'Zbudować formę na lato 2027', target_weight_kg: 76, water_goal_ml: 3000, kcal_goal: 2400, protein_goal_g: 150, workouts_per_week: 4, training_plan: 'PN góra, WT dół, CZW góra, PT dół', habits,
    year_goals: [
      { id: 'y1', title: 'Zejść do 76 kg', kind: 'waga', target: 76, start: 81.2, unit: 'kg' }, { id: 'y2', title: 'Wycisnąć 80 kg', kind: 'ciężar', exercise: 'Wyciskanie sztangi', target: 80 },
      { id: 'y3', title: '150 treningów', kind: 'treningi', target: 150, unit: 'treningów' }, { id: 'y4', title: 'Przeczytać 12 książek', kind: 'liczba', target: 12, current: 3, unit: 'książek' },
    ],
    challenge: { title: '3 litry wody codziennie', description: 'Nawodnienie = energia i lepsza skóra.', metric: 'woda', dailyTarget: 3000, targetDays: 6, start: mon, end: addDays(mon, 6) },
    long: { id: 'l1', title: 'Glow 30', start: addDays(today, -11), days: 30, rules: [{ id: 'sleep', text: 'Sleep enough', auto: 'sleep' }, { id: 'gym', text: 'Workout or a long walk' }, { id: 'sweets', text: 'No sweets' }] },
    without: [{ id: 'o1', name: 'Bez: Fast food', since: addDays(today, -9), best: 21 }, { id: 'o2', name: 'Bez: Papierosy', since: addDays(today, -64), best: 12 }],
    week_plan: { start: mon, end: addDays(mon, 6), note: 'Tydzień sesji: najpierw projekt z PO, potem reszta.', priorities: [
      { text: 'Oddać projekt z Przetwarzania Obrazów', status: 'w trakcie' }, { text: '4 treningi mimo pracy', status: 'do zrobienia' },
      { text: 'Wgrać wyciągi i ustawić limity na styczeń', status: 'zrobione' }, { text: 'Kupić prezent dla mamy', status: 'do zrobienia' },
    ] },
  });
  // nastrój zależy trochę od snu i treningu, żeby ekran Mood miał co pokazać (osobny generator: reszta danych demo zostaje bez zmian)
  let sd2 = 77; const r2 = () => ((sd2 = (sd2 * 16807) % 2147483647) / 2147483647), JR = ['Spokojny dzień, dużo zrobione.', 'Po treningu od razu lepiej.', 'Długa zmiana, padam.', 'Kino z ekipą, super wieczór.', 'Nauka do sesji, ale idzie do przodu.'];
  const feel = (i, h, gym) => { const f = r2() < 0.3, st = r2() < 0.18, m = Math.max(1, Math.min(5, Math.round(3 + (h - 7) * 0.5 + (gym ? 0.4 : 0) + (f ? 0.9 : 0) - (st ? 1.1 : 0) + (r2() - 0.5) * 1.4))); return { mood: i === 0 ? null : m, energy: i === 0 ? null : Math.max(1, Math.min(5, Math.round(3 + (h - 7) * 0.9 + (r2() - 0.5)))), tags: i === 0 ? [] : [...(f ? ['Znajomi'] : []), ...(st ? ['Stres'] : []), ...(r2() < 0.25 ? ['Nauka'] : [])], ...(i && r2() < 0.35 ? { journal: JR[Math.floor(r2() * JR.length)] } : {}), long: i > 0 && i < 12 ? { gym: r2() < 0.8, sweets: r2() < 0.85, sleep: h >= 6.8 } : {} }; };
  let weight = 81.4, bench = 60;
  const plan = { 1: 'Góra – klata, plecy', 2: 'Dół – nogi', 4: 'Góra – barki, ręce', 5: 'Dół + brzuch' };
  for (let i = 160; i >= 0; i--) {
    const date = addDays(today, -i);
    if (i > 120 && rnd() < 0.5) continue;
    const dow = new Date(date + 'T12:00:00').getDay();
    const meals = [
      { id: 'a' + i, name: 'Owsianka z odżywką i bananem', type: 'śniadanie', kcal: 520, protein: 38 },
      { id: 'b' + i, name: 'Kurczak, ryż, brokuł', type: 'obiad', kcal: 700 + Math.round(rnd() * 150), protein: 52 },
      { id: 'c' + i, name: rnd() < 0.3 ? 'Kebab w bułce' : 'Twarożek z pieczywem', type: 'kolacja', kcal: 450 + Math.round(rnd() * 450), protein: 30 },
      { id: 'd' + i, name: 'Skyr + orzechy', type: 'przekąska', kcal: 280, protein: 22 },
    ].slice(0, i === 0 ? 2 : 4);
    const workouts = plan[dow] && rnd() < 0.85 && i !== 0 ? [{ id: 'w' + i, type: 'siłownia', title: plan[dow], durationMin: 60 + Math.round(rnd() * 25), exercises: dow === 1 ? [{ name: 'Wyciskanie sztangi', sets: 4, reps: 8, weightKg: Math.round((bench += 0.25 * rnd()) * 2) / 2 }, { name: 'Wiosłowanie', sets: 4, reps: 10, weightKg: 55 }] : dow === 2 ? [{ name: 'Przysiad', sets: 4, reps: 6, weightKg: 80 + Math.round((160 - i) / 10) }] : [] }] : [];
    weight -= 0.03 + (rnd() - 0.5) * 0.22;
    const sleepH = Math.round((6 + rnd() * 2.4) * 10) / 10;
    const end = 6 * 60 + 30 + Math.round(rnd() * 60);
    const st = end - Math.round(sleepH * 60) + 1440;
    const hm = (m) => `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;
    put('glowup_days', date, {
      date, meals, workouts, notes: rnd() < 0.15 ? [{ id: 'n' + i, text: 'Dobry dzień, dużo energii na treningu.' }] : [],
      waterMl: i === 0 ? 1250 : 1750 + Math.round((rnd() * 1500) / 250) * 250,
      kcal: meals.reduce((s, m) => s + m.kcal, 0), protein: meals.reduce((s, m) => s + m.protein, 0), workoutMin: workouts[0]?.durationMin || 0,
      ...(rnd() < 0.55 ? { weightKg: Math.round(weight * 10) / 10, bodyFat: Math.round((20 + (weight - 74) * 0.8 + rnd()) * 10) / 10 } : {}),
      sleepH, sleepStart: hm(st), sleepEnd: hm(end), sleepSource: 'iPhone', steps: 4000 + Math.round(rnd() * 8000), ...feel(i, sleepH, !!workouts.length),
      ...(i <= 18 ? { skin: { am: i === 0 ? [] : i > 12 ? ['woda', 'krem', 'spf'] : ['zel', 'krem', 'spf'], ...(i > 0 ? { pm: i < 6 && i % 2 ? ['zel', 'kwas', 'krem'] : ['zel', 'krem'] } : {}) } } : {}),
      habits: i === 0 ? { h1: true } : { h1: rnd() < 0.9, h2: rnd() < 0.75, h3: rnd() < 0.5, h4: rnd() < 0.7 },
      ...(dow === 0 ? { measurements: { waistCm: Math.round((89 - (160 - i) / 30 + rnd() * 0.6) * 10) / 10, ...(i % 14 < 7 ? { armCm: Math.round((34 + (160 - i) / 90) * 10) / 10 } : {}) } } : {}),
    });
  }

  // --- zadania ---
  const task = (id, title, due, extra = {}) => put('glowup_tasks', id, { title, due, status: 'open', priority: 'średni', area: 'inne', steps: [], postponed: 0, createdDate: addDays(today, -4), ...extra });
  task('k1', 'Oddać sprawozdanie z laborki PO', addDays(today, -1), { priority: 'wysoki', area: 'studia', postponed: 2, steps: [{ text: 'wyniki z MATLABa', done: true }, { text: 'wnioski', done: false }] });
  task('k2', 'Zadzwonić do ortodonty w sprawie aparatu', today, { time: '12:00', area: 'zdrowie' });
  task('k3', 'Kupić kreatynę', today, { area: 'zdrowie', priority: 'niski' });
  task('k4', 'Prezent dla mamy na święta', addDays(today, 3), { area: 'dom', priority: 'wysoki' });
  task('k5', 'Wgrać wyciąg z PKO', addDays(today, 16), { area: 'finanse', repeat: 'month', repeatDay: 9 });
  task('k6', 'Przeczytać rozdział o filtrach Gabora', null, { area: 'studia', priority: 'niski' });
  task('k7', 'Odnowić karnet na siłownię', addDays(today, -2), { status: 'done', doneDate: today });
  task('k8', 'Wysłać grafik na KW 52', addDays(today, -1), { status: 'done', doneDate: addDays(today, -1) });

  // --- grafik pracy (ten i sąsiednie tygodnie) ---
  const isoWeek = (iso) => { const x = weekOf(iso); return { y: x.year, w: x.week }; };
  const patterns = [[[10, 20], [15, 20], [12, 20], [8, 14], null, null, 'x'], [[8, 16], null, [12, 20], [12, 20], [10, 18], null, 'x'], [[14, 20], [14, 20], null, [8, 14], [8, 16], 'x', 'x']];
  [-2, -1, 0, 1].forEach((k, j) => {
    const m = addDays(mon, k * 7);
    const { y, w } = isoWeek(m);
    const p = patterns[(j + 2) % 3];
    const shifts = [], off = [];
    p.forEach((s, i) => {
      const date = addDays(m, i);
      if (Array.isArray(s)) shifts.push({ date, start: `${pad(s[0])}:00`, end: `${pad(s[1])}:00`, hours: s[1] - s[0] });
      else if (s === null) off.push(date);
    });
    put('glowup_work', `${y}-W${pad(w)}`, { year: y, week: w, monday: m, shifts, off, totalHours: shifts.reduce((s, x) => s + x.hours, 0), savedAt: m });
  });

  // --- studia: egzaminy, projekt, obrona ---
  const D = (n) => addDays(today, n);
  put('meta', 'study', { max: 4, skip: [], items: [
    { id: 'e1', name: 'Przetwarzanie obrazów', kind: 'project', date: D(16), time: '12:00', hours: 14, log: { [D(-3)]: 2, [D(-1)]: 1.5 } },
    { id: 'e2', name: 'Sieci komputerowe', kind: 'exam', date: D(33), time: '10:00', hours: 20, log: { [D(-2)]: 1 } },
    { id: 'e3', name: 'Inżynieria oprogramowania', kind: 'exam', date: D(37), time: '09:00', hours: 16, log: {} },
    { id: 'e4', name: 'Obrona', kind: 'defence', date: D(62), time: '11:00', hours: 12, log: {} },
    { id: 'e0', name: 'Bazy danych', kind: 'exam', date: D(-20), time: null, hours: 12, log: { [D(-24)]: 6, [D(-22)]: 6 }, done: true, grade: '4,5' },
  ] });
  // --- plan treningu, ważne daty, reguły sklepów ---
  put('meta', 'gym', { bar: 20, routines: PLANS.ul.routines.map((r, i) => ({ id: `r${i + 1}`, name: r.name, ex: r.ex })) });
  // --- pielęgnacja: przykładowy, ogólny plan ---
  put('meta', 'skin', {
    title: 'Plan pielęgnacji', start: D(-19), extra: {}, twice: false, mode: null, modeFrom: null, packs: {}, shots: [], photos: [1, 29, 57, 85],
    products: [
      { id: 'woda', name: 'Woda', short: 'Woda', step: true, dose: 'Letnia, bez kosmetyków' }, { id: 'zel', name: 'Żel do mycia twarzy', short: 'Żel', main: true, why: 'Myje i usuwa sebum.', dose: '1–2 pompki na mokrą twarz' },
      { id: 'kwas', name: 'Krem z kwasem', short: 'Krem z kwasem', slow: true, uses: 20, why: 'Działa na niedoskonałości.', dose: 'Cienka warstwa' }, { id: 'krem', name: 'Krem nawilżający', short: 'Krem', calm: true, optAm: true, why: 'Nawilża.', dose: 'Porcja wielkości ziarnka grochu' },
      { id: 'spf', name: 'Krem z filtrem SPF 50', short: 'SPF', optAm: true, uses: 40, why: 'Chroni przed słońcem.', dose: 'Dwa paski na długość palców', optNote: 'Gdy cały dzień jesteś w domu z dala od okna.' },
    ],
    stages: [{ week: 1, am: ['woda', 'krem', 'spf'], pm: ['zel', 'krem'] }, { week: 2, am: ['zel', 'krem', 'spf'], pm: ['zel', 'krem'] }, { week: 3, am: ['zel', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'], every: { kwas: 2 } }, { week: 5, am: ['zel', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'] }, { week: 7, ask: true, am: ['zel', 'kwas', 'krem', 'spf'], pm: ['zel', 'kwas', 'krem'] }],
    how: [{ t: 'Mycie', s: 'Masuj 30–60 sekund i spłucz letnią wodą.' }, { t: 'SPF, tylko rano', s: 'Nałóż na końcu.' }], trouble: [{ mode: 'dry', t: 'Suchość i łuszczenie', s: 'Myj żelem tylko wieczorem, krem z kwasem rzadziej.' }, { mode: 'burn', t: 'Mocne pieczenie', s: 'Zmyj wodą i odstaw wszystko poza kremem nawilżającym.' }],
    rules: ['Nie szoruj twarzy.', 'Poszewkę zmieniaj co kilka dni.'], doctor: [{ t: 'Od razu dzwoń pod 112', s: 'Gdy puchnie Ci twarz, usta lub język albo masz trudności z oddychaniem.' }, { t: 'Umów dermatologa', s: 'Gdy po 2–3 miesiącach nie ma poprawy.' }], fine: ['Przykładowe dane. Poradnik nie zastępuje porady lekarza.'],
  });
  const y0 = +today.slice(0, 4);
  put('meta', 'dates', { items: [
    { id: 'd1', name: 'Mama', kind: 'birthday', date: `1975-${D(6).slice(5)}`, yearly: true, note: 'Perfumy albo kolacja' }, { id: 'd2', name: 'Buty z Zalando', kind: 'return', date: D(9) }, { id: 'd3', name: 'Dowód osobisty', kind: 'document', date: D(400) },
    { id: 'd4', name: 'Laptop', kind: 'warranty', date: `${y0 + 1}-09-14` }, { id: 'd5', name: 'Kacper', kind: 'birthday', date: `2003-${D(47).slice(5)}`, yearly: true },
  ] });
  [['zabka', 'Żabka', 'groc_1'], ['biedronka', 'Biedronka', 'groc_0'], ['lidl', 'Lidl', 'groc_0'], ['glovo', 'Glovo', 'food_2'], ['orlen', 'Orlen', 'trans_5'], ['steam', 'Steam', 'fun_7']].forEach(([id, merchant, categoryId]) => put('rules', id, { merchant, categoryId }));
  // --- powiadomienia ---
  const at = (n, h, m) => { const d = new Date(`${D(n)}T${pad(h)}:${pad(m)}:00`); return d.toISOString(); };
  put('meta', 'push', { key: 'demo', demo: false, kinds: {} });
  put('meta', 'inbox', { items: [
    { id: 'i1', at: at(0, 9, 0), kind: 'work', title: 'Praca', text: '💼 Za 60 min zmiana w DSC: **10:00–20:00** (10 h).' },
    { id: 'i2', at: at(0, 8, 0), kind: 'day', title: 'Poranek', text: '**Poranek**\n😴 Sen: 7 h 10 min, 23:40–6:50\n💳 Wczoraj: 54,20 zł, 3 płatności\n📚 Nauka: 2 h, Przetwarzanie obrazów\n✅ Zadania: 2' },
    { id: 'i3', at: at(-1, 21, 0), kind: 'day', title: 'Dzień w liczbach', text: '**Dzień w liczbach**\n💳 Wydane: **54,20 zł**\n🎯 Zostało w limitach: 412 zł' },
    { id: 'i4', at: at(-1, 16, 22), kind: 'limits', title: 'Limity', text: '🟠 **Blisko limitu:** Jedzenie – 412 z 500 zł, zostało 88 zł.' },
  ] });
}
