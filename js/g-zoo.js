/* g-zoo.js — 탈출하는 동물을 잡아라! (기획 · 동물의 왕국)
   game_vibe/20260818104957.pdf 의 규칙과 그림을 그대로 옮겼다.

   규칙(원문) 1~6 을 그대로 옮긴 자리
     1. 토끼·거북이·미어캣 +10 / 코끼리·기린·코뿔소 50 /
        호랑이·사자 70 / 유니콘 +100                        → KINDS[].pt, hit()
     2. 동물을 놓치면 -50포인트, 제한시간 2분 30초           → MISS_PT, TIME
     3. 하이에나는 함정 -30포인트,
        10초마다 랜덤으로 동물 한 마리가 달아나며 -10포인트  → HYENA_PT, autoFlee()
     4. 등장 가중치 75 / 50 / 25 / 15                        → KINDS[].w
     5. 쉬움 기본자리 · 보통 왼손 윗줄 · 어려움 전체 실전,
        점점 동물의 속도가 빨라진다                          → DIFFS, ramp
     6. 안 틀리고 연속 5번 잡으면 보너스 +10포인트           → STREAK_N, STREAK_PT

   그림(3·4쪽)을 옮긴 자리
     · 왼쪽에 터진 빨간 울타리          → student-stage.js meadow
     · 낱말 팻말을 든 동물 10종         → student-art.js animal, .zoo-sign
     · 오른쪽 끝에 올가미를 든 사육사   → student-art.js ranger
     · 오른쪽 위 남은 시간 / 포인트     → .zoo-hud
     · 거북이 등딱지에 제목 + PLAY      → introHtml()
     · 게임 끝! · 포인트 상자 ·
       다시하기 · 다음단계 · 난이도 3종 → showEnd()
   ========================================================= */
(function () {
  'use strict';
  var A = GAMES.api;

  /* ---------- 기획서 수치 (그대로) ---------- */
  var TIME = 150;          // 규칙 2 — 제한시간 2분 30초
  var MISS_PT = -50;       // 규칙 2 — 동물을 놓치면
  var HYENA_PT = -30;      // 규칙 3 — 하이에나 함정
  var FLEE_EVERY = 10;     // 규칙 3 — 10초마다
  var FLEE_PT = -10;       // 규칙 3 — 그때 -10포인트
  var STREAK_N = 5;        // 규칙 6 — 연속 5번
  var STREAK_PT = 10;      // 규칙 6 — 보너스 +10

  /* ---------- 화면 값 ---------- */
  /* 줄(레인) 5개. 값은 "동물의 발이 닿는 자리" 다(판 높이의 %).
     지평선이 15% 이므로 다섯 줄 모두 땅 위에 있다 — 하늘을 뛰지 않는다.
     먼 줄(위)일수록 작게 그려 원근을 낸다. */
  var LANES = [40, 54, 68, 82, 95];
  var LANE_SC = [0.86, 0.93, 1.00, 1.07, 1.14];
  var START_X = 13;                   // 울타리 터진 자리
  var GOAL_X = 80;                    // 사육사 앞 — 여기까지 가면 놓친다
  /* 속도 · 등장 간격 · 화면에 동시에 있는 동물 수는 기획서에 없다. 여기서 난이도를 맞췄다.
     놓치면 -50 이 커서, 자판을 막 배운 아이가 낱말 하나에 15초씩 걸려도
     "쉬움"에서는 놓치는 일이 거의 없도록 잡았다(한 마리가 화면을 건너는 시간을 길게).
       쉬움  — 건너는 데 처음 42초 → 마지막 27초, 6.2초마다 1마리, 화면에 최대 3마리
       보통  — 처음 33초 → 마지막 22초, 5.6초마다, 최대 4마리
       어려움 — 처음 25초 → 마지막 16초, 4.4초마다, 최대 5마리
     한 타에 2.5초(24타/분) 걸리는 아이로 돌려 보면 쉬움은 120~360점, 어려움은 0점이 나온다. */
  var BASE_SPD = 2.0;                 // %/초 (규칙 5 — 시간이 갈수록 빨라진다)
  var RAMP = 0.55;                    // 마지막에 1.55배

  /* 규칙 1·4 — 점수와 등장 가중치 (기획서 그대로).
     하이에나 가중치만 기획서에 없어 30 으로 정했다 (전체의 약 6%). */
  var KINDS = [
    { id: 'rabbit', name: '토끼', pt: 10, w: 75, sp: 1.15, color: '#f6efe6' },
    { id: 'turtle', name: '거북이', pt: 10, w: 75, sp: 0.72, color: '#a9d162' },
    { id: 'meerkat', name: '미어캣', pt: 10, w: 75, sp: 1.10, color: '#d9b482' },
    { id: 'elephant', name: '코끼리', pt: 50, w: 50, sp: 0.82, color: '#c9d3de' },
    { id: 'giraffe', name: '기린', pt: 50, w: 50, sp: 0.92, color: '#f4c96f' },
    { id: 'rhino', name: '코뿔소', pt: 50, w: 50, sp: 0.96, color: '#b8bec7' },
    { id: 'tiger', name: '호랑이', pt: 70, w: 25, sp: 1.18, color: '#f5a94f' },
    { id: 'lion', name: '사자', pt: 70, w: 25, sp: 1.12, color: '#f0b96e' },
    { id: 'unicorn', name: '유니콘', pt: 100, w: 15, sp: 1.30, color: '#c9a7ff' },
    { id: 'hyena', name: '하이에나', pt: HYENA_PT, w: 30, sp: 1.05, color: '#cbb28c', trap: true }
  ];
  var KMAP = {};
  var WSUM = 0;
  (function () {
    for (var i = 0; i < KINDS.length; i++) { KMAP[KINDS[i].id] = KINDS[i]; WSUM += KINDS[i].w; }
  })();

  /* 규칙 5 — 난이도 3종. 낱말 자리표는 기획서 그대로,
     spd·spawn·alive 는 기획서에 없어 위 주석대로 정한 값이다 */
  var DIFFS = [
    { id: 'easy', name: '쉬움', hint: '기본자리', lv: 1, maxKeys: 6, spd: 0.75, spawn: 6.2, alive: 3 },
    { id: 'normal', name: '보통', hint: '왼손 윗줄', lv: 2, maxKeys: 8, spd: 0.95, spawn: 5.6, alive: 4 },
    { id: 'hard', name: '어려움', hint: '전체 실전', lv: 0, maxKeys: 11, spd: 1.25, spawn: 4.4, alive: 5 }
  ];
  var diffIdx = 0;        // 다시 하기 · 다음 단계에서 이어지도록 파일 전역에 둔다

  // 그림과 무대 배경은 student-art.js, student-stage.js에서 함께 관리한다.
  var G, Z;

  function kindSvg(id) {
    return STUDENT_ART.animal(id);
  }

  /* =========================================================
     인트로 (엔터 → 3·2·1 → 시작)
     ========================================================= */
  function introHtml() {
    var chips = '';
    for (var i = 0; i < KINDS.length; i++) {
      var k = KINDS[i];
      chips += '<span class="zoo-chip' + (k.trap ? ' trap' : '') + '">' +
        '<i>' + kindSvg(k.id) + '</i>' +
        '<b>' + k.name + '</b>' +
        '<u>' + (k.pt > 0 ? '+' + k.pt : k.pt) + '점</u></span>';
    }
    var diffs = '';
    for (var d = 0; d < DIFFS.length; d++) {
      diffs += '<button type="button" class="zoo-dchip' + (d === diffIdx ? ' sel' : '') +
        '" data-d="' + d + '" aria-pressed="' + (d === diffIdx) + '">' + DIFFS[d].name + '<small>' + DIFFS[d].hint + '</small></button>';
    }
    return STUDENT_STAGE.intro('zoo', [
      '동물이 든 <b>팻말의 낱말</b>을 쳐요. 하이에나는 그냥 보내요.',
      '놓치면 50점, 10초마다 한 마리가 달아나면 10점이 줄어요.',
      '<b>연속 ' + STREAK_N + '번</b> 맞히면 ' + STREAK_PT + '점을 더 받아요. 제한 시간은 2분 30초예요.'
    ], {
      sample:'<div class="zoo-chiprow">' + chips + '</div>',
      controls:'<div class="zoo-diffrow" role="group" aria-label="난이도">' + diffs + '</div>',
      button:'시작하기'
    });
  }

  /** 인트로의 난이도 단추 — 눌러도 인트로가 닫히지 않게 막는다 */
  function bindIntroDiff() {
    var st = A.stage();
    var box = st.querySelector('.zoo-diffrow');
    if (!box) return;
    var bs = box.querySelectorAll('.zoo-dchip');
    var pick = function (e) {
      e.stopPropagation();
      diffIdx = parseInt(this.getAttribute('data-d'), 10) || 0;
      for (var i = 0; i < bs.length; i++) {
        bs[i].classList.toggle('sel', i === diffIdx);
        bs[i].setAttribute('aria-pressed', String(i === diffIdx));
      }
      A.recKey(DIFFS[diffIdx].name);
      showDiff();
    };
    for (var i = 0; i < bs.length; i++) bs[i].onclick = pick;
  }

  /* =========================================================
     시작 — 울타리·사육사·줄(레인)을 그린다
     ========================================================= */
  function start() {
    A.prepare('zoo', introHtml());
    G = A.state();

    var st = A.stage();
    var room = document.createElement('div');
    room.className = 'zoo-room';
    room.innerHTML =
      STUDENT_STAGE.meadow() +
      '<div class="zoo-field" id="zoo-field"></div>' +
      /* HUD 의 주인공은 "잡은 동물 N마리" 다.
         점수는 0 밑으로 안 내려가서 처음 몇 분 동안 「포인트: 0점」에 붙어 있는데,
         그것만 보고 있으면 아이가 자기가 아무것도 못 하고 있다고 느낀다.
         한 마리 잡을 때마다 확실히 올라가는 숫자를 크게 두고 점수는 그 옆에 작게 뒀다. */
      '<div class="zoo-hud">' +
      '  <span class="zoo-catch" id="zoo-catchbox">잡은 동물 <b id="zoo-caught">0</b>마리</span>' +
      '  <span class="zoo-time">남은 시간 <b id="zoo-sec">' + TIME + '</b>초</span>' +
      '  <span class="zoo-ptbox" id="zoo-ptbox">포인트 <b id="zoo-pt">0</b>점</span>' +
      '</div>' +
      '<div class="zoo-sub">' +
      '  <span class="zoo-diffbadge" id="zoo-diff">쉬움 · 기본자리</span>' +
      '  <span class="zoo-streak" id="zoo-streak">연속 0 / ' + STREAK_N + '</span>' +
      '</div>';
    st.appendChild(room);

    Z = {
      list: [], lanes: [null, null, null, null, null],
      spawnAcc: 2.6, fleeAcc: 0, streak: 0, lastErr: 0,
      caught: 0, missed: 0, fled: 0, over: false, used: [], secShown: -1
    };
    G.zoo = Z;
    G.items = [];
    A.recKey(DIFFS[diffIdx].name);   // 최고 기록을 난이도별로 나눠 준다

    showDiff();
    showStreak();
    showCaught(false);
    bindIntroDiff();
  }

  function showDiff() {
    var e = A.el('zoo-diff');
    if (e) e.textContent = DIFFS[diffIdx].name + ' · ' + DIFFS[diffIdx].hint;
  }
  function showStreak() {
    var e = A.el('zoo-streak');
    if (e) e.textContent = '연속 ' + Z.streak + ' / ' + STREAK_N;
  }
  function showPt(down) {
    var e = A.el('zoo-pt');
    if (e) e.textContent = G.score;
    // 왜 깎였는지 눈에 보이게 — 포인트 상자가 한 번 붉게 내려앉는다
    if (down) {
      var b = A.el('zoo-ptbox');
      if (b) {
        b.classList.remove('down');
        void b.offsetWidth;
        b.classList.add('down');
      }
    }
  }
  function showCaught(pop) {
    var e = A.el('zoo-caught');
    if (e) e.textContent = Z.caught;
    if (pop) {
      var b = A.el('zoo-catchbox');
      if (b) {
        b.classList.remove('pop');
        void b.offsetWidth;
        b.classList.add('pop');
      }
    }
  }

  /* ---------- 규칙 5 — 난이도별 낱말 ---------- */
  function pickWord() {
    var d = DIFFS[diffIdx];
    var pool = d.lv ? (DATA.WORD_UPTO[d.lv] || []) : DATA.WORDS;
    if (!pool || pool.length < 10) pool = DATA.WORDS;
    var fit = pool.filter(function (w) {
      var n = A.keyLen(w);
      return n >= 2 && n <= d.maxKeys;
    });
    if (fit.length > 15) pool = fit;

    var live = Z.list.filter(function (it) { return !it.dead; })
      .map(function (it) { return it.word; });
    for (var t = 0; t < 40; t++) {
      var w = pool[Math.floor(Math.random() * pool.length)];
      if (live.indexOf(w) < 0 && Z.used.indexOf(w) < 0) {
        Z.used.push(w);
        if (Z.used.length > 18) Z.used.shift();
        return w;
      }
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* ---------- 규칙 4 — 가중치로 동물을 뽑는다 ---------- */
  function pickKind() {
    var r = Math.random() * WSUM;
    for (var i = 0; i < KINDS.length; i++) {
      r -= KINDS[i].w;
      if (r <= 0) return KINDS[i];
    }
    return KINDS[0];
  }

  /* ---------- 동물 한 마리를 우리 밖으로 ---------- */
  function spawn() {
    var free = [];
    for (var i = 0; i < LANES.length; i++) if (!Z.lanes[i]) free.push(i);
    if (!free.length) return;
    var lane = free[Math.floor(Math.random() * free.length)];

    var k = pickKind();
    var word = pickWord();

    var el = document.createElement('div');
    el.className = 'zoo-an' + (k.trap ? ' trap' : '');
    el.style.left = START_X + '%';
    // top 은 "발이 닿는 자리". CSS 에서 translateY(-100%) 로 그 위에 세운다.
    el.style.top = LANES[lane] + '%';
    // 먼 줄일수록 작게 — 원근
    el.style.setProperty('--sc', LANE_SC[lane]);
    el.style.setProperty('--letters', word.length);
    el.setAttribute('aria-label', k.name + (k.trap ? ' 함정' : '') + ' · ' + word);
    // 아래 줄일수록 앞에 그린다 — 윗줄 동물 몸에 아랫줄 팻말이 가리지 않게
    el.style.zIndex = 10 + lane;
    el.innerHTML =
      '<span class="zoo-sign"><span class="zoo-w"></span>' + (k.trap ? '<b>함정</b>' : '') + '</span>' +
      '<span class="zoo-body">' + kindSvg(k.id) + '</span>';
    A.el('zoo-field').appendChild(el);

    var n = A.keyLen(word);
    var it = {
      word: word, el: el, wEl: el.querySelector('.zoo-w'),
      lock: false, matched: 0, dead: false, touched: false,
      kind: k.id, lane: lane, x: START_X,
      sp: k.sp, sf: Math.max(0.55, Math.min(1.15, 6 / (n + 1.2)))
    };
    it.wEl.textContent = word;
    Z.lanes[lane] = it;
    Z.list.push(it);
    G.items.push(it);
  }

  /* =========================================================
     매 프레임 — 이동 · 제한시간 · 10초 규칙 · 속도 상승
     ========================================================= */
  function step(dt) {
    if (!Z || Z.over) return;
    // 시작 화면에서 고른 난이도를 첫 낱말부터 적용한다.
    if (!Z.started) {
      Z.started = true;
      spawn();
    }
    var left = TIME - G.elapsed;
    if (left < 0) left = 0;
    if (left > TIME) left = TIME;
    var sec = Math.ceil(left);
    if (sec !== Z.secShown) {
      Z.secShown = sec;
      var se = A.el('zoo-sec');
      if (se) se.textContent = sec;
      var hud = A.stage().querySelector('.zoo-hud');
      if (hud) hud.classList.toggle('hot', sec <= 20);
    }
    A.progress(left / TIME);
    if (left <= 0) { finish(); return; }

    // 규칙 6 — 오타를 내면 연속이 끊긴다. 틀린 게 몸으로 느껴지도록 판이 한 번 흔들린다.
    if (G.errors > Z.lastErr) {
      Z.lastErr = G.errors;
      Z.streak = 0; showStreak();
      shake();
    }

    // 규칙 5 — 점점 빨라진다
    var ramp = 1 + Math.min(G.elapsed / TIME, 1) * RAMP;

    var alive = 0;
    for (var i = 0; i < Z.list.length; i++) if (!Z.list[i].dead) alive++;

    /* 등장 간격 — 판이 비어 있으면 바로 다음 동물이 나온다.
       간격이 고정이면 빨리 치는 아이는 150초 중 100초 넘게 빈 화면을 보고 서 있다.
       화면에 몇 마리 있는지에 따라 간격을 줄인다 (0마리면 0.6초). */
    var d = DIFFS[diffIdx];
    Z.spawnAcc += dt;
    var base = Math.max(d.spawn * 0.62, d.spawn / ramp);
    var interval = Math.max(0.6, base * (alive / d.alive));
    if (Z.spawnAcc >= interval && alive < d.alive) {
      Z.spawnAcc = 0;
      spawn();
    }

    // 규칙 3 — 10초마다 한 마리가 저절로 달아난다 (-10점)
    Z.fleeAcc += dt;
    if (Z.fleeAcc >= FLEE_EVERY) { Z.fleeAcc -= FLEE_EVERY; autoFlee(); }

    for (var j = 0; j < Z.list.length; j++) {
      var it = Z.list[j];
      if (it.dead) continue;
      it.x += BASE_SPD * d.spd * ramp * it.sp * it.sf * dt;
      if (it.x >= GOAL_X) { escaped(it); continue; }
      it.el.style.left = it.x + '%';
    }
    draw();
  }

  /* ---------- 규칙 1·3 — 낱말을 다 쳤을 때 ---------- */
  function hit(item) {
    if (!Z || Z.over || item.dead) return;
    var k = KMAP[item.kind];
    item.dead = true;
    G.items = G.items.filter(function (x) { return x !== item; });
    Z.lanes[item.lane] = null;
    G.keys += A.keyLen(item.word);

    lasso(item);

    if (k.trap) {
      // 규칙 3 — 하이에나는 함정
      A.bump(HYENA_PT);
      A.breakCombo();
      Z.streak = 0;
      showStreak();
      shake();
      A.sfx('bad');
      item.el.classList.add('bad');
      A.flashItem({ icon: kindSvg(k.id), name: '하이에나는 함정! ' + HYENA_PT + '포인트', color: '#ff6b81' });
      showPt(true);
    } else {
      // 규칙 1 — 동물마다 정해진 점수
      A.bump(k.pt);
      Z.caught++;
      showCaught(true);
      G.combo++;
      if (G.combo > G.bestCombo) G.bestCombo = G.combo;
      A.el('g-combo').textContent = G.combo;
      item.el.classList.add('caught');
      /* 유니콘은 6종 중 제일 값진 한 마리(+100)다.
         작은 토스트로는 10점 토끼와 화면상 똑같아서 큰 보상 연출을 건다. */
      if (k.id === 'unicorn') {
        /* 색은 유니콘의 연보라(#c9a7ff)가 아니라 진보라로 준다 —
           밝은 잔디 위에서는 연보라 글씨가 배경에 묻힌다 */
        A.cheer({ icon: '🦄', name: '유니콘을 잡았다!', sub: '+' + k.pt + '포인트 · 제일 값진 동물', color: '#6d28d9' });
      } else {
        A.flashItem({ icon: kindSvg(k.id), name: k.name + ' 잡기 성공! +' + k.pt, color: k.color });
      }

      // 규칙 6 — 안 틀리고 연속 5번
      Z.streak++;
      if (Z.streak >= STREAK_N) {
        Z.streak = 0;
        A.bump(STREAK_PT);
        var owner = G;
        setTimeout(function () {
          if (owner !== A.state() || owner.over) return;
          A.flashItem({ icon: '⭐', name: '연속 ' + STREAK_N + '번! 보너스 +' + STREAK_PT, color: '#ffd166' });
        }, 420);
      }
      showStreak();
    }
    showPt();
    removeSoon(item, 620);
  }

  /* ---------- 규칙 2 — 동물을 놓치면 -50 ----------
     "놓쳤다" 를 두 가지로 나눈다(수치는 기획서 그대로 -50 · -10 이다).
       · 한 글자라도 치던 동물이 지나갔다  → 진짜로 놓친 것 = -50 (규칙 2)
       · 손도 못 댄 동물이 지나갔다        → 저절로 달아난 것과 같다 = -10 (규칙 3)
     처음 치는 아이는 한 번에 한 마리밖에 못 치는데, 나머지 네 마리가 지나갈 때마다
     -50 씩 붙으면 2분 30초 내내 「포인트: 0점」만 보게 된다. */
  function escaped(it) {
    it.dead = true;
    G.items = G.items.filter(function (x) { return x !== it; });
    Z.lanes[it.lane] = null;

    /* 하이에나는 "잡으면 안 되는" 함정이다(규칙 3). 안 잡고 보낸 걸
       "동물을 놓쳤다"(규칙 2) 로 세어 -50 을 물리면 규칙끼리 어긋난다.
       그래서 하이에나가 지나가는 건 점수를 건드리지 않는다. */
    if (KMAP[it.kind].trap) {
      it.el.classList.add('gone');
      removeSoon(it, 700);
      return;
    }

    var name = KMAP[it.kind].name;
    it.el.classList.add('gone');
    if (it.touched) {
      Z.missed++;
      A.bump(MISS_PT);
      A.breakCombo();
      Z.streak = 0;
      showStreak();
      showPt(true);
      shake();
      A.sfx('bad');
      A.flashItem({ icon: kindSvg(it.kind), name: name + ' 놓침 ' + MISS_PT + '포인트', color: '#ff8fab' });
    } else {
      Z.fled++;
      A.bump(FLEE_PT);
      showPt(true);
      A.flashItem({ icon: kindSvg(it.kind), name: name + ' 탈출 ' + FLEE_PT, color: '#9ec5ff' });
    }
    removeSoon(it, 700);
  }

  /* ---------- 규칙 3 — 10초마다 한 마리가 저절로 달아난다 ---------- */
  function autoFlee() {
    // 지금 치고 있는 동물(lock)은 빼 준다 — 다 쳐 가는데 뺏기면 아이가 억울해한다
    var live = Z.list.filter(function (it) { return !it.dead && !it.lock && !KMAP[it.kind].trap; });
    if (!live.length) return;                    // 잡을 동물이 없으면 그냥 넘어간다
    var it = live[Math.floor(Math.random() * live.length)];
    it.dead = true;
    G.items = G.items.filter(function (x) { return x !== it; });
    Z.lanes[it.lane] = null;
    Z.fled++;
    A.bump(FLEE_PT);
    // 왜 깎였는지 화면에 보여 준다 — 안 그러면 점수가 저 혼자 줄어드는 것처럼 보인다
    showPt(true);
    it.el.classList.add('gone');
    A.flashItem({ icon: '⏱', name: '한 마리가 달아났어요 ' + FLEE_PT + ' (' + KMAP[it.kind].name + ')', color: '#9ec5ff' });
    removeSoon(it, 700);
  }

  function removeSoon(it, ms) {
    setTimeout(function () {
      if (it.el && it.el.parentNode) it.el.remove();
      if (Z) Z.list = Z.list.filter(function (x) { return x !== it; });
    }, ms);
  }

  /** 사육사가 올가미를 던진다 — 몸도 같이 앞으로 기울인다 */
  function lasso(it) {
    var field = A.el('zoo-field');
    if (!field) return;
    var kb = A.stage().querySelector('.zoo-keeperbox');
    if (kb) {
      kb.classList.remove('throw');
      void kb.offsetWidth;
      kb.classList.add('throw');
    }
    var rope = document.createElement('div');
    rope.className = 'zoo-rope';
    rope.style.left = '94%';
    // 발이 아니라 몸통 높이로 날아간다
    rope.style.top = (LANES[it.lane] - 7) + '%';
    field.appendChild(rope);
    var x = it.x;
    setTimeout(function () {
      rope.style.left = x + '%';
      rope.classList.add('fly');
    }, 20);
    setTimeout(function () { if (rope.parentNode) rope.remove(); }, 620);
  }

  function shake() {
    var st = A.stage();
    st.classList.add('zoo-shake');
    setTimeout(function () { st.classList.remove('zoo-shake'); }, 430);
  }

  /* ---------- 낱말 표시 갱신 ---------- */
  function draw() {
    if (!Z) return;
    for (var i = 0; i < Z.list.length; i++) {
      var it = Z.list[i];
      if (it.dead) continue;
      // 한 글자라도 친 적이 있는지 기억해 둔다 (놓쳤을 때 -50 / -10 을 가르는 기준)
      if (it.lock && it.matched > 0) it.touched = true;
      it.wEl.innerHTML = A.wordHtml(it);
      it.el.classList.toggle('lock', !!it.lock);
    }
  }

  /* =========================================================
     끝 화면 (기획서 4쪽 오른쪽) —
     "게임 끝!" · 포인트 상자 · 다시하기 · 다음단계 · 난이도 3종
     ========================================================= */
  function finish() {
    Z.over = true;
    var win = Z.caught > Z.missed;
    A.gameOver('동물 ' + Z.caught + '마리를 잡았어요', win, {
      detail:'놓친 동물 ' + Z.missed + '마리 · 달아난 동물 ' + Z.fled + '마리',
      pick:DIFFS.map(function(d) { return d.name; }),
      index:diffIdx,
      select:function(i) { diffIdx=i; GAMES.start('zoo'); },
      next:diffIdx < DIFFS.length - 1 && {
        id:'zoo-next',
        go:function() { diffIdx++; GAMES.start('zoo'); }
      }
    });
  }

  GAMES.register('zoo', {
    name: '탈출하는 동물을 잡아라!', credit: '동물의 왕국', icon: '🦁',
    desc: '동물이 우리를 탈출했어요! 동물이 든 팻말의 낱말을 치면 잡습니다. 유니콘은 100점, 하이에나는 함정!',
    pdf: 'game_vibe/20260818104957.pdf',
    start: start, step: step, hit: hit, draw: draw
  });
})();
