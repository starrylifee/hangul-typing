/* =========================================================
   app.js — 화면 전환, 연습 엔진, 기록
   ========================================================= */
var APP = (function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'hangul_typing_v1';

  var MODE_NAME = {
    place: '자리 연습', word: '낱말 연습', short: '짧은 글',
    long: '긴 글', game: '타자 게임'
  };

  /* =========================================================
     기록
     ========================================================= */
  /* 사람이 낼 수 있는 한계 — 한글 타자 세계기록이 900타 남짓이다.
     이보다 큰 값은 실력이 아니라 계산이 튄 것으로 본다.
     ("1" 한 글자짜리 지문을 붙여넣어 1ms 만에 끝내면 60000타가 나왔다) */
  var MAX_CPM = 1000;
  var saved = true;
  var choice = null, lastResult = null, profileVersion = 0;
  var rec = load();

  function blank() {
    return { best: {}, games: {}, paste: '', name: '', days: {}, goals: null };
  }

  function load() {
    var r;
    try {
      var raw = localStorage.getItem(STORE_KEY);
      r = raw ? JSON.parse(raw) : blank();
    } catch (e) { r = blank(); }
    if (!r || typeof r !== 'object' || Array.isArray(r)) r = blank();
    // 예전 버전 기록에 없던 칸 채우기
    var b = blank();
    for (var k in b) if (r[k] === undefined) r[k] = b[k];
    scrub(r);
    return r;
  }

  /** 말이 안 되는 타수 기록을 걷어낸다 (예전 버전에서 새어 들어온 것들) */
  function scrub(r) {
    var n = 0;
    if (r && r.best) {
      for (var k in r.best) {
        if ((r.best[k].cpm | 0) > MAX_CPM) { delete r.best[k]; n++; }
      }
    }
    if (r && r.days) {
      for (var d in r.days) {
        var list = r.days[d] && r.days[d].practice;
        if (!list || !list.length) continue;
        var keep = list.filter(function (e) {
          return !e || (e.cpm | 0) <= MAX_CPM;
        });
        n += list.length - keep.length;
        r.days[d].practice = keep;
      }
    }
    return n;
  }

  /* ---------- 날짜별 학습 기록 ---------- */
  function todayKey(d) {
    d = d || new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function dayLog(key) {
    key = key || todayKey();
    if (!rec.days[key]) rec.days[key] = { practice: [], games: [], miss: {} };
    var d = rec.days[key];
    if (!d.practice) d.practice = [];
    if (!d.games) d.games = [];
    if (!d.miss) d.miss = {};
    return d;
  }

  // 하루 오타에는 기록 대상인 정규 회차만 한 번에 더한다.
  function commitMiss(miss) {
    var counts = dayLog().miss;
    Object.keys(miss).forEach(function (k) { counts[k] = (counts[k] || 0) + miss[k]; });
  }

  function logPractice(entry) {
    dayLog().practice.push(entry);
    save();
    return window.CLOUD ? CLOUD.onActivity('practice', entry) || 0 : 0;
  }

  function logGame(entry) {
    dayLog().games.push(entry);
    save();
    if (window.CLOUD) CLOUD.onActivity('game', entry);
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(rec)); saved = true; }
    catch (e) { saved = false; }
    return saved;
  }

  /* ---------- 학생별 기록 보관 ----------
     한 크롬북을 여러 학생이 번갈아 쓸 때를 대비해, 학생을 바꾸면
     지금 기록을 이름표를 붙여 보관해 두고 그 학생 것을 꺼내 온다. */
  var PROFILE_PREFIX = 'hangul_typing_profile_';

  // 이름표는 예전 저장소를 유지한다. 서로 다른 반에서 같은 별명을 쓸 때만 별도 보관한다.
  const classOf = p => (p?.cloud || p?.cloudLast)?.code || '';
  const classKey = (name, code) => 'hangul_typing_class_' + code + '_' + name;
  function stashCurrent() {
    if (!rec.name) return true;
    try {
      const previous = loadProfile(rec.name);
      const code = classOf(previous);
      if (code && code !== classOf(rec)) {
        localStorage.setItem(classKey(rec.name, code), JSON.stringify(previous));
      }
      localStorage.setItem(PROFILE_PREFIX + rec.name, JSON.stringify(rec));
      return true;
    } catch (e) { return false; }
  }

  function loadProfile(name, code) {
    try {
      const stored = JSON.parse(localStorage.getItem(PROFILE_PREFIX + name) || 'null');
      if (!code || classOf(stored) === code) return stored;
      const other = JSON.parse(localStorage.getItem(classKey(name, code)) || 'null');
      if (other && classOf(other) === code) return other;
      return classOf(stored) ? null : stored;
    } catch (e) { return null; }
  }

  /** 이 컴퓨터에 보관된 학생 이름들 (지금 쓰는 이름 포함) */
  function profileNames() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PROFILE_PREFIX) === 0) out.push(k.slice(PROFILE_PREFIX.length));
      }
    } catch (e) { }
    if (rec.name && out.indexOf(rec.name) < 0) out.push(rec.name);
    return out.sort();
  }
  /** 이 컴퓨터에 보관된 다른 학생 기록의 이상 타수도 한 번 훑어 지운다 */
  function scrubProfiles() {
    var names = profileNames(), n = 0;
    names.forEach(function (name) {
      if (name === rec.name) return;      // 지금 쓰는 기록은 load() 에서 이미 훑었다
      var p = loadProfile(name);
      if (!p) return;
      var c = scrub(p);
      if (!c) return;
      n += c;
      try { localStorage.setItem(PROFILE_PREFIX + name, JSON.stringify(p)); } catch (e) { }
    });
    return n;
  }

  /** 학생을 바꾼다. 이 컴퓨터에 보관된 그 학생 기록이 있으면 되살린다. */
  function switchStudent(name, code) {
    name = (name || '').trim();
    if (!name) return null;
    if (name === rec.name && (!code || !classOf(rec) || code === classOf(rec))) { save(); return { same: true, restored: false }; }
    if (!stashCurrent()) throw new Error('현재 이름표를 저장할 수 없어요. 저장 공간을 확인해 주세요.');
    var p = loadProfile(name, code);
    if (p) replaceRec(p);                  // 보관해 둔 그 학생 기록 복원
    else if (rec.name) replaceRec(null);   // 다른 학생이 쓰던 자리 → 새로 시작
    // 이름이 없던 기록은 이 학생 것으로 보고 그대로 잇는다
    rec.name = name;
    // 이름표만으로 이전 학생의 학급 연결을 되살리지 않는다.
    if (rec.cloud) { rec.cloudLast = rec.cloud; delete rec.cloud; }
    profileChanged();
    save();
    renderHome();
    return { same: false, restored: !!p };
  }

  function profileChanged() {
    profileVersion++;
    choice = null;
    lastResult = null;
    if (window.REPORT) REPORT.resetComment();
    if (window.CLOUD) CLOUD.reset();
    if (window.RANK) RANK.reset();
    ['vg-journey-list', 'vg-journey-head', 'home-review', 'post-name', 'post-scene'].forEach(id => $(id)?.replaceChildren());
    if (window.VILLAGE && VILLAGE.resetView) VILLAGE.resetView();
    $('result-body').replaceChildren();
    $('report-body').replaceChildren();
    $('paste-area').value = '';
  }

  function bestOf(key) { return rec.best[key] || null; }
  function putBest(key, cpm, acc) {
    var cur = rec.best[key];
    var isNew = !cur || cpm > cur.cpm;
    if (isNew) rec.best[key] = { cpm: cpm, acc: acc };
    save();
    return isNew;
  }
  /* 목록 주소는 공유할 수 있다. 연습과 결과는 현재 탭에서만 유지한다. */
  var cur = 'home', viewId = 0;
  var ROUTED = ['home', 'studentsel', 'gamesel', 'report', 'village', 'long'];
  var routes = { home: '연습', studentsel: '학생 작품관', gamesel: '타자 게임', report: '내 기록',
    post: '마을 엽서', long: '긴 글', village: '내 마을', game: '게임', play: '연습 중', result: '연습 결과' };

  function route(h, replace) {
    if (('#' + h) === location.hash || (!location.hash && h === 'home')) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', '#' + h);
  }

  function openReport() {
    REPORT.resetComment();
    show('report');
    REPORT.render();
  }

  function applyHash() {
    var p = location.hash.slice(1).split('/');
    if (cur === 'game') GAMES.stop();
    if (p[0] === 'game' && p[1] && GAMES.has(p[1])) return GAMES.start(p[1]);
    if (p[0] === 'studentsel') return GAMES.openStudent();
    if (p[0] === 'gamesel') return GAMES.openSelect();
    if (p[0] === 'village') return VILLAGE.open();
    if (p[0] === 'long') return renderLongList();
    if (p[0] === 'report') return openReport();
    show('home');
  }

  function show(name) {
    if ($('choices').open) $('choices').close();
    document.querySelector('.account-menu').open = false;
    document.querySelectorAll('.screen').forEach(el => el.classList.toggle('on', el.id === 's-' + name));
    cur = name;
    viewId++;
    document.body.dataset.screen = name;
    document.body.classList.toggle('light', name !== 'game');
    $('app-header').hidden = name === 'play' || name === 'game';
    const nav = ['studentsel', 'gamesel'].includes(name) ? 'games' : name === 'post' ? 'village' : ['long', 'result'].includes(name) ? 'home' : name;
    document.querySelectorAll('.mast nav button').forEach(el => {
      el.classList.toggle('on', el.dataset.page === nav);
      if (el.dataset.page === nav) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    document.title = name === 'home' ? '한글 타자 연습' : routes[name] + ' · 한글 타자 연습';
    if (ROUTED.includes(name)) route(name);
    if (name === 'home') renderHome();
    if (['home', 'report', 'result'].includes(name) && window.CLOUD) CLOUD.refreshIfNeeded();
    if (name === 'game') return;
    window.scrollTo(0, 0);
    const first = $('s-' + name).querySelector('[data-primary]');
    (first || $('main')).focus({ preventScroll: true });
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }

  /* =========================================================
     홈
     ========================================================= */
  function renderHome() {
    STUDENT.home();
    if (window.CLOUD) CLOUD.renderBadge();
  }

  function selected() {
    if (!choice) choice = LEARNING.lastChoice(rec.days);
    return choice;
  }

  function book() {
    const title = selected().title;
    if (title === '직접 넣은 글' && rec.paste) return { title, body: rec.paste };
    return DATA.LONG_TEXTS.find(t => t.title === title);
  }

  function recent() {
    if (lastResult && lastResult.date !== todayKey()) lastResult = null;
    return lastResult;
  }

  function startSelected() {
    const pick = selected();
    if (pick.mode !== 'long') return startPractice(pick.mode, pick.level);
    const text = book();
    if (text) startLong(text.title, text.body);
    else renderLongList();
  }

  function startReview() {
    const r = recent();
    if (!r?.review || r.reviewed) return show('home');
    const n = r.review.level;
    beginSession({ mode: 'review', level: DATA.getLevel(n), levelNo: n,
      title: '한 줄 복습', items: [r.review.words.join(' ')] });
  }

  function startPost(chapter) {
    const n = selected().level;
    beginSession({ mode: 'post', level: DATA.getLevel(n), levelNo: n, chapter,
      title: '마을 엽서', items: [LEARNING.POST_LINES[chapter][n - 1]] });
  }

  /* =========================================================
     긴글 선택
     ========================================================= */
  function renderLongList() {
    var grid = $('text-grid');
    grid.innerHTML = '';
    DATA.LONG_TEXTS.forEach(function (t, i) {
      var lines = t.body.split('\n').filter(function (l) { return l.trim(); });
      var chars = t.body.replace(/\s/g, '').length;
      var b = bestOf('long_' + t.title);
      var btn = document.createElement('button');
      btn.className = 'text-card';
      btn.innerHTML =
        '<span class="badge">' + t.tag + '</span>' +
        '<div class="t">' + t.title + '</div>' +
        '<div class="a">' + t.author + '</div>' +
        '<div class="n">' + lines.length + '줄 · ' + chars + '자' +
        (b ? ' · 최고 ' + b.cpm + '타' : '') + '</div>';
      btn.onclick = function () { startLong(t.title, t.body); };
      grid.appendChild(btn);
    });
    $('paste-area').value = rec.paste || '';
    show('long');
  }

  /* =========================================================
     자리 연습 문제 만들기
     ========================================================= */
  var CHO_LIST = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ',
    'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JUNG_LIST = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ',
    'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
  var JONG_LIST = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ',
    'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ',
    'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  function isVowel(j) {
    var c = j.charCodeAt(0);
    return c >= 0x314F && c <= 0x3163;
  }
  function compose(cho, jung, jong) {
    var ci = CHO_LIST.indexOf(cho), vi = JUNG_LIST.indexOf(jung),
      ti = JONG_LIST.indexOf(jong || '');
    if (ci < 0 || vi < 0 || ti < 0) return '';
    return String.fromCharCode(0xAC00 + (ci * 21 + vi) * 28 + ti);
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  /** 그 단계 자판으로 만들 수 있는 자모들 */
  function jamosOf(level) {
    var cons = [], vow = [];
    level.keyList.forEach(function (k) {
      var j = HG.KEYMAP[k];
      if (isVowel(j)) vow.push(j); else cons.push(j);
    });
    return { cons: cons, vow: vow };
  }
  function newJamosOf(level) {
    var cons = [], vow = [];
    (level.newKeys.length ? level.newKeys : level.keyList).forEach(function (k) {
      var j = HG.KEYMAP[k];
      if (isVowel(j)) vow.push(j); else cons.push(j);
    });
    return { cons: cons, vow: vow };
  }

  function repeatLine(jamos, times) {
    return jamos.map(function (j) {
      var s = ''; for (var i = 0; i < times; i++) s += j; return s;
    }).join(' ');
  }
  function mixLine(jamos, groups, per) {
    var out = [];
    for (var g = 0; g < groups; g++) {
      var s = '';
      for (var i = 0; i < per; i++) {
        var j = pick(jamos);
        // IME가 겹자모로 합치는 쌍(ㄹ+ㅁ→ㄻ 등)은 낱자 연습에서 나란히 두지 않는다
        for (var t = 0; t < 8 && s && HG.combines(s[s.length - 1], j); t++) j = pick(jamos);
        if (s && HG.combines(s[s.length - 1], j)) j = s[s.length - 1];
        s += j;
      }
      out.push(s);
    }
    return out.join(' ');
  }
  function syllableLine(consPool, vowPool, jongPool, count) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var jong = jongPool && jongPool.length && Math.random() < 0.55 ? pick(jongPool) : '';
      var s = compose(pick(consPool), pick(vowPool), jong);
      if (!s) { i--; continue; }
      out.push(s);
    }
    return out.join(' ');
  }

  /** 그 단계 자판으로 칠 수 있는 종성 목록 */
  function jongOf(level) {
    var out = [];
    for (var i = 1; i < JONG_LIST.length; i++) {
      if (HG.isTypableWith(compose('ㅇ', 'ㅏ', JONG_LIST[i]), level.keys)) out.push(JONG_LIST[i]);
    }
    return out;
  }

  function makePlaceDrills(level) {
    var all = jamosOf(level);
    var lines = [];

    // 7단계는 새로 배우는 자리가 없다 → 겹모음·겹받침 위주로 따로 구성
    if (!level.newKeys.length) {
      var hardVow = ['ㅘ', 'ㅙ', 'ㅚ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅢ'];
      var hardJong = 'ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ'.split('');
      lines.push(repeatLine(hardVow.slice(0, 4), 3));
      lines.push(repeatLine(hardVow.slice(4), 3));
      lines.push(syllableLine(all.cons, hardVow, null, 7));
      lines.push(syllableLine(all.cons, hardVow, null, 7));
      lines.push(syllableLine(all.cons, all.vow, hardJong, 6));
      lines.push(syllableLine(all.cons, all.vow, hardJong, 6));
      lines.push(mixLine(all.cons, 5, 4));
      lines.push(syllableLine(all.cons, all.vow, jongOf(level), 6));
      lines.push(syllableLine(all.cons, hardVow, hardJong, 5));
      return lines;
    }

    var fresh = newJamosOf(level);

    // 1) 새로 배우는 자리를 하나씩 반복
    if (fresh.cons.length) lines.push(repeatLine(fresh.cons, 4));
    if (fresh.vow.length) lines.push(repeatLine(fresh.vow, 4));

    // 2) 새 자리끼리 섞기
    if (fresh.cons.length >= 2) lines.push(mixLine(fresh.cons, 5, 4));
    if (fresh.vow.length >= 2) lines.push(mixLine(fresh.vow, 5, 3));

    // 3) 지금까지 배운 자리 전부 섞기
    if (all.cons.length >= 2) lines.push(mixLine(all.cons, 5, 4));
    if (all.vow.length >= 2) lines.push(mixLine(all.vow, 5, 3));

    // 4) 글자 만들기 — 받침 없이
    var consPool = fresh.cons.length ? fresh.cons : all.cons;
    var vowPool = all.vow.length ? all.vow : ['ㅏ'];
    if (all.cons.length && all.vow.length) {
      lines.push(syllableLine(consPool, vowPool, null, 7));
      lines.push(syllableLine(all.cons, all.vow, null, 7));
    }

    // 5) 받침 붙이기
    var jongs = jongOf(level).filter(function (j) { return j.length === 1; });
    if (all.cons.length && all.vow.length && jongs.length) {
      lines.push(syllableLine(all.cons, all.vow, jongs, 6));
      lines.push(syllableLine(consPool, vowPool, jongs, 6));
    }

    return lines;
  }

  /* =========================================================
     연습 세션
     ========================================================= */
  var S = null;   // 현재 세션

  function startPractice(mode, levelNo) {
    if (!['place', 'word', 'short'].includes(mode)) return;
    var level = DATA.getLevel(levelNo);
    levelNo = level.no;
    choice = { mode, level: levelNo };
    var items;
    if (mode === 'place') items = makePlaceDrills(level);
    else if (mode === 'word') {
      // 낱말은 한 줄에 5개씩 묶는다. 낱말 사이 스페이스가 한글 조합을 끊어 주므로
      // 입력창을 중간에 비울 필요가 없다.
      var ws = DATA.pickWords(levelNo, 30);
      items = [];
      for (var i = 0; i < ws.length; i += 5) items.push(ws.slice(i, i + 5).join(' '));
    } else {
      items = LEARNING.pickShortLines(levelNo);
    }
    beginSession({
      mode: mode, level: level, levelNo: levelNo,
      items: items, recKey: mode + '_' + levelNo,
      title: MODE_NAME[mode], allowed: level.keys
    });
  }

  /* =========================================================
     붙여넣은 지문 검사 — 연습할 만한 "글"인지 본다.
     "1" 한 글자나 "123123123…" 같은 장난 지문은 연습이 되지도 않고,
     한두 타에 끝나 타수가 몇만 타로 튀어 기록을 망가뜨린다.
     통과하면 null, 아니면 아이에게 보여 줄 이유를 돌려준다.
     ========================================================= */
  var PASTE_MIN = 50;        // 공백 뺀 최소 글자 수
  var PASTE_MIN_UNIQ = 15;   // 서로 다른 글자 최소 종류

  function isHangulChar(ch) {
    var c = ch.charCodeAt(0);
    return (c >= 0xAC00 && c <= 0xD7A3) || (c >= 0x3131 && c <= 0x318E);
  }

  /** 앞에서부터 짧은 토막이 되풀이될 뿐인 글인가 ("123123123…") */
  function isChunkRepeat(s) {
    var n = s.length;
    for (var len = 1; len <= 12 && len * 3 <= n; len++) {
      var unit = s.slice(0, len), ok = true;
      for (var i = len; i < n; i += len) {
        if (s.substr(i, len) !== unit.slice(0, Math.min(len, n - i))) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  function checkPaste(v) {
    var body = v.replace(/\s/g, '');
    if (body.length < PASTE_MIN) {
      return '글이 너무 짧아요. 공백을 빼고 ' + PASTE_MIN + '자 이상 넣어 주세요. (지금 ' + body.length + '자)';
    }
    var han = 0, uniq = {}, uniqN = 0;
    for (var i = 0; i < body.length; i++) {
      if (isHangulChar(body[i])) han++;
      if (!uniq[body[i]]) { uniq[body[i]] = 1; uniqN++; }
    }
    if (han < body.length / 2) {
      return '한글로 된 글을 넣어 주세요. 숫자나 기호만으로는 연습이 되지 않아요.';
    }
    if (uniqN < PASTE_MIN_UNIQ) {
      return '같은 글자만 되풀이되는 글이에요. 여러 글자가 나오는 글을 넣어 주세요.';
    }
    if (/(.)\1{3,}/.test(body)) {
      return '같은 글자를 네 번 이상 이어 붙인 곳이 있어요. 읽을 수 있는 글을 넣어 주세요.';
    }
    if (isChunkRepeat(body)) {
      return '같은 토막이 되풀이되는 글이에요. 읽을 수 있는 글을 넣어 주세요.';
    }
    return null;
  }

  function startLong(title, body) {
    const items = LEARNING.longLines(body);
    if (!items.length) { toast('연습할 글이 없어요.'); return; }
    choice = { mode: 'long', title, level: selected().level };
    beginSession({
      mode: 'long', level: null, levelNo: 0,
      items: items, recKey: 'long_' + title,
      title: title, allowed: null
    });
  }

  function beginSession(cfg) {
    if (S) clearInterval(S.timer);
    composing = false;
    S = {
      mode: cfg.mode, chapter: cfg.chapter, level: cfg.level, levelNo: cfg.levelNo,
      items: cfg.items, recKey: cfg.recKey, title: cfg.title,
      idx: 0,
      startAt: 0, endAt: 0,
      activeMs: 0,      // 실제 친 시간만 누적 (줄 사이 대기·읽는 시간 제외)
      wallMs: 0,        // 연습 시간 — 입력 사이 간격이 1분을 넘으면 자리 비움으로 보고 1분까지만 더한다
      lastEvt: 0,       // 마지막 입력 시각
      lineStart: 0,     // 지금 줄의 첫 키를 친 시각
      doneKeys: 0,      // 완료한 문제의 총 타건 수
      errors: 0,
      miss: {},         // 이번 연습에서 틀린 자리
      wasBad: false,
      locked: false,
      timer: null
    };

    const free = cfg.mode === 'review' || cfg.mode === 'post';
    $('play-mode').textContent = MODE_NAME[cfg.mode] || cfg.title;
    $('play-lv').textContent = cfg.level ? cfg.level.no + '단계 · ' + cfg.level.name : cfg.title;
    $('play-note').textContent = free ? '한 줄만 쳐요. 오늘 기록과 포인트는 그대로예요.' :
      '한글 자판을 쓰세요. 한 줄을 다 치면 자동으로 넘어가요.';
    $('live-stats').hidden = free;
    const input = $('typein');
    input.value = '';
    input.setAttribute('aria-invalid', 'false');
    show('play');
    renderItem();
    focusInput();
    S.timer = setInterval(updateStats, 250);
  }

  function focusInput() {
    var el = $('typein');
    el.focus();
    // 모바일 키보드는 사용자 동작 안에서 포커스가 이동해야 열린다.
  }

  function curItem() { return S.items[S.idx]; }

  function renderItem() {
    var item = curItem();
    if (item === undefined) return;

    var next = S.items[S.idx + 1];
    $('upnext').textContent = S.mode === 'post' ? VILLAGE.CHAPTERS[S.chapter].name + ' · 엽서 한 줄' :
      S.mode === 'review' ? '고쳐 친 자리를 떠올려요.' : next ? '다음 줄  ' + next.slice(0, 38) + (next.length > 38 ? '…' : '') : '마지막 줄';
    $('typebox').classList.toggle('dense', item.length > 21);
    $('line-text').textContent = item;
    $('target').scrollTop = 0;
    paintTarget('');
    guide('', HG.judge(item, ''));
    updateStats();
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /** 목표 글자를 한 글자씩 색칠 */
  function paintTarget(typed) {
    var item = curItem();
    var j = HG.judge(item, typed);
    var html = '';
    for (var i = 0; i < item.length; i++) {
      var ch = item[i];
      var cls = !j.ok && i === j.badFrom ? 'badchar' :
        i < j.charDone ? 'rightchar' : i === j.charDone ? 'nowchar' : '';
      html += '<span class="' + cls + '">' + esc(ch) + '</span>';
    }
    const target = $('target');
    target.innerHTML = html;
    // 여러 줄로 접힌 긴 지문은 현재 글자만 따라 움직인다.
    const marker = target.querySelector('.badchar, .nowchar');
    if (marker && target.scrollHeight > target.clientHeight) {
      const area = target.getBoundingClientRect(), ch = marker.getBoundingClientRect();
      if (ch.top < area.top || ch.bottom > area.bottom) target.scrollTop += ch.top - area.top - area.height / 3;
    }
    return j;
  }

  // 한글 IME 조합 중인지
  var composing = false;

  function guide(v, j) {
    const item = curItem(), key = j.complete ? 'Enter' : HG.textToKeys(item)[j.matched];
    const letter = item[j.charDone] || '';
    const latin = /^[a-z]$/i.test(letter);
    const light = j.ok && !latin ? key : '';
    if (S.lit !== light) {
      $('kb').innerHTML = UI.keyboard(S.levelNo || 7, light ? [light] : []);
      S.lit = light;
    }
    const extra = j.badFrom >= item.length;
    const advice = j.engMode ? '한/영 키를 눌러 한글로 바꾸고 영문을 지워요.' :
      extra ? '끝에 더 친 글자를 지워요.' :
      !j.ok ? '밑줄 친 곳부터 지우고 다시 쳐요.' :
      j.complete ? (S.idx + 1 === S.items.length ? 'Enter를 눌러 마쳐요.' : 'Enter를 눌러 다음 줄로 가요.') :
      key === ' ' ? '스페이스를 한 번 눌러요.' :
      latin ? '한/영 키로 영어로 바꿔요.' :
      !v ? '노란색 글자부터 쳐요.' : '';
    const hint = $('hintline');
    if (advice !== hint.textContent) hint.textContent = advice;
    $('typein').setAttribute('aria-invalid', !j.ok);
    const keyText = !j.ok ? 'Backspace' : key === ' ' ? '스페이스' : latin ? letter : HG.KEYMAP[key] || key;
    const finger = !j.ok ? '지우고 다시 쳐요' : latin ? '영문' : key === ' ' ? '엄지' : j.complete ? '줄 마치기' : UI.finger(key);
    $('finger-hint').innerHTML = '<b>' + UI.esc(keyText) + '</b><span>' + UI.esc(finger) + '</span>';
  }

  function onInput(event) {
    if (!S) return;
    var el = $('typein');
    if (S.locked) { el.value = ''; return; }

    var v = el.value;

    // 앞 줄에서 뒤늦게 넘어온 조합 잔여 글자를 걷어낸다
    // (IME가 ㄹ+ㅁ을 ㄻ으로 합쳐서 밀어 넣기도 하므로 글자가 아니라 키 단위로 비교)
    if (S.tail && performance.now() < S.tailUntil && event?.inputType === 'insertCompositionText') {
      var vk = HG.textToKeys(v).join('');
      if (!composing && v && S.tail.indexOf(vk) >= 0) {
        el.value = '';
        S.tail = '';
        return;
      }
      if (v && vk !== S.tail) S.tail = '';
    }

    if (!S.startAt && v.length) S.startAt = Date.now();
    // 타수는 줄마다 첫 키를 친 순간부터 잰다 — 다음 줄을 읽는 시간은 안 들어간다
    if (!S.lineStart && v.length) S.lineStart = Date.now();
    // 연습 시간 누적 — 켜 두고 자리를 비운 시간은 1분까지만 쳐 준다
    if (v.length && event?.type === 'input') {
      var nowMs = Date.now();
      if (S.lastEvt) S.wallMs += Math.min(nowMs - S.lastEvt, 60000);
      S.lastEvt = nowMs;
    }

    var j = paintTarget(v);

    // 오타 집계 — 틀린 상태로 "새로 진입"할 때만 1회
    if (!j.ok && !S.wasBad) {
      S.errors++;
      S.wasBad = true;
      // 이때 쳤어야 할 키가 곧 "틀린 자리"다
      var want = LEARNING.reviewKey(curItem(), j);
      if (want) S.miss[want] = (S.miss[want] || 0) + 1;
    }
    if (j.ok) S.wasBad = false;
    S.curMatched = j.matched;
    guide(v, j);

    if (j.complete) {
      // 조합이 아직 안 끝났으면 엔터(또는 조합 종료)를 기다린다
      if (composing) {
        updateStats();
      } else {
        advance(j.totalKeys);
      }
    } else {
      updateStats();
    }
  }

  /* 줄을 다 쳤을 때만 다음으로. 이 시점엔 조합이 끝나 있으므로
     입력창을 비워도 한글 IME 상태가 깨지지 않는다. */
  function advance(keys) {
    S.locked = true;
    S.doneKeys += keys;
    S.curMatched = 0;
    if (S.lineStart) { S.activeMs += Date.now() - S.lineStart; S.lineStart = 0; }

    // 한글 IME 가 조합 중이던 글자를 입력창을 비운 뒤에 밀어 넣는 일이 있다.
    // 방금 끝낸 줄의 꼬리 글자를 기억해 두었다가 걷어낸다.
    var lastLine = S.items[S.idx] || '';
    S.tail = HG.textToKeys(lastLine.slice(-2)).join('');
    S.tailUntil = performance.now() + 700;
    S.idx++;

    var el = $('typein'), advancing = S;
    el.value = '';
    setTimeout(function () {
      if (S !== advancing) return;
      el.value = '';
      S.locked = false;
      if (S.idx >= S.items.length) { finish(); return; }
      el.focus();
      renderItem();
    }, 0);
  }

  function updateStats() {
    if (!S) return;
    var typingMs = S.activeMs + (S.lineStart ? Date.now() - S.lineStart : 0);
    var keys = S.doneKeys + (S.curMatched || 0);
    var cpm = typingMs > 800 ? HG.calcCPM(keys, typingMs) : 0;
    var acc = keys + S.errors > 0
      ? Math.round(keys / (keys + S.errors) * 100) : 100;

    $('st-cpm').textContent = cpm;
    $('st-acc').textContent = acc + '%';
    $('st-prog').textContent = Math.min(S.idx + 1, S.items.length) + ' / ' + S.items.length;
    $('prog-bar').style.width = (S.idx / S.items.length * 100) + '%';
    S.cpm = cpm; S.acc = acc;
  }

  function finish() {
    if (!S) return;
    clearInterval(S.timer);
    const done = S;
    S = null;  // 중복 조합 종료나 빠른 Enter로 같은 회차가 다시 저장되지 않는다.
    $('typein').value = '';
    if (done.mode === 'post') return VILLAGE.finishPost(done.chapter, done.levelNo);
    if (done.mode === 'review') {
      const prev = recent();
      if (!prev) return show('home');
      prev.reviewed = true;
      STUDENT.result(prev);
      show('result');
      return;
    }
    const elapsed = done.wallMs || (done.startAt ? Date.now() - done.startAt : 1);
    const ms = done.activeMs || elapsed;
    const cpm = HG.calcCPM(done.doneKeys, ms), sec = Math.round(elapsed / 1000);
    const acc = Math.round(done.doneKeys / Math.max(1, done.doneKeys + done.errors) * 100);
    const excluded = LEARNING.excluded(done.doneKeys, ms, cpm);
    const counted = !excluded;
    const entry = {
      mode: done.mode, level: done.levelNo, title: done.title, cpm, acc,
      keys: done.doneKeys, err: done.errors, lines: done.items.length, sec, at: Date.now()
    };
    const before = VILLAGE.points();
    let earned = 0;
    const isNew = counted && putBest(done.recKey, cpm, acc);
    if (counted) {
      commitMiss(done.miss);
      earned = logPractice(entry);
    }
    const after = VILLAGE.points();
    const prize = VILLAGE.CHAPTERS.flatMap(c => c.items).find(x => x.p > before && x.p <= after);
    lastResult = {
      ...entry, isNew, date: todayKey(), best: bestOf(done.recKey), counted, excluded,
      review: counted ? LEARNING.recommendation(done.levelNo, done.miss) : null,
      reviewed: false, earned, bonus: Math.max(0, after - before - earned), prize
    };
    STUDENT.result(lastResult);
    show('result');
  }

  function discard() {
    if (S) clearInterval(S.timer);
    composing = false;
    S = null;
    $('typein').value = '';
  }

  function quitSession(restart = false) {
    if (!S || S.locked) return;
    if (S.startAt && !confirm((restart ? '처음부터 다시 할까요?' : '연습을 나갈까요?') +
        '\n지금 치는 내용은 기록에 더하지 않아요.')) {
      focusInput();
      return;
    }
    const prev = S;
    discard();
    if (restart) return beginSession(prev);
    if (prev.mode === 'post') return VILLAGE.resume();
    if (prev.mode === 'review' && recent()) {
      STUDENT.result(lastResult);
      return show('result');
    }
    show('home');
  }

  function followUp(action) {
    const r = recent();
    if (!r) return show('home');
    if (action === 'again') {
      if (r.mode !== 'long') return startPractice(r.mode, r.level);
      choice = { mode: 'long', level: selected().level, title: r.title };
      return startSelected();
    }
    if (action === 'next' && r.level > 0 && r.level < 7) return startPractice(r.mode, r.level + 1);
    if (r.mode === 'long') return renderLongList();
    if (r.mode === 'place') return startPractice('word', r.level);
    if (r.mode === 'word') return startPractice('short', r.level);
    if (r.level === 7) return startPractice('short', 7);
    choice = { mode: 'place', level: r.level + 1 };
    show('home');
  }

  function handleAction(event) {
    const control = event.target.closest('button[data-do]');
    if (!control || control.disabled) return;
    const [action, value] = control.dataset.do.split(':');
    const current = selected();
    switch (action) {
      case 'home': return show('home');
      case 'report': return $('btn-open-report').click();
      case 'village': return VILLAGE.open();
      case 'games': return GAMES.openStudent();
      case 'showgame': return GAMES.openStudent(value);
      case 'standard': return GAMES.openSelect();
      case 'dismiss': return $('choices').close();
      case 'start': return startSelected();
      case 'restart': return quitSession(true);
      case 'rejoin': return CLOUD.openModal();
      case 'save-local': {
        const ok = save();
        STUDENT.updateState();
        if (ok) {
          toast('이 기기에 기록을 저장했어요.');
          const target = document.querySelector('.screen.on [data-primary]') || $('main');
          target.focus({ preventScroll: true });
        } else {
          document.querySelector('.screen.on [data-do="save-local"]')?.focus();
          toast('아직 저장할 수 없어요. 창을 닫기 전에 PDF로 받아 두세요.');
        }
        return;
      }
      case 'resend': return CLOUD.sync();
      case 'refresh': return CLOUD.refresh();
      case 'rules': return CLOUD.fetchGameRule();
      case 'review': return startReview();
      case 'continue': case 'again': case 'next': return followUp(action);
      case 'change': return current.mode === 'long' ? renderLongList() : STUDENT.levels();
      case 'postchange': return STUDENT.levels(true);
      case 'postlevel':
      case 'level':
        $('choices').close();
        current.level = Number(value);
        if (action === 'postlevel') {
          VILLAGE.render();
          return;
        }
        break;
      case 'mode':
        if (value === 'long') return renderLongList();
        current.mode = value;
        break;
      default: return;
    }
    renderHome();
    $('practice-start').focus({ preventScroll: true });
  }

  /* =========================================================
     이벤트 연결
     ========================================================= */
  function init() {
    /* 예전 버전에서 새어 들어온 말도 안 되는 타수를 걷어낸다.
       (한 글자 지문으로 60000타가 최고기록에 박히던 버그 — 2026-09-01) */
    save();              // load() 에서 이미 훑은 내 기록을 저장에 반영
    scrubProfiles();     // 이 컴퓨터에 보관된 다른 학생 기록도

    UI.iconSlots();
    $('skip').onclick = e => {
      e.preventDefault();
      $('main').focus();
    };
    document.addEventListener('click', handleAction);
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.account-menu')) document.querySelector('.account-menu').open = false;
    });
    document.addEventListener('keydown', function (e) {
      const menu = document.querySelector('.account-menu');
      if (e.key === 'Escape' && menu.open && !e.isComposing) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    $('btn-import').onclick = () => $('pdf-upload').click();
    document.querySelectorAll('[data-go]').forEach(function (b) {
      b.onclick = function () { show(b.dataset.go); };
    });

    $('btn-play-exit').onclick = () => quitSession();
    var ti = $('typein');
    ti.addEventListener('input', onInput);
    ti.addEventListener('compositionstart', function () { composing = true; });
    ti.addEventListener('compositionend', function () {
      composing = false;
      const session = S, line = S?.idx;
      setTimeout(() => { if (S && S === session && line === S.idx && !composing) onInput(); }, 0);
    });
    ti.addEventListener('keydown', function (e) {
      if (e.isComposing || composing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); quitSession(); }
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) onInput(); }
    });
    ['paste', 'drop'].forEach(type => ti.addEventListener(type, function (e) {
      e.preventDefault();
      $('hintline').textContent = '위에 보이는 글을 한 글자씩 직접 쳐요.';
    }));
    // 연습 화면 아무 데나 누르면 입력창으로
    $('s-play').addEventListener('mousedown', function (e) {
      if (!e.target.closest('button,input')) {
        setTimeout(function () { $('typein').focus(); }, 0);
      }
    });

    $('btn-paste-go').onclick = function () {
      var v = $('paste-area').value.normalize('NFC').trim();
      var warn = $('paste-warn');
      var bad = !v ? '먼저 글을 붙여넣어 주세요' : checkPaste(v);
      if (warn) { warn.hidden = !bad; warn.textContent = bad || ''; }
      if (bad) { toast(bad); $('paste-area').focus(); return; }
      rec.paste = v; save();
      startLong('직접 넣은 글', v);
    };
    $('paste-area').addEventListener('input', function () {
      var warn = $('paste-warn');
      if (warn && !warn.hidden) warn.hidden = true;
    });

    $('btn-reset-rec').onclick = function () {
      if (!confirm('이 기기에서 지금 쓰는 이름표의 기록과 직접 넣은 글을 지울까요?\n다른 이름표와 선생님에게 도착한 기록은 남아요. 학급 연결은 끊겨요.')) return;
      // 보관해 둔 이 학생 기록도 함께 지운다
      if (rec.name) {
        try {
          const code = classOf(rec), oldCode = classOf(loadProfile(rec.name));
          if (!oldCode || oldCode === code) localStorage.removeItem(PROFILE_PREFIX + rec.name);
          if (code) localStorage.removeItem(classKey(rec.name, code));
        } catch (e) { toast('기록을 지우지 못했어요. 기기 설정을 확인해 주세요.'); return; }
      }
      replaceRec(null);
      show('home'); toast(saved ? '이 기기의 기록을 지웠어요.' : '기록을 지우지 못했어요.');
    };

    /* ---------- 학생 이름 ---------- */
    $('btn-student').onclick = function () { openNameModal(false); };
    $('btn-open-report').onclick = openReport;
    $('name-ok').onclick = submitName;
    $('name-later').onclick = function () { $('name-modal').close(); };
    $('name-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submitName(); }
    });

    renderHome();

    /* 주소에 적힌 화면으로 간다 — 새로고침해도 보던 게임이 그대로 뜬다.
       뒤로 가기·앞으로 가기도 이걸로 따라간다. */
    window.addEventListener('hashchange', function () {
      if (S) {
        if (S.startAt && !confirm('연습을 나갈까요? 지금 치는 내용은 기록에 더하지 않아요.')) {
          route(S.mode === 'post' ? 'village' : 'home', true);
          return focusInput();
        }
        discard();
      }
      if (document.querySelector('dialog[open]')) {
        route(ROUTED.includes(cur) ? cur : 'home', true);
        return;
      }
      applyHash();
    });
    applyHash();

    let pageDate = todayKey();
    function checkDay() {
      if (pageDate === todayKey()) return;
      pageDate = todayKey();
      REPORT.resetComment();
      if (lastResult?.date !== pageDate) lastResult = null;
      if (cur === 'home') renderHome();
      else if (cur === 'report') REPORT.render();
      else if (cur === 'result' && !lastResult) show('home');
      else if (cur === 'village') { VILLAGE.resetView(); VILLAGE.render(); }
      if (rec.cloud && window.CLOUD) {
        CLOUD.fetchGameRule();
        if (!['busy', 'saved', 'conflict'].includes(CLOUD.state().sync)) CLOUD.refresh();
      }
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay);
    setInterval(checkDay, 30000);

    /* 첫 화면에서 이름을 묻지 않는다 (2026-08-28 사고 후 옵션으로 바꿈).
       아이가 매번 손으로 적다 표기가 갈라져 기록이 쪼개졌다. 이제 신원은
       반 로그인(별명+핀)이 맡고, 로그인하면 별명이 이름 칸에 자동으로
       들어간다. 이름이 꼭 필요한 순간(PDF 리포트 내려받기)에만 묻는다.
       위 👤 버튼으로는 언제든 적거나 바꿀 수 있다. */
  }

  function openNameModal(forPdf) {
    const modal = $('name-modal');
    modal.dataset.purpose = forPdf ? 'pdf' : 'switch';
    $('name-modal-title').textContent = forPdf ? 'PDF에 쓸 별명을 정해요' : '누가 연습하나요?';
    $('name-later').textContent = '취소';
    $('name-ok').textContent = forPdf ? 'PDF 내려받기' : '이름표 쓰기';
    modal.querySelector('.modal-sub').textContent = forPdf
      ? '이 별명으로 지금 연습한 기록을 이 기기에 보관해요. PDF에 별명과 날짜별 기록이 들어가요.'
      : '이 기기에서 쓸 이름표예요. 전에 쓴 이름표를 고르면 그때의 기록을 불러와요. PDF에도 표시되니 별명을 써 주세요.';
    var box = $('name-profiles');
    if (box) {
      var names = forPdf ? [] : profileNames();
      box.hidden = !names.length;
      box.innerHTML = '';
      names.forEach(function (n) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'name-chip' + (n === rec.name ? ' cur' : '');
        b.textContent = n;
        b.onclick = function () { $('name-input').value = n; submitName(); };
        box.appendChild(b);
      });
    }
    var inp = $('name-input');
    inp.value = forPdf ? '' : (rec.name || '');
    $('name-feedback').textContent = '';
    $('name-modal').showModal();
    inp.focus();
    inp.select();
  }

  function submitName() {
    var name = $('name-input').value.trim();
    if (!name) { $('name-feedback').textContent = '이름표에 쓸 별명을 적어 주세요.'; $('name-input').focus(); return; }
    const forPdf = $('name-modal').dataset.purpose === 'pdf';
    if (forPdf && name !== rec.name && loadProfile(name)) {
      $('name-feedback').textContent = '이 별명에는 이미 다른 기록이 있어요. 지금 기록에 쓸 새 별명을 적어 주세요.';
      $('name-input').focus();
      return;
    }
    var prev = rec.name;
    var r;
    if (rec.cloud && name !== rec.name) {
      const pending = !['idle', 'saved'].includes(CLOUD.state().sync);
      if (!confirm('이름표를 바꾸면 이 기기에서 학급 연결이 풀려요. 다시 연결하려면 핀 번호가 필요해요.' +
          (pending ? '\n반에 아직 도착하지 않은 기록이 있을 수 있어요.' : ''))) return;
    }
    try { r = switchStudent(name); }
    catch (e) { $('name-feedback').textContent = e.message; return; }
    $('name-modal').close();
    if (!r.same) {
      if (cur === 'report') REPORT.render();
      else show('home');
    }
    if (forPdf && cur === 'report') {
      $('btn-pdf').click();
      return;
    }
    if (r.same) toast(name + ' 이름표로 계속 연습해요.');
    else if (r.restored) toast(name + ' 이름표의 기록을 불러왔어요.');
    else if (prev) toast(name + ' 이름표로 바꿨어요. 이전 기록도 이 기기에 남아요.');
    else toast(name + ' 이름표로 시작해요.');
  }

  /** rec 을 통째로 갈아끼운다. 다른 모듈이 잡고 있는 참조가 끊기지 않도록
      새 객체를 만들지 않고 같은 객체의 내용만 바꾼다. */
  function replaceRec(next) {
    var b = blank();
    for (var k in rec) delete rec[k];
    for (var k2 in b) rec[k2] = b[k2];
    // blank 에 없는 칸(imported·student 등)도 잃어버리지 않게 전부 옮긴다
    if (next) for (var k3 in next) rec[k3] = next[k3];
    scrub(rec);
    profileChanged();
    save();
  }

  return {
    init: init, show: show, toast: toast, route: route,
    rec: rec, save: save, replaceRec: replaceRec, switchStudent: switchStudent,
    askName: openNameModal,
    startPractice: startPractice, startLong: startLong,
    MODE_NAME: MODE_NAME,
    isVowel: isVowel, compose: compose,
    todayKey: todayKey, dayLog: dayLog,
    logPractice, logGame, startPost, choice: selected, book, lastResult: recent,
    profileChanged, viewId: () => viewId, version: () => profileVersion, saved: () => saved,
    bestOf: bestOf, renderHome: renderHome
  };
})();

document.addEventListener('DOMContentLoaded', function () {
  APP.init();
  GAMES.init();
});
