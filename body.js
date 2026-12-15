// ===== Glow – Forma (glow up: jedzenie, woda, trening, sen, nawyki, progres) =====
import {
  S, $, esc, todayISO, addDays, fmt, fmt1, shortDate, norm, pageHead, registerView, render, renderNow, userDoc, toast, handleDbError,
  startDate, isLive, dayNumber, counts, bodyGoals, score, emptyDay, haptic, ICON, plural, WD_LONG,
} from './core.js';
import { setDoc, increment } from './fs.js';
import { segmented } from './money.js';

export const dayOf = (d) => S.days[d] || { ...emptyDay(d) };
const dayTitle = (d) => (d === todayISO() ? 'Dziś' : d === addDays(todayISO(), -1) ? 'Wczoraj' : new Date(d + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'long' }));

export function phaseBadge() {
  if (isLive()) return `<span class="pill pill-live">Dzień ${dayNumber()}</span>`;
  const left = 1 - dayNumber();
  return `<span class="pill">Beta · start za ${left} ${plural(left, 'dzień', 'dni', 'dni')}</span>`;
}

export function streak() {
  let n = 0, d = todayISO();
  if (score(S.days[d]).total < 60) d = addDays(d, -1);
  while (counts(d) && score(S.days[d]).total >= 60) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- Zapis ----------
export async function addWater(ml, date = todayISO()) {
  haptic();
  try {
    await setDoc(userDoc('glowup_days', date), { date, waterMl: increment(ml), updatedAt: new Date().toISOString() }, { merge: true });
    toast(`+${ml} ml wody 💧`);
  } catch (e) { handleDbError(e); }
}
/** Zmiana dnia na stronie – ten sam kształt danych co w bocie (z przeliczeniem sum). */
export async function mutateDay(date, fn) {
  const d = { ...emptyDay(date), ...JSON.parse(JSON.stringify(S.days[date] || {})) };
  fn(d);
  const sum = (k) => Math.round((d.meals || []).reduce((s, m) => s + (+m[k] || 0), 0));
  d.kcal = sum('kcal'); d.protein = sum('protein'); d.carbs = sum('carbs'); d.fat = sum('fat');
  d.workoutMin = Math.round((d.workouts || []).reduce((s, w) => s + (+w.durationMin || 0), 0));
  d.updatedAt = new Date().toISOString();
  S.days[date] = d; render();
  await setDoc(userDoc('glowup_days', date), d);
}
export const newId = () => Math.random().toString(36).slice(2, 10);
export async function toggleHabit(date, id) {
  haptic();
  const val = !S.days[date]?.habits?.[id];
  S.days[date] = { ...dayOf(date), habits: { ...(S.days[date]?.habits || {}), [id]: val } };
  render();
  try { await setDoc(userDoc('glowup_days', date), { date, habits: { [id]: val }, updatedAt: new Date().toISOString() }, { merge: true }); } catch (e) { handleDbError(e); }
}

// ---------- Pierścień ----------
export function ring(pct, { size = 132, stroke = 14, color = 'var(--pink)', track = 'var(--ring-track)', label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-fg"/>
  </svg>${label ? `<div class="ring-label"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>` : ''}</div>`;
}
/** Trzy pierścienie jeden w drugim (jak Aktywność w iPhonie). */
export function rings3(list, size = 150) {
  const stroke = Math.round(size * 0.115), gap = 3;
  let r = (size - stroke) / 2;
  const circles = list.map(([pct, color, track]) => {
    const c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0));
    const out = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-fg"/>
      ${pct > 1 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * Math.min(1, pct - 1)} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-over"/>` : ''}`;
    r -= stroke + gap;
    return out;
  }).join('');
  return `<svg class="rings3" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${circles}</svg>`;
}

// ---------- Widok ----------
registerView('body', {
  title: () => 'Forma',
  render() {
    if (!S.bodyDate) S.bodyDate = todayISO();
    const date = S.bodyDate, d = dayOf(date), g = bodyGoals();
    const sc = score(S.days[date]);
    const weekStart = addDays(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7));
    let weekTrain = 0;
    for (let i = 0; i < 7; i++) { const x = S.days[addDays(weekStart, i)]; weekTrain += x?.workouts?.length || x?.gymVisits?.length ? 1 : 0; }
    const tag = date >= startDate() ? `Dzień ${dayNumber(date)}` : 'beta';
    const verdict = sc.total >= 85 ? 'Dzień jak z bajki' : sc.total >= 60 ? 'Dobry dzień' : sc.total > 0 ? 'Jeszcze da się dobić' : 'Brak danych';
    const moods = ['', '😣', '😕', '😐', '🙂', '😄'];
    const metric = (cls, ic, name, val, goal, pct, extra = '') => `<div class="metric ${cls}">
        <div class="metric-top"><span class="metric-ic">${ic}</span><span class="metric-name">${name}</span>${extra}</div>
        <div class="metric-val">${val}<small>${goal}</small></div>
        <div class="bar"><i style="width:${Math.min(100, Math.max(0, pct * 100))}%"></i></div></div>`;
    const habits = S.profile.habits || [];
    const doneH = habits.filter((h) => d.habits?.[h.id]).length;

    return `<div class="page page-body">
      ${pageHead('Forma', { sub: phaseBadge() })}
      <div class="day-nav">
        <button class="ms-btn" data-bday="-1" aria-label="Poprzedni dzień">${ICON.chevL}</button>
        <div class="day-nav-mid"><b>${dayTitle(date)}</b><small>${new Date(date + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })} · ${tag}</small></div>
        <button class="ms-btn" data-bday="1" ${date >= todayISO() ? 'disabled' : ''} aria-label="Następny dzień">${ICON.chevR}</button>
      </div>

      <div class="grid-2">
      <section class="card score-card">
        ${ring(sc.total / 100, { size: 148, stroke: 16, color: 'url(#gScore)', label: sc.total, sub: '/ 100' })}
        <svg width="0" height="0" style="position:absolute"><defs><linearGradient id="gScore" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff375f"/><stop offset="1" stop-color="#ff9f0a"/></linearGradient></defs></svg>
        <div class="score-side">
          <p class="score-verdict">${verdict}</p>
          <p class="quiet small">${hint(d, g, date)}</p>
          <div class="score-parts">${sc.parts.map(([e, n, v, max]) => `<div class="sp"><span>${e} ${n}</span><span class="bar thin"><i style="width:${(v / max) * 100}%"></i></span><b>${Math.round(v)}<small>/${max}</small></b></div>`).join('')}</div>
          <p class="streak">🔥 Seria <b>${streak()}</b> ${plural(streak(), 'dzień', 'dni', 'dni')} z wynikiem 60+</p>
        </div>
      </section>

      <section class="metrics">
        ${metric('m-water', '💧', 'Woda', `${fmt1((d.waterMl || 0) / 1000)} l`, ` / ${fmt1(g.water / 1000)} l`, (d.waterMl || 0) / g.water, `<button class="mini-add" data-water="250" aria-label="Dodaj 250 ml">+250</button>`)}
        ${metric('m-kcal', '🍽️', 'Kalorie', fmt(d.kcal), g.kcal ? ` / ${fmt(g.kcal)}` : ' kcal', g.kcal ? (d.kcal || 0) / g.kcal : d.kcal ? 1 : 0)}
        ${metric('m-protein', '🥩', 'Białko', `${fmt(d.protein)} g`, g.protein ? ` / ${g.protein} g` : '', g.protein ? (d.protein || 0) / g.protein : 0)}
        ${metric('m-train', '🏋️', 'Treningi', `${weekTrain}`, ` / ${g.perWeek} w tyg.`, weekTrain / g.perWeek)}
        ${metric('m-sleep', '😴', 'Sen', d.sleepH != null ? `${fmt1(d.sleepH)} h` : '—', d.sleepStart ? ` ${d.sleepStart}–${d.sleepEnd}` : '', (d.sleepH || 0) / g.sleep)}
        ${metric('m-steps', '👟', 'Kroki', d.steps != null ? fmt(d.steps) : '—', ` / ${fmt(g.steps)}`, (d.steps || 0) / g.steps)}
      </section>
      </div>

      ${habits.length ? `<section class="card">
        <div class="card-head"><h2>Nawyki</h2><span class="quiet">${doneH} / ${habits.length}</span></div>
        <div class="habits">${habits.map((h) => { const on = !!d.habits?.[h.id]; const st = habitStreak(h.id, date); return `<button class="habit ${on ? 'on' : ''}" data-habit="${esc(h.id)}"><span class="habit-check">${on ? ICON.check : ''}</span><span class="habit-name">${esc(h.emoji || '')} ${esc(h.name)}</span>${st ? `<span class="habit-st">🔥 ${st}</span>` : ''}</button>`; }).join('')}</div>
      </section>` : `<section class="card"><div class="card-head"><h2>Nawyki</h2></div><p class="quiet">Napisz botowi, jakie nawyki chcesz robić codziennie (np. kreatyna, skincare, czytanie), a pojawią się tu do odhaczania.</p></section>`}

      ${challengeHTML()}

      <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2>Jedzenie</h2><button class="text-btn" data-quick="meal">Dodaj</button></div>
        ${(d.meals || []).length ? `<div class="list">${d.meals.map((m) => `<div class="row"><div class="row-main"><b>${esc(m.name)}</b><small>${esc(m.type || '')}${m.carbs != null ? ` · W ${fmt(m.carbs)} g · T ${fmt(m.fat)} g` : ''}</small></div><div class="row-end"><b>${fmt(m.kcal)}</b><small>${fmt(m.protein)} g białka</small></div></div>`).join('')}</div>` : '<p class="quiet">Brak posiłków. Napisz botowi, co zjadłeś, albo dodaj przyciskiem +.</p>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>Trening</h2><button class="text-btn" data-quick="workout">Dodaj</button></div>
        ${(d.workouts || []).length ? `<div class="list">${d.workouts.map((w) => `<div class="row"><div class="row-main"><b>${esc(w.title)}</b><small>${esc(w.type || '')}${w.intensity ? ' · ' + esc(w.intensity) : ''}${w.distanceKm ? ` · ${fmt1(w.distanceKm)} km` : ''}</small>
          ${w.exercises?.length ? `<ul class="ex">${w.exercises.map((e) => `<li>${esc(e.name)}${e.sets ? ` <span>${e.sets}×${e.reps ?? '?'}</span>` : ''}${e.weightKg ? ` <b>${fmt1(e.weightKg)} kg</b>` : ''}</li>`).join('')}</ul>` : ''}</div>
          <div class="row-end">${w.durationMin ? `<b>${w.durationMin}</b><small>min</small>` : ''}</div></div>`).join('')}</div>`
          : (d.gymVisits || []).length ? `<p class="quiet">Byłeś na siłowni ${d.gymVisits.map((v) => `${v.start}–${v.end}`).join(', ')}. Napisz botowi, co robiłeś.</p>` : '<p class="quiet">Brak treningu tego dnia.</p>'}
      </section>
      </div>

      <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2>Ciało i samopoczucie</h2><button class="text-btn" data-quick="weight">Waga</button></div>
        <div class="kv">${[
          ['Waga', d.weightKg != null ? `${fmt1(d.weightKg)} kg` : '—'],
          ['Nastrój', d.mood != null ? `${moods[d.mood] || ''} ${d.mood}/5` : '—'],
          ['Energia', d.energy != null ? `${d.energy}/5` : '—'],
          ['Talia', d.measurements?.waistCm ? `${fmt1(d.measurements.waistCm)} cm` : '—'],
        ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Notatki dnia</h2><button class="text-btn" data-quick="note">Dodaj</button></div>
        ${(d.notes || []).length ? `<div class="notes">${d.notes.map((n) => `<p>${esc(n.text)}</p>`).join('')}</div>` : '<p class="quiet">Brak notatek.</p>'}
      </section>
      </div>

      <h2 class="section-title">Progres</h2>
      ${segmented([[7, '7 dni'], [30, '30 dni'], [90, '90 dni']], S.range, 'data-range')}
      <div class="grid-2 charts">
        ${chartCard('c-weight', '⚖️ Waga', weightDelta())}
        ${chartCard('c-water', '💧 Woda', `śr. ${fmt1(avg(series((x) => x?.waterMl, S.range).values) / 1000)} l`)}
        ${chartCard('c-kcal', '🍽️ Kalorie', `śr. ${fmt(avg(series((x) => x?.kcal, S.range).values))}`)}
        ${chartCard('c-protein', '🥩 Białko', `śr. ${fmt(avg(series((x) => x?.protein, S.range).values))} g`)}
        ${chartCard('c-sleep', '😴 Sen', `śr. ${fmt1(avg(series((x) => x?.sleepH, S.range).values))} h`)}
        ${chartCard('c-steps', '👟 Kroki', `śr. ${fmt(avg(series((x) => x?.steps, S.range).values))}`)}
        ${chartCard('c-lift', '🏋️ Siła', liftSelect())}
        ${chartCard('c-waist', '📏 Talia', '')}
      </div>

      ${heatmapHTML()}

      <div class="grid-2">
        ${yearGoalsHTML()}
        ${prsHTML()}
      </div>
      ${badgesHTML()}
      ${profileGoalsHTML()}
    </div>`;
  },
  bind(v) {
    v.querySelectorAll('[data-bday]').forEach((b) => b.addEventListener('click', () => {
      const n = addDays(S.bodyDate, +b.dataset.bday);
      if (n <= todayISO()) { S.bodyDate = n; renderNow(); }
    }));
    v.querySelectorAll('[data-water]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); addWater(+b.dataset.water, S.bodyDate); }));
    v.querySelectorAll('[data-habit]').forEach((b) => b.addEventListener('click', () => toggleHabit(S.bodyDate, b.dataset.habit)));
    v.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => { S.range = +b.dataset.range; const y = scrollY; renderNow(); scrollTo({ top: y }); }));
    v.querySelector('#lift-select')?.addEventListener('change', (e) => { liftChoice = e.target.value; drawCharts(); });
    v.querySelectorAll('[data-heat]').forEach((b) => b.addEventListener('click', () => { S.bodyDate = b.dataset.heat; renderNow(); scrollTo({ top: 0, behavior: 'smooth' }); }));
    drawCharts();
  },
});

function hint(d, g, date) {
  if (date !== todayISO()) return 'Podgląd dnia z historii.';
  const tips = [];
  const left = g.water - (d.waterMl || 0);
  if (left > 0) tips.push(`${fmt1(left / 1000)} l wody`);
  if (g.protein && (d.protein || 0) < g.protein) tips.push(`${g.protein - (d.protein || 0)} g białka`);
  if (!d.workouts?.length && new Date().getHours() < 21) tips.push('trening');
  return tips.length ? 'Do celu brakuje: ' + tips.join(', ') + '.' : 'Wszystkie cele dnia odhaczone. Szacun!';
}

// ---------- Nawyki i wyzwanie ----------
const habitDone = (date, id) => !!S.days[date]?.habits?.[id];
export function habitStreak(id, from) {
  let d = from, n = 0;
  if (!habitDone(d, id) && d === todayISO()) d = addDays(d, -1);
  while (habitDone(d, id) && counts(d)) { n++; d = addDays(d, -1); }
  return n;
}
function challengeDayOk(c, date) {
  const d = S.days[date];
  if (!d) return false;
  const t = c.dailyTarget;
  switch (c.metric) {
    case 'woda': return (d.waterMl || 0) >= (t || bodyGoals().water);
    case 'białko': return (d.protein || 0) >= (t || bodyGoals().protein || 120);
    case 'kroki': return (d.steps || 0) >= (t || 8000);
    case 'sen': return (d.sleepH || 0) >= (t || 7);
    case 'treningi': return (d.workouts || []).length > 0;
    case 'nawyk': { const h = (S.profile.habits || []).find((x) => norm(x.name).includes(norm(c.habit)) || norm(c.habit).includes(norm(x.name))); return h ? !!d.habits?.[h.id] : false; }
    default: return false;
  }
}
export function challengeHTML() {
  const c = S.profile.challenge;
  if (!c) return '';
  const today = todayISO();
  const days = Array.from({ length: 7 }, (_, i) => addDays(c.start, i));
  const auto = c.metric && c.metric !== 'inne';
  const ok = days.filter((d) => d <= today && challengeDayOk(c, d)).length;
  const target = c.targetDays || 7;
  const left = Math.max(0, Math.round((new Date(c.end + 'T12:00:00') - new Date(today + 'T12:00:00')) / 864e5));
  return `<section class="card challenge">
    <div class="card-head"><h2>🎯 Wyzwanie tygodnia</h2><span class="quiet">${today > c.end ? 'zakończone' : left === 0 ? 'ostatni dzień' : `${left} ${plural(left, 'dzień', 'dni', 'dni')} do końca`}</span></div>
    <p class="challenge-title">${esc(c.title)}</p>
    ${c.description ? `<p class="quiet small">${esc(c.description)}</p>` : ''}
    ${auto ? `<div class="dots">${days.map((d) => `<i class="${d > today ? '' : challengeDayOk(c, d) ? 'ok' : d < today ? 'fail' : ''}${d === today ? ' today' : ''}"><span>${['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'][(new Date(d + 'T12:00:00').getDay() + 6) % 7]}</span></i>`).join('')}</div>
    <p class="challenge-count"><b>${ok}</b> / ${target} ${c.metric === 'treningi' ? 'treningów' : 'dni'}${ok >= target ? ' · zaliczone 🎉' : ''}</p>` : ''}
  </section>`;
}

// ---------- Wykresy ----------
function series(key, days) {
  const labels = [], values = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(todayISO(), -i);
    if (!counts(d)) continue;
    labels.push(d); values.push(key(S.days[d]) ?? null);
  }
  return { labels, values };
}
const avg = (arr) => { const a = arr.filter((v) => v != null && v > 0); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; };
function weightDelta() {
  const wv = series((d) => d?.weightKg, S.range).values.filter((v) => v != null);
  return wv.length > 1 ? `${wv.at(-1) - wv[0] > 0 ? '+' : ''}${fmt1(wv.at(-1) - wv[0])} kg` : '';
}
const chartCard = (id, title, meta) => `<section class="card chart-card"><div class="card-head"><h3>${title}</h3><span class="quiet small">${meta}</span></div><div class="chart-box"><canvas id="${id}"></canvas><p class="chart-empty hidden" id="${id}-empty">Brak danych w tym okresie</p></div></section>`;

const countedDays = () => Object.values(S.days).filter((d) => d?.date && counts(d.date) && d.date <= todayISO()).sort((a, b) => (a.date < b.date ? -1 : 1));
let liftChoice = null;
function exerciseList() {
  const cnt = {};
  countedDays().forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => {
    if (!e.weightKg) return;
    const k = norm(e.name);
    cnt[k] = cnt[k] || { name: e.name, n: 0 }; cnt[k].n++;
  })));
  return Object.entries(cnt).sort((a, b) => b[1].n - a[1].n);
}
function liftSelect() {
  const list = exerciseList();
  if (!liftChoice || !list.some(([k]) => k === liftChoice)) liftChoice = list[0]?.[0] || null;
  return list.length ? `<select id="lift-select" class="mini-select">${list.map(([k, v]) => `<option value="${esc(k)}"${k === liftChoice ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select>` : '';
}
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const goalLine = {
  id: 'goalLine',
  afterDatasetsDraw(chart, _a, opts) {
    if (opts?.value == null) return;
    const { ctx, chartArea: a, scales: { y } } = chart;
    const py = y.getPixelForValue(opts.value);
    if (py < a.top || py > a.bottom) return;
    ctx.save(); ctx.strokeStyle = cssVar('--label3'); ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = cssVar('--label2'); ctx.font = '600 11px -apple-system, Inter, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('cel', a.right, py - 4); ctx.restore();
  },
};
function drawChart(id, type, s, color, unit, goal) {
  const el = document.getElementById(id);
  if (!el || !window.Chart) return;
  const has = s.values.some((v) => v != null);
  document.getElementById(id + '-empty')?.classList.toggle('hidden', has);
  if (S.charts[id]) { S.charts[id].destroy(); delete S.charts[id]; }
  if (!has) return;
  const label2 = cssVar('--label2'), sep = cssVar('--sep');
  const ds = type === 'bar'
    ? { data: s.values, backgroundColor: color, borderRadius: 4, borderSkipped: false, maxBarThickness: 14, categoryPercentage: .7 }
    : { data: s.values, borderColor: color, borderWidth: 2.5, pointRadius: (c) => (c.raw != null && s.values.length < 40 ? 2.5 : 0), pointBackgroundColor: color, pointHoverRadius: 5, spanGaps: true, tension: .35, fill: { target: 'origin', above: color + '22' } };
  S.charts[id] = new Chart(el, {
    type, data: { labels: s.labels, datasets: [ds] }, plugins: [goalLine],
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false }, goalLine: { value: goal },
        tooltip: { backgroundColor: cssVar('--card'), titleColor: label2, bodyColor: cssVar('--label'), borderColor: sep, borderWidth: 1, padding: 10, displayColors: false, cornerRadius: 10,
          callbacks: { title: (it) => shortDate(it[0].label), label: (it) => (it.raw == null ? 'brak' : `${fmt(it.raw, unit === 'kg' || unit === 'h' || unit === 'cm' ? 1 : 0)} ${unit}`) } },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: label2, font: { size: 10 }, maxTicksLimit: 5, maxRotation: 0, callback(v) { return shortDate(this.getLabelForValue(v)); } } },
        y: { grid: { color: sep }, border: { display: false }, ticks: { color: label2, font: { size: 10 }, maxTicksLimit: 4 }, grace: type === 'line' ? '8%' : 0 },
      },
    },
  });
}
function drawCharts() {
  if (!window.Chart) { setTimeout(drawCharts, 300); return; }
  Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const g = bodyGoals(), n = S.range;
  drawChart('c-weight', 'line', series((d) => d?.weightKg, n), cssVar('--green'), 'kg', S.profile.target_weight_kg);
  drawChart('c-water', 'bar', series((d) => d?.waterMl, n), cssVar('--cyan'), 'ml', g.water);
  drawChart('c-kcal', 'bar', series((d) => d?.kcal, n), cssVar('--orange'), 'kcal', g.kcal);
  drawChart('c-protein', 'bar', series((d) => d?.protein, n), cssVar('--purple'), 'g', g.protein);
  drawChart('c-sleep', 'bar', series((d) => d?.sleepH, n), cssVar('--indigo'), 'h', g.sleep);
  drawChart('c-steps', 'bar', series((d) => d?.steps, n), cssVar('--teal'), 'kroków', g.steps);
  drawChart('c-waist', 'line', series((d) => d?.measurements?.waistCm, Math.max(n, 90)), cssVar('--orange'), 'cm', null);
  const pts = [];
  countedDays().forEach((d) => {
    let best = 0;
    (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => { if (norm(e.name) === liftChoice && e.weightKg > best) best = e.weightKg; }));
    if (best) pts.push([d.date, best]);
  });
  drawChart('c-lift', 'line', { labels: pts.map((p) => p[0]), values: pts.map((p) => p[1]) }, cssVar('--pink'), 'kg', null);
}

// ---------- Heatmapa ----------
function heatmapHTML() {
  const today = todayISO(), year = isLive();
  const anchor = year ? startDate() : today;
  const dow = (new Date(anchor + 'T12:00:00').getDay() + 6) % 7;
  const start = year ? addDays(anchor, -dow) : addDays(today, -(25 * 7 + dow));
  const cells = year ? 53 * 7 : 26 * 7;
  let html = '';
  for (let i = 0; i < cells; i++) {
    const d = addDays(start, i);
    if (d > today || !counts(d)) { html += '<i class="fut"></i>'; continue; }
    const sc = score(S.days[d]).total;
    const lvl = sc === 0 ? 0 : sc < 40 ? 1 : sc < 60 ? 2 : sc < 80 ? 3 : 4;
    html += `<i class="l${lvl}${d === today ? ' today' : ''}" data-heat="${d}" title="${shortDate(d)}: ${sc}/100"></i>`;
  }
  return `<section class="card heat-card">
    <div class="card-head"><h2>${year ? `Rok ${startDate().slice(0, 4)}` : 'Ostatnie pół roku'}</h2><span class="heat-legend"><span>mniej</span><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>więcej</span></span></div>
    <div class="heatmap ${year ? 'year' : ''}" style="--cols:${cells / 7}">${html}</div>
    <p class="quiet small">Każdy kwadrat to dzień, kolor to wynik dnia. Kliknij, żeby go otworzyć.</p>
  </section>`;
}

// ---------- Rekordy, cele roczne, odznaki ----------
function prsHTML() {
  const best = {};
  countedDays().forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => {
    if (!e.weightKg) return;
    const k = norm(e.name);
    if (!best[k] || e.weightKg > best[k].w) best[k] = { name: e.name, w: e.weightKg, reps: e.reps, date: d.date };
  })));
  const list = Object.values(best).sort((a, b) => b.w - a.w).slice(0, 8);
  return `<section class="card"><div class="card-head"><h2>🏆 Rekordy</h2></div>
    ${list.length ? `<div class="list">${list.map((r) => `<div class="row"><div class="row-main"><b>${esc(r.name)}</b><small>${shortDate(r.date)}</small></div><div class="row-end"><b>${fmt1(r.w)} kg</b><small>${r.reps ? r.reps + ' powt.' : ''}</small></div></div>`).join('')}</div>`
      : '<p class="quiet">Podawaj botowi ciężary (np. „wyciskanie 4×8 70 kg”), a pojawią się tu rekordy.</p>'}</section>`;
}
const latestWeight = () => { const w = countedDays().filter((d) => d.weightKg); return w.length ? w.at(-1).weightKg : null; };
const firstWeight = () => { const w = Object.values(S.days).filter((d) => d.weightKg).sort((a, b) => (a.date < b.date ? -1 : 1)); return w.length ? w[0].weightKg : null; };
const workoutCount = () => countedDays().filter((d) => (d.workouts || []).length).length;
function bestFor(ex) {
  let best = 0; const k = norm(ex);
  countedDays().forEach((d) => (d.workouts || []).forEach((w) => (w.exercises || []).forEach((e) => { const n = norm(e.name); if ((n.includes(k) || k.includes(n)) && e.weightKg > best) best = e.weightKg; })));
  return best || null;
}
export function goalProgress(g) {
  let cur = g.current ?? null, pct = 0;
  if (g.kind === 'waga') { cur = latestWeight(); const st = g.start ?? firstWeight(); if (cur != null && st != null && g.target != null && st !== g.target) pct = (st - cur) / (st - g.target); }
  else if (g.kind === 'ciężar') { cur = bestFor(g.exercise || g.title); if (cur && g.target) pct = cur / g.target; }
  else if (g.kind === 'treningi') { cur = workoutCount(); if (g.target) pct = cur / g.target; }
  else if (g.kind === 'tak/nie') pct = g.done ? 1 : 0;
  else if (g.target) pct = (cur || 0) / g.target;
  if (g.done) pct = 1;
  return { cur, pct: Math.max(0, Math.min(1, pct || 0)) };
}
function yearGoalsHTML() {
  const gs = S.profile.year_goals || [];
  if (!gs.length) return `<section class="card"><div class="card-head"><h2>🎯 Cele 2027</h2></div><p class="quiet">Napisz botowi np.: „moje cele na 2027: zejść do 76 kg, wycisnąć 100 kg, 150 treningów”, a pojawią się tu z paskami postępu.</p></section>`;
  const rows = gs.map((g) => ({ g, ...goalProgress(g) }));
  const avgPct = rows.reduce((s, r) => s + r.pct, 0) / rows.length;
  const unit = (g) => g.unit || (g.kind === 'waga' || g.kind === 'ciężar' ? 'kg' : '');
  return `<section class="card"><div class="card-head"><h2>🎯 Cele 2027</h2><span class="quiet">średnio ${Math.round(avgPct * 100)}%</span></div>
    <div class="ygoals">${rows.map(({ g, cur, pct }) => `<div class="ygoal ${pct >= 1 ? 'done' : ''}">
      <div class="ygoal-top"><b>${pct >= 1 ? '✅ ' : ''}${esc(g.title)}</b><span>${g.kind === 'tak/nie' ? (g.done ? 'zrobione' : 'w trakcie') : `${cur != null ? fmt1(cur) : '—'} / ${g.target != null ? fmt1(g.target) : '?'} ${esc(unit(g))}`}</span></div>
      <div class="bar"><i style="width:${Math.round(pct * 100)}%"></i></div>
    </div>`).join('')}</div></section>`;
}
function maxRun(pred) {
  let best = 0, cur = 0, prev = null;
  countedDays().forEach((d) => { if (prev && addDays(prev, 1) !== d.date) cur = 0; cur = pred(d) ? cur + 1 : 0; best = Math.max(best, cur); prev = d.date; });
  return best;
}
function badgesHTML() {
  const g = bodyGoals(), days = countedDays(), wc = workoutCount(), hs = S.profile.habits || [];
  const scoreRun = maxRun((d) => score(d).total >= 60);
  const fw = firstWeight(), lw = latestWeight();
  const waists = days.filter((d) => d.measurements?.waistCm).map((d) => d.measurements.waistCm);
  const allHabits = hs.length ? days.filter((d) => hs.every((h) => d.habits?.[h.id])).length : 0;
  const list = [
    ['🌱', 'Pierwszy krok', 'pierwszy zapisany dzień', days.length >= 1],
    ['🔥', 'Tydzień ognia', '7 dni z rzędu 60+', scoreRun >= 7],
    ['☄️', 'Miesiąc ognia', '30 dni z rzędu 60+', scoreRun >= 30],
    ['💯', 'Perfekcyjny dzień', 'wynik 100/100', days.some((d) => score(d).total >= 100)],
    ['💧', 'Nawodniony', '7 dni z rzędu cel wody', maxRun((d) => (d.waterMl || 0) >= g.water) >= 7],
    ['🥩', 'Białkowy tydzień', '7 dni z rzędu cel białka', g.protein ? maxRun((d) => (d.protein || 0) >= g.protein) >= 7 : false],
    ['😴', 'Wyspany', '7 nocy z rzędu 7 h+', maxRun((d) => (d.sleepH || 0) >= 7) >= 7],
    ['🏋️', '10 treningów', 'od startu', wc >= 10],
    ['💪', '50 treningów', 'od startu', wc >= 50],
    ['🦾', '100 treningów', 'od startu', wc >= 100],
    ['🏆', 'Siłacz', '5 ćwiczeń z ciężarem', exerciseList().length >= 5],
    ['✅', 'Nawykowiec', '30 dni wszystkich nawyków', allHabits >= 30],
    ['⚖️', '−5 kg', 'od pierwszego ważenia', fw != null && lw != null && fw - lw >= 5],
    ['📏', '−5 cm talii', 'od pierwszego pomiaru', waists.length > 1 && waists[0] - waists.at(-1) >= 5],
    ['🗓️', '100 dni', 'glow upu od startu', isLive() && dayNumber() >= 100],
    ['👑', 'Cały rok', '365 dni glow upu', isLive() && dayNumber() >= 365],
  ];
  return `<section class="card"><div class="card-head"><h2>Odznaki</h2><span class="quiet">${list.filter((b) => b[3]).length} / ${list.length}</span></div>
    <div class="badges">${list.map(([e, n, d, ok]) => `<div class="badge ${ok ? 'got' : ''}"><div class="badge-e">${e}</div><b>${esc(n)}</b><small>${esc(d)}</small></div>`).join('')}</div></section>`;
}
function profileGoalsHTML() {
  const p = S.profile;
  const kv = [['Cel główny', p.main_goal], ['Waga docelowa', p.target_weight_kg && `${fmt1(p.target_weight_kg)} kg`], ['Woda', p.water_goal_ml && `${fmt1(p.water_goal_ml / 1000)} l`],
    ['Kalorie', p.kcal_goal && `${fmt(p.kcal_goal)} kcal`], ['Białko', p.protein_goal_g && `${p.protein_goal_g} g`], ['Treningi', p.workouts_per_week && `${p.workouts_per_week}× w tygodniu`], ['Plan', p.training_plan]].filter(([, v]) => v);
  if (!kv.length) return '';
  return `<section class="card"><div class="card-head"><h2>Twoje założenia</h2><span class="quiet small">zmieniasz je, pisząc do bota</span></div>
    <div class="kv">${kv.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div></section>`;
}
export { WD_LONG };
