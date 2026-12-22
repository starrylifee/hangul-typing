/* =========================================================
   cloud.js — "우리 반으로 시작": 학급코드 + 별명 + 핀 로그인,
   연습·게임 기록과 타자 포인트를 Firestore 에 누적한다.
   Firebase SDK 는 반 기능을 쓸 때만 내려받는다.
   학생은 별명과 출석번호로 학급에 참여한다.
   ========================================================= */
var CLOUD = (function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 포인트 기본 세팅 ----------
     연습 1회 10P (+정확도 95% 이상 5P), 게임 1회 5P,
     그날 첫 활동 +10P, 하루 최대 100P, 150P 마다 1레벨 */
  var PT = { practice: 10, game: 5, accBonus: 5, firstBonus: 10, dailyMax: 100, perLevel: 150 };

  /* 마을 툴팁에 "무엇을 해서 받았는지" 적을 때 쓴다 */
  var MODE_LABEL = {
    place: '자리 연습', word: '낱말 연습', short: '짧은 글 연습', long: '긴 글 연습'
  };

  /* ---------- Firebase 지연 로딩 ---------- */
  var db = null, loading = null, studentAuth = null;
  let joinId = 0;
  const loaded = new Set();
  var SDK = [
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js'
  ];
  function loadScript(src) {
    if (loaded.has(src)) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { loaded.add(src); res(); };
      s.onerror = function () { rej(new Error('인터넷 연결을 확인해 주세요')); };
      document.head.appendChild(s);
    });
  }
  function needFirebase() {
    // 이전 앱에서 쓰던 기본 계정이 다른 탭의 교사 로그인 등으로 바뀐 경우
    // 다음 요청에서 학생 전용 앱을 다시 선택한다. 교사 계정은 건드리지 않는다.
    if (db && studentAuth === firebase.auth() && !studentAuth.currentUser?.isAnonymous) {
      loading = db = studentAuth = null;
    }
    if (loading) return loading;
    loading = SDK.reduce(function (p, src) {
      return p.then(function () { return loadScript(src); });
    }, Promise.resolve()).then(async function () {
      if (!firebase.apps?.length) firebase.initializeApp(FB_CONFIG);
      // 이전 버전에서 이미 로그인한 익명 학생은 같은 uid를 유지한다.
      // 그 밖에는 교사의 Google 로그인과 분리된 학생 앱을 사용한다.
      const previous = await restoredUser(firebase.auth());
      const app = previous?.isAnonymous ? firebase :
        firebase.apps.find(item => item.name === 'typing-student') || firebase.initializeApp(FB_CONFIG, 'typing-student');
      studentAuth = app.auth();
      db = app.firestore();
      await signInAnon();
      return db;
    }).catch(function (err) {
      loading = db = studentAuth = null;
      throw err;
    });
    return loading;
  }

  function sess() { return APP.rec.cloud || null; }

  /* ---------- 레벨 특전 ----------
     반에 로그인한 학생은 레벨이 오르면 기존 게임이 조금씩 유리해진다. */
  var PERK_LIST = [
    { lv: 2, label: '🛡️ 방어전: 방어선이 튼튼해져요' },
    { lv: 3, label: '🕳️ 두더지: 낱말이 더 오래 보여요' },
    { lv: 4, label: '🏃 달리기: 컴퓨터가 살짝 느려져요' },
    { lv: 5, label: '🧩 낱말 맞추기: 시간 +15초' },
    { lv: 6, label: '🪄 마법사: 받는 피해가 줄어요' }
  ];
  function myLevel() {
    var c = sess();
    return c ? (c.level || 1) : 1;
  }
  /** 게임들이 시작 값을 정할 때 물어본다 */
  function perks() {
    var lv = myLevel();
    return {
      level: lv,
      defenseDmg: lv >= 2 ? 8 : 10,     // 방어선 피해 10 → 8
      moleLife: lv >= 3 ? 1.15 : 1,     // 두더지 낱말 수명 +15%
      raceSlow: lv >= 4 ? 0.94 : 1,     // 달리기 컴퓨터 속도 -6%
      eraseBonus: lv >= 5 ? 15 : 0,     // 낱말 맞추기 +15초
      spellGuard: lv >= 6 ? 0.8 : 1     // 마법사 받는 피해 -20%
    };
  }
  function perkLine() {
    var c = sess();
    if (!c) return '우리 반으로 로그인하면 레벨이 오를 때마다 게임 특전이 열려요.';
    var lv = myLevel();
    var got = PERK_LIST.filter(function (p) { return lv >= p.lv; });
    var next = PERK_LIST.filter(function (p) { return lv < p.lv; })[0];
    var s = got.length ? got.map(function (p) { return p.label; }).join('   ') : '아직 없어요.';
    if (next) s += '   (다음: Lv.' + next.lv + '에 ' + next.label + ')';
    return s;
  }
  function stuRef(c) {
    return db.collection('classes').doc(c.code).collection('students').doc(c.nick);
  }
  /** 핀이 들어 있는 하위 문서 — 규칙만 읽을 수 있고 클라이언트는 못 읽는다 */
  function pinRef(c) {
    return stuRef(c).collection('auth').doc('pin');
  }

  /* 복원이 끝나기 전 익명 계정을 새로 만들면 새로고침만 해도 기존 uid를 잃는다. */
  function restoredUser(auth) {
    return new Promise((resolve, reject) => {
      const stop = auth.onAuthStateChanged(user => { stop(); resolve(user); }, reject);
    });
  }

  async function signInAnon() {
    const auth = studentAuth;
    let user = auth.currentUser || await restoredUser(auth);
    if (!user) user = (await auth.signInAnonymously()).user;
    if (!user?.isAnonymous) throw new Error('학생 계정으로 다시 연결해 주세요.');
    return user.uid;
  }

  function myUid() {
    const user = studentAuth?.currentUser;
    return user?.isAnonymous ? user.uid : null;
  }

  /* ---------- 게임 열림 규칙 — 교사가 대시보드에서 정한다 ----------
     반 문서의 game: { on, days:[0(일)~6(토)], from:'HH:MM', to:'HH:MM' }.
     반에 로그인하지 않은 학생에게는 적용되지 않는다. */
  var DAY_NAME = ['일', '월', '화', '수', '목', '금', '토'];
  var connection = null, rulesPromise = null, ruleAt = 0, ruleSequence = 0;
  var writeSequence = 0, syncTm = null;

  function reset() {
    ++writeSequence;
    ++ruleSequence;
    clearTimeout(syncTm);
    ruleAt = 0;
    rulesPromise = null;
    connection = null;
    blocked = false;
    warnedOwner = false;
  }

  function state() {
    const c = sess(), date = APP.todayKey();
    if (!connection || connection.student !== c || connection.date !== date) {
      reset();
      connection = { student: c, date, config: c ? 'loading' : 'guest', goal: null,
        day: null, checked: null, sync: c ? 'waiting' : 'idle' };
    }
    return connection;
  }

  function active(snapshot) {
    return snapshot === connection && snapshot.student === sess() && snapshot.date === APP.todayKey();
  }

  function within(promise, ms) {
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  async function readRules(ctx, seq) {
    try {
      const doc = await within(needFirebase().then(() =>
        db.collection('classes').doc(ctx.student.code).get({ source: 'server' })), 9000);
      if (!active(ctx) || ruleSequence !== seq) return false;
      if (!doc.exists || doc.metadata?.fromCache) throw new Error('학급 설정 확인 필요');
      const data = doc.data(), g = data.goal;
      // 학급 공개 문서에서 판정 조건과 게임 시간만 사용한다.
      ctx.goal = g ? { min: Number(g.min) || 0, acc: Number(g.acc) || 0, cpm: Number(g.cpm) || 0 } : null;
      ctx.game = data.game || null;
      ctx.config = 'ready';
      ruleAt = Date.now();
      return true;
    } catch (err) {
      if (active(ctx) && ruleSequence === seq) {
        ctx.config = 'error';
        ctx.goal = null;
        ruleAt = 0;
      }
      return false;
    } finally {
      if (active(ctx) && ruleSequence === seq) {
        rulesPromise = null;
        STUDENT.updateState();
        if (document.body.dataset.screen === 'village') VILLAGE.renderGames();
      }
    }
  }

  function fetchGameRule() {
    const ctx = state();
    if (!ctx.student) return Promise.resolve(true);
    if (rulesPromise) return rulesPromise;
    ctx.config = 'loading';
    rulesPromise = readRules(ctx, ++ruleSequence);
    STUDENT.updateState();
    return rulesPromise;
  }

  function refreshIfNeeded() {
    if (!sess()) return;
    const changed = !connection || !active(connection);
    if (changed) refresh();
    if (Date.now() - ruleAt > 60000) fetchGameRule();
  }

  /** 지금 한국시간 */
  function kstNow() {
    return new Date(Date.now() + (new Date().getTimezoneOffset() + 540) * 60000);
  }

  /** 게임을 열어도 되는가. { open, msg } 를 돌려준다. */
  function gameGate() {
    var c = sess();
    if (!c) return { open: true };
    const ctx = state();
    if (ctx.config !== 'ready' || Date.now() - ruleAt > 60000) {
      if (ctx.config === 'error') return { open: false, retry: true, msg: '게임 시간을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.' };
      return { open: false, checking: true, msg: '우리 반 게임 시간을 확인하고 있어요.' };
    }
    var g = ctx.game;
    if (!g) return { open: true };
    if (g.on === false) return { open: false, msg: '지금은 선생님이 게임을 닫아 두었어요.' };

    var kst = kstNow();
    var when = [];
    if (g.days && g.days.length && g.days.length < 7) {
      var order = [1, 2, 3, 4, 5, 6, 0];   // 월화수목금토일 순서로 보여 준다
      when.push(order.filter(function (d) { return g.days.indexOf(d) >= 0; })
        .map(function (d) { return DAY_NAME[d]; }).join('·') + '요일');
    }
    if (g.from && g.to) when.push(g.from + '~' + g.to);
    var msg = '게임은 ' + when.join(' ') + '에 열려요. (한국시간)';

    if (g.days && g.days.length && g.days.indexOf(kst.getDay()) < 0) {
      return { open: false, msg: msg };
    }
    if (g.from && g.to) {
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      var hm = p(kst.getHours()) + ':' + p(kst.getMinutes());
      if (hm < g.from || hm >= g.to) return { open: false, msg: msg };
    }
    return { open: true };
  }

  /* ---------- 핀은 그대로 저장하지 않고 지문(해시)만 저장 ---------- */
  function pinHash(code, nick, pin) {
    var raw = new TextEncoder().encode(code + '|' + nick + '|' + pin);
    return crypto.subtle.digest('SHA-256', raw).then(function (h) {
      var out = '';
      new Uint8Array(h).forEach(function (b) { out += (b < 16 ? '0' : '') + b.toString(16); });
      return out;
    });
  }

  /* =========================================================
     가입 / 로그인
     ========================================================= */
  /* 핀 확인은 "읽어서 비교" 가 아니라 "써 보고 통과하는지" 로 한다.
     핀 문서는 아무도 못 읽으므로, 해시를 훔쳐 오프라인에서 1만 번 돌리는 길이 막힌다.
     통과하면 그 자리에서 이 기기가 문서의 주인(ownerUid)이 된다. */
  function verifyPin(c, hash, uid) {
    return pinRef(c).update({ pinHash: hash, ownerUid: uid || null })
      .then(function () { return true; })
      .catch(function (e) {
        if (e && e.code === 'permission-denied') throw new Error('핀 번호가 틀렸어요.');
        /* 핀 문서가 없다 — 새로 만들어졌거나, 누가 몸통만 빈 껍데기로 선점해 둔 경우.
           이때는 지금 로그인한 사람이 핀을 정하며 주인이 된다 (처음 정한 핀이 임자). */
        if (e && e.code === 'not-found') {
          return pinRef(c).set({ pinHash: hash, ownerUid: uid || null }).then(function () { return true; });
        }
        throw e;
      });
  }

  function join(code, nick, pin, no) {
    const version = APP.version(), id = ++joinId;
    function validate() {
      if (id !== joinId || version !== APP.version()) throw new Error('연결을 취소했어요.');
      if (uid && uid !== myUid()) throw new Error('학생 계정으로 다시 연결해 주세요.');
    }
    var className = '';
    var c = { code: code, nick: nick };
    var uid = null;
    return needFirebase().then(function () {
      return signInAnon();
    }).then(function (u) {
      uid = u;
      validate();
      return db.collection('classes').doc(code).get();
    }).then(function (doc) {
      if (!doc.exists) throw new Error('학급코드를 찾을 수 없어요. 다시 확인해 주세요.');
      className = doc.data().name || '';
      return Promise.all([stuRef(c).get(), pinHash(code, nick, pin)]);
    }).then(function (r) {
      validate();
      var doc = r[0], hash = r[1];

      /* ---------- 처음 오는 학생 ---------- */
      if (!doc.exists) {
        var mk = function () {
          validate();
          var fresh = {
            no: no || null, points: 0, level: 1, days: {},
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          };
          return doc.ref.set(fresh)
            .then(function () { return pinRef(c).set({ pinHash: hash, ownerUid: myUid() || null }); })
            .then(function () { return fresh; });
        };
        if (!no) return mk();
        /* 같은 출석번호가 이미 다른 별명으로 등록돼 있으면 막는다.
           아이가 별명을 바꿔 적으면 계정이 둘로 갈라져 포인트·마을이
           쪼개진다 (2026-08-28 실제 사고). 번호를 다시 써야 하면
           교사가 대시보드에서 옛 별명을 지운 뒤에 가입하면 된다. */
        return db.collection('classes').doc(code).collection('students')
          .where('no', '==', no).limit(1).get()
          .then(function (qs) {
            if (!qs.empty) {
              throw new Error(no + '번은 이미 별명 「' + qs.docs[0].id
                + '」(으)로 등록돼 있어요. 그 별명으로 로그인해 주세요. 별명이나 핀을 잊었으면 선생님께 말씀드리세요.');
            }
            return mk();
          });
      }

      var d = doc.data();

      /* ---------- 예전 구조에서 넘어오는 학생 ----------
         핀 해시가 아직 본문에 들어 있다. 이번 로그인에서 하위 문서로 옮기고
         본문에서는 지운다. 학생·교사가 따로 할 일은 없다. */
      if (typeof d.pinHash === 'string') {
        if (d.pinHash !== '' && d.pinHash !== hash) throw new Error('핀 번호가 틀렸어요.');
        return pinRef(c).set({ pinHash: hash, ownerUid: myUid() || null })
          .then(function () {
            return doc.ref.update({
              pinHash: firebase.firestore.FieldValue.delete()
            });
          })
          .then(function () { return d; })
          .catch(function (e) {
            // 옮기다 실패해도 로그인은 되게 둔다 (다음에 다시 시도된다)
            console.warn('핀 옮기기 실패, 다음에 다시 시도합니다:', e && e.code);
            return d;
          });
      }

      /* ---------- 이미 새 구조인 학생 ---------- */
      return verifyPin(c, hash, myUid()).then(function () { return d; });
    }).then(function (d) {
      /* 별명이 곧 신원이다 — 로그인하면 그 별명의 기록 서랍으로 옮겨 앉는다.
         첫 화면에서 이름을 안 묻게 되면서, 다른 학생 서랍 위에 그대로
         로그인해 기록이 섞이는 일을 여기서 막는다. */
      validate();
      APP.switchStudent(nick, code);
      // 이 기기에 남아 있던 같은 학생 기록 (로그인 중이었거나, 연결을 끊기 직전 것)
      var prev = APP.rec.cloud || APP.rec.cloudLast;
      var mine = prev && prev.code === code && prev.nick === nick ? prev : null;
      APP.rec.cloud = {
        /* 번호는 서버 것을 우선한다 — 재로그인 때 번호를 잘못 적어도
           그라운드 전송이 엉뚱한 번호로 가지 않게 */
        code: code, nick: nick, no: d.no || no || null, className: className,
        points: d.points || 0, level: d.level || 1, pt: mine?.pt || null,
        // 마을(시즌)은 서버에도 두어서 다른 크롬북에서 로그인해도 이어진다
        season: d.season || null, past: d.past || null
      };
      /* 이 기기 기록이 서버보다 앞서 있으면 버리지 않는다.
         다른 크롬북에서 같은 별명으로 로그인하면 이 기기는 기록 주인 자격을
         잃고, 그 뒤 쌓인 포인트·마을은 이 기기에만 남는다. 예전엔 다시
         로그인하는 순간 서버 값으로 덮여 마을이 줄었다 (2026-11-20 15번 사고).
         서버는 늘 줄어들지 않는 값이므로 큰 쪽을 살리면 된다. */
      if (mine && (mine.points || 0) > (d.points || 0)) {
        var c2 = APP.rec.cloud;
        c2.points = mine.points;
        c2.level = mine.level || c2.level;
        c2.pt = mine.pt || null;
        var ms = mine.season, ss = d.season;
        if (ms && (!ss || (ms.key === ss.key && (ms.sp || 0) >= (ss.sp || 0)))) c2.season = ms;
        if (mine.past) c2.past = Object.assign({}, mine.past, d.past || {});
        setTimeout(function () {
          if (sess() !== c2) return;
          APP.toast('💾 이 컴퓨터에 있던 더 앞선 기록(' + c2.points + 'P)을 이어서 반에 올려요');
        }, 1500);
      }
      delete APP.rec.cloudLast;
      APP.profileChanged();
      if (!APP.rec.name) APP.rec.name = nick;
      APP.save();
      const ctx = state();
      ctx.day = d.days?.[ctx.date] || null;
      ctx.checked = Date.now();
      renderBadge();
      APP.show('home');
      if (hasActivity(REPORT.summarize(ctx.date))) sync();
      else ctx.sync = hasActivity(ctx.day) ? 'saved' : 'idle';
      fetchGameRule();         // 게임 열림 규칙도 받아 둔다
      return APP.rec.cloud;
    });
  }

  function leave() {
    const pending = ['error', 'busy', 'waiting', 'conflict', 'owner'].includes(state().sync);
    if (!confirm('학급 연결을 끊을까요?\n선생님에게 도착한 기록과 이 기기의 연습 기록은 남아요.' +
        (pending ? '\n반에 도착하지 않은 기록이 있을 수 있어요.' : ''))) return;
    // 서버에 못 올린 포인트가 있을 수 있다 — 다시 로그인할 때 join() 이 대조한다
    APP.rec.cloudLast = APP.rec.cloud;
    delete APP.rec.cloud;
    APP.profileChanged();
    APP.save();
    APP.show('home');
    APP.toast('반 연결을 끊었어요.');
  }

  /* =========================================================
     활동 → 포인트 적립 (app.js 가 기록할 때마다 불러 준다)
     ========================================================= */
  function onActivity(kind, entry) {
    var c = sess();
    if (!c) return;
    var today = APP.todayKey();
    if (!c.pt || c.pt.date !== today) c.pt = { date: today, earned: 0, first: true };

    var p = kind === 'practice' ? PT.practice : PT.game;
    if (kind === 'practice' && (entry.acc || 0) >= 95) p += PT.accBonus;
    if (c.pt.first) { p += PT.firstBonus; c.pt.first = false; }
    p = Math.max(0, Math.min(p, PT.dailyMax - c.pt.earned));   // 하루 상한

    var before = c.points || 0;
    var beforeLv = 1 + Math.floor(before / PT.perLevel);

    /* 마을은 시즌 포인트로 자란다 (3개월마다 마을만 새로 시작).
       평생 누적 c.points 와 레벨·게임 특전은 리셋되지 않는다.

       반드시 c.points 를 올리기 전에 부른다. 시즌제로 처음 넘어오는
       학생은 마을이 c.points 를 시작값으로 물려받는데, 순서가 뒤바뀌면
       이번에 받은 p 가 시작값에도 들어가 두 번 더해진다. */
    var spBefore = window.VILLAGE ? VILLAGE.addPoints(p) : 0;

    c.pt.earned += p;
    c.points = before + p;
    c.level = 1 + Math.floor(c.points / PT.perLevel);
    APP.save();

    if (window.VILLAGE) {
      VILLAGE.onPoints(spBefore, spBefore + p, {
        by: kind === 'game'
          ? (entry.name || '타자 게임')
          : (entry.title || MODE_LABEL[entry.mode] || '타자 연습')
      });
    }
    // 시즌 여정 — 과제 진행도를 센다 (마을 포인트가 붙은 뒤에)
    if (window.QUEST) QUEST.onActivity(kind, entry);
    if (c.level > beforeLv) {
      var lvNow = c.level;
      setTimeout(function () {
        if (sess() !== c) return;
        var perk = PERK_LIST.filter(function (x) { return x.lv === lvNow; })[0];
        APP.toast('🎉 레벨 ' + lvNow + '이 됐어요!' + (perk ? ' 새 특전 — ' + perk.label : ''));
      }, 2000);
    }
    if (p > 0) APP.toast('+' + p + ' 타자 포인트!  (모두 ' + c.points + 'P)');
    renderBadge();
    clearTimeout(syncTm);
    sync();
    return p;
  }

  /* =========================================================
     활동을 마치면 오늘 요약과 포인트를 전송한다. 복구 시에만 4초 대기.
     ========================================================= */
  var warnedOwner = false;      // 주인이 아니라는 알림 창은 한 번만
  var blocked = false;          // 서버가 이 기기의 기록을 받지 않는 중 — 다시 로그인해야 풀린다
  function scheduleSync() {
    clearTimeout(syncTm);
    syncTm = setTimeout(sync, 4000);
  }
  function summaryOf(s) {
    const byLevel = {};
    for (const lv in s.byLevel) {
      const row = s.byLevel[lv];
      byLevel[lv] = { n: row.n | 0, cpm: row.cpm | 0, acc: row.acc | 0 };
    }
    const miss = REPORT.missTop(s.miss, 5).map(t => ({ jamo: t.jamo, finger: t.finger, count: t.count | 0 }));
    return { sec: s.sec | 0, keys: s.keys | 0, err: s.err | 0, acc: s.acc | 0,
      cpm: s.cpm | 0, modes: s.modes, byLevel, miss };
  }

  function hasActivity(day) {
    return typingGoalMet.details(day, null).active;
  }

  function sameSummary(a, b) {
    if (!a || !b) return false;
    const fields = ['sec', 'keys', 'err', 'acc', 'cpm'];
    const modes = new Set([...Object.keys(a.modes || {}), ...Object.keys(b.modes || {})]);
    return fields.every(k => (a[k] || 0) === (b[k] || 0)) &&
      [...modes].every(k => (a.modes?.[k] || 0) === (b.modes?.[k] || 0));
  }

  // 다른 기기에서 오늘 먼저 올린 활동을 잃지 않도록, 이 기기의 앞부분과 일치할 때만 이어 쓴다.
  function includesPrevious(local, remote) {
    if (!hasActivity(remote) || sameSummary(local, remote)) return true;
    const counts = remote.modes || {};
    const games = counts.game || 0;
    const practices = Object.keys(counts).filter(k => k !== 'game').reduce((n, k) => n + counts[k], 0);
    if (practices + games <= 0 || local.practice.length < practices || local.games.length < games) return false;
    const prefix = { keys: 0, sec: 0, err: 0, cpm: 0, modes: {} };
    for (const a of local.practice.slice(0, practices).concat(local.games.slice(0, games))) {
      prefix.sec += a.sec || 0;
      prefix.keys += a.keys || 0;
      prefix.err += a.err || 0;
      prefix.cpm = Math.max(prefix.cpm, a.cpm || 0);
      const key = a.mode || 'game';
      prefix.modes[key] = (prefix.modes[key] || 0) + 1;
    }
    prefix.acc = Math.round(100 * prefix.keys / Math.max(1, prefix.keys + prefix.err));
    return sameSummary(prefix, remote);
  }

  function fail(ctx, seq, e) {
    if (!active(ctx) || seq !== writeSequence) return;
    blocked = e?.code === 'permission-denied';
    ctx.sync = blocked ? 'owner' : 'error';
    renderBadge();
    if (blocked && !warnedOwner) {
      warnedOwner = true;
      APP.toast('반에 보내려면 핀 번호로 다시 연결해 주세요.');
    }
  }

  function readProgress(ctx, d) {
    const c = ctx.student;
    ctx.day = d.days?.[ctx.date] || null;
    ctx.checked = Date.now();
    const newer = (d.points || 0) > (c.points || 0);
    const seasonAhead = d.season && (d.season.key === VILLAGE.seasonOf().key) &&
      (!c.season || c.season.key !== d.season.key || d.season.sp > c.season.sp);
    if (newer) {
      c.points = d.points;
      c.level = d.level || 1;
    }
    if (seasonAhead) c.season = d.season;
    if (d.past) c.past = Object.assign({}, c.past, d.past);
    if (newer || seasonAhead || d.past) APP.save();
  }

  // 확인한 학생·날짜·요약만 전송한다. 재시도에서 연습이나 적립을 재실행하지 않는다.
  async function sync() {
    const ctx = state(), c = ctx.student;
    if (!c) return;
    clearTimeout(syncTm);
    const now = ctx.date, seq = ++writeSequence;
    const current = () => active(ctx) && seq === writeSequence;
    const sum = REPORT.summarize(now);
    if (!hasActivity(sum)) return refresh();
    const day = summaryOf(sum);
    const payload = { no: c.no || null, points: c.points || 0, level: c.level || 1, days: { [now]: day } };
    if (c.season) payload.season = JSON.parse(JSON.stringify(c.season));
    if (c.past) payload.past = JSON.parse(JSON.stringify(c.past));
    ctx.sync = 'busy';
    STUDENT.updateState();
    try {
      await within(needFirebase(), 12000);
      if (!current()) return;
      const ref = stuRef(c), user = studentAuth.currentUser;
      if (!user?.isAnonymous) throw Object.assign(new Error('학생 계정 확인 필요'), { code: 'permission-denied' });
      const saveDay = queue => db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!current()) return null;
        if (user.uid !== myUid()) throw Object.assign(new Error('학생 계정 변경'), { code: 'permission-denied' });
        if (!snap.exists) throw Object.assign(new Error('학생 확인 필요'), { code: 'permission-denied' });
        const remote = snap.data(), previous = remote.days?.[now];
        if (!includesPrevious(sum, previous) || (remote.points || 0) > payload.points ||
            (remote.season && payload.season && remote.season.key === payload.season.key &&
              remote.season.sp > payload.season.sp)) return { conflict: remote };
        const unchanged = sameSummary(previous, day) && (remote.points || 0) === payload.points &&
          (remote.season?.key || '') === (payload.season?.key || '') &&
          (remote.season?.sp || 0) === (payload.season?.sp || 0) && (remote.no || null) === payload.no;
        if (unchanged) return { queued: false };
        tx.set(ref, payload, { merge: true });
        if (queue) tx.set(ref.collection('rewardQueue').doc(now),
          { uid: user.uid, queuedAt: firebase.firestore.FieldValue.serverTimestamp() });
        return { queued: queue };
      });
      // 핀 문서가 아직 없는 이전 계정은 기존과 같이 학습 기록만 저장할 수 있다.
      const outcome = await within(saveDay(!!user).catch(e => {
        if (e.code === 'permission-denied' && user && current()) return saveDay(false);
        throw e;
      }), 18000);
      if (!current() || !outcome) return;
      if (outcome.conflict) {
        readProgress(ctx, outcome.conflict);
        ctx.sync = 'conflict';
        return renderBadge();
      }
      ctx.day = day;
      ctx.checked = Date.now();
      ctx.sync = 'saved';
      blocked = false;
      renderBadge();
      // 지급 확인은 교사 영수증에서 한다. 실패 시 서버의 기존 복구 경로가 처리한다.
      if (outcome.queued) {
        user.getIdToken().then(token => {
          if (!active(ctx)) return;
          return fetch('/api/grownd', { method: 'POST', keepalive: true,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ action: 'automatic', code: c.code, nick: c.nick, date: now }) });
        }).catch(() => {});
      }
    } catch (e) { fail(ctx, seq, e); }
  }

  // 다른 기기의 원본 이력은 복원하지 않는다. 서버에서 확인한 오늘 합계와 표시용 마을만 반영한다.
  async function refresh() {
    const ctx = state(), c = ctx.student;
    if (!c) return;
    clearTimeout(syncTm);
    const seq = ++writeSequence;
    ctx.sync = 'waiting';
    STUDENT.updateState();
    try {
      const doc = await within(needFirebase().then(() => stuRef(c).get({ source: 'server' })), 12000);
      if (!active(ctx) || seq !== writeSequence) return;
      if (!doc.exists) throw Object.assign(new Error('학생 확인 필요'), { code: 'permission-denied' });
      if (doc.metadata?.fromCache) throw new Error('연결을 확인해 주세요.');
      const d = doc.data();
      readProgress(ctx, d);
      const local = REPORT.summarize(ctx.date);
      if (!hasActivity(local)) ctx.sync = hasActivity(ctx.day) ? 'saved' : 'idle';
      else if (!includesPrevious(local, ctx.day)) ctx.sync = 'conflict';
      else if (sameSummary(local, ctx.day) && (d.points || 0) >= (c.points || 0) &&
        (d.season?.sp || 0) >= (c.season?.sp || 0)) ctx.sync = 'saved';
      else scheduleSync();
      renderBadge();
      if (document.body.dataset.screen === 'village') VILLAGE.render();
    } catch (e) { fail(ctx, seq, e); }
  }

  /* =========================================================
     홈 화면 표시
     ========================================================= */
  function renderBadge() {
    var btn = $('btn-login'), badge = $('cloud-badge');
    if (!btn || !badge) return;
    var c = sess();
    btn.classList.toggle('alert', !!(c && blocked));
    const text = c ? (blocked ? '다시 연결' : UI.esc(c.className || '우리 반') + '<span class="nickname"> · ' + UI.esc(c.nick) + '</span>') : '우리 반 연결';
    btn.innerHTML = UI.icon('class', 21) + '<span>' + text + '</span>' + (c && !blocked ? UI.icon('down', 15) : '');
    badge.textContent = c ? c.nick + ' · 누적 ' + (c.points || 0) + 'P · 레벨 ' + (c.level || 1) : '혼자 연습 중';
    STUDENT.updateState();
    if (window.VILLAGE) VILLAGE.updateButton();
    if (window.GAMES && GAMES.paintGuestBar) GAMES.paintGuestBar();
    var pl = $('perk-line');
    if (pl) pl.textContent = perkLine();
  }

  /* =========================================================
     연결
     ========================================================= */
  function openModal() {
    // 같은 반 학생이 다시 로그인할 때 학급코드를 또 묻지 않는다
    var last = sess() || APP.rec.cloudLast;
    $('cloud-code').value = (last && last.code) || '';
    $('cloud-nick').value = APP.rec.name || '';
    $('cloud-pin').value = '';
    $('cloud-no').value = (last && last.no) || '';
    $('cloud-msg').textContent = '';
    if (!$('cloud-modal').open) $('cloud-modal').showModal();
    // 창이 열린 뒤 사용자가 옮긴 포커스를 다시 빼앗지 않도록 동기 처리한다.
    const first = ['cloud-code', 'cloud-nick', 'cloud-pin', 'cloud-no'].find(id => !$(id).value);
    $(first || 'cloud-pin').focus();
  }

  function submit() {
    var code = $('cloud-code').value.trim();
    var nick = $('cloud-nick').value.trim();
    var pin = $('cloud-pin').value.trim();
    const rawNo = $('cloud-no').value.trim();
    var no = /^\d{1,2}$/.test(rawNo) ? Number(rawNo) : null;
    var msg = $('cloud-msg');
    if (!/^\d{6}$/.test(code)) { msg.textContent = '학급코드 숫자 6자리를 적어 주세요.'; return; }
    if (!nick) { msg.textContent = '별명을 적어 주세요.'; return; }
    if (nick.includes('/') || /^\.\.?$|^__.*__$/.test(nick)) {
      msg.textContent = '다른 별명을 적어 주세요. 슬래시나 마침표만으로 된 별명은 쓸 수 없어요.';
      return;
    }
    if (!/^\d{4}$/.test(pin)) { msg.textContent = '핀 번호 숫자 4자리를 적어 주세요.'; return; }
    /* 출석번호는 필수 — 번호가 있어야 같은 아이가 별명을 바꿔
       계정을 두 개 만드는 것을 가입 단계에서 잡을 수 있다. */
    if (!no || no < 1 || no > 99) { msg.textContent = '출석번호를 적어 주세요.'; return; }

    var btn = $('cloud-ok');
    btn.disabled = true;
    msg.textContent = '연결하는 중…';
    const connecting = join(code, nick, pin, no), id = joinId;
    connecting.then(function (c) {
        if (id !== joinId) return;
        $('cloud-modal').close();
        APP.toast(c.className + ' · ' + c.nick + ' 이름표로 연결했어요.');
      })
      .catch(function (e) {
        if (id !== joinId) return;
        msg.textContent = e.code ? '연결하지 못했어요. 인터넷과 학급 정보를 확인해 주세요.' : e.message || '연결하지 못했어요.';
      }).finally(function () { if (id === joinId) btn.disabled = false; });
  }

  function init() {
    if (!$('btn-login')) return;
    // 연결 전에는 학급 참여, 연결 뒤에는 상태 확인과 연결 해제
    $('btn-login').onclick = function () {
      // 기록이 안 올라가는 중이면 끊지 말고 바로 다시 로그인 (join 이 이 기기 기록과 대조한다)
      if (sess() && blocked) { openModal(); return; }
      if (sess()) {
        const c = sess();
        UI.popup('우리 반 연결', '<p><b>' + UI.esc(c.className || '우리 반') + ' · ' + UI.esc(c.nick) +
          '</b> 이름표로 연습하고 있어요.</p><div class="callout">' + STUDENT.syncLine() +
          '</div><div class="popactions">' + UI.soft('disconnect', '연결 끊기') + UI.primary('dismiss', '계속 연습하기', 'check') + '</div>');
        $('choices').querySelector('[data-do="disconnect"]').onclick = () => { $('choices').close(); leave(); };
        return;
      }
      openModal();
    };
    $('cloud-ok').onclick = submit;
    function cancelJoin() {
      joinId++;
      $('cloud-pin').value = '';
      $('cloud-ok').disabled = false;
    }
    $('cloud-modal').addEventListener('cancel', cancelJoin);
    $('cloud-modal').addEventListener('close', function () { $('cloud-pin').value = ''; });
    $('cloud-cancel').onclick = function () { cancelJoin(); $('cloud-modal').close(); };
    ['cloud-code', 'cloud-nick', 'cloud-pin', 'cloud-no'].forEach(function (id) {
      $(id).addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !$('cloud-ok').disabled) { e.preventDefault(); submit(); }
      });
    });
    renderBadge();
    // 어제 하다 만 세션이 있으면 서버와 대조한 뒤 오늘 기록을 이어 올린다
    if (sess()) { refresh(); fetchGameRule(); }
    window.addEventListener('online', function () {
      if (sess()) { fetchGameRule(); if (state().sync === 'error') sync(); }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNeeded(); });
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    onActivity: onActivity, renderBadge: renderBadge, sync: sync, join: join,
    refresh, reset, state, openModal, fetchGameRule, refreshIfNeeded,
    perks: perks, gameGate: gameGate,
    /** Firestore 를 빌려 쓴다 (반 순위 등). SDK 를 아직 안 받았으면 그때 받는다. */
    db: function () { return needFirebase(); }
  };
})();
