// Glow – widżet na ekran główny iPhone'a (aplikacja Scriptable)
// Pokazuje: ile możesz dziś wydać, wagę i tłuszcz, sen i najbliższą zmianę w pracy.
// Pierwsze uruchomienie w Scriptable poprosi o token (IPHONE_TOKEN z serwera) – zapisuje go w pęku kluczy iPhone'a.
// Dane biorą się z bota glow, więc widżet działa nawet wtedy, gdy aplikacja Glow jest zamknięta.

const API = 'https://light-horse8991.byst.re/api/widget';
const APP = 'https://igordm0.github.io/glow/';
const KEY = 'glow_token';
const C = {
  bg1: new Color('#0b1430'), bg2: new Color('#000000'),
  text: Color.white(), sub: new Color('#9aa7c7'), dim: new Color('#5d6a8a'),
  blue: new Color('#3b82ff'), cyan: new Color('#43d1ff'), green: new Color('#34c759'), red: new Color('#ff453a'), track: new Color('#1c2a4d'),
};

// ---------- token ----------
async function token() {
  if (Keychain.contains(KEY)) return Keychain.get(KEY);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = 'Token do Glow';
  a.message = 'Wklej IPHONE_TOKEN z serwera (polecenie: grep IPHONE_TOKEN /opt/glow/secrets/.env). Zapiszę go tylko w pęku kluczy tego iPhone\'a.';
  a.addSecureTextField('token', '');
  a.addAction('Zapisz'); a.addCancelAction('Anuluj');
  if ((await a.presentAlert()) === -1) return null;
  const t = a.textFieldValue(0).trim().replace(/^IPHONE_TOKEN=/, '');
  if (t) Keychain.set(KEY, t);
  return t || null;
}

// ---------- dane (z zapasem na brak sieci) ----------
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), 'glow-widget.json');
async function load(t) {
  try {
    const r = new Request(API);
    r.headers = { Authorization: 'Bearer ' + t };
    r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (r.response.statusCode === 401) { Keychain.remove(KEY); return { ok: false, error: 'Zły token – otwórz skrypt i wpisz go jeszcze raz' }; }
    if (d && d.ok) { fm.writeString(cachePath, JSON.stringify(d)); return d; }
    return d || { ok: false, error: 'Brak danych' };
  } catch (e) {
    if (fm.fileExists(cachePath)) { const d = JSON.parse(fm.readString(cachePath)); d.stale = true; return d; }
    return { ok: false, error: 'Brak połączenia z botem' };
  }
}

// ---------- pomocnicze ----------
const zl = (v) => (Math.round(v) || 0).toLocaleString('pl-PL') + ' zł';
const num1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
function txt(stack, s, size, color = C.text, weight = 'semibold') {
  const t = stack.addText(s);
  t.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : weight === 'regular' ? Font.systemFont(size) : Font.semiboldRoundedSystemFont(size);
  t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
  return t;
}
function bar(ratio, w, h = 6) {
  const ctx = new DrawContext(); ctx.size = new Size(w, h); ctx.opaque = false; ctx.respectScreenScale = true;
  const p = new Path(); p.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2); ctx.addPath(p); ctx.setFillColor(C.track); ctx.fillPath();
  const fw = Math.max(h, Math.min(1, ratio) * w);
  const q = new Path(); q.addRoundedRect(new Rect(0, 0, fw, h), h / 2, h / 2); ctx.addPath(q); ctx.setFillColor(ratio > 1 ? C.red : C.blue); ctx.fillPath();
  return ctx.getImage();
}

function budgetBlock(st, d, wide) {
  txt(st, 'NA DZIŚ MOŻESZ WYDAĆ', 10, C.sub);
  st.addSpacer(2);
  const b = d.budget;
  if (!b) { txt(st, '—', 30, C.text, 'bold'); txt(st, 'ustaw limity w Glow', 11, C.dim, 'regular'); return; }
  const over = b.left < 0;
  txt(st, (over ? '−' : '') + zl(Math.abs(b.left)), wide ? 34 : 30, over ? C.red : C.text, 'bold');
  st.addSpacer(6);
  st.addImage(bar(b.perDay ? b.spent / b.perDay : 1, wide ? 140 : 120));
  st.addSpacer(5);
  txt(st, over ? `ponad dzisiejsze ${zl(b.perDay)}` : `wydane ${zl(b.spent)} z ${zl(b.perDay)}`, 11, C.sub, 'regular');
}
function row(st, icon, value, sub) {
  const r = st.addStack(); r.centerAlignContent();
  txt(r, icon + ' ', 13, C.text, 'regular');
  txt(r, value, 15, C.text);
  if (sub) { r.addSpacer(4); txt(r, sub, 11, C.sub, 'regular'); }
}

// ---------- widżet ----------
async function build() {
  const w = new ListWidget();
  const g = new LinearGradient(); g.colors = [C.bg1, C.bg2]; g.locations = [0, 1]; w.backgroundGradient = g;
  w.url = APP;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);
  const t = await token();
  if (!t) { txt(w, 'Glow', 16, C.cyan, 'bold'); w.addSpacer(4); txt(w, 'Otwórz skrypt w Scriptable i wpisz token', 12, C.sub, 'regular'); return w; }
  const d = await load(t);
  if (!d.ok) { txt(w, 'Glow', 16, C.cyan, 'bold'); w.addSpacer(4); txt(w, d.error || 'Błąd', 12, C.sub, 'regular'); return w; }
  const fam = config.widgetFamily || 'medium';

  if (fam === 'small' || fam === 'accessoryRectangular') {
    budgetBlock(w, d, false);
    w.addSpacer();
    if (d.weight) txt(w, `⚖️ ${num1(d.weight.kg)} kg${d.weight.fat ? ` · ${num1(d.weight.fat)}%` : ''}`, 12, C.sub, 'regular');
  } else {
    const top = w.addStack(); top.layoutHorizontally();
    const left = top.addStack(); left.layoutVertically();
    budgetBlock(left, d, true);
    top.addSpacer();
    const right = top.addStack(); right.layoutVertically(); right.spacing = 7;
    if (d.weight) row(right, '⚖️', `${num1(d.weight.kg)} kg`, d.weight.fat ? `${num1(d.weight.fat)}%` : (d.weight.weekDiff != null ? `${d.weight.weekDiff > 0 ? '+' : ''}${num1(d.weight.weekDiff)}` : ''));
    if (d.sleep) row(right, '😴', `${num1(d.sleep.h)} h`, d.sleep.start ? `${d.sleep.start}–${d.sleep.end}` : '');
    if (d.work) row(right, '💼', `${d.work.start}–${d.work.end}`, d.work.when);
    else row(right, '💼', 'wolne', '');
    if (fam === 'large') {
      w.addSpacer(12);
      txt(w, `W tym miesiącu wydane: ${zl(d.monthSpent)}`, 13, C.sub, 'regular');
      if (d.budget) txt(w, `Do końca miesiąca w limitach: ${zl(d.budget.monthLeft)}`, 13, C.sub, 'regular');
      if (d.steps) txt(w, `👟 ${d.steps.toLocaleString('pl-PL')} kroków`, 13, C.sub, 'regular');
    }
    w.addSpacer();
  }
  const foot = w.addStack();
  const at = new Date(d.at);
  txt(foot, (d.stale ? 'offline · ' : '') + 'Glow · ' + at.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }), 9, C.dim, 'regular');
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
