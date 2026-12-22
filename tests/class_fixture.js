/* Browser-only, deterministic substitute for the Firebase compat calls made by both pages.
   Playwright blocks the SDK, network writes, and any non-local host before loading this. */
(() => {
  if (location.hostname !== 'typing.test') return;
  const clone = value => structuredClone(value);
  const dayKey = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const date = dayKey(new Date()), yesterday = dayKey(new Date(Date.now() - 86400000));
  const classes = 'classes/', room = classes + '654321', second = classes + '345678';
  const roster = room + '/students/', mine = roster + '구름';
  const data = Object.create(null), authObservers = new Set(), watchers = new Set();
  const day = (sec, acc, cpm, keys = 1200) => ({ sec, acc, cpm, keys, err: 10,
    modes: { word: 1, short: 2 }, byLevel: { 2: { n: 1, acc, cpm } },
    miss: [{ jamo: 'ㅓ', finger: '오른 검지', count: 2 }] });
  const goal = { min: 10, acc: 90, cpm: 0, points: 12, text: '교사만 읽을 수 있는 목표 문구 예시' };
  data[room] = { teacherUid: 'test-teacher', name: '연습 1반', goal, game: { on: true } };
  data[second] = { teacherUid: 'test-teacher', name: '연습 2반', goal: null, game: { on: false } };
  const names = ['구름', '조약돌', '민들레', '연두', '바람', '바다', '목화', '종달새'];
  const rows = [null, day(599, 90, 144), day(600, 90, 152), day(660, 85, 121),
    day(481, 81, 115), day(718, 99, 205), null, day(864, 97, 235)];
  names.forEach((nick, i) => {
    const d = { [yesterday]: day(671, 99, 181) };
    if (rows[i]) d[date] = rows[i];
    data[roster + nick] = { no: i + 1, points: i === 0 ? 490 : 312, level: i ? 3 : 4, days: d };
  });
  data[roster + '연두'].pinHash = 'legacy-fixture';
  data[roster + '바다'].grSentDays = { [date]: true };
  data[roster + '민들레'].grSent = date;
  data[room + '/growndRewards/' + date + '_8'] = { status: 'unknown', attempt: 1, no: 8, date, points: 12 };
  data[second + '/students/다른학생'] = { no: 10, points: 555, days: { [date]: day(599, 90, 118) } };
  const role = uid => ({ uid, isAnonymous: uid === 'test-student',
    email: uid === 'test-teacher' ? 'teacher@example.test' : null, getIdToken: async () => 'fixture' });
  const auth = {
    currentUser: role(location.pathname.endsWith('teacher.html') ? 'test-teacher' : 'test-student'),
    onAuthStateChanged(cb) {
      authObservers.add(cb);
      queueMicrotask(() => { if (authObservers.has(cb)) cb(auth.currentUser); });
      return () => authObservers.delete(cb);
    },
    async switch(uid) {
      auth.currentUser = uid ? role(uid) : null;
      authObservers.forEach(cb => cb(auth.currentUser));
      return { user: auth.currentUser };
    },
    signInWithPopup: () => auth.switch('test-teacher'),
    signInAnonymously: () => auth.switch('test-student'), signOut: () => auth.switch(null)
  };
  const f = window.fixture = {
    data, room, second, roster, mine, names, date, yesterday, goal, day, auth, reads: [], writes: [],
    down: new Set(), forbid: new Set(), cache: new Set(), delays: {}, watchers,
    emit() { for (const sub of watchers) sub.notify(); }
  };
  function error(code) { return Object.assign(new Error(code), { code }); }
  const matches = (set, path) => [...set].some(p => path === p || path.startsWith(p + '/'));
  async function wait(path) {
    const delay = f.delays[path];
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (matches(f.down, path)) throw error('unavailable');
  }
  function copyFields(item, fields, merge) {
    const result = merge ? clone(item || {}) : {};
    for (const [k, v] of Object.entries(fields)) {
      if (v === 'fixture-delete-field') delete result[k];
      else result[k] = merge && k === 'days' ? { ...result[k], ...clone(v) } : clone(v);
    }
    return result;
  }
  const meta = p => ({ fromCache: matches(f.cache, p), hasPendingWrites: false });
  class Ref {
    constructor(path, filters = [], max = Infinity) {
      this.path = path; this.id = path.split('/').at(-1); this.filters = filters; this.max = max;
    }
    doc(key) { return new Ref(this.path + '/' + key); }
    collection(key) { return this.doc(key); }
    where(k, op, v) { return new Ref(this.path, [...this.filters, [k, op, v]], this.max); }
    limit(n) { return new Ref(this.path, this.filters, n); }
    snapshot() {
      const p = this.path, metadata = meta(p);
      if (p.split('/').length % 2 === 0) {
        const item = clone(data[p]);
        return { exists: item !== undefined, id: this.id, data: () => clone(item), ref: this, metadata };
      }
      const docs = Object.keys(data).filter(k =>
        k.slice(0, k.lastIndexOf('/')) === p &&
        this.filters.every(([key, op, value]) => op === 'in' ? value.includes(data[k][key]) : data[k][key] === value))
        .slice(0, this.max).map(k => new Ref(k).snapshot());
      return { docs, metadata, forEach: cb => docs.forEach(cb), empty: !docs.length };
    }
    async get() {
      f.reads.push(this.path);
      const snap = this.snapshot();
      await wait(this.path);
      return snap;
    }
    set(item, options) { return batch().set(this, item, options).commit(); }
    update(item) { return batch().update(this, item).commit(); }
    onSnapshot(...args) {
      const [cb, onError] = args.slice(-2);
      const sub = { ref: this, notify: () => this.get().then(d => { if (watchers.has(sub)) cb(d); },
        e => { if (watchers.has(sub)) onError(e); }) };
      watchers.add(sub);
      sub.notify();
      return () => watchers.delete(sub);
    }
  }
  function batch() {
    const ops = [];
    return {
      get: ref => ref.get(),
      set(ref, fields, options) { ops.push([ref.path, 'set', fields, !!options?.merge]); return this; },
      update(ref, fields) { ops.push([ref.path, 'update', fields, true]); return this; },
      delete(ref) { ops.push([ref.path, 'delete']); return this; },
      async commit() {
        for (const [p, action] of ops) {
          await wait(p);
          if (matches(f.forbid, p)) throw error('permission-denied');
          if (action === 'update' && !data[p]) throw error('not-found');
        }
        for (const [p, action, fields, merge] of ops) {
          if (action === 'delete') delete data[p];
          else data[p] = copyFields(data[p], fields, merge);
          f.writes.push({ path: p, action });
        }
        if (ops.length) f.emit();
      }
    };
  }
  const db = { collection: k => new Ref(k), batch,
    async runTransaction(cb) { const tx = batch(); const result = await cb(tx); await tx.commit(); return result; } };
  const student = { ...auth, currentUser: role('test-student') };
  window.firebase = {
    apps: [],
    initializeApp(config, name) {
      const app = { name: name || '[DEFAULT]', firestore: () => db,
        auth: () => name === 'typing-student' ? student : auth };
      this.apps.push(app);
      return app;
    }, auth: () => auth, firestore: () => db };
  firebase.auth.GoogleAuthProvider = function () {};
  firebase.firestore.FieldValue = { serverTimestamp: () => 1, delete: () => 'fixture-delete-field' };
  for (const code of ['654321', '345678']) localStorage.setItem('hangul_typing_backup_' + code, String(Date.now()));
})();
