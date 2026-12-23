/* g-base.js — 야구게임 (기획 · 해산물 연합팀)
   game_vibe/20260818105044.pdf 의 규칙과 그림을 그대로 옮겼다.

   기획서 규칙(원문)을 옮긴 자리
     1. 게임을 시작하면 청팀과 백팀으로 나눈다 (팀 배치는 랜덤)   → pickTeam()
     2. 공격할 때 야구공 속도는 랜덤으로 2초~10초                 → FLY_MIN / FLY_MAX
     3. 타자가 오답을 쓰거나 제한시간 안에 못 쓰면 스트라이크
        (볼은 없다)                                              → strike() / wrongInput()
     4. 답을 맞히면 난이도에 따라 안타·2루타·3루타,
        홈런은 1/20 확률                                          → swing() / HOMER
     5. 수비 때 못 쓰면 상대가 안타·2루타·3루타,
        수비가 맞으면 아웃 또는 fly out                            → concede() / defOut()
     6. 낱말은 야구공에 쓰여 있다                                  → .base-ball 안의 낱말
     · 단계별 자리 = 이 앱의 1~7단계                               → DATA.WORD_UPTO[n]

   기획서에 없어서 정한 것 (보고서에도 적었다)
     · 3이닝 (동점이면 최대 6회까지 연장) — 한 판 5~7분
     · 난이도별 안타/2루타/3루타 비율 (HITMIX / CPUMIX)
     · 오답은 한 타석에 한 번 봐준다 — 첫 오타는 "다시!" 만, 두 번째부터 스트라이크
       (한/영 키가 영문일 때는 아예 안 센다)
     · 경기 첫 타석의 첫 공만 제일 느린 구간(8~10초)으로 던진다
     · 홈런 공은 낱말을 2~3타로 짧게 골라 준다 (제일 빠른 공이라서)
   ========================================================= */
(function () {
  'use strict';
  var A = GAMES.api;

  /* ---------- 기획서 수치 (그대로) ---------- */
  var FLY_MIN = 2;                 // 규칙 2 — 공 속도 2초
  var FLY_MAX = 10;                // 규칙 2 — 공 속도 10초
  var HOMER = 1 / 20;              // 규칙 4 — 홈런 1/20
  var STRIKES = 3;                 // 규칙 3 — 삼진 (볼 없음)
  var OUTS = 3;                    // 야구 규칙

  /* ---------- 기획서에 없어서 정한 값 ---------- */
  var INNINGS = 3;                 // 3이닝 — 초등학생이 5~7분에 끝낼 수 있는 길이
  var MAX_INNINGS = 6;             // 동점이면 연장, 6회에서 무승부
  /* 한 이닝은 아웃 3개 또는 타석 6번까지.
     맞히면 무조건 안타라(규칙 4) 잘 치는 아이는 아웃이 안 나와 이닝이 안 끝난다.
     반대로 수비를 못 하는 아이는 점수를 끝없이 내주게 된다. 둘 다 막는 장치다. */
  var MAX_PA = 6;
  /* 난이도별 안타 / 2루타 / 3루타 비율 (홈런 1/20 을 뺀 나머지를 나눈다).
     어려운 난이도일수록 낱말이 어려우니 쳤을 때 더 크게 쳐 준다. */
  var HITMIX = { easy: [75, 20, 5], normal: [60, 28, 12], hard: [45, 33, 22] };
  /* 수비에서 놓쳤을 때 상대가 치는 비율 — 어려울수록 상대도 크게 친다 */
  var CPUMIX = { easy: [80, 15, 5], normal: [70, 22, 8], hard: [55, 30, 15] };
  var DIFFNAME = { easy: '쉬움', normal: '보통', hard: '하드' };
  /* 난이도별로 한 타석에 쓸 낱말 길이(타수) 범위 */
  var DIFFLEN = { easy: [3, 7], normal: [4, 10], hard: [5, 14] };

  var TEAM = {
    blue: { key: 'blue', name: '청팀', c1: '#3b82f6', c2: '#1d4ed8', ink: '#eaf2ff' },
    white: { key: 'white', name: '백팀', c1: '#f4f6fa', c2: '#c8ced9', ink: '#1b2333' }
  };

  /* 공의 종류 — 날아올 때 이미 1루타/2루타/3루타/홈런이 정해져 있다.
     확률은 규칙 4 그대로(HOMER 1/20 → 나머지는 HITMIX·CPUMIX).
     속도는 규칙 2 의 2~10초 범위를 종류별 구간으로 쪼갠 것 — 좋은 공일수록 빨리 지나간다. */
  /* sec  = 공격(내가 칠 때) 도달 시간, dsec = 수비(상대가 친 공) 도달 시간.
     수비가 너무 쉬우면 컴퓨터가 점수를 못 낸다. 상대 타구는 더 빨리 온다. */
  var KIND = {
    h1: { cls: 'k1', bases: 1, label: '1루타', name: '안타!', foe: '상대 안타', sec: [6, 10], dsec: [4, 6.5] },
    h2: { cls: 'k2', bases: 2, label: '2루타', name: '2루타!', foe: '상대 2루타', sec: [4.5, 7], dsec: [3, 4.6] },
    h3: { cls: 'k3', bases: 3, label: '3루타', name: '3루타!', foe: '상대 3루타', sec: [3, 5], dsec: [2.3, 3.4] },
    hr: { cls: 'khr', bases: 4, label: '홈런', name: '홈런!', foe: '상대 홈런', sec: [2, 3.5], dsec: [1.8, 2.6] }
  };
  var G, C;

  /* =========================================================
     그림 — 기획서 3·4쪽을 SVG 로 옮겼다
     ========================================================= */

  var S = STUDENT_STAGE, art = STUDENT_ART;
  function runnerSvg() { return S.athlete('run'); }
  function sunSvg() {
    var rays = art.many(12, function(i) {
      return art.at(0,0,1,art.line('M0-43V-55','#ffae32',7),i*30);
    });
    return art.svg(rays + art.dot(0,0,33,'#ffde61',art.ink,3) +
      art.at(0,-4,1,art.eyes(14)+art.cheeks(19,'#ffab57')+art.smile),'-60 -60 120 120');
  }
  function ballSvg() {
    return art.svg(art.at(0,0,1,art.ball(false,'var(--ball)'),90),'-66 -66 132 132','base-ballsvg');
  }

  function introHtml() {
    var lv = '', i, d;
    for (i = 1; i <= 7; i++) {
      lv += '<button type="button" class="base-chip" data-lv="' + i + '">' + i + '단계</button>';
    }
    var dk = ['easy', 'normal', 'hard'], df = '';
    for (i = 0; i < dk.length; i++) {
      d = dk[i];
      df += '<button type="button" class="base-chip sm" data-df="' + d + '">' + DIFFNAME[d] + '</button>';
    }
    var me = TEAM[C.mine], you = TEAM[C.cpu];
    return STUDENT_STAGE.intro('base', [
      '공에 적힌 <b>낱말</b>을 쳐요. 공격에서는 안타, 수비에서는 아웃이에요.',
      '좋은 공일수록 빨라요. 한 타석에서 두 번 틀리면 스트라이크예요.'
    ], {
      sample:'<div class="camp-teams"><b class="' + me.key + '">나 · ' + me.name + '</b> 대 ' +
        '<b class="' + you.key + '">컴퓨터 · ' + you.name + '</b></div>',
      controls:'<div class="camp-pick" id="base-dfrow" role="group" aria-label="난이도">' + df + '</div>' +
        '<div class="camp-pick" id="base-lvrow" role="group" aria-label="낱말 단계">' + lv + '</div>',
      button:'<b id="base-gotx">1단계</b>로 시작', buttonId:'base-go'
    });
  }

  /* =========================================================
     경기장 화면
     ========================================================= */
  function shellHtml() {
    return '' +
      /* ---- 공격 화면 (기획서 3쪽) ---- */
      '<div class="base-att">' +
      S.baseballField() +
      '  <div class="base-runner r1" id="base-r1">' + runnerSvg() + '</div>' +
      '  <div class="base-runner r2" id="base-r2">' + runnerSvg() + '</div>' +
      '  <div class="base-runner r3" id="base-r3">' + runnerSvg() + '</div>' +
      /* 베이스 사이를 달려가는 주자가 잠깐 생겼다 사라지는 자리 */
      '  <div class="base-runlay" id="base-runlay"></div>' +
      '  <div class="base-pitcher" id="base-pitcher">' + S.athlete('pitch') + '</div>' +
      '  <div class="base-batter">' + S.athlete('bat') + '</div>' +
      '  <div class="base-scorebox" id="base-scorebox"><b id="base-sb-me">0</b><i>:</i><b id="base-sb-you">0</b></div>' +
      '</div>' +
      /* ---- 수비 화면 (기획서 4쪽) ---- */
      '<div class="base-def">' +
      '  <div class="base-sun">' + sunSvg() + '</div>' +
      S.bleachers(true) +
      '  <div class="base-glove" id="base-glove">' + S.defenseGlove() + '</div>' +
      '</div>' +
      /* ---- 공 (두 화면이 같이 쓴다) ---- */
      '<div class="base-ball" id="base-ball">' + ballSvg() +
      '  <span class="base-tag" id="base-tag"></span>' +
      '  <span class="base-word" id="base-word"></span>' +
      '</div>' +
      /* ---- 오른쪽 위 스코어보드 (기획서 4쪽) ---- */
      '<div class="base-board">' +
      '  <div class="base-btable">' +
      '    <div class="row white"><span class="t">백</span><span class="n" id="base-bd-white">0</span></div>' +
      '    <div class="row blue"><span class="t">청</span><span class="n" id="base-bd-blue">0</span></div>' +
      '  </div>' +
      '  <div class="base-bside">' +
      '    <div class="base-inn"><i id="base-inn-ar">▲</i><b id="base-inn-no">1</b><span>회</span>' +
      '      <em id="base-pa">타석 1/' + MAX_PA + '</em></div>' +
      '    <div class="base-onbase"><span class="lb">진루</span>' +
      '      <span class="dia" id="base-d3"></span><span class="dia" id="base-d2"></span><span class="dia" id="base-d1"></span>' +
      '    </div>' +
      '    <div class="base-outs"><span class="lb">아웃</span>' +
      '      <span class="o" id="base-o1"></span><span class="o" id="base-o2"></span><span class="o" id="base-o3"></span>' +
      '    </div>' +
      '    <div class="base-strikes"><span class="lb">스트라이크</span>' +
      '      <span class="s" id="base-s1"></span><span class="s" id="base-s2"></span><span class="s" id="base-s3"></span>' +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<div class="base-half" id="base-half"></div>' +
      /* 첫 오타를 봐줄 때 뜨는 표시 — 스트라이크가 아니라 "다시 쳐" 라는 뜻 */
      '<div class="base-again" id="base-again"><b>한 번 더!</b><span>다시 쳐 보세요</span></div>' +
      '<div class="base-banner" id="base-banner"></div>';
  }

  /* =========================================================
     시작
     ========================================================= */
  function start() {
    // 규칙 1 — 청팀 / 백팀 랜덤 배치
    var mine = Math.random() < 0.5 ? 'blue' : 'white';
    C = {
      mine: mine, cpu: mine === 'blue' ? 'white' : 'blue',
      stage: 1, diff: 'normal',
      inning: 1, top: true,            // top=true 면 우리 공격(초)
      outs: 0, strikes: 0, pa: 0,
      bases: [false, false, false],
      run: { me: 0, cpu: 0 },
      outsDone: 0,
      phase: 'init', wait: 0,
      fly: 0, t: 0, ball: null, used: [], lastWord: '',
      miss: 0, grace: 0, firstPitch: true
    };

    A.prepare('base', introHtml());
    G = A.state();
    G.base = C;
    G.items = [];

    // 앱에서 고른 단계·난이도를 기본값으로
    C.stage = (G.level && G.level.no) || 1;
    C.diff = G.diff && HITMIX[G.diff.id] ? G.diff.id : 'easy';

    var wrap = document.createElement('div');
    wrap.className = 'base-wrap attack';
    wrap.innerHTML = shellHtml();
    A.stage().appendChild(wrap);
    C.wrap = wrap;
    setTeamColors();

    bindIntro();
    showBoard();
    showBall(false);
    updHead();
  }

  /** 인트로의 단계·난이도 버튼 (인트로를 클릭하면 넘어가니 stopPropagation 필수) */
  function bindIntro() {
    var st = A.stage();
    var mark = function (row, attr, val) {
      var bs = row.querySelectorAll('button'), i;
      for (i = 0; i < bs.length; i++) {
        var on = bs[i].getAttribute(attr) === String(val);
        bs[i].classList.toggle('on', on);
        bs[i].setAttribute('aria-pressed', String(on));
      }
    };
    var lvRow = st.querySelector('#base-lvrow');
    var dfRow = st.querySelector('#base-dfrow');
    if (!lvRow || !dfRow) return;

    var click = function (row, attr, set) {
      row.addEventListener('click', function (e) {
        var b = e.target;
        while (b && b !== row && b.tagName !== 'BUTTON') b = b.parentNode;
        if (!b || b === row) return;
        e.stopPropagation();
        set(b.getAttribute(attr));
        mark(row, attr, b.getAttribute(attr));
        updHead();
      });
    };
    click(lvRow, 'data-lv', function (v) { C.stage = parseInt(v, 10) || 1; });
    click(dfRow, 'data-df', function (v) { if (HITMIX[v]) C.diff = v; });
    mark(lvRow, 'data-lv', C.stage);
    mark(dfRow, 'data-df', C.diff);

  }

  function updHead() {
    var h = A.el('game-lv');
    if (h) {
      h.textContent = C.stage + '단계 · ' + DIFFNAME[C.diff] + ' · 나는 ' + TEAM[C.mine].name;
    }
    var g = A.el('base-gotx');
    if (g) g.textContent = C.stage + '단계';
    /* 최고 기록은 단계·난이도마다 따로 남긴다.
       안 그러면 1단계 쉬움 기록과 7단계 하드 기록이 한 칸에 겹쳐 쓰인다. */
    A.recKey(C.stage + '단계-' + DIFFNAME[C.diff]);
  }

  function setTeamColors() {
    var w = C.wrap;
    w.style.setProperty('--me1', TEAM[C.mine].c1);
    w.style.setProperty('--me2', TEAM[C.mine].c2);
    w.style.setProperty('--meink', TEAM[C.mine].ink);
    w.style.setProperty('--you1', TEAM[C.cpu].c1);
    w.style.setProperty('--you2', TEAM[C.cpu].c2);
    w.style.setProperty('--youink', TEAM[C.cpu].ink);
  }

  /* =========================================================
     낱말 고르기 — 단계별 자리 (DATA.WORD_UPTO) + 공 속도에 맞는 길이
     ========================================================= */
  function pickWord(sec, kind) {
    var pool = (DATA.WORD_UPTO[C.stage] || []).slice();
    if (!pool.length) pool = DATA.WORDS.slice();

    var lim = DIFFLEN[C.diff] || DIFFLEN.normal;
    // 2초짜리 빠른 공에 열 글자 낱말이 나오면 손도 못 대니 공 속도에 길이를 맞춘다
    var byTime = Math.max(3, Math.round(sec * 1.8));
    var lo = lim[0], hi = Math.min(lim[1], byTime);
    if (hi < lo) hi = lo;

    var fit;
    if (kind === 'hr') {
      /* 홈런 공은 제일 빠르다(2~3.5초). 여기에 보통 길이 낱말을 얹으면 스무 번에 한 번뿐인
         기쁨이 스무 번에 한 번뿐인 확정 스트라이크가 된다 — 검토에서 나온 지적이다.
         속도(기획서 수치)는 그대로 두고 낱말만 확실히 짧게 고른다: 2~3타.
         그 단계에 2~3타 낱말이 모자라면 넉넉해질 때까지만 한 타씩 늘린다. */
      hi = 3;
      do {
        fit = pool.filter(function (w) { var n = A.keyLen(w); return n >= 2 && n <= hi; });
        hi++;
      } while (fit.length < 4 && hi <= 6);
      if (!fit.length) fit = pool;
    } else {
      fit = pool.filter(function (w) {
        var n = A.keyLen(w);
        return n >= lo && n <= hi;
      });
      if (fit.length < 6) {
        fit = pool.filter(function (w) { return A.keyLen(w) <= hi + 2; });
      }
      if (!fit.length) fit = pool;
    }

    for (var t = 0; t < 30; t++) {
      var w = fit[Math.floor(Math.random() * fit.length)];
      if (C.used.indexOf(w) < 0) {
        C.used.push(w);
        if (C.used.length > 20) C.used.shift();
        return w;
      }
    }
    return fit[Math.floor(Math.random() * fit.length)];
  }

  /* =========================================================
     한 타석(공 하나) 던지기
     ========================================================= */
  /** 공의 종류를 뽑는다 — 규칙 4 의 확률 그대로 (공격 HITMIX / 수비 CPUMIX) */
  function pickKind() {
    if (Math.random() < HOMER) return 'hr';        // 규칙 4 — 홈런 1/20
    var tbl = C.top ? HITMIX : CPUMIX;
    var mix = tbl[C.diff] || tbl.normal;
    var r = Math.random() * (mix[0] + mix[1] + mix[2]);
    if (r < mix[0]) return 'h1';
    if (r < mix[0] + mix[1]) return 'h2';
    return 'h3';
  }

  /** 공에 종류 옷을 입힌다 — 색 · 딱지 */
  function paintBall(kind) {
    var b = A.el('base-ball');
    if (b) {
      // .foe — 상대가 친 공. 붉은 테두리가 둘려서 내가 칠 공과 한눈에 구분된다
      b.className = 'base-ball' + (b.classList.contains('on') ? ' on' : '') +
        ' ' + KIND[kind].cls + (C.top ? '' : ' foe');
    }
    var t = A.el('base-tag');
    if (t) t.textContent = (C.top ? '' : '상대 ') + KIND[kind].label + ' 공';
  }

  function pitch() {
    /* 새 공 = 새 타석. 앞 타석에서 치던 글자가 남아 있으면 안 된다.
       스트라이크·아웃·이닝 교대 어느 길로 왔든 여기를 반드시 거친다. */
    clearIn(C.lastWord);
    C.lastWord = '';

    /* 한 타석에 오타 한 번은 봐준다 — 타석이 바뀌면 그 기회도 새로 준다 (규칙 3) */
    C.miss = 0;
    C.grace = 0;

    /* 규칙 2 의 "2초~10초" 를 종류별 구간으로 쪼갰다 — 좋은 공일수록 빨리 지나간다 */
    var kind = pickKind();
    // 수비(상대 타구)는 더 빨리 온다 — 안 그러면 컴퓨터가 점수를 못 낸다
    var sec = C.top ? KIND[kind].sec : KIND[kind].dsec;
    C.fly = sec[0] + Math.random() * (sec[1] - sec[0]);
    /* 경기 첫 타석의 첫 공만 제일 느린 구간(8~10초)으로. 랜덤이라 첫 공이 2초로 오면
       아이가 낱말을 읽기도 전에 스트라이크였다. 범위(2~10초)는 기획서 그대로다. */
    if (C.firstPitch) {
      C.firstPitch = false;
      C.fly = 8 + Math.random() * 2;
    }
    C.t = 0;
    C.lane = 30 + Math.random() * 40;      // 수비 때 공이 떨어지는 자리
    var word = pickWord(C.fly, kind);      // 빠른 공일수록 · 홈런 공이면 더 짧은 낱말이 나온다

    var ballEl = A.el('base-ball');
    var wEl = A.el('base-word');
    wEl.className = 'base-word n' + Math.min(7, word.length);
    paintBall(kind);
    var it = {
      word: word, el: ballEl, wEl: wEl, hitKind: kind,
      lock: false, matched: 0, dead: false
    };
    C.ball = it;
    G.items = [it];       // 판정 상태(lock·matched)도 새 항목으로 갈아 끼운다
    C.phase = 'fly';
    showBall(true);
    moveBall(0);
    draw();
  }

  function showBall(on) {
    var b = A.el('base-ball');
    if (b) b.classList.toggle('on', !!on);
  }

  /** 공을 날린다 — 공격이면 마운드에서 홈으로, 수비면 하늘에서 글러브로 */
  function moveBall(p) {
    var b = A.el('base-ball');
    if (!b) return;
    var x, y, sc;
    if (C.top) {
      // 마운드 옆에서 홈 플레이트로. 공이 투수의 얼굴을 가리지 않는다.
      x = 54 - 4 * p + Math.sin(p * 5) * 1.4;
      y = 32 + 46 * (p * p * 0.6 + p * 0.4);
    } else {
      // 수비 첫 장면에도 낱말이 보이도록 전광판 아래에서 출발한다.
      x = C.lane + (43 - C.lane) * p;
      y = 31 + 30 * p;
    }
    sc = .84 + .25 * p;
    b.style.left = x + '%';
    b.style.setProperty('--y',y + '%');
    b.style.setProperty('--sc', sc.toFixed(3));
    if (!C.top) b.style.setProperty('--p', p.toFixed(4));
  }

  /** 입력창을 비운다 — 값만 지우면 안 된다.
      한글 IME 는 입력창을 비운 뒤에 조합 중이던 글자를 뒤늦게 밀어 넣는다.
      그래서 "아" 까지만 치고 스트라이크로 넘어가면 다음 공에 "아" 가 남아 있었다.
      games.js 의 clearInput(직전낱말) 은 그 꼬리 글자를 0.7초간 걸러 내는 장치를 함께 건다.
      빨간 경고 테두리도 여기서 같이 지운다 (오답 뒤 새 공이 빨간 테두리로 시작했다). */
  function clearIn(word) {
    var el = A.el('gamein');
    /* 꼬리로 넘길 것은 "아이가 방금 친 글자" 다.
       낱말을 다 친 경우엔 그게 곧 낱말이고, "아" 까지만 치다 만 경우엔 "아" 다.
       낱말을 넘기면 치다 만 글자는 못 걸러 낸다 — 그게 이번 버그였다. */
    var typed = (el && el.value) || '';
    A.clearInput(typed || word || '');
    if (el) el.style.borderColor = '';
    if (G) G.wasBad = false;
  }

  /* =========================================================
     매 프레임
     ========================================================= */
  function step(dt) {
    if (!C || !G || G.over) return;

    if (C.phase === 'init') { half(true); return; }

    if (C.phase === 'wait') {
      C.wait -= dt;
      if (C.wait <= 0) afterWait();
      return;
    }

    if (C.phase !== 'fly') return;

    C.t += dt;
    var p = C.t / C.fly;
    if (p > 1) p = 1;
    moveBall(p);

    // 규칙 3 — 오답을 쓰면 스트라이크 (한/영 키가 영문 상태면 봐준다)
    if (C.grace > 0) C.grace -= dt;         // 봐준 직후엔 잠깐 안 잰다 (아래 warnTypo 설명)
    else if (C.ball && !C.ball.dead) {
      var v = A.el('gamein').value;
      if (v) {
        var j = HG.judge(C.ball.word, v);
        if (!j.ok && !j.engMode) { wrongInput(); return; }
      }
    }

    if (p >= 1) timeUp();
  }

  /* ---------- 오답 (규칙 3) ----------
     예전엔 한 글자만 틀려도 곧바로 스트라이크였다. 한/영 오류만 봐주고 한글 오타는
     안 봐줬는데, 3학년이 제일 많이 하는 게 바로 그 한글 오타다. 그래서 한 타석에 세 번
     치면 세 번 다 삼진이었다("초보가 아예 못 하는 게임" 1위).
     규칙 3(오답을 쓰면 스트라이크)은 지키되 한 타석에 한 번만 봐준다 —
     첫 오타는 입력창을 비우고 "다시!" 만 띄우고, 두 번째 오타부터 스트라이크다. */
  function wrongInput() {
    if (C.miss === 0) { warnTypo(); return; }
    /* 여기서 먼저 비우면 안 된다 — 아래 strike/concede 가 부르는 endBall() 이
       "방금 친 글자" 를 봐야 한글 조합 잔여 글자를 걸러 낼 수 있다 */
    if (C.top) strike('또 오답! 스트라이크');
    else concede('또 오답! 못 잡았어요');
  }

  /** 첫 오타 — 입력창만 비우고 "다시!" 를 띄운다. 공은 계속 날아온다. */
  function warnTypo() {
    C.miss = 1;
    A.sfx('bad');
    clearIn(C.lastWord);
    /* 비운 직후엔 한글 IME 가 조합 중이던 글자를 뒤늦게 밀어 넣는다.
       그 글자를 또 오답으로 세면 봐준 보람도 없이 바로 스트라이크가 된다.
       0.8초 동안은 재지 않는다 (games.js 의 꼬리 글자 필터가 도는 시간과 같다). */
    C.grace = 0.8;
    var el = A.el('base-again');
    if (el) {
      el.className = 'base-again';
      void el.offsetWidth;              // 애니메이션을 다시 처음부터 돌린다
      el.className = 'base-again on';
    }
  }

  /* ---------- 시간 초과 (규칙 3·5) ---------- */
  function timeUp() {
    if (C.top) strike('못 쳤어요! 스트라이크');
    else concede('공을 놓쳤어요!');
  }

  /* =========================================================
     공격 — 규칙 3·4
     ========================================================= */
  /** 틀렸을 때 화면이 한 번 흔들린다 — 손끝 말고 몸으로 오는 신호가 하나는 있어야 한다 */
  function shake() {
    var st = A.stage();
    if (!st) return;
    st.classList.remove('base-shake');
    void st.offsetWidth;
    st.classList.add('base-shake');
    setTimeout(function () { if (st) st.classList.remove('base-shake'); }, 460);
  }

  function strike(why) {
    endBall();
    A.breakCombo();
    A.sfx('bad');
    shake();
    C.strikes++;
    showBoard();
    if (C.strikes >= STRIKES) {
      banner('삼진 아웃', why + ' · 스트라이크 ' + STRIKES + '개', 'out');
      A.flashItem({ icon: '✖', name: '삼진 아웃!', color: '#ff6b81' });
      addOut();
    } else {
      banner('스트라이크 ' + C.strikes, why + (C.fly < 4 ? ' (빠른 공이었어요)' : ''), 'strike');
      wait(1.0);
    }
  }

  /** 낱말을 다 쳤을 때 — 공격이면 안타 판정, 수비면 아웃 판정 */
  function hit(item) {
    if (!C || !C.ball || item !== C.ball || C.phase !== 'fly') return;
    endBall();
    A.addScore(item.word);
    if (C.top) swing(item);
    else defOut(item);
  }

  /* 규칙 4 — 안타·2루타·3루타·홈런.
     주사위는 공을 던질 때(pickKind) 이미 굴렸다. 여기서는 그 공의 종류를 그대로 쓴다. */
  function swing(item) {
    var kind = item.hitKind || 'h1';
    var K = KIND[kind];
    var bases = K.bases, name = K.name, icon, color;
    if (kind === 'hr') { icon = '💥'; color = '#ffd166'; A.bump(100); }
    else { icon = '⚾'; color = '#6ee7a0'; }
    var got = advance(bases, true);
    C.strikes = 0;
    showBoard();
    banner(name, got > 0 ? (got + '점을 냈어요!') : ('“' + item.word + '” 성공!'),
      kind === 'hr' ? 'hr' : 'hit');
    if (kind === 'hr') {
      /* 이 게임 최고의 순간 — 스무 번에 한 번뿐이다(규칙 4). 여기만 큰 보상을 쓴다. */
      A.cheer({ icon: '💥', name: '홈런!', sub: '스무 번에 한 번' + (got > 1 ? ' · ' + got + '점' : ''), color: '#ffd166' });
    } else {
      A.sfx('hit');
      A.flashItem({ icon: icon, name: name + (got ? ' +' + got + '점' : ''), color: color });
    }
    swingBat();
    endPa(kind === 'hr' ? 1.9 : 1.35);
  }

  function swingBat() {
    var w = C.wrap;
    if (!w) return;
    w.classList.add('swing');
    setTimeout(function () { w.classList.remove('swing'); }, 520);
  }

  /* =========================================================
     수비 — 규칙 5
     ========================================================= */
  /* 맞히면 아웃 또는 fly out */
  function defOut(item) {
    var fly = Math.random() < 0.5;
    var sub = item.hitKind === 'hr' ? '홈런 공을 잡아냈어요!'
      : (fly ? '뜬공을 글러브로 잡았어요' : '“' + item.word + '” 잡기 성공!');
    banner(item.hitKind === 'hr' ? '홈런 저지!' : (fly ? '뜬공 아웃!' : '아웃!'), sub, 'out');
    A.sfx('hit');
    A.flashItem({ icon: '🧤', name: fly ? '뜬공을 잡았어요' : '아웃! 잘 잡았어요', color: '#6ee7a0' });
    catchPop();
    addOut();
  }

  /* 못 쓰면 상대가 안타·2루타·3루타·홈런 — 놓친 그 공에 적혀 있던 종류 그대로 */
  function concede(why) {
    var kind = (C.ball && C.ball.hitKind) || 'h1';
    endBall();
    A.breakCombo();
    A.sfx('bad');
    shake();
    var K = KIND[kind];
    var bases = K.bases, name = K.foe;
    var got = advance(bases, false);
    showBoard();
    banner(name, why + (got ? ' · ' + got + '점을 줬어요' : ''), 'bad');
    A.flashItem({ icon: '😣', name: name + (got ? ' -' + got + '점' : ''), color: '#ff6b81' });
    endPa(1.35);
  }

  function catchPop() {
    var g = A.el('base-glove');
    if (!g) return;
    g.classList.add('pop');
    setTimeout(function () { if (g) g.classList.remove('pop'); }, 480);
  }

  /* =========================================================
     주자 · 득점 · 아웃 (야구 규칙 그대로)
     ========================================================= */
  /* 베이스 자리 — 0 은 홈, 1·2·3 은 각 루. 야구장 SVG 의 베이스 좌표와 같다. */
  var BASEPOS = [
    { l: 50, t: 88 }, { l: 88, t: 52 }, { l: 50, t: 14 }, { l: 12, t: 52 }
  ];
  var RUN_SEG = 360;          // 한 베이스를 달리는 데 걸리는 시간(ms)

  function posOf(i) { return BASEPOS[i >= 4 ? 0 : i]; }

  /** 이번 타구로 누가 어디서 어디로 뛰는지 — C.bases 를 바꾸기 전에 뽑아 둔다 */
  function planRun(n) {
    var mv = [], i;
    for (i = 2; i >= 0; i--) {
      if (C.bases[i]) mv.push({ from: i + 1, to: Math.min(4, i + 1 + n) });
    }
    mv.push({ from: 0, to: Math.min(4, n) });      // 타자도 뛴다
    return mv;
  }

  /** 주자를 베이스 하나씩 달리게 한다. 달리는 동안 루에 서 있던 주자는 감춘다. */
  function runRunners(mv) {
    var lay = A.el('base-runlay');
    if (!lay || !mv.length) return;
    lay.innerHTML = '';
    C.wrap.classList.add('running');

    var longest = 0;
    mv.forEach(function (m) {
      var steps = m.to - m.from;
      if (steps <= 0) return;
      if (steps > longest) longest = steps;

      var el = document.createElement('div');
      el.className = 'base-run' + (C.top ? '' : ' foe');
      el.innerHTML = runnerSvg();
      var p0 = posOf(m.from);
      el.style.left = p0.l + '%';
      el.style.top = p0.t + '%';
      lay.appendChild(el);

      var at = m.from;
      var hop = function () {
        if (at >= m.to) {                       // 다 왔다
          if (m.to >= 4) el.classList.add('scored');   // 홈으로 들어온 주자
          setTimeout(function () { el.remove(); }, 160);
          return;
        }
        var was = posOf(at);
        at++;
        var p = posOf(at);
        el.classList.toggle('flip', p.l < was.l);      // 3루·홈 쪽으로 갈 땐 몸을 돌린다
        el.style.left = p.l + '%';
        el.style.top = p.t + '%';
        setTimeout(hop, RUN_SEG);
      };
      setTimeout(hop, 30);
    });

    // 다 뛰고 나면 루에 선 주자를 다시 보여 준다
    var wrap = C.wrap;
    C.runTimer = setTimeout(function () {
      wrap.classList.remove('running');
      if (lay) lay.innerHTML = '';
    }, longest * RUN_SEG + 220);
  }

  function advance(n, mine) {
    var got = 0, i;
    runRunners(planRun(n));
    if (n >= 4) {
      for (i = 0; i < 3; i++) { if (C.bases[i]) got++; C.bases[i] = false; }
      got++;                                  // 타자까지 홈인
    } else {
      for (i = 2; i >= 0; i--) {
        if (!C.bases[i]) continue;
        C.bases[i] = false;
        var to = i + n;
        if (to >= 3) got++;
        else C.bases[to] = true;
      }
      C.bases[n - 1] = true;                  // 타자가 밟은 베이스
    }
    if (mine) C.run.me += got; else C.run.cpu += got;
    return got;
  }

  function addOut() {
    endBall();
    C.outs++;
    C.outsDone++;
    C.strikes = 0;
    showBoard();
    A.progress(C.outsDone / (INNINGS * 2 * OUTS));
    endPa(1.4);
  }

  /** 한 타석이 끝났다 — 아웃 3개거나 타석 6번을 채웠으면 공수 교대 */
  function endPa(sec) {
    C.pa++;
    C.strikes = 0;
    showBoard();
    if (C.outs >= OUTS || C.pa >= MAX_PA) wait(sec + 0.2, 'half');
    else wait(sec);
  }

  function endBall() {
    if (C.ball) { C.lastWord = C.ball.word; C.ball.dead = true; }
    C.ball = null;
    G.items = [];
    C.phase = 'anim';
    showBall(false);
    clearIn(C.lastWord);      // 타석이 끝나는 즉시 한 번, 다음 공에서 한 번 더 비운다
  }

  function wait(sec, next) {
    C.phase = 'wait';
    C.wait = sec;
    C.next = next || 'pitch';
  }
  function afterWait() {
    hideBanner();
    if (C.next === 'half') half(false);
    else pitch();
  }

  /* =========================================================
     이닝 (초 = 우리 공격 / 말 = 우리 수비)
     ========================================================= */
  function half(first) {
    if (!first) {
      if (C.top) { C.top = false; }
      else { C.top = true; C.inning++; }
    }
    C.outs = 0; C.strikes = 0; C.pa = 0;
    C.bases = [false, false, false];

    // 경기 끝났는지
    if (C.inning > INNINGS) {
      if (C.run.me !== C.run.cpu) { finish(); return; }
      if (C.inning > MAX_INNINGS) { finish(); return; }      // 무승부
    }

    C.wrap.classList.toggle('attack', C.top);
    C.wrap.classList.toggle('defense', !C.top);
    showBoard();

    var t = C.inning + '회' + (C.top ? '초' : '말');
    var s = C.top ? '우리 ' + TEAM[C.mine].name + ' 공격' : '우리 ' + TEAM[C.mine].name + ' 수비';
    halfTitle(t, s, C.inning > INNINGS ? '연장전' : '');
    C.phase = 'wait';
    C.wait = 1.7;
    C.next = 'pitch';
  }

  function halfTitle(t, s, extra) {
    var el = A.el('base-half');
    if (!el) return;
    el.innerHTML = '<b>' + A.esc(t) + '</b><span>' + A.esc(s) + '</span>' +
      (extra ? '<em>' + A.esc(extra) + '</em>' : '');
    el.className = 'base-half on';
    setTimeout(function () {
      el.className = 'base-half';
    }, 1500);
  }

  function finish() {
    var me = C.run.me, you = C.run.cpu;
    var msg;
    if (me > you) msg = TEAM[C.mine].name + ' 승리!';
    else if (me < you) msg = TEAM[C.cpu].name + '이 이겼어요';
    else msg = '비겼어요';
    A.progress(1);
    A.gameOver(msg, me > you, {detail:'우리 ' + TEAM[C.mine].name + ' ' + me + '점 · 상대 ' + TEAM[C.cpu].name + ' ' + you + '점'});
  }

  /* =========================================================
     스코어보드 · 배너
     ========================================================= */
  function showBoard() {
    var w = C.run[C.mine === 'white' ? 'me' : 'cpu'];
    var b = C.run[C.mine === 'blue' ? 'me' : 'cpu'];
    txt('base-bd-white', w);
    txt('base-bd-blue', b);
    txt('base-sb-me', C.run.me);
    txt('base-sb-you', C.run.cpu);
    txt('base-inn-no', C.inning);
    txt('base-inn-ar', C.top ? '▲' : '▼');
    txt('base-pa', '타석 ' + Math.min(MAX_PA, C.pa + 1) + '/' + MAX_PA);

    var i;
    for (i = 1; i <= 3; i++) {
      cls('base-d' + i, 'on', C.bases[i - 1]);
      cls('base-o' + i, 'on', C.outs >= i);
      cls('base-s' + i, 'on', C.strikes >= i);
    }
    var bd = C.wrap.querySelector('.base-board');
    if (bd) {
      bd.classList.toggle('mine-white', C.mine === 'white');
      bd.classList.toggle('mine-blue', C.mine === 'blue');
    }
    // 그라운드 위의 주자 — 공격이면 우리 팀 색, 수비면 상대 팀 색으로 갈아입는다
    for (i = 1; i <= 3; i++) {
      cls('base-r' + i, 'on', C.bases[i - 1]);
      cls('base-r' + i, 'foe', !C.top);
    }
  }
  function txt(id, v) { var e = A.el(id); if (e) e.textContent = v; }
  function cls(id, c, on) { var e = A.el(id); if (e) e.classList.toggle(c, !!on); }

  function banner(big, sub, kind) {
    var el = A.el('base-banner');
    if (!el) return;
    el.innerHTML = '<b>' + A.esc(big) + '</b><span>' + A.esc(sub) + '</span>';
    el.className = 'base-banner on ' + kind;
  }
  function hideBanner() {
    var el = A.el('base-banner');
    if (el) el.className = 'base-banner';
  }

  /* ---------- 낱말 표시 갱신 ---------- */
  function draw() {
    if (!C || !C.ball) return;
    C.ball.wEl.innerHTML = A.wordHtml(C.ball);
    var b = A.el('base-ball');
    if (b) b.classList.toggle('lock', !!C.ball.lock);
  }

  GAMES.register('base', {
    name: '야구게임', credit: '해산물 연합팀', icon: '⚾',
    desc: '청팀과 백팀으로 나뉘어 야구를 해요. 공에 적힌 낱말을 치면 안타, 못 치면 스트라이크! 홈런은 스무 번에 한 번.',
    pdf: 'game_vibe/20260818105044.pdf',
    start: start, step: step, hit: hit, draw: draw
  });
})();
