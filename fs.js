// Warstwa danych: prawdziwy Firebase albo pamięć (tryb ?demo) z tym samym API co Firestore.
export const DEMO = new URLSearchParams(location.search).has('demo');
const FB = 'https://www.gstatic.com/firebasejs/11.0.2/';

const firebaseConfig = {
  apiKey: 'AIzaSyBreFp1ZUyvBb-KhK8VKbHpws3nHxK9DM8',
  authDomain: 'finanse-tracker-bd864.firebaseapp.com',
  projectId: 'finanse-tracker-bd864',
  storageBucket: 'finanse-tracker-bd864.firebasestorage.app',
  messagingSenderId: '22934822071',
  appId: '1:22934822071:web:db0f5d8a436cc8ed3a4132',
};

export let db, auth;
export let collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot,
  query, where, orderBy, serverTimestamp, writeBatch, increment;
export let signIn, signOutUser, onUser;

export async function initFs() {
  if (DEMO) return initMemory();
  const [{ initializeApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(firebaseConfig);
  auth = A.getAuth(app);
  db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  ({ collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot, query, where, orderBy, serverTimestamp, writeBatch, increment } = F);
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  signIn = async () => {
    try { await A.signInWithPopup(auth, provider); } catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await A.signInWithRedirect(auth, provider);
      else if (e.code !== 'auth/popup-closed-by-user') throw e;
    }
  };
  signOutUser = () => A.signOut(auth);
  onUser = (cb) => { A.getRedirectResult(auth).catch(() => {}); return A.onAuthStateChanged(auth, cb); };
}

// ---------- Pamięciowa „baza” dla trybu demo ----------
function initMemory() {
  const store = new Map(); // ścieżka kolekcji -> Map(id -> dane)
  const listeners = new Set();
  let n = 0;
  const newId = () => 'm' + Date.now().toString(36) + (n++).toString(36);
  const colOf = (p) => { if (!store.has(p)) store.set(p, new Map()); return store.get(p); };
  const split = (path) => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const TS = { __ts: true };
  const INC = (v) => ({ __inc: v });
  const resolve = (val, prev) => {
    if (val && val.__ts) return { seconds: Math.floor(Date.now() / 1000) };
    if (val && val.__inc != null) return (+prev || 0) + val.__inc;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const out = { ...(prev && typeof prev === 'object' ? prev : {}) };
      for (const [k, v] of Object.entries(val)) out[k] = resolve(v, out[k]);
      return out;
    }
    return clone(val);
  };
  const resolveTop = (data, prev = {}, merge) => {
    const out = merge ? { ...prev } : {};
    for (const [k, v] of Object.entries(data)) out[k] = merge ? resolve(v, prev[k]) : resolve(v, undefined);
    return out;
  };
  const notify = () => queueMicrotask(() => listeners.forEach((l) => l()));

  db = { memory: true };
  collection = (_db, ...segs) => ({ kind: 'col', path: (_db?.path ? [_db.path, ...segs] : segs).join('/') });
  doc = (base, ...segs) => {
    if (base?.kind === 'col') { const id = segs[0] || newId(); return { kind: 'doc', path: base.path + '/' + id, id }; }
    const path = segs.join('/');
    return { kind: 'doc', path, id: split(path)[1] };
  };
  const snapDoc = (path) => {
    const [c, id] = split(path);
    const d = store.get(c)?.get(id);
    return { id, exists: () => d !== undefined, data: () => clone(d), ref: { kind: 'doc', path, id } };
  };
  const runQuery = (q) => {
    const ref = q.kind === 'query' ? q.col : q;
    let docs = [...colOf(ref.path).entries()].map(([id, d]) => ({ id, d }));
    for (const c of q.cons || []) {
      if (c.t === 'where') {
        const ops = { 'in': (a, b) => b.includes(a), '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '==': (a, b) => a === b, '>': (a, b) => a > b, '<': (a, b) => a < b };
        docs = docs.filter(({ d }) => ops[c.op](d[c.f], c.v));
      } else if (c.t === 'order') docs.sort((a, b) => (a.d[c.f] < b.d[c.f] ? -1 : 1) * (c.dir === 'desc' ? -1 : 1));
    }
    const list = docs.map(({ id, d }) => ({ id, data: () => clone(d), ref: { kind: 'doc', path: ref.path + '/' + id, id } }));
    return { docs: list, empty: !list.length, size: list.length };
  };
  query = (col, ...cons) => ({ kind: 'query', col, cons });
  where = (f, op, v) => ({ t: 'where', f, op, v });
  orderBy = (f, dir = 'asc') => ({ t: 'order', f, dir });
  serverTimestamp = () => TS;
  increment = INC;
  const write = (ref, data, mode) => {
    const [c, id] = split(ref.path);
    const col = colOf(c);
    const prev = col.get(id);
    if (mode === 'delete') col.delete(id);
    else if (mode === 'update') { if (prev === undefined) throw Object.assign(new Error('Brak dokumentu'), { code: 'not-found' }); col.set(id, resolveTop(data, prev, true)); }
    else col.set(id, resolveTop(data, prev || {}, mode === 'merge'));
  };
  addDoc = async (col, data) => { const ref = doc(col); write(ref, data, 'set'); notify(); return ref; };
  setDoc = async (ref, data, opt) => { write(ref, data, opt?.merge ? 'merge' : 'set'); notify(); };
  updateDoc = async (ref, data) => { write(ref, data, 'update'); notify(); };
  deleteDoc = async (ref) => { write(ref, null, 'delete'); notify(); };
  getDoc = async (ref) => snapDoc(ref.path);
  getDocs = async (q) => runQuery(q);
  onSnapshot = (target, cb) => {
    const fire = () => cb(target.kind === 'doc' ? snapDoc(target.path) : runQuery(target));
    listeners.add(fire);
    queueMicrotask(fire);
    return () => listeners.delete(fire);
  };
  writeBatch = () => {
    const ops = [];
    return {
      set: (r, d, o) => ops.push([r, d, o?.merge ? 'merge' : 'set']),
      update: (r, d) => ops.push([r, d, 'update']),
      delete: (r) => ops.push([r, null, 'delete']),
      commit: async () => { ops.forEach(([r, d, m]) => write(r, d, m)); notify(); },
    };
  };
  // dane startowe wstrzykuje demo.js
  db.seed = (path, id, data) => colOf(path).set(id, clone(data));
  const user = { uid: 'demo', displayName: 'Igor Dmitrowicz', email: 'tryb demo' };
  signIn = async () => {};
  signOutUser = async () => { location.href = location.pathname; };
  onUser = (cb) => { setTimeout(() => cb(user), 0); return () => {}; };
}
