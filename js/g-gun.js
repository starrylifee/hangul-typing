/* g-gun.js — 장전하고 쏘세요 (기획 · 평범한 사람들)
   game_vibe/20260818105033.pdf 의 규칙과 그림을 그대로 옮겼다.

   규칙(원문) 그대로 옮긴 자리
     1. 대기시간 5초를 기다리고 시작한다              → WAIT / step()
     2. 낱말을 써서 총을 장전한다                     → hit()  (낱말 하나 = 총알 하나)
     3. 움직이는 캐릭터를 마우스로 맞춘다.
        맞추면 돈과 점수를 준다                       → onFire() / MONEY_PER_HIT
     4. 맞출수록 더 빨라진다                          → MON_SPEED_UP
     5. 제한시간은 67초다                             → TIME
     6. 끝                                            → finish()
     · 맞출 때마다 100원. 돈으로 한 탄창에 총알이
       더 많은 총을 산다                              → GUNS (3발 무료/5발 5000원/6발 10000원)
     · 랜덤 스킨 뽑기 (꽝 없음) 커먼80 레어50
       에픽30 레전더리0.67                            → RARITY (가중치로 읽었다)
     ※ "총과 다른 색의 탄창을 입력하면 점수가 깎인다" 는 글씨가 겹쳐 판독이 안 되어 넣지 않았다.

   돈과 산 총은 판이 끝나도 남는다 → APP.rec.gunShop
   ========================================================= */
(function () {
  'use strict';
  var A = GAMES.api;

  /* ---------- 기획서 수치 (그대로) ---------- */
  var WAIT = 5;                 // 규칙 1 — 대기시간 5초
  var TIME = 67;                // 규칙 5 — 제한시간 67초
  var MONEY_PER_HIT = 100;      // 맞출 때마다 100원

  var GUNS = [
    { id: 'basic', name: '기본 총', ammo: 3, price: 0 },
    { id: 'mid', name: '중간 총', ammo: 5, price: 5000 },
    { id: 'last', name: '마지막 총', ammo: 6, price: 10000 }
  ];
  /* 기획서의 80 / 50 / 30 / 0.67 은 합이 100이 아니라 가중치로 읽었다 */
  var RARITY = [
    { id: 'common', name: '커먼', w: 80, color: '#9fb2c9' },
    { id: 'rare', name: '레어', w: 50, color: '#5ad4e6' },
    { id: 'epic', name: '에픽', w: 30, color: '#c58cff' },
    { id: 'legend', name: '레전더리', w: 0.67, color: '#ffcc5c' }
  ];

  /* ---------- 기획서에 없어서 정한 값 ---------- */
  /* 장전 하나에 20원.
     기획서는 "맞출 때마다 100원" 이라고 했지 "장전은 0원" 이라고 하지 않았다.
     100원은 그대로 두고, 아이가 계속 하는 일(낱말 치기)에 값을 붙인다.
     이게 없으면 한 판 300원 → 중간 총(5000원) 이 17판째라 캠프 안에 못 산다. */
  var MONEY_PER_LOAD = 20;
  var FULL_MAG_SCORE = 50;      // 탄창이 꽉 찼는데 또 장전하면 점수로 바꿔 준다
  var DRAW_COST = 500;          // 스킨 한 번 뽑는 값 (1000원은 레전더리가 평균 25만원이라 너무 멀었다)
  var PITY = 20;                // 천장 — 20번 뽑는 동안 레전더리가 없으면 그 다음은 확정
  var DUP_BACK = 250;           // 이미 가진 스킨이 나오면 돌려주는 돈 (꽝 없음이라서 · 뽑기값의 반)
  var HIT_SCORE = 100;          // 몬스터를 맞혔을 때 점수 (낱말 점수는 장전할 때 따로)
  var MON_SPEED0 = 12;          // 몬스터 처음 속도 (판 너비 %/초)
  var MON_SPEED_UP = 2.2;       // 규칙 4 — 한 번 맞힐 때마다 빨라지는 정도
  var MON_SPEED_MAX = 52;
  var WIN_HITS = 5;             // 이만큼 맞히면 "잘했어요"

  /* 단계 표 색 (기획서 시작 화면의 칸 색 그대로) */
  var LV_COLOR = ['', '#4aa3ff', '#3ec8e0', '#5ed17a', '#ffd94a', '#ff9a3c', '#ff6b8a', '#b9722e'];

  /* ---------- 스킨 (총 색) ---------- */
  var SKINS = {
    common: [
      { id: 'c1', name: '무쇠', c1: '#98a6b8', c2: '#5d6775' },
      { id: 'c2', name: '모래', c1: '#dcc79c', c2: '#a8905f' },
      { id: 'c3', name: '수풀', c1: '#9ccb8f', c2: '#5e8a58' }
    ],
    rare: [
      { id: 'r1', name: '바다', c1: '#79dcef', c2: '#2f89a8' },
      { id: 'r2', name: '자수정', c1: '#b79cf0', c2: '#6d4fb8' }
    ],
    epic: [
      { id: 'e1', name: '번개', c1: '#ffe98a', c2: '#c78a12' },
      { id: 'e2', name: '장미', c1: '#ff9ec4', c2: '#c03d78' }
    ],
    legend: [
      { id: 'l1', name: '황금 용', c1: '#ffe08a', c2: '#c9821a' }
    ]
  };
  var ALL_SKINS = {};
  (function () {
    for (var k in SKINS) {
      for (var i = 0; i < SKINS[k].length; i++) {
        var s = SKINS[k][i];
        s.rar = k;
        ALL_SKINS[s.id] = s;
      }
    }
  })();

  /* =========================================================
     저장 — 돈·산 총·스킨은 판을 넘어 남는다 (내 전용 키만 쓴다)
     ========================================================= */
  function shop() {
    if (!APP.rec.gunShop) APP.rec.gunShop = {};
    var s = APP.rec.gunShop;
    if (typeof s.money !== 'number') s.money = 0;
    if (!s.gun) s.gun = 'basic';
    if (!s.owned || !s.owned.length) s.owned = ['basic'];
    if (!s.skins) s.skins = [];
    if (!s.skin) s.skin = '';
    if (typeof s.pity !== 'number') s.pity = 0;   // 천장 — 레전더리 없이 뽑은 횟수
    if (!s.best) s.best = { score: 0, acc: 0 };
    return s;
  }
  function saveShop() { APP.save(); }

  function gunOf(id) {
    for (var i = 0; i < GUNS.length; i++) if (GUNS[i].id === id) return GUNS[i];
    return GUNS[0];
  }
  function skinColors() {
    var s = shop();
    var sk = ALL_SKINS[s.skin];
    return sk ? [sk.c1, sk.c2] : [art.gold, '#536696'];
  }

  var art = STUDENT_ART;
  function gunSvg(cls, c1, c2) {
    return art.svg(art.at(0,0,1,art.blaster(c1,c2),12),'-66 -51 135 130',cls);
  }

  var G, C;

  /* =========================================================
     시작 화면 (기획서 3쪽 왼쪽) — 총 그림 · 제목 · PLAY · 상점 · 단계 표 1~7
     ========================================================= */
  var curLevel = 1;

  function introHtml() {
    var cells = '';
    for (var n = 1; n <= 7; n++) {
      var lv = DATA.getLevel(n);
      cells += '<button class="gun-lvc' + (n === curLevel ? ' sel' : '') + '" data-lv="' + n + '" ' +
        'aria-pressed="' + (n === curLevel) + '" style="--lc:' + LV_COLOR[n] + '">' +
        '<b>' + n + '단계</b><span class="gun-lvn">' + A.esc(lv.name) + '</span></button>';
    }
    return STUDENT_STAGE.intro('gun', [
      '<b>낱말</b>을 치면 장전하고 ' + MONEY_PER_LOAD + '원을 받아요. 처음 ' + WAIT + '초는 장전만 할 수 있어요.',
      '마우스로 <b>몬스터</b>를 맞히면 ' + MONEY_PER_HIT + '원이에요. ' + TIME + '초 동안 점점 빨라져요.'
    ], {
      controls:'<div class="camp-level" role="group" aria-label="낱말 단계">' + cells + '</div>',
      button:'시작하기', buttonId:'gun-play',
      extra:'<button class="camp-shop" id="gun-ishop">' + UI.icon('games') + ' 상점</button>'
    });
  }

  /* =========================================================
     게임 시작
     ========================================================= */
  function start() {
    A.prepare('gun', introHtml());
    G = A.state();
    A.recKey(curLevel + '단계');                 // 최고 기록을 단계별로 나눠 둔다
    var s = shop();
    var gun = gunOf(s.gun);

    C = {
      level: curLevel,
      wait: WAIT, left: TIME,
      ammo: 0, cap: gun.ammo,
      hits: 0, shots: 0, streak: 0, best: 0, loads: 0,
      mx: 50, my: 0, dir: 1, bob: 0,
      speed: MON_SPEED0,
      dead: false, respawn: 0,
      paused: false, over: false,
      prev: [], next: []
    };
    G.gun = C;

    buildStage();
    bindIntro();

    // 낱말 준비 — 앞뒤 카드에 보일 것까지
    C.next = [pickWord(), pickWord()];
    newWord();
    updateAll();
  }

  /* ---------- 낱말 고르기 — 고른 단계의 자판으로만 ---------- */
  function pickWord() {
    var pool = (DATA.WORD_UPTO[C ? C.level : curLevel] || []).slice();
    if (!pool.length) pool = DATA.WORDS.slice();
    // 장전은 빨라야 재미있다 — 너무 긴 낱말은 뺀다
    var fit = pool.filter(function (w) { var n = A.keyLen(w); return n >= 2 && n <= 8; });
    if (fit.length > 15) pool = fit;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* =========================================================
     플레이 화면 (기획서 4쪽) — 시간 막대 / 버튼 / 몬스터 / 키보드와 두 손
     ========================================================= */
  function kbRows() {
    var rows = [
      ['ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅐ', 'ㅔ'],
      ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
      ['ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ']
    ];
    var out = '';
    for (var r = 0; r < rows.length; r++) {
      out += '<div class="gun-krow">';
      for (var i = 0; i < rows[r].length; i++) out += '<span class="gun-key">' + rows[r][i] + '</span>';
      out += '</div>';
    }
    out += '<div class="gun-krow"><span class="gun-key space"></span></div>';
    return out;
  }

  function buildStage() {
    var st = A.stage();
    var col = skinColors();
    var wrap = document.createElement('div');
    wrap.className = 'gun-wrap';
    wrap.innerHTML =
      '<div class="gun-toolbar">' +
      '  <div class="gun-lbtns">' +
      '    <button class="gun-b gun-stop" id="gun-pause">멈추기</button>' +
      '    <button class="gun-b gun-shopb" id="gun-shop">상점</button>' +
      '  </div>' +
      '  <div class="gun-timebar">' +
      '    <div class="gun-tsegs"><i></i><i></i><i></i><i></i><div class="gun-tmask" id="gun-tmask"></div></div>' +
      '    <span class="gun-tsec" id="gun-tsec">' + TIME + '초</span>' +
      '  </div>' +
      '  <div class="gun-rstats"><span>게임 머니</span><b id="gun-mn"></b></div>' +
      '</div>' +
      '<div class="gun-field" id="gun-field">' +
      STUDENT_STAGE.carnival() +
      '  <div class="gun-mon" id="gun-mon">' +
      art.svg(art.monster(),'-101 -78 202 148','gun-target') + '</div>' +
      '  <div class="gun-status">' +
      '    <div class="gun-magbox" id="gun-magbox">' + gunSvg('gun-mini','var(--gc1)','var(--gc2)') +
      '      <span class="gun-mag" id="gun-mag"></span><span id="gun-magnum"></span></div>' +
      '    <div class="gun-wait" id="gun-wait"></div>' +
      '    <div class="gun-hint" id="gun-hint"></div>' +
      '  </div>' +
      '</div>' +
      '<div class="gun-kbwrap">' +
      '  <div class="gun-cards">' +
      '    <span class="gun-card p2" id="gun-p2"></span>' +
      '    <span class="gun-card p1" id="gun-p1"></span>' +
      '    <span class="gun-card now" id="gun-now"><i></i></span>' +
      '    <span class="gun-card n1" id="gun-n1"></span>' +
      '    <span class="gun-card n2" id="gun-n2"></span>' +
      '  </div>' +
      '  <div class="gun-kb" aria-hidden="true">' + kbRows() + '</div>' +
      STUDENT_STAGE.keyboardHands() +
      '</div>';
    st.appendChild(wrap);

    wrap.style.setProperty('--gc1', col[0]);
    wrap.style.setProperty('--gc2', col[1]);

    A.el('gun-pause').onclick = function (e) { e.stopPropagation(); togglePause(); };
    A.el('gun-shop').onclick = function (e) { e.stopPropagation(); openShop('play'); };

    A.el('gun-field').addEventListener('click', onFire);
    A.el('gun-field').addEventListener('mousemove', onAim);

  }

  /* ---------- 단계와 상점 ---------- */
  function bindIntro() {
    var st = A.stage();
    var iv = st.querySelector('.gintro');
    if (!iv) return;
    var sb = iv.querySelector('#gun-ishop');
    if (sb) sb.onclick = function (e) { e.stopPropagation(); openShop('intro'); };
    var cells = iv.querySelectorAll('.gun-lvc');
    for (var i = 0; i < cells.length; i++) {
      cells[i].onclick = function (e) {
        e.stopPropagation();
        curLevel = parseInt(this.getAttribute('data-lv'), 10);
        if (C) C.level = curLevel;
        var cs = iv.querySelectorAll('.gun-lvc');
        for (var k = 0; k < cs.length; k++) {
          var on = (k + 1) === curLevel;
          cs[k].classList.toggle('sel', on);
          cs[k].setAttribute('aria-pressed', String(on));
        }
        A.recKey(curLevel + '단계');
        // 단계를 바꾸면 낱말도 바꿔 준다
        C.next = [pickWord(), pickWord()];
        newWord();
      };
    }
  }

  /* =========================================================
     낱말 — 가운데 카드 하나가 지금 칠 낱말 (규칙 2)
     ========================================================= */
  function newWord() {
    var w = C.next.shift();
    if (!w) w = pickWord();
    C.next.push(pickWord());
    var el = A.el('gun-now');
    var it = {
      word: w, el: el, wEl: el.querySelector('i'),
      lock: false, matched: 0, dead: false
    };
    G.items = [it];
    drawCards();
    draw();
  }

  function drawCards() {
    var p1 = A.el('gun-p1'), p2 = A.el('gun-p2');
    var n1 = A.el('gun-n1'), n2 = A.el('gun-n2');
    if (!p1) return;
    p1.textContent = C.prev[0] || '';
    p2.textContent = C.prev[1] || '';
    n1.textContent = C.next[0] || '';
    n2.textContent = C.next[1] || '';
  }

  function draw() {
    if (!C || !G || !G.items.length) return;
    var it = G.items[0];
    if (!it.wEl) return;
    it.wEl.innerHTML = A.wordHtml(it);
    it.el.classList.toggle('lock', !!it.lock);
  }

  /* ---------- 낱말을 다 쳤다 = 장전 완료 (규칙 2) ---------- */
  function hit(item) {
    if (!C || C.over || C.paused) return;
    item.dead = true;
    G.items = [];

    A.addScore(item.word);                     // 낱말을 친 점수
    C.prev.unshift(item.word);
    if (C.prev.length > 2) C.prev.pop();

    // 장전 하나에 20원 — 아이가 제일 많이 하는 일에 값을 붙인다
    var s = shop();
    s.money += MONEY_PER_LOAD;
    C.loads++;
    saveShop();

    if (C.ammo >= C.cap) {
      // 빨리 치는 아이는 4번째 낱말부터 총알이 안 쌓인다.
      // 「먼저 쏘세요」로 끝내지 않고 남는 장전을 점수로 바꿔 준다.
      A.bump(FULL_MAG_SCORE);
      A.flashItem({
        icon: '⚡', name: '힘이 가득! 남는 장전을 점수로 +' + FULL_MAG_SCORE + ' (+' + MONEY_PER_LOAD + '원)',
        color: '#ffcc5c'
      });
    } else {
      C.ammo++;
      var el = A.el('gun-now');
      if (el) {
        el.classList.add('load');
        setTimeout(function () { if (el) el.classList.remove('load'); }, 320);
      }
    }
    updateMag();
    newWord();
  }

  /* =========================================================
     사격 — 마우스로 몬스터를 맞춘다 (규칙 3)
     ========================================================= */
  /* 크롬북 축소(body zoom) 보정 — 마우스 좌표는 축소 후, style 픽셀은 축소 전 */
  function zf() {
    return parseFloat(getComputedStyle(document.body).zoom) || 1;
  }

  function onAim(e) {
    if (!C || C.over) return;
    var f = A.el('gun-field');
    if (!f) return;
    var r = f.getBoundingClientRect(), z = zf();
    f.style.setProperty('--ax', (e.clientX - r.left) / z + 'px');
    f.style.setProperty('--ay', (e.clientY - r.top) / z + 'px');
  }

  function onFire(e) {
    if (!C || C.over || C.paused) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (C.wait > 0) {
      A.flashItem({ icon: '⏳', name: '대기시간이에요 — 그 사이에 장전하세요', color: '#5ad4e6' });
      return;
    }
    if (C.ammo <= 0) {
      A.flashItem({ icon: '🔫', name: '총알이 없어요! 낱말을 쳐서 장전하세요', color: '#ff9aad' });
      shakeMag();
      return;
    }
    var f = A.el('gun-field');
    var r = f.getBoundingClientRect(), z = zf();
    var x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z;

    C.ammo--;
    C.shots++;
    updateMag();
    mark(x, y, false);

    var mon = A.el('gun-mon');
    var got = false;
    if (mon && !C.dead) {
      var m = mon.getBoundingClientRect();
      got = e.clientX >= m.left && e.clientX <= m.right &&
        e.clientY >= m.top && e.clientY <= m.bottom;
    }
    if (got) monHit(x, y);
    else {
      C.streak = 0;
      A.sfx('bad');
    }
  }

  function monHit(x, y) {
    var s = shop();
    C.hits++;
    C.streak++;
    if (C.streak > C.best) C.best = C.streak;
    C.dead = true;
    C.respawn = 0.45;

    s.money += MONEY_PER_HIT;                  // 맞출 때마다 100원
    saveShop();
    A.bump(HIT_SCORE);                          // 맞추면 점수도 준다

    // 규칙 4 — 맞출수록 더 빨라진다
    C.speed = Math.min(MON_SPEED_MAX, MON_SPEED0 + C.hits * MON_SPEED_UP);

    var mon = A.el('gun-mon');
    if (mon) mon.classList.add('dead');
    mark(x, y, true);
    popText(x, y, '+' + MONEY_PER_HIT + '원');
    updateStats();

    /* 큰 보상 — 명중은 자주 일어나니 고비에만 크게 터뜨린다.
       ① 3연속·6연속… ② 마지막 한 발로 맞혔을 때 */
    if (C.streak >= 3 && C.streak % 3 === 0) {
      A.cheer({
        icon: '🎯', name: C.streak + '연속 명중!',
        sub: '+' + won(MONEY_PER_HIT) + ' · 몬스터가 더 빨라져요', color: '#ffe86a'
      });
    } else if (C.ammo === 0) {
      A.cheer({
        icon: '💥', name: '마지막 한 발로 명중!',
        sub: '낱말을 쳐서 다시 장전하세요', color: '#ff9ec4'
      });
    } else {
      A.sfx('hit');
    }
  }

  function mark(x, y, hitOk) {
    var f = A.el('gun-field');
    if (!f) return;
    var d = document.createElement('span');
    d.className = 'gun-mark' + (hitOk ? ' ok' : '');
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    f.appendChild(d);
    setTimeout(function () { d.remove(); }, hitOk ? 620 : 420);
  }
  function popText(x, y, t) {
    var f = A.el('gun-field');
    if (!f) return;
    var d = document.createElement('span');
    d.className = 'gun-pop';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.textContent = t;
    f.appendChild(d);
    setTimeout(function () { d.remove(); }, 900);
  }
  function shakeMag() {
    var m = A.el('gun-magbox') || document.querySelector('.gun-magbox');
    if (!m) return;
    m.classList.add('shake');
    setTimeout(function () { m.classList.remove('shake'); }, 420);
  }

  /* =========================================================
     매 프레임
     ========================================================= */
  function step(dt) {
    if (!C || C.over || C.paused) return;

    // 규칙 1 — 대기시간 5초 (그 사이에 장전은 된다)
    if (C.wait > 0) {
      C.wait -= dt;
      var w = A.el('gun-wait');
      if (w) {
        var sec = Math.ceil(C.wait);
        if (sec > 0 && C.waitShown !== sec) {
          C.waitShown = sec;
          w.textContent = sec + '초 뒤 시작 · 장전해요';
        } else if (sec <= 0) {
          w.textContent = '';
          w.classList.add('off');
          updateHint();
        }
      }
      return;
    }

    // 규칙 5 — 67초
    C.left -= dt;
    if (C.left <= 0) { C.left = 0; showTime(); finish(); return; }
    showTime();
    A.progress(1 - C.left / TIME);

    // 몬스터 — 좌우로 움직인다
    if (C.dead) {
      C.respawn -= dt;
      if (C.respawn <= 0) respawnMon();
      return;
    }
    C.mx += C.speed * C.dir * dt;
    if (C.mx < 12) { C.mx = 12; C.dir = 1; }
    if (C.mx > 88) { C.mx = 88; C.dir = -1; }
    C.bob += dt * 3.2;
    moveMon();
  }

  function respawnMon() {
    C.dead = false;
    C.mx = 14 + Math.random() * 72;
    C.dir = Math.random() < 0.5 ? -1 : 1;
    var mon = A.el('gun-mon');
    if (mon) {
      mon.classList.remove('dead');
      mon.classList.add('in');
      setTimeout(function () { if (mon) mon.classList.remove('in'); }, 340);
    }
    moveMon();
  }

  function moveMon() {
    var mon = A.el('gun-mon');
    if (!mon) return;
    mon.style.left = C.mx + '%';
    mon.style.setProperty('--bob', (Math.sin(C.bob) * 5).toFixed(2) + 'px');
    mon.classList.toggle('flip', C.dir < 0);
  }

  function showTime() {
    var m = A.el('gun-tmask'), s = A.el('gun-tsec');
    if (!m) return;
    m.style.width = (1 - C.left / TIME) * 100 + '%';
    s.textContent = Math.ceil(C.left) + '초';
    s.classList.toggle('low', C.left <= 10);
  }

  function updateMag() {
    var box = A.el('gun-mag');
    if (!box) return;
    var out = '';
    for (var i = 0; i < C.cap; i++) out += '<i class="' + (i < C.ammo ? 'on' : '') + '"></i>';
    box.innerHTML = out;
    updateStats();
    updateHint();
  }
  function updateStats() {
    var s = shop();
    var mn = A.el('gun-mn'), mnum = A.el('gun-magnum');
    if (mnum) mnum.textContent = '장전 ' + C.ammo + ' / ' + C.cap;
    if (mn) mn.textContent = won(s.money);
  }
  /* 총알이 있으면 「몬스터를 클릭하세요」, 없으면 「낱말을 쳐서 장전하세요」 */
  function updateHint() {
    var h = A.el('gun-hint');
    if (!h || !C) return;
    var ready = C.ammo > 0 && C.wait <= 0;
    h.classList.toggle('ready', ready);
    h.textContent = ready ? '몬스터를 눌러요' : '낱말로 장전해요';
  }
  function updateAll() {
    updateMag();
    showTime();
    var w = A.el('gun-wait');
    if (w) w.textContent = WAIT + '초 뒤 시작 · 장전해요';
    moveMon();
  }

  function won(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원'; }

  /* ---------- 멈추기 ---------- */
  function togglePause() {
    if (C.over) return;
    C.paused = !C.paused;
    A.el('gamein').disabled = C.paused;
    var f = A.el('gun-field');
    var b = A.el('gun-pause');
    if (b) {
      b.textContent = C.paused ? '계속하기' : '멈추기';
      b.setAttribute('aria-pressed', String(C.paused));
    }
    var old = f.querySelector('.gun-paused');
    if (old) old.remove();
    if (C.paused) {
      var d = document.createElement('div');
      d.className = 'gun-paused';
      d.innerHTML = '<b>잠시 멈췄어요</b><span>계속하기를 누르면 이어서 할 수 있어요.</span>';
      f.appendChild(d);
      if (b) b.focus({ preventScroll:true });
    }
    focusIn();
  }
  function focusIn() {
    var i = A.el('gamein');
    if (i && !i.disabled) setTimeout(function () { i.focus(); }, 0);
  }

  /* =========================================================
     상점 (기획서 3쪽 오른쪽 아래)
     ========================================================= */
  function rarityPct() {
    var tot = 0, i;
    for (i = 0; i < RARITY.length; i++) tot += RARITY[i].w;
    var out = [];
    for (i = 0; i < RARITY.length; i++) out.push(RARITY[i].w / tot * 100);
    return out;
  }

  function openShop(from) {
    var st = A.stage();
    if (st.querySelector('.gun-shopwrap')) return;
    if (from === 'play' && C && !C.paused && !C.over) {
      C.paused = true;
      C.shopPaused = true;
      var pb = A.el('gun-pause');
      if (pb) pb.textContent = '계속하기';
    }
    var ov = document.createElement('dialog');
    ov.className = 'gun-shopwrap';
    ov.setAttribute('aria-labelledby','gun-shop-title');
    ov.dataset.from = from;
    ov.addEventListener('cancel', function(e) {
      e.preventDefault();
      closeShop();
    });
    ov.addEventListener('click', function(e) {
      e.stopPropagation();
      if (e.target === ov) closeShop();
    });
    st.appendChild(ov);
    renderShop(ov);
    ov.showModal();
  }

  function closeShop() {
    var st = A.stage();
    var ov = st.querySelector('.gun-shopwrap');
    if (!ov) return;
    var from = ov.dataset.from;
    ov.close();
    ov.remove();
    if (C && C.shopPaused) {
      C.shopPaused = false;
      C.paused = false;
      var pb = A.el('gun-pause');
      if (pb) pb.textContent = '멈추기';
      var p = st.querySelector('.gun-paused');
      if (p) p.remove();
    }
    // 총·스킨이 바뀌었을 수 있다
    if (C) {
      C.cap = gunOf(shop().gun).ammo;
      if (C.ammo > C.cap) C.ammo = C.cap;
      updateMag();
      var wrap = st.querySelector('.gun-wrap');
      if (wrap) {
        var col = skinColors();
        wrap.style.setProperty('--gc1', col[0]);
        wrap.style.setProperty('--gc2', col[1]);
      }
    }
    if (from === 'play' && !C.paused) focusIn();
    else {
      var back = A.el(from === 'intro' ? 'gun-ishop' : (from === 'play' ? 'gun-pause' : 'gun-eshop'));
      if (back) back.focus({preventScroll:true});
    }
  }

  function renderShop(ov) {
    var focused = document.activeElement;
    var focusKey = focused && ov.contains(focused) && (focused.dataset.buy ? '[data-buy="' + focused.dataset.buy + '"]' :
      focused.dataset.skin ? '[data-skin="' + focused.dataset.skin + '"]' : '#gun-draw');
    var lastTop = ov.scrollTop;
    var s = shop();
    var pct = rarityPct();
    var i, g, out;

    out = '<div class="gun-shopbox">' +
      '<div class="gun-shophd"><b id="gun-shop-title">게임 상점</b>' +
      '<span class="gun-shopmn">보유 <i id="gun-shopmn">' + won(s.money) + '</i></span>' +
      '<button class="gun-b gun-close" id="gun-shopx" autofocus>닫기</button></div>' +
      '<div class="gun-shopbody">' +
      '<div class="gun-shopsec"><h4>장비 고르기 <em>낱말 하나에 20원, 몬스터 한 마리에 100원을 모아요.</em></h4><div class="gun-gunrow">';
    for (i = 0; i < GUNS.length; i++) {
      g = GUNS[i];
      var have = s.owned.indexOf(g.id) >= 0;
      var on = s.gun === g.id;
      out += '<div class="gun-gcard' + (on ? ' on' : '') + '" data-gun="' + g.id + '">' +
        '<div class="gun-gpic">' + gunSvg('gun-gunsvg sm', skinColors()[0], skinColors()[1]) +
        '<span class="gun-gprice">' + (g.price ? won(g.price) : '무료') + '</span></div>' +
        '<b>' + g.name + '</b><span class="gun-gammo">' + g.ammo + '발</span>' +
        '<button class="gun-b gun-buy" data-buy="' + g.id + '" aria-label="' + g.name +
        (on ? ' 사용 중" aria-pressed="true' : (have ? ' 사용하기' : ' ' + won(g.price) + '에 사기')) + '">' +
        (on ? '사용 중' : (have ? '사용하기' : '사기')) + '</button>' +
        '</div>';
    }
    out += '</div></div>';

    // 랜덤 스킨 뽑기
    out += '<div class="gun-shopsec gacha"><h4>총 색깔 뽑기 <em>가진 색이 나오면 ' + won(DUP_BACK) + '을 돌려받아요.</em></h4>' +
      '<div class="gun-gachabox">' +
      '<div class="gun-gachaL">' +
      '<div class="gun-skinstrip">';
    var strip = ['common', 'rare', 'epic', 'legend'];
    for (i = 0; i < strip.length; i++) {
      var sk = SKINS[strip[i]][0];
      out += '<span class="gun-skchip" style="--c1:' + sk.c1 + ';--c2:' + sk.c2 + '">' +
        gunSvg('gun-gunsvg xs', sk.c1, sk.c2) +
        '<em>' + rarName(strip[i]) + '</em></span>';
    }
    out += '</div>' +
      '<button class="gun-b gun-draw" id="gun-draw">뽑기 (' + won(DRAW_COST) + ')</button>' +
      '<div class="gun-drawout" role="status" id="gun-drawout"></div>' +
      '</div>' +
      '<div class="gun-gachaR"><div class="gun-rhd"><b>등급</b><b>나올 확률</b></div>';
    for (i = 0; i < RARITY.length; i++) {
      out += '<div class="gun-rrow" style="--rc:' + RARITY[i].color + '">' +
        '<b>' + RARITY[i].name + '</b><em>' + pct[i].toFixed(pct[i] < 1 ? 2 : 1) + '%</em></div>';
    }
    /* 천장 — 실제 0.4% 는 캠프 내내 해도 못 보는 확률이라
       「몇 번 안에는 꼭 나온다」를 눈으로 보여 준다 */
    out += '<div class="gun-pity">' +
      (s.pity >= PITY ? '<b>다음에 레전더리가 나와요!</b>' :
        PITY + '번 연속 레전더리가 안 나오면 다음에 꼭 나와요.') +
      '<div class="gun-pitybar"><i style="width:' + Math.min(100, s.pity / PITY * 100) + '%"></i></div>' +
      '현재 ' + s.pity + ' / ' + PITY + '번</div>';
    out += '</div></div></div>';

    // 가진 스킨
    out += '<div class="gun-shopsec"><h4>내 색깔 <em>눌러서 바꿔요</em></h4>' +
      '<div class="gun-myskins" id="gun-myskins">';
    if (!s.skins.length) out += '<span class="gun-none">아직 모은 색깔이 없어요.</span>';
    for (i = 0; i < s.skins.length; i++) {
      var k = ALL_SKINS[s.skins[i]];
      if (!k) continue;
      out += '<button class="gun-myskin' + (s.skin === k.id ? ' on' : '') + '" data-skin="' + k.id + '">' +
        gunSvg('gun-gunsvg xs', k.c1, k.c2) +
        '<b>' + k.name + '</b><span>' + rarName(k.rar) + '</span></button>';
    }
    out += '</div></div>';
    out += '</div></div>';
    ov.innerHTML = out;
    ov.scrollTop = lastTop;
    if (focusKey) {
      var next = ov.querySelector(focusKey);
      if (next) next.focus({preventScroll:true});
    }

    ov.querySelector('#gun-shopx').onclick = function (e) { e.stopPropagation(); closeShop(); };
    var buys = ov.querySelectorAll('[data-buy]');
    for (i = 0; i < buys.length; i++) {
      buys[i].onclick = function (e) { e.stopPropagation(); buyGun(this.getAttribute('data-buy'), ov); };
    }
    ov.querySelector('#gun-draw').onclick = function (e) { e.stopPropagation(); drawSkin(ov); };
    var ms = ov.querySelectorAll('[data-skin]');
    for (i = 0; i < ms.length; i++) {
      ms[i].onclick = function (e) {
        e.stopPropagation();
        var sh = shop();
        sh.skin = this.getAttribute('data-skin');
        saveShop();
        renderShop(ov);
      };
    }
  }

  function rarName(id) {
    for (var i = 0; i < RARITY.length; i++) if (RARITY[i].id === id) return RARITY[i].name;
    return id;
  }
  function buyGun(id, ov) {
    var s = shop();
    var g = gunOf(id);
    if (s.owned.indexOf(id) >= 0) { s.gun = id; saveShop(); renderShop(ov); return; }
    if (s.money < g.price) {
      var d = ov.querySelector('[data-buy="' + id + '"]');
      if (d) {
        d.textContent = won(g.price - s.money) + ' 더 필요';
        d.classList.add('bad');
      }
      return;
    }
    s.money -= g.price;
    s.owned.push(id);
    s.gun = id;
    saveShop();
    renderShop(ov);
    var used = ov.querySelector('[data-buy="' + id + '"]');
    if (used) used.textContent = '구매 완료';
  }

  /* 꽝 없음 — 가중치로 등급을 뽑고 그 등급 안에서 스킨 하나 */
  function drawSkin(ov) {
    var s = shop();
    var out = ov.querySelector('#gun-drawout');
    if (s.money < DRAW_COST) {
      out.innerHTML = '<span class="bad">' + won(DRAW_COST - s.money) + ' 더 필요해요.</span>';
      return;
    }
    s.money -= DRAW_COST;

    var tot = 0, i;
    for (i = 0; i < RARITY.length; i++) tot += RARITY[i].w;
    var r = Math.random() * tot, pickRar = RARITY[0];
    for (i = 0; i < RARITY.length; i++) {
      r -= RARITY[i].w;
      if (r <= 0) { pickRar = RARITY[i]; break; }
    }
    // 천장 — 20번을 채웠으면 이번엔 레전더리 확정
    var forced = false;
    if (s.pity >= PITY && pickRar.id !== 'legend') {
      pickRar = RARITY[RARITY.length - 1];
      forced = true;
    }
    if (pickRar.id === 'legend') s.pity = 0; else s.pity++;

    var list = SKINS[pickRar.id];
    var sk = list[Math.floor(Math.random() * list.length)];

    var dup = s.skins.indexOf(sk.id) >= 0;
    if (dup) s.money += DUP_BACK;
    else { s.skins.push(sk.id); s.skin = sk.id; }
    saveShop();
    renderShop(ov);

    var o2 = ov.querySelector('#gun-drawout');
    o2.innerHTML = '<span class="got" style="--rc:' + pickRar.color + '">' +
      gunSvg('gun-gunsvg xs', sk.c1, sk.c2) +
      '<b>' + pickRar.name + '</b> ' + sk.name + ' 총' +
      (forced ? ' <em>천장 확정!</em>' : '') +
      (dup ? ' <em>이미 있어요 · ' + won(DUP_BACK) + ' 돌려줌</em>' : ' <em>새로 얻었어요!</em>') +
      '</span>';
    if (pickRar.id === 'legend' && !dup) {
      A.cheer({ icon: '👑', name: '레전더리 ' + sk.name + '!', sub: '총 색이 바뀌었어요', color: '#ffcc5c' });
    }
  }

  /* =========================================================
     끝 화면 (기획서 3쪽 오른쪽 위)
     ========================================================= */
  function finish() {
    if (C.over) return;
    C.over = true;

    var s = shop();
    var acc = (G.keys + G.errors) > 0
      ? Math.round(G.keys / (G.keys + G.errors) * 100) : 100;
    var prevScore = s.best.score || 0;
    var prevAcc = s.best.acc || 0;
    if (G.score > prevScore) s.best.score = G.score;
    if (acc > prevAcc) s.best.acc = acc;
    saveShop();

    var win = C.hits >= WIN_HITS;
    var earned = C.hits * MONEY_PER_HIT + C.loads * MONEY_PER_LOAD;
    A.gameOver('몬스터 ' + C.hits + '마리를 맞혔어요', win, {
      detail:C.level + '단계 · ' + gunOf(s.gun).name + ' · 장전 ' + C.loads + '번 · 최고 정확도 ' +
        s.best.acc + '% · 이번 판 +' + won(earned) + ' · 모은 돈 ' + won(s.money),
      store:function() { openShop('end'); },
      next:curLevel < 7 && {
        id:'gun-next',
        go:function() { curLevel++; GAMES.start('gun'); }
      }
    });
  }

  GAMES.register('gun', {
    name: '장전하고 쏘세요', credit: '평범한 사람들', icon: '🔫',
    desc: '낱말을 쳐서 총을 장전하고, 움직이는 몬스터를 마우스로 쏘세요. 맞출 때마다 100원! 돈을 모아 총을 삽니다.',
    pdf: 'game_vibe/20260818105033.pdf',
    start: start, step: step, hit: hit, draw: draw
  });
})();
