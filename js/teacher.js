/* =========================================================
   teacher.js — 교사 대시보드
   Google 로그인 → 반 만들기(학급코드) → 학생 현황 · 오늘의 목표 · 그라운드 연동
   ========================================================= */
(function () {
  'use strict';

  const staff = document.getElementById('staff-private');
  const $ = id => staff.querySelector('#' + id);
  const all = selector => staff.querySelectorAll(selector);
  const board = createClassBoard(staff, function () {
    if (me) renderStudents();
    $(curClass ? 'open-board' : me ? 'btn-new-class' : 'btn-google').focus({ preventScroll: true });
    if (me && curClass) checkBackupDue();
  });
  UI.iconSlots(staff);
  $('login-keys').innerHTML = UI.keyboard(1);
  if (!window.firebase?.auth || !firebase.firestore) {
    $('login-msg').textContent = '로그인을 준비하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
    $('btn-google').textContent = '다시 불러오기';
    $('btn-google').onclick = function () { location.reload(); };
    return;
  }
  if (!firebase.apps.length) firebase.initializeApp(FB_CONFIG);
  const auth = firebase.auth();
  const db = firebase.firestore();
  let filter = 'all', detailNick = null, readState = 'idle', watchId = 0;
  let lastRead = '', latestDate = todayKey(), receipts = [], receiptState = 'idle';

  var me = null;             // 로그인한 교사
  var classes = [];          // 내 반 목록 [{code, name, goal}]
  var curClass = null;       // 지금 보는 반
  var students = [];         // 지금 보는 반의 학생들
  var selDate = null;        // 학생 현황에서 보는 날짜 (기본 오늘)

  /* 서버에 남아 있는 말도 안 되는 타수는 화면에서 빼고 본다.
     한 글자짜리 지문("1")을 붙여넣으면 60000타가 기록되던 버그가 있었고,
     그 기록이 학생 기기에서 올라가 있다. 하나만 섞여도 반 그래프가
     통째로 납작해진다. 백업 파일은 원본 그대로 받는다. (2026-09-01) */
  var MAX_CPM = 1000;
  function scrubStudent(d) {
    var days = d.days || {};
    for (var k in days) {
      var day = days[k] || {};
      if ((day.cpm | 0) > MAX_CPM) day.cpm = 0;
      var bl = day.byLevel || {};
      for (var lv in bl) if ((bl[lv].cpm | 0) > MAX_CPM) bl[lv].cpm = 0;
    }
    return d;
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  function todayKey() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function show(login) {
    $('t-login').classList.toggle('on', login);
    $('t-main').classList.toggle('on', !login);
  }

  /* =========================================================
     로그인
     ========================================================= */
  function selectTab(tab) {
    all('.t-tab').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === tab);
      b.setAttribute('aria-pressed', b.dataset.tab === tab);
    });
    all('.t-pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + tab));
  }

  function clearClass() {
    stopClassWatch();
    curClass = null;
    students = [];
    detailNick = null;
    receipts = [];
    receiptState = readState = 'idle';
    lastRead = '';
    filter = 'all';
    all('dialog[open]').forEach(d => d.close());
    $('stu-rows').replaceChildren();
    $('td-body').replaceChildren();
    $('gr-issues').replaceChildren();
    $('td-title').textContent = $('gr-result').textContent = $('gr-saved').textContent = '';
    $('gr-key').value = $('gr-class').value = '';
    $('class-code').textContent = '------';
    fillGoalForm(null);
    fillGameForm(null);
  }

  function updateDate(date) {
    latestDate = todayKey();
    selDate = date && date <= latestDate ? date : latestDate;
    $('stu-date').max = latestDate;
    $('stu-date').value = selDate;
    $('gr-result').textContent = '';
    renderStudents();
  }

  function init() {
    $('btn-google').onclick = async function () {
      const provider = new firebase.auth.GoogleAuthProvider();
      $('login-msg').textContent = '';
      this.disabled = true;
      try {
        await auth.signInWithPopup(provider);
      } catch (e) {
        if (e.code === 'auth/popup-blocked') {
          try { await auth.signInWithRedirect(provider); }
          catch (_) { $('login-msg').textContent = '팝업을 허용한 뒤 다시 로그인해 주세요.'; }
        } else if (e.code !== 'auth/popup-closed-by-user') {
          $('login-msg').textContent = '로그인하지 못했어요. 인터넷 연결과 Google 계정을 확인해 주세요.';
        }
      } finally { this.disabled = false; }
    };
    $('btn-logout').onclick = function () {
      auth.signOut().catch(() => toast('로그아웃하지 못했어요. 다시 시도해 주세요.'));
    };
    auth.onAuthStateChanged(function (user) {
      if (me) board.update(null);
      clearClass();
      me = user && !user.isAnonymous ? user : null;
      classes = [];
      renderClassSelect();
      $('me-email').textContent = me?.email || '';
      selectTab('students');
      updateDate(todayKey());
      show(!me);
      if (me) loadClasses();
    });
    all('.t-tab').forEach(b => b.onclick = () => selectTab(b.dataset.tab));
    all('[data-filter]').forEach(b => b.onclick = function () {
      filter = b.dataset.filter;
      renderStudents();
    });
    $('open-board').onclick = () => { if (curClass) board.show(); };
    $('td-pin').onclick = () => { if (detailNick) resetPin(detailNick); };
    $('td-remove').onclick = () => { if (detailNick) removeStudent(detailNick); };

    /* 반 */
    $('btn-new-class').onclick = function () {
      $('newclass-name').value = '';
      $('newclass-msg').textContent = '';
      $('newclass-modal').showModal();
      setTimeout(function () { $('newclass-name').focus(); }, 30);
    };
    $('newclass-cancel').onclick = function () { $('newclass-modal').close(); };
    $('newclass-ok').onclick = createClass;
    $('newclass-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); createClass(); }
    });
    $('class-select').onchange = function () {
      selectClass(this.value);
    };
    $('btn-copy-code').onclick = function () {
      if (!curClass) return;
      if (!navigator.clipboard) { toast('학급코드를 직접 복사해 주세요.'); return; }
      navigator.clipboard.writeText(curClass.code).then(() => toast('학급코드를 복사했어요.'))
        .catch(() => toast('학급코드를 직접 복사해 주세요.'));
    };

    /* 학생 — 날짜를 고르면 그 날 기록으로 표·목표 판정이 바뀐다 */
    $('stu-date').onchange = function () { updateDate(this.value); };
    $('btn-today').onclick = () => updateDate(todayKey());
    $('btn-refresh').onclick = () => curClass ? loadStudents() : loadClasses();
    function rollDate() {
      if (todayKey() !== latestDate) updateDate(selDate === latestDate ? todayKey() : selDate);
    }
    window.addEventListener('focus', rollDate);
    setInterval(rollDate, 30000);

    /* 반 백업 */
    $('btn-backup').onclick = backupClass;
    $('backup-now').onclick = backupClass;
    $('backup-later').onclick = function () { $('backup-modal').close(); };
    $('td-close').onclick = function () { $('stu-modal').close(); };
    $('stu-modal').onclick = function (e) {
      if (e.target === this) this.close();
    };
    $('stu-modal').onclose = () => { detailNick = null; };

    /* 목표 */
    $('btn-save-goal').onclick = saveGoal;

    /* 게임 설정 */
    $('btn-save-game').onclick = saveGameCfg;
    all('#game-days .chip').forEach(function (b) {
      b.onclick = function () { b.setAttribute('aria-pressed', b.classList.toggle('sel')); };
    });

    /* 그라운드 */
    $('btn-save-grownd').onclick = saveGrowndCfg;
    $('btn-send-grownd').onclick = sendGrowndPoints;

  }

  /* =========================================================
     반
     ========================================================= */
  async function loadClasses(prefer) {
    const user = me;
    if (!user) return;
    readState = 'loading';
    renderStudents();
    try {
      const snap = await db.collection('classes').where('teacherUid', '==', user.uid).get();
      if (me !== user) return;
      classes = snap.docs.map(doc => {
        const d = doc.data();
        return { code: doc.id, name: d.name || doc.id, goal: d.goal || null, game: d.game || null };
      }).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
      renderClassSelect();
      if (classes.length) selectClass(classes.find(c => c.code === prefer)?.code || classes[0].code);
      else {
        clearClass();
        renderStudents();
        if (!board.active()) $('btn-new-class').click();
      }
    } catch (e) {
      if (me !== user) return;
      readState = 'error';
      renderStudents();
      toast('반 목록을 읽지 못했어요. 새로고침해 주세요.');
    }
  }

  function renderClassSelect() {
    var sel = $('class-select');
    sel.innerHTML = '';
    classes.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.code;
      o.textContent = c.name + ' (' + c.code + ')';
      sel.appendChild(o);
    });
  }

  function newCode() {
    // 0으로 시작하지 않는 6자리 숫자
    return String(100000 + Math.floor(Math.random() * 900000));
  }

  async function createClass() {
    const user = me, name = $('newclass-name').value.trim();
    if (!user || $('newclass-ok').disabled) return;
    if (!name) {
      $('newclass-name').value = '';
      $('newclass-name').reportValidity();
      return;
    }
    $('newclass-ok').disabled = true;
    try {
      const code = newCode(), ref = db.collection('classes').doc(code);
      await db.runTransaction(async tx => {
        if ((await tx.get(ref)).exists) throw new Error('duplicate');
        if (user !== me) throw new Error('cancel');
        tx.set(ref, { name, teacherUid: user.uid, teacherEmail: user.email || '',
          createdAt: firebase.firestore.FieldValue.serverTimestamp(), goal: null });
      });
      if (user !== me) return;
      $('newclass-modal').close();
      await loadClasses(code);
      toast('새 반을 만들었어요.');
    } catch (e) {
      if (user === me) $('newclass-msg').textContent = '반을 만들지 못했어요. 다시 시도해 주세요.';
    } finally { $('newclass-ok').disabled = false; }
  }

  function selectClass(code) {
    clearClass();
    curClass = classes.find(c => c.code === code) || null;
    if (!curClass) { renderStudents(); return; }
    $('class-select').value = code;
    $('class-code').textContent = code;
    fillGoalForm(curClass.goal);
    fillGameForm(curClass.game);
    loadGrowndCfg();
    loadStudents();
    checkBackupDue();
  }

  /* =========================================================
     반 백업 — 일주일에 한 번 모달로 챙긴다
     Firestore 무료 플랜은 자동 백업이 없다. 학생 문서가 지워지면
     되살릴 길이 없어서(2026-08-28 실제 사고), 반 전체를 JSON 으로
     교사 컴퓨터에 내려받아 둔다. 핀은 아무도 못 읽는 문서라 백업에
     안 들어간다 — 복구할 일이 생기면 핀은 초기화하면 된다.
     ========================================================= */
  var BK_KEY = 'hangul_typing_backup_';   // + 학급코드 = 마지막 백업 시각

  function backupClass() {
    if (!curClass) return;
    const selected = curClass;
    db.collection('classes').doc(selected.code).collection('students').get({source: 'server'})
      .then(function (snap) {
        if (curClass !== selected || board.active()) return;
        const stus = Object.create(null);
        snap.forEach(doc => {
          const item = doc.data();
          delete item.pinHash;
          stus[doc.id] = item;
        });
        var out = {
          savedAt: new Date().toISOString(),
          classCode: curClass.code, className: curClass.name || '',
          goal: curClass.goal || null, game: curClass.game || null,
          students: stus
        };
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
        a.download = '타자연습_백업_' + curClass.code + '_' + todayKey() + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        try { localStorage.setItem(BK_KEY + curClass.code, String(Date.now())); } catch (e) { }
        $('backup-modal').close();
        toast('반 전체 기록을 내려받았어요 (' + Object.keys(stus).length + '명)');
      })
      .catch(function () {
        if (curClass !== selected) return;
        $('backup-modal').close();
        toast('백업하지 못했어요. 연결을 확인한 뒤 반 백업을 눌러 주세요.');
      });
  }

  /** 반을 열 때 — 백업한 지 이레가 넘었으면 모달을 띄운다 */
  function checkBackupDue() {
    if (!curClass || board.active() || curClass.reminded) return;
    var last = 0;
    try { last = parseInt(localStorage.getItem(BK_KEY + curClass.code), 10) || 0; } catch (e) { }
    var days = (Date.now() - last) / 86400000;
    if (last && days < 7) return;
    curClass.reminded = true;
    $('backup-note').textContent =
      (last ? Math.floor(days) + '일 동안 백업하지 않았어요.' : '이 기기에서 아직 반 기록을 백업하지 않았어요.')
      + ' 학급 기록을 지우면 되돌리기 어려워요. 내려받은 JSON 파일에는 학생별 기록이 있으니 안전하게 보관해 주세요.';
    $('backup-modal').showModal();
  }

  /* =========================================================
     학생 현황
     ========================================================= */
  function loadStudents() { watchStudents(); }

  function metGoalOn(stu, date) {
    return typingGoalMet((stu.days || {})[date], curClass && curClass.goal);
  }

  function statusOf(s) {
    const day = s.days?.[selDate], info = typingGoalMet.details(day, curClass.goal);
    if (!info.active) return { state: 'empty', message: '기록 없음' };
    if (info.met === null) return { state: 'none', message: '목표 없음' };
    return { state: info.met ? 'done' : 'help', message: info.met ? '목표 달성' : info.reasons.join(' · ') };
  }

  /** 그 날짜 몫의 그라운드 점수를 이미 보냈는가.
      날짜별 기록(grSentDays)이 기본이고, 옛 필드(grSent — 마지막으로 보낸
      날짜 하나만 기억)도 같이 봐서 예전에 보낸 표시가 사라지지 않게 한다. */
  function sentOn(s, date) {
    return !!((s.grSentDays && s.grSentDays[date]) || s.grSent === date);
  }

  function renderStudents() {
    const counts = { all: students.length, empty: 0, done: 0, help: 0, none: 0 };
    const rows = students.map(s => {
      const status = statusOf(s);
      counts[status.state]++;
      return { s, ...status };
    });
    const today = selDate === todayKey(), ready = readState === 'ready';
    const g = curClass?.goal;
    if (curClass) board.update({ date: today ? '오늘' : selDate, goal: g,
      arrived: counts.all - counts.empty, met: counts.done, ready });
    if (board.active()) return;

    $('open-board').disabled = !curClass;
    $('btn-save-goal').disabled = !curClass || !!curClass.savingGoal;
    $('btn-save-game').disabled = !curClass || !!curClass.savingGame;
    $('btn-copy-code').disabled = $('btn-backup').disabled = !curClass;
    $('class-select').disabled = !classes.length;
    if (!curClass) $('btn-save-grownd').disabled = true;
    $('btn-send-grownd').disabled = !ready || !curClass || !!curClass.sending || receiptState !== 'ready';
    $('teacher-title').textContent = today ? '오늘의 학급 기록' : selDate + ' 기록';
    $('history-note').hidden = today;
    $('history-note').textContent = today ? '' : '지난 기록은 현재 목표와 비교해요. 실제 지급 내역은 학생별 상세에서 확인해 주세요.';
    $('goal-now').textContent = g ? typingGoalMet.describe(g) : '없음';
    const game = curClass?.game;
    $('game-now').textContent = !curClass ? '' : game?.on === false ? '닫힘' :
      game?.days?.length || game?.from ? '시간 지정' : '항상 열림';
    $('stu-count').textContent = ({
      loading: curClass ? '기록 확인 중' : '학급 확인 중',
      cached: '기기에 남은 기록 · 연결 확인 중',
      error: '연결 확인 필요',
      ready: lastRead + ' 확인 · 기록 도착 ' + (counts.all - counts.empty) + '명'
    })[readState] || '';
    if (!g && (filter === 'done' || filter === 'help')) filter = 'all';
    all('[data-filter]').forEach(b => {
      const k = b.dataset.filter;
      b.classList.toggle('selected', k === filter);
      b.setAttribute('aria-pressed', k === filter);
      b.disabled = !g && (k === 'help' || k === 'done');
      b.querySelector('b').textContent = b.disabled || !['ready', 'cached'].includes(readState) ? '—' : counts[k];
    });
    const tbody = $('stu-rows');
    tbody.replaceChildren();
    const visible = rows.filter(row => filter === 'all' || row.state === filter);
    $('stu-empty').hidden = visible.length > 0;
    $('stu-empty').textContent = readState === 'loading' ? '잠시만 기다려 주세요.' :
      readState === 'error' || readState === 'cached' ? '기록을 확인하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.' :
      !curClass ? '새 반을 만들면 학생 기록을 볼 수 있어요.' :
      !students.length ? '아직 연결한 학생이 없어요. 학생에게 학급코드를 알려 주세요.' : '이 조건에 맞는 학생이 없어요.';
    visible.forEach(({s, state, message}) => {
      const day = s.days?.[selDate] || {}, active = state !== 'empty';
      const tr = document.createElement('tr');
      tr.innerHTML = `<th scope="row"><button class="row-name"><span class="num">${esc(s.no || '—')}</span>${esc(s.nick)}</button></th>
        <td data-label="연습 시간">${active ? fmtMin(day.sec) : '—'}</td>
        <td data-label="정확도">${active && day.acc != null ? esc(day.acc) + '%' : '—'}</td>
        <td data-label="최고 타수">${active && day.cpm ? esc(day.cpm) + '타' : '—'}</td>
        <td class="status-cell ${state}">${state === 'done' ? UI.icon('circle', 20) : ''}${esc(message)}</td>
        <td><button class="iconbtn" aria-label="${esc(s.nick)} 상세">${UI.icon('right')}</button></td>`;
      tr.onclick = () => openDetail(s);
      tbody.appendChild(tr);
    });
    if ($('stu-modal').open) {
      const current = students.find(s => s.nick === detailNick);
      if (current) openDetail(current);
      else $('stu-modal').close();
    }
  }

  function esc(value) { return UI.esc(value); }

  /* =========================================================
     내 마을 — 학생이 이번 시즌에 얼마나 모았는지
     마을은 3개월마다 새로 시작한다. 시즌 포인트만 리셋되고
     평생 누적 포인트·레벨은 그대로 남는다.
     ========================================================= */
  function seasonPoints(s) {
    return LEARNING.seasonPoints(s, VILLAGE.seasonOf().key);
  }

  /** 학생 상세 안의 마을 칸 */
  function villageDetail(s) {
    if (!window.VILLAGE) return '';
    var sp = seasonPoints(s);
    var v = VILLAGE.summary(sp);

    var h = '<h4 class="td-h">내 마을 · ' + esc(VILLAGE.seasonOf().label)
      + ' <span class="dim">(3개월마다 마을을 새로 시작해요. 누적 포인트와 레벨은 유지해요)</span></h4>';
    h += '<div class="td-cards">' +
      tdCard('시즌 포인트', sp + 'P', '평생 ' + (s.points || 0) + 'P') +
      tdCard('모은 것', v.got + ' / ' + v.total + '개', v.chapter + '장 ' + v.chapterName) +
      tdCard('다음 목표', v.done ? '모두 완성' : v.nextName, v.done ? '🏆' : v.nextIn + 'P 남음') +
      tdCard('시즌 끝까지', VILLAGE.daysLeft() + '일', '') +
      '</div>';

    h += '<div class="vg-rep-chs">';
    VILLAGE.CHAPTERS.forEach(function (ch) {
      var got = ch.items.filter(function (m) { return sp >= m.p; }).length;
      var open = sp >= ch.from;
      h += '<div class="vg-rep-ch' + (got === ch.items.length ? ' done' : open ? '' : ' lock') + '">' +
        '<span class="i">' + (open ? ch.icon : '🔒') + '</span>' +
        '<span class="n">' + ch.no + '장 ' + esc(ch.name) + '</span>' +
        '<span class="bar"><i style="width:' + Math.round(got / ch.items.length * 100) + '%"></i></span>' +
        '<span class="c">' + got + '/' + ch.items.length + '</span>' +
        (got === ch.items.length ? '<span class="m">🏅</span>' : '') +
        '</div>';
    });
    h += '</div>';

    // 지난 시즌
    var pk = s.past ? Object.keys(s.past).sort().reverse() : [];
    if (pk.length) {
      h += '<p class="t-note">지난 시즌 — ' + pk.map(function (k) {
        var o = s.past[k], pv = VILLAGE.summary(o.sp || 0);
        return esc(o.label || k) + ' ' + esc(o.sp || 0) + 'P (' + pv.got + '/' + pv.total + '개)';
      }).join('   ·   ') + '</p>';
    }
    return h;
  }

  /* 핀은 아무도 못 읽는 하위 문서(auth/pin)에 있다.
     초기화는 해시를 빈 값으로 두는 것 — 그러면 다음에 넣은 핀이 새 핀이 된다.
     아직 예전 구조에 머무는 학생은 본문에도 핀이 남아 있어 둘 다 비운다. */
  function resetPin(nick) {
    if (!confirm(nick + ' 학생의 핀 번호를 초기화할까요?\n다음에 로그인할 때 새 핀을 정해야 해요.')) return;
    const ref = db.collection('classes').doc(curClass.code).collection('students').doc(nick);
    const batch = db.batch();
    batch.set(ref.collection('auth').doc('pin'), { pinHash: '', ownerUid: null }, { merge: true });
    batch.update(ref, { pinHash: firebase.firestore.FieldValue.delete() });
    manageStudent(batch, '핀을 초기화했어요.');
  }

  function removeStudent(nick) {
    if (!confirm(nick + ' 학생을 반에서 삭제할까요?\n서버에 저장한 기록은 지우면 되돌릴 수 없어요. 학생 기기의 기록은 그대로 남아요.')) return;
    const ref = db.collection('classes').doc(curClass.code).collection('students').doc(nick);
    const batch = db.batch();
    batch.delete(ref.collection('auth').doc('pin'));
    batch.delete(ref);
    manageStudent(batch, '학생을 학급에서 삭제했어요.');
  }

  async function manageStudent(batch, message) {
    const selected = curClass;
    $('stu-modal').close();
    try {
      await batch.commit();
      if (curClass === selected) toast(message);
    } catch (e) {
      if (curClass === selected) toast('변경하지 못했어요. 인터넷 연결과 권한을 확인해 주세요.');
    }
  }

  /* =========================================================
     학생 상세 — 서버에 쌓인 날짜별 기록을 리포트처럼 보여 준다
     ========================================================= */
  var MODE_LABEL = {
    place: '자리 연습', word: '낱말 연습', short: '짧은 글',
    long: '긴 글', game: '타자 게임'
  };

  function fmtMin(sec) { return typingGoalMet.time(sec); }

  function tdCard(k, v, sub) {
    return `<div class="td-card"><div class="k">${esc(k)}</div>
      <div class="v">${esc(v)}</div><div class="s">${esc(sub)}</div></div>`;
  }

  function receiptOn(s, date) {
    return receipts.find(r => r.date === date && +r.no === +s.no);
  }

  function receiptText(s) {
    if (sentOn(s, selDate)) return '지급 완료';
    if (!s.no) return '출석번호 없음';
    if (receiptState !== 'ready') return '지급 내역 확인 필요';
    const item = receiptOn(s, selDate);
    return item ? { sending: '처리 중', unknown: '거래 내역 확인 필요', rejected: '미지급 · 설정 확인',
      retry: '다시 시도할 예정' }[item.status] : '지급 기록 없음';
  }

  function openDetail(s) {
    detailNick = s.nick;
    var days = s.days || {};
    var dates = Object.keys(days).filter(k => /^\d{4}-\d\d-\d\d$/.test(k) && days[k]).sort();
    $('td-title').textContent = s.nick + (s.no ? ' · ' + s.no + '번' : '')
      + ' · ' + (s.points || 0) + 'P · Lv.' + (s.level || 1);

    const day = days[selDate], status = statusOf(s);
    var h = `<div class="detail-status"><b>${esc(selDate)} · ${esc(status.message)}</b>
      <span>그라운드 · ${esc(receiptText(s))}</span></div>
      <p class="t-note">${day ? fmtMin(day.sec) + ' · ' + esc(day.acc || 0) + '% · 최고 ' + esc(day.cpm || 0) + '타' : '연습 기록 없음'}
      ${curClass.goal ? ' / 현재 목표 ' + esc(typingGoalMet.describe(curClass.goal)) : ''}</p>`;
    h += villageDetail(s);
    if (!dates.length) {
      h += '<p class="t-empty" style="display:block">아직 반에 도착한 기록이 없어요.</p>';
    } else {
      var totSec = 0, totKeys = 0, best = 0;
      dates.forEach(function (k) {
        var d = days[k];
        totSec += d.sec || 0; totKeys += d.keys || 0;
        if ((d.cpm || 0) > best) best = d.cpm;
      });

      h += '<div class="td-cards">' +
        tdCard('연습한 날', dates.length + '일', dates[0].slice(5).replace('-', '/') + ' 부터') +
        tdCard('총 연습 시간', fmtMin(totSec), '') +
        tdCard('모두 친 글자', totKeys.toLocaleString() + '타', '') +
        tdCard('가장 빠른 타수', best + '타', '분당') +
        '</div>';

      /* 날짜별 최고 타수 그래프 (최근 21일) */
      var show = dates.slice(-21);
      var maxC = 1;
      show.forEach(function (k) { if ((days[k].cpm || 0) > maxC) maxC = days[k].cpm; });
      h += '<h4 class="td-h">날짜별 가장 빠른 타수</h4>';
      h += '<div class="bars' + (show.length > 12 ? ' many' : '') + '">';
      show.forEach(function (k) {
        var c = days[k].cpm || 0;
        var pct = Math.round(c / maxC * 100);
        h += '<div class="bar' + (k === todayKey() ? ' now' : '') + '">' +
          '<div class="bv">' + esc(c) + '</div>' +
          '<div class="bcol"><i style="height:' + Math.max(pct, 4) + '%"></i></div>' +
          '<div class="bd">' + k.slice(5).replace('-', '/') + '</div></div>';
      });
      h += '</div>';

      /* 최근 날짜별 표 */
      h += '<h4 class="td-h">최근 기록</h4>';
      h += '<table class="t-table"><thead><tr><th>날짜</th><th>연습</th>' +
        '<th>최고 타수</th><th>정확도</th><th>오타</th></tr></thead><tbody>';
      dates.slice(-10).reverse().forEach(function (k) {
        var d = days[k];
        h += '<tr><td>' + k + '</td>' +
          '<td>' + fmtMin(d.sec) + ' · ' + esc((d.keys || 0).toLocaleString()) + '타</td>' +
          '<td>' + esc(d.cpm || 0) + '타</td><td>' + esc(d.acc || 0) + '%</td>' +
          '<td>' + esc(d.err || 0) + '번</td></tr>';
      });
      h += '</tbody></table>';

      /* 다른 날의 오타를 현재 날짜의 기록으로 오해하지 않도록 날짜를 표시한다. */
      const dk = days[selDate]?.modes ? selDate : [...dates].reverse().find(date => days[date].modes);
      if (dk) {
        var d2 = days[dk];
        h += '<h4 class="td-h">' + dk + ' 자세히</h4>';
        h += '<div class="td-detail">';

        var mh = '';
        for (var m in d2.modes) {
          mh += '<li><b>' + esc(MODE_LABEL[m] || m) + '</b><span>' + esc(d2.modes[m]) + '번</span></li>';
        }
        h += '<div class="td-box"><h5>한 것</h5>' +
          (mh ? '<ul class="td-did">' + mh + '</ul>' : '<p class="dim">기록 없음</p>') + '</div>';

        var lh = '';
        var lvs = Object.keys(d2.byLevel || {}).sort(function (a, b) { return a - b; });
        lvs.forEach(function (lv) {
          var b = d2.byLevel[lv];
          lh += '<li><b>' + esc(lv) + '단계</b><span>' + esc(b.n) + '번 · ' + esc(b.cpm) + '타 · ' + esc(b.acc) + '%</span></li>';
        });
        h += '<div class="td-box"><h5>단계별</h5>' +
          (lh ? '<ul class="td-did">' + lh + '</ul>' : '<p class="dim">기록 없음</p>') + '</div>';

        var xh = '';
        (d2.miss || []).forEach(function (t) {
          xh += '<li><b>' + esc(t.jamo) + '</b><span>' + esc(t.finger) + ' · ' + esc(t.count) + '번</span></li>';
        });
        h += '<div class="td-box"><h5>자주 틀린 자리</h5>' +
          (xh ? '<ul class="td-did">' + xh + '</ul>' : '<p class="dim">눈에 띄는 것 없음</p>') + '</div>';

        h += '</div>';
      } else {
        h += '<p class="t-note">연습 종류와 자주 틀린 자리는 해당 항목을 기록한 날부터 볼 수 있어요.</p>';
      }
    }

    const scroll = $('stu-modal').open ? $('td-body').scrollTop : 0;
    $('td-body').innerHTML = h;
    $('td-body').scrollTop = scroll;
    if (!$('stu-modal').open) $('stu-modal').showModal();
  }

  /* =========================================================
     오늘의 목표
     ========================================================= */
  function fillGoalForm(g) {
    $('goal-text').value = (g && g.text) || '';
    $('goal-min').value = (g && g.min != null) ? g.min : 10;
    $('goal-acc').value = (g && g.acc != null) ? g.acc : 90;
    $('goal-cpm').value = (g && g.cpm != null) ? g.cpm : 0;
    $('goal-points').value = (g && g.points != null) ? g.points : 10;
    $('goal-saved').textContent = g
      ? '저장한 목표를 불러왔어요.'
      : '아직 목표를 정하지 않았어요.';
  }

  function saveGoal() {
    const selected = curClass;
    if (!selected || selected.savingGoal) return;
    for (const input of all('#pane-goal input')) if (!input.reportValidity()) return;
    var goal = {
      text: $('goal-text').value.trim(),
      min: Math.max(0, $('goal-min').value | 0),
      acc: Math.max(0, Math.min(100, $('goal-acc').value | 0)),
      cpm: Math.max(0, $('goal-cpm').value | 0),
      points: Math.max(1, Math.min(100, $('goal-points').value | 0))
    };
    selected.savingGoal = true;
    $('btn-save-goal').disabled = true;
    $('goal-saved').textContent = '저장 중';
    db.collection('classes').doc(selected.code).update({ goal })
      .then(function () {
        selected.goal = goal;
        if (!me || !classes.includes(selected)) return;
        checkToday(selected.code);
        if (curClass !== selected) return;
        $('goal-saved').textContent = '저장했어요. 다음에 바꿀 때까지 매일 적용해요.';
      })
      .catch(() => {
        if (curClass === selected) $('goal-saved').textContent = '저장하지 못했어요. 연결을 확인해 주세요.';
      })
      .finally(() => {
        selected.savingGoal = false;
        if (curClass === selected) renderStudents();
      });
  }

  /* =========================================================
     게임 설정 — 반 학생들의 게임 열림 여부·요일·시간(한국시간)
     ========================================================= */
  function fillGameForm(g) {
    $('game-on').checked = g ? g.on !== false : true;
    all('#game-days .chip').forEach(function (b) {
      var day = Number(b.dataset.day);
      b.setAttribute('aria-pressed', b.classList.toggle('sel', !!g?.days?.includes(day)));
    });
    $('game-from').value = (g && g.from) || '';
    $('game-to').value = (g && g.to) || '';
    $('game-saved').textContent = g ? '저장한 설정을 불러왔어요.' : '시간을 정하지 않아 항상 열려 있어요.';
  }

  function saveGameCfg() {
    const selected = curClass;
    if (!selected || selected.savingGame) return;
    var days = [];
    all('#game-days .chip.sel').forEach(function (b) {
      days.push(Number(b.dataset.day));
    });
    var from = $('game-from').value, to = $('game-to').value;
    if ((from && !to) || (!from && to)) {
      toast('여는 시간과 닫는 시간을 둘 다 정하거나, 둘 다 비워 주세요');
      return;
    }
    if (from && to && from >= to) {
      toast('여는 시간이 닫는 시간보다 빨라야 해요.');
      return;
    }
    var game = { on: $('game-on').checked, days: days, from: from, to: to };
    selected.savingGame = true;
    $('btn-save-game').disabled = true;
    $('game-saved').textContent = '저장 중';
    db.collection('classes').doc(selected.code).update({ game })
      .then(function () {
        selected.game = game;
        if (curClass === selected) $('game-saved').textContent = '저장했어요. 다음 게임을 시작할 때부터 적용해요.';
      })
      .catch(() => {
        if (curClass === selected) $('game-saved').textContent = '저장하지 못했어요. 연결을 확인해 주세요.';
      })
      .finally(() => {
        selected.savingGame = false;
        if (curClass === selected) renderStudents();
      });
  }

  /* 그라운드 설정은 담당 교사와 지급 서버만 읽는다. */
  var stopStudents, stopReceipts;
  async function rewardCall(payload) {
    var token = await auth.currentUser.getIdToken();
    var response = await fetch('/api/grownd', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(Object.assign({ action: payload.decision ? 'review' : 'manual' }, payload)) });
    var data = await response.json();
    if (!response.ok) throw new Error(data.error || '지급 서버에 연결하지 못했어요.');
    return { data: data };
  }

  async function checkToday(code) {
    try {
      var result = (await rewardCall({ code: code, action: 'catchup' })).data;
      var list = result.students || [];
      for (var i = 0; i < list.length; i += 4) {
        await Promise.all(list.slice(i, i + 4).map(nick => rewardCall({ code: code,
          action: 'catchup-one', nick: nick, date: result.date })));
      }
    } catch (e) { if (curClass && curClass.code === code) toast('오늘 지급 확인: ' + e.message); }
  }

  function stopClassWatch() {
    watchId++;
    if (stopStudents) stopStudents();
    if (stopReceipts) stopReceipts();
    stopStudents = stopReceipts = null;
  }

  function watchStudents() {
    const selected = curClass;
    if (!selected) return;
    const id = ++watchId;
    if (stopStudents) stopStudents();
    readState = 'loading';
    renderStudents();
    stopStudents = db.collection('classes').doc(selected.code).collection('students')
      .onSnapshot({ includeMetadataChanges: true }, function (snap) {
        if (curClass !== selected || !me || id !== watchId) return;
        readState = snap.metadata.fromCache || snap.metadata.hasPendingWrites ? 'cached' : 'ready';
        lastRead = new Date().toTimeString().slice(0, 5);
        students = snap.docs.map(function (doc) {
          const student = scrubStudent(doc.data());
          student.nick = doc.id;
          return student;
        }).sort(function (a, b) {
          return (a.no || 999) - (b.no || 999) || a.nick.localeCompare(b.nick, 'ko');
        });
        renderStudents();
      }, function () {
        if (curClass !== selected || !me || id !== watchId) return;
        readState = 'error';
        students = [];
        renderStudents();
      });
  }

  async function loadGrowndCfg() {
    var selected = curClass;
    var ref = db.collection('classes').doc(selected.code);
    $('gr-key').value = $('gr-class').value = $('gr-result').textContent = '';
    $('gr-mode-auto').checked = true;
    $('gr-saved').textContent = '설정을 읽는 중…';
    $('btn-save-grownd').disabled = true;
    $('gr-issues').replaceChildren();
    receiptState = 'loading';
    stopReceipts = ref.collection('growndRewards').where('status', 'in', ['sending','unknown','rejected','retry'])
      .onSnapshot({ includeMetadataChanges: true }, function (snap) {
        if (curClass !== selected || !me) return;
        receiptState = snap.metadata.fromCache ? 'cached' : 'ready';
        receipts = snap.docs.map(doc => doc.data());
        renderRewardIssues(selected.code, snap.docs);
        renderStudents();
      }, function () {
        if (curClass !== selected) return;
        receiptState = 'error';
        $('gr-result').textContent = '지급 내역을 읽지 못했어요. 페이지를 새로고침해 주세요.';
        renderStudents();
      });
    try {
      var snap = await ref.collection('integrations').doc('grownd').get({ source: 'server' });
      if (curClass !== selected || !me) return;
      var cfg = snap.data() || {};
      if (!snap.exists) {
        try { cfg = JSON.parse(localStorage.getItem('grownd_' + selected.code) || '{}') || {}; } catch (e) {}
      }
      $('gr-key').value = cfg.apiKey || '';
      $('gr-class').value = cfg.classId || '';
      $(cfg.mode === 'manual' ? 'gr-mode-manual' : 'gr-mode-auto').checked = true;
      $('gr-saved').textContent = snap.exists ? (cfg.mode === 'auto' ? '자동 지급 중' : '수동 지급 중')
        : cfg.apiKey ? '이 기기의 기존 설정을 불러왔어요. 학급에 한 번 저장해 주세요.' : '아직 연결하지 않았어요.';
      $('btn-save-grownd').disabled = false;
    } catch (e) {
      if (curClass === selected) $('gr-saved').textContent = '설정을 읽지 못했어요. 새로고침해 주세요.';
    }
  }

  async function saveGrowndCfg() {
    var selected = curClass;
    if (!selected) return;
    var cfg = { apiKey: $('gr-key').value.trim(), classId: $('gr-class').value.trim(),
      mode: $('gr-mode-auto').checked ? 'auto' : 'manual' };
    if (!cfg.apiKey || !cfg.classId) { toast('API 키와 그라운드 학급 ID를 입력해 주세요.'); return; }
    $('btn-save-grownd').disabled = true;
    try {
      await db.collection('classes').doc(selected.code).collection('integrations').doc('grownd').set(cfg);
      if (cfg.mode === 'auto') checkToday(selected.code);
      try { localStorage.removeItem('grownd_' + selected.code); } catch (e) {}
      if (curClass === selected) $('gr-saved').textContent = cfg.mode === 'auto' ? '저장했어요. 자동으로 보내요.' : '저장했어요. 버튼을 눌러 보내세요.';
    } catch (e) {
      if (curClass === selected) $('gr-saved').textContent = '저장하지 못했어요. 연결과 입력한 설정을 확인해 주세요.';
    } finally { if (curClass === selected) $('btn-save-grownd').disabled = false; }
  }

  function renderRewardIssues(code, docs) {
    var panel = $('gr-issues');
    panel.replaceChildren();
    docs.forEach(function (doc) {
      var item = doc.data();
      var row = document.createElement('div');
      var labels = { sending: '처리 중', unknown: '그라운드 지급 내역 확인 필요',
        retry: '요청이 몰려 대기 중', rejected: '미지급 · 연동 설정과 출석번호를 확인해 주세요' };
      row.textContent = item.date + ' · ' + item.no + '번 · ' + item.points + '점 · ' + labels[item.status] + ' ';
      if (item.status === 'sending') row.append('5분 넘게 처리 중이면 거래 내역을 확인해 주세요. ');
      if (item.status === 'unknown' || item.status === 'sending') {
        ['paid', 'unpaid'].forEach(function (decision) {
          var button = document.createElement('button');
          button.className = 'btn ghost sm';
          button.textContent = decision === 'paid' ? '지급 확인' : '미지급 확인';
          button.onclick = async function () {
            if (!confirm('그라운드에서 해당 날짜와 학생의 내역을 확인했나요? ' + button.textContent + '으로 기록해요.')) return;
            try {
              await rewardCall({ code: code, receipt: doc.id, attempt: item.attempt, decision: decision });
              toast(decision === 'paid' ? '지급 완료로 표시했어요.' : '해당 날짜를 선택해 다시 지급할 수 있어요.');
            } catch (e) { toast(e.message); }
          };
          row.appendChild(button);
        });
      }
      panel.appendChild(row);
    });
  }

  async function sendGrowndPoints() {
    var selected = curClass, date = selDate;
    if (!selected?.goal) { toast('먼저 활동 목표를 저장해 주세요.'); return; }
    if (selected.sending || readState !== 'ready' || receiptState !== 'ready') return;
    const waiting = s => ['unknown', 'sending'].includes(receiptOn(s, date)?.status);
    const eligible = students.filter(s => s.no && metGoalOn(s, date) && !sentOn(s, date));
    const targets = eligible.filter(s => !waiting(s));
    const held = eligible.length - targets.length;
    const note = held ? '처리 중이거나 거래 내역 확인이 필요한 ' + held + '명은 제외했어요.' : '';
    if (!targets.length) {
      $('gr-result').textContent = date + '에 새로 지급할 학생이 없어요. ' + note;
      return;
    }
    if (!confirm(date + ' 목표 달성 학생 ' + targets.length + '명에게 ' + selected.goal.points + '점씩 보낼까요?' +
        (note ? '\n' + note : ''))) return;
    var btn = $('btn-send-grownd');
    btn.disabled = selected.sending = true;
    var done = 0, messages = [];
    var labels = { unknown: '지급 내역 확인 필요', sending: '처리 중', retry: '잠시 후 재시도',
      rejected: '연동 설정 확인', disabled: '연동 설정 필요', ineligible: '목표 미달', 'no-number': '출석번호 없음',
      'invalid-points': '목표 점수 확인' };
    try {
      for (var s of targets) {
        if (curClass !== selected || !me) break;
        if (receiptState !== 'ready' || readState !== 'ready') {
          messages.push('연결을 확인한 뒤 지급 내역을 다시 살펴보세요.');
          break;
        }
        if (waiting(s)) { messages.push(s.no + '번 지급 내역 확인 필요'); continue; }
        var result = await rewardCall({ code: selected.code, nick: s.nick, date: date });
        if (result.data.status === 'sent') done++;
        else messages.push(s.no + '번 ' + (labels[result.data.status] || '확인 필요'));
      }
    } catch (e) { messages.push(e.message); }
    finally {
      selected.sending = false;
      if (curClass === selected) {
        if (date === selDate) $('gr-result').textContent = date + ' 지급 완료 ' + done + '명. ' + [note, ...messages].filter(Boolean).join(' · ');
        renderStudents();
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
