// ===== Glow – zależności z Twoich danych + podsumowanie miesiąca (karty) =====
import { S, esc, todayISO, addDays, daysInMonth, moneyShort, fmt1, MONTH_GEN, rootCat, isTripCat, workShifts, hrs, rateZl, startDate } from './core.js';
import { isFixedTx, isFixedCatM } from './money.js';
import { permTest, holm } from './stats.js';

const MONTH_NOM = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const WD_PL = ['w niedziele', 'w poniedziałki', 'we wtorki', 'w środy', 'w czwartki', 'w piątki', 'w soboty'];
const sumA = (a) => a.reduce((s, x) => s + x, 0);
const avg = (a) => (a.length ? sumA(a) / a.length : 0);
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : 0);
const zl = (g) => `${moneyShort(Math.round(g / 100) * 100)} zł`;
const isVar = (t) => t.type === 'expense' && !isFixedTx(t) && !isFixedCatM(t.categoryId) && !isTripCat(t.categoryId) && (t.amount || 0) <= 100000;
const trained = (d) => !!(d && ((d.workouts || []).length || (d.gymVisits || []).length));

/** Wydatki zmienne dzień po dniu (bez stałych, wyjazdów i zakupów > 1000 zł). */
function spendByDay(from, to) {
  const m = {};
  for (const t of S.all || []) if (t.date >= from && t.date <= to && isVar(t)) m[t.date] = (m[t.date] || 0) + (t.amount || 0);
  return m;
}
function dayRange(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; }

// ---------- Zależności ----------
/**
 * Porównuje grupy dni. Do wniosków trafia tylko różnica, której nie da się rozsądnie wytłumaczyć przypadkiem:
 * test permutacyjny z poprawką na liczbę porównań (stats.js), min. 8 dni w grupie i różnica ≥ 15%.
 * `tested` – co sprawdzono i z jakim skutkiem (też to, w czym zależności nie widać).
 * Okno: ostatnie 90 dni od startu liczenia, bez dzisiaj (dzień jeszcze trwa).
 */
export function correlations({ from: f0, to: t0 } = {}) {
  const today = todayISO();
  const to = t0 || addDays(today, -1);
  const from = f0 || [addDays(to, -89), startDate() > '2026-01-01' && startDate() <= to ? startDate() : addDays(to, -89)].sort().at(-1);
  const days = dayRange(from, to);
  const spend = spendByDay(from, to);
  const D = (d) => S.days[d] || {};
  const out = [];
  const MIN = 8;
  const tests = []; // { key, name, p, text, ok } albo { key, name, few }
  const NAMES = { 'sleep-spend': 'sen a wydatki', 'gym-spend': 'trening a wydatki', 'work-spend': 'praca a wydatki', weekend: 'weekend a wydatki', dow: 'dzień tygodnia a wydatki', 'sleep-work': 'praca a sen', 'train-fat': 'treningi a tłuszcz', 'train-kg': 'treningi a waga' };
  const compare = (key, label, groupA, groupB, nameA, nameB, fmtv = zl, unit = 'spend') => {
    const a = groupA.map((d) => (unit === 'spend' ? spend[d] || 0 : unit(d))).filter((v) => v != null);
    const b = groupB.map((d) => (unit === 'spend' ? spend[d] || 0 : unit(d))).filter((v) => v != null);
    if (a.length < MIN || b.length < MIN) { tests.push({ key, few: Math.min(a.length, b.length) }); return; }
    const ma = avg(a), mb = avg(b), p = pct(ma, mb);
    tests.push({ key, p: permTest([a, b], key), big: Math.abs(p) >= (unit === 'spend' ? 15 : 5) && Math.max(ma, mb) > 0, text: `${label(p, fmtv(ma), fmtv(mb), nameA, nameB)} <small class="quiet">(${a.length} i ${b.length} dni)</small>` });
  };

  // 1. sen a wydatki tego dnia (sen zapisany pod dniem pobudki)
  const slept = days.filter((d) => D(d).sleepH);
  compare('sleep-spend', (p, a, b) => p > 0
    ? `Po nocy krótszej niż 7 h wydajesz średnio <b>${a}</b> dziennie, a po wyspanej <b>${b}</b> – o ${p}% więcej.`
    : `Po krótkiej nocy wydajesz mniej (${a} vs ${b} dziennie) – tu sen nie szkodzi portfelowi.`,
  slept.filter((d) => D(d).sleepH < 7), slept.filter((d) => D(d).sleepH >= 7));

  // 2. trening a wydatki (dopiero od pierwszego zapisanego treningu – wcześniejsze dni to brak danych, nie brak treningu)
  const firstGym = days.find((d) => trained(D(d)));
  const gymDays = firstGym ? days.filter((d) => d >= firstGym) : [];
  compare('gym-spend', (p, a, b) => p < 0
    ? `W dni z treningiem wydajesz <b>${a}</b>, w pozostałe <b>${b}</b> – o ${-p}% mniej.`
    : `W dni z treningiem wydajesz więcej (${a} vs ${b}) – sprawdź, czy to nie jedzenie „po siłce”.`,
  gymDays.filter((d) => trained(D(d))), gymDays.filter((d) => !trained(D(d))));

  // 3. praca a wydatki
  const workSet = new Set(workShifts().map((s) => s.date));
  // tylko dni z tygodni, na które jest grafik – bez grafiku nie wiadomo, czy dzień był wolny
  const wk = (d) => addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
  const known = new Set((S.work || []).flatMap((w) => [...(w.shifts || []).map((x) => x.date), ...(w.off || [])]).map(wk));
  const planned = days.filter((d) => known.has(wk(d)));
  compare('work-spend', (p, a, b) => `W dni pracy w DSC wydajesz <b>${a}</b>, w wolne <b>${b}</b> (${p > 0 ? '+' : ''}${p}%).`,
    planned.filter((d) => workSet.has(d)), planned.filter((d) => !workSet.has(d)));

  // 4. weekend a tydzień
  const dow = (d) => new Date(d + 'T12:00:00').getDay();
  compare('weekend', (p, a, b) => p > 0
    ? `W weekend wydajesz <b>${a}</b> dziennie, w tygodniu <b>${b}</b> – weekend to ${p}% więcej.`
    : `W weekend wydajesz mniej niż w tygodniu (${a} vs ${b}).`,
  days.filter((d) => [0, 6].includes(dow(d))), days.filter((d) => ![0, 6].includes(dow(d))));

  // 5. najdroższy dzień tygodnia
  if (days.length >= 28) {
    const byDow = Array.from({ length: 7 }, (_, i) => days.filter((d) => dow(d) === i).map((d) => spend[d] || 0));
    const means = byDow.map(avg), all = avg(days.map((d) => spend[d] || 0));
    const top = means.indexOf(Math.max(...means));
    const p = pct(means[top], all);
    tests.push({ key: 'dow', p: permTest(byDow, 'dow'), big: p >= 30, text: `Najwięcej wydajesz <b>${WD_PL[top]}</b>: średnio ${zl(means[top])}, czyli ${p}% ponad Twoją średnią dzienną.` });
  }

  // 6. sen przed dniem pracy
  compare('sleep-work', (p, a, b) => `Przed dniem pracy śpisz <b>${a}</b>, przed wolnym <b>${b}</b>.`,
    slept.filter((d) => known.has(wk(d)) && workSet.has(d)), slept.filter((d) => known.has(wk(d)) && !workSet.has(d)), null, null, (v) => `${fmt1(v)} h`, (d) => D(d).sleepH);

  // 7. tygodnie z treningami a tłuszcz / waga (zmiana tydzień do tygodnia)
  const weeks = [];
  for (let s = from; addDays(s, 13) <= to; s = addDays(s, 7)) {
    const w1 = dayRange(s, addDays(s, 6)), w2 = dayRange(addDays(s, 7), addDays(s, 13));
    const last = (list, k) => list.map((d) => D(d)[k]).filter((v) => v != null).at(-1);
    const fatA = last(w1, 'bodyFat'), fatB = last(w2, 'bodyFat'), kgA = last(w1, 'weightKg'), kgB = last(w2, 'weightKg');
    weeks.push({ n: w2.filter((d) => trained(D(d))).length, fat: fatA != null && fatB != null ? fatB - fatA : null, kg: kgA != null && kgB != null ? kgB - kgA : null });
  }
  for (const [k, unit, name] of [['fat', 'pkt', 'tłuszcz'], ['kg', 'kg', 'waga']]) {
    const hi = weeks.filter((w) => w.n >= 3 && w[k] != null).map((w) => w[k]), lo = weeks.filter((w) => w.n < 3 && w[k] != null).map((w) => w[k]);
    if (hi.length < 4 || lo.length < 4) continue; // z 2–3 tygodni nic nie wynika
    const a = avg(hi), b = avg(lo), f = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt1(Math.abs(v))} ${unit}`;
    tests.push({ key: 'train-' + k, p: permTest([hi, lo], 'train-' + k), big: Math.abs(a - b) >= 0.2, text: `W tygodniach z 3+ treningami ${name} zmienia się średnio o <b>${f(a)}</b>, a w pozostałych o <b>${f(b)}</b>. <small class="quiet">(${hi.length} i ${lo.length} tyg.)</small>` });
  }
  const run = tests.filter((t) => t.p != null), adj = holm(run.map((t) => t.p));
  run.forEach((t, i) => { t.p = adj[i]; t.ok = t.big && adj[i] < 0.05; if (t.ok) out.push({ key: t.key, p: adj[i], text: t.text }); });
  out.sort((a, b) => a.p - b.p);
  const tested = tests.map((t) => ({ key: t.key, name: NAMES[t.key] || t.key, ok: !!t.ok, p: t.p, few: t.few }));
  const filled = days.filter((d) => spend[d] || D(d).sleepH || D(d).weightKg).length;
  return { list: out, tested, days: days.length, filled };
}

export function correlationsCard() {
  const c = correlations();
  const no = c.tested.filter((t) => !t.ok && t.p != null).map((t) => t.name), few = c.tested.filter((t) => t.few != null).map((t) => t.name);
  const rest = [no.length ? `Bez wyraźnej zależności: ${no.join(', ')}.` : '', few.length ? `Za mało dni: ${few.join(', ')}.` : ''].filter(Boolean).join(' ');
  return `<section class="card ins-card"><div class="card-head"><h2>Co działa</h2><span class="quiet small">${c.days} ostatnich dni</span></div>
    ${c.list.length ? `<ul class="ins-list">${c.list.slice(0, 4).map((x) => `<li>${x.text}</li>`).join('')}</ul>` : '<p class="quiet">Na razie żadna różnica nie jest na tyle wyraźna, żeby wykluczyć przypadek.</p>'}
    ${rest ? `<p class="quiet small">${rest}</p>` : ''}
    <p class="quiet small">Pokazuję tylko to, co przeszło test na przypadek. To dalej zależność, nie dowód przyczyny.</p></section>`;
}

// ---------- Podsumowanie miesiąca ----------
export function monthSummary(ym) {
  const [y, m] = ym.split('-').map(Number);
  const from = `${ym}-01`, to = `${ym}-${String(daysInMonth(y, m - 1)).padStart(2, '0')}`;
  const pm = new Date(y, m - 2, 1), pym = `${pm.getFullYear()}-${String(pm.getMonth() + 1).padStart(2, '0')}`;
  const tx = (S.all || []).filter((t) => t.date >= from && t.date <= to);
  const varTx = tx.filter(isVar);
  const prevVar = (S.all || []).filter((t) => t.date.startsWith(pym) && isVar(t));
  const varSum = sumA(varTx.map((t) => t.amount || 0)), prevSum = sumA(prevVar.map((t) => t.amount || 0));
  const fixed = sumA(tx.filter((t) => t.type === 'expense' && !isVar(t) && !isTripCat(t.categoryId)).map((t) => t.amount || 0));
  const expAll = sumA(tx.filter((t) => t.type === 'expense').map((t) => t.amount || 0));
  const inc = sumA(tx.filter((t) => t.type === 'income').map((t) => t.amount || 0));
  const byRoot = {};
  for (const t of varTx) { const r = rootCat(t.categoryId); const k = r.name || 'Inne'; (byRoot[k] = byRoot[k] || { name: k, emoji: r.emoji || '•', v: 0 }).v += t.amount || 0; }
  const cats = Object.values(byRoot).sort((a, b) => b.v - a.v);
  const biggest = [...varTx].sort((a, b) => (b.amount || 0) - (a.amount || 0))[0] || null;
  const spend = spendByDay(from, to);
  const last = ym === todayISO().slice(0, 7) ? addDays(todayISO(), -1) : to;
  const days = dayRange(from, last < from ? from : last);
  const zeroDays = days.filter((d) => !spend[d]).length;
  const topDay = Object.entries(spend).sort((a, b) => b[1] - a[1])[0] || null;
  const D = (d) => S.days[d] || {};
  const w = days.map((d) => D(d).weightKg).filter(Boolean), fat = days.map((d) => D(d).bodyFat).filter(Boolean);
  const sl = days.map((d) => D(d).sleepH).filter(Boolean);
  const trainings = days.filter((d) => trained(D(d))).length;
  const gymMin = sumA(days.flatMap((d) => (D(d).gymVisits || []).map((v) => v.min || 0)));
  const shifts = workShifts(ym);
  const journal = days.filter((d) => D(d).journal).map((d) => ({ d, t: D(d).journal }));
  const pickJ = journal.length <= 3 ? journal : [journal[0], journal[Math.floor(journal.length / 2)], journal.at(-1)];
  const full = days.filter((d) => [spend[d] != null || tx.some((t) => t.date === d), D(d).sleepH, D(d).weightKg, D(d).journal].filter(Boolean).length >= 4).length;
  const targets = S.plan?.targets || {};
  const overs = Object.values(byRoot).map((c) => { const root = S.cats.find((x) => !x.parentId && x.name === c.name); const lim = root ? targets[root.id] : null; return lim ? { ...c, lim, over: c.v - lim } : null; }).filter((x) => x && x.over > 0).sort((a, b) => b.over - a.over);
  return { ym, y, m, label: MONTH_NOM[m - 1], gen: MONTH_GEN[m - 1], varSum, prevSum, fixed, expAll, inc, cats, biggest, zeroDays, days: days.length, topDay, w, fat, sl, trainings, gymMin, shifts, journal, pickJ, full, overs };
}

const card = (cls, inner) => `<section class="wr-card ${cls}">${inner}</section>`;
export function summaryHTML(ym) {
  const s = monthSummary(ym);
  const c = correlations({ from: `${ym}-01`, to: [`${ym}-${String(daysInMonth(s.y, s.m - 1)).padStart(2, '0')}`, addDays(todayISO(), -1)].sort()[0] });
  const diff = s.prevSum ? pct(s.varSum, s.prevSum) : null;
  const cards = [];
  cards.push(card('wr-intro', `<p class="wr-kicker">Glow · podsumowanie</p><h2>Twój ${esc(s.label)}<br>${s.y}</h2>
    <div class="wr-big">${zl(s.varSum)}</div><p class="wr-sub">wydane na życie codzienne${diff != null ? ` · <b class="${diff > 0 ? 'neg' : 'pos'}">${diff > 0 ? '+' : ''}${diff}%</b> vs poprzedni miesiąc` : ''}</p>
    <p class="wr-sub">Pełne dni (wydatki, sen, waga, dziennik): <b>${s.full}/${s.days}</b></p><p class="wr-hint">przesuń →</p>`));
  cards.push(card('wr-money', `<p class="wr-kicker">Pieniądze</p>
    <div class="wr-grid"><div><span>Wpływy</span><b>${zl(s.inc)}</b></div><div><span>Wszystkie wydatki</span><b>${zl(s.expAll)}</b></div>
    <div><span>Stałe i subskrypcje</span><b>${zl(s.fixed)}</b></div><div><span>Zostało</span><b class="${s.inc - s.expAll >= 0 ? 'pos' : 'neg'}">${s.inc - s.expAll >= 0 ? '+' : '−'}${zl(Math.abs(s.inc - s.expAll))}</b></div></div>
    <p class="wr-sub">Dni bez żadnego wydatku: <b>${s.zeroDays}</b>${s.topDay ? ` · najdroższy dzień: <b>${new Date(s.topDay[0] + 'T12:00:00').getDate()} ${esc(s.gen)}</b> (${zl(s.topDay[1])})` : ''}</p>`));
  if (s.cats.length) cards.push(card('wr-cats', `<p class="wr-kicker">Na co poszło</p>
    <div class="wr-bars">${s.cats.slice(0, 5).map((x) => `<div class="wr-bar"><span>${x.emoji} ${esc(x.name)}</span><i style="--w:${Math.round((x.v / s.cats[0].v) * 100)}%"></i><b>${zl(x.v)}</b></div>`).join('')}</div>
    ${s.biggest ? `<p class="wr-sub">Największy pojedynczy wydatek: <b>${esc(s.biggest.merchant || s.biggest.note || 'bez nazwy')}</b> – ${zl(s.biggest.amount)}</p>` : ''}`));
  cards.push(card('wr-body', `<p class="wr-kicker">Ciało</p>
    <div class="wr-grid"><div><span>Waga</span><b>${s.w.length ? `${fmt1(s.w[0])} → ${fmt1(s.w.at(-1))} kg` : '—'}</b></div>
    <div><span>Tłuszcz</span><b>${s.fat.length ? `${fmt1(s.fat[0])} → ${fmt1(s.fat.at(-1))}%` : '—'}</b></div>
    <div><span>Treningi</span><b>${s.trainings}</b></div><div><span>Na siłowni</span><b>${s.gymMin ? `${Math.round(s.gymMin / 60)} h` : '—'}</b></div></div>
    ${s.w.length > 1 ? `<p class="wr-sub">Zmiana wagi w miesiącu: <b>${s.w.at(-1) - s.w[0] > 0 ? '+' : ''}${fmt1(s.w.at(-1) - s.w[0])} kg</b>${s.fat.length > 1 ? `, tłuszczu <b>${s.fat.at(-1) - s.fat[0] > 0 ? '+' : ''}${fmt1(s.fat.at(-1) - s.fat[0])} pkt</b>` : ''}</p>` : ''}`));
  cards.push(card('wr-sleep', `<p class="wr-kicker">Sen i praca</p>
    <div class="wr-grid"><div><span>Średni sen</span><b>${s.sl.length ? `${fmt1(avg(s.sl))} h` : '—'}</b></div>
    <div><span>Noce 7 h+</span><b>${s.sl.length ? `${Math.round((s.sl.filter((v) => v >= 7).length / s.sl.length) * 100)}%` : '—'}</b></div>
    <div><span>Godziny w DSC</span><b>${hrs(s.shifts) || 0} h</b></div><div><span>Zarobione</span><b>${zl(hrs(s.shifts) * rateZl() * 100)}</b></div></div>`));
  if (s.pickJ.length) cards.push(card('wr-journal', `<p class="wr-kicker">Twój dziennik · ${s.journal.length} wpisów</p>
    ${s.pickJ.map((j) => `<blockquote>„${esc(j.t)}”<cite>${new Date(j.d + 'T12:00:00').getDate()} ${esc(s.gen)}</cite></blockquote>`).join('')}`));
  if (c.list.length) cards.push(card('wr-ins', `<p class="wr-kicker">Co działa</p><ul class="ins-list">${c.list.slice(0, 3).map((x) => `<li>${x.text}</li>`).join('')}</ul>`));
  const nextTip = s.overs[0] ? `Najbardziej przekroczony limit: <b>${s.overs[0].emoji} ${esc(s.overs[0].name)}</b> (+${zl(s.overs[0].over)}). Tu jest najłatwiejsza oszczędność.`
    : s.cats[0] ? `Najwięcej poszło na <b>${s.cats[0].emoji} ${esc(s.cats[0].name)}</b>. Obcięcie o 20% to ${zl(s.cats[0].v * 0.2)} miesięcznie więcej na cele.` : 'Ustaw limity, żeby mieć z czym porównać.';
  cards.push(card('wr-next', `<p class="wr-kicker">Na następny miesiąc</p><p class="wr-lead">${nextTip}</p>
    <p class="wr-sub">Zrób też zdjęcie sylwetki za ${esc(s.label)} w zakładce Forma – za kilka miesięcy zobaczysz różnicę.</p>
    <button class="btn wr-close-btn" data-wrclose>Zamknij</button>`));
  return `<div class="wr-overlay" id="wr-overlay"><button class="wr-x" data-wrclose aria-label="Zamknij">✕</button>
    <div class="wr-track">${cards.join('')}</div><div class="wr-dots">${cards.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div></div>`;
}

export function openSummary(ym) {
  document.getElementById('wr-overlay')?.remove();
  document.body.insertAdjacentHTML('beforeend', summaryHTML(ym));
  const ov = document.getElementById('wr-overlay'), track = ov.querySelector('.wr-track'), dots = [...ov.querySelectorAll('.wr-dots i')];
  const mark = () => { const i = Math.round(track.scrollLeft / track.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
  track.addEventListener('scroll', mark, { passive: true }); mark();
  dots.forEach((d) => d.addEventListener('click', () => track.scrollTo({ left: +d.dataset.i * track.clientWidth, behavior: 'smooth' })));
  ov.querySelectorAll('[data-wrclose]').forEach((b) => b.addEventListener('click', () => ov.remove()));
  const key = (e) => { if (e.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', key); } };
  document.addEventListener('keydown', key);
  try { localStorage.setItem('glow.summarySeen.' + ym, '1'); } catch { /* brak */ }
}

/** Poprzedni miesiąc, jeśli jest 1–7 dzień miesiąca i podsumowanie nie było jeszcze otwarte. */
export function pendingSummary() {
  const n = new Date();
  if (n.getDate() > 7) return null;
  const p = new Date(n.getFullYear(), n.getMonth() - 1, 1);
  const ym = `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}`;
  if (ym < startDate().slice(0, 7)) return null;
  try { if (localStorage.getItem('glow.summarySeen.' + ym)) return null; } catch { /* brak */ }
  return { ym, label: MONTH_NOM[p.getMonth()] };
}
