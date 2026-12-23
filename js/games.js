/* =========================================================
   games.js — 타자 게임 5종
     defense : 낙하 낱말 방어전 (아이템 있음)
     race    : 컴퓨터와 달리기 (아이템 있음)
     mole    : 두더지 타자
     erase   : 낱말 지우개
     spell   : 마법사 주문 (아이템 있음)
   모두 고른 단계의 자판으로만 된 낱말을 쓴다.
   아이템은 게임 성격에 맞는 곳에만 넣었다 (GAME_ITEMS).
   ========================================================= */
var GAMES = (function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* 난이도
     컴퓨터를 처음 만지는 아이도 있어서 '처음'을 기본으로 둔다.
     fall 은 배수, 실제 낙하 속도는 BASE_FALL 에 곱해진다.
     ramp 는 시간이 갈수록 빨라지는 정도(0.10 이면 최대 1.10배). */
  var DIFFS = [
    { id: 'first', name: '처음', fall: 0.70, spawn: 4.6, aiCpm: 45, life: 9.5, maxUp: 1, alive: 2, ramp: 0.10, shortOnly: true },
    { id: 'easy', name: '쉬움', fall: 1.00, spawn: 3.6, aiCpm: 75, life: 7.0, maxUp: 2, alive: 3, ramp: 0.20, shortOnly: true },
    { id: 'normal', name: '보통', fall: 1.45, spawn: 2.7, aiCpm: 130, life: 5.0, maxUp: 3, alive: 4, ramp: 0.30 },
    { id: 'hard', name: '어려움', fall: 2.10, spawn: 2.0, aiCpm: 200, life: 3.5, maxUp: 4, alive: 5, ramp: 0.45 }
  ];
  var BASE_FALL = 3.2;          // %/초 — '쉬움' 기준으로 84% 내려오는 데 약 26초
  var GAME_NAME = {
    defense: '낱말 방어전', race: '컴퓨터와 달리기', mole: '두더지 타자',
    erase: '낱말 맞추기', spell: '마법사 주문',
    // 학생이 종이 기획서로 설계한 게임 (game_vibe/ 의 PDF 참고)
    flip: '타자 판뒤집기', dig: '과자 캐기', fire: '폭죽 놀이'
  };
  /* 학생 게임의 기획 모둠 — 크레딧은 기획서 원문 그대로 */
  var STUDENT_CREDIT = { flip: '남자팀', dig: '쭈꾸미', fire: '3학년 아이들' };

  /* 바깥 파일로 만든 학생 게임 (js/g-*.js).
     게임이 늘어날수록 이 파일이 비대해져서, 새 게임은 파일을 따로 두고 여기에 등록만 한다.
     등록한 게임은 start/step/hit/draw 를 스스로 갖고, 홈 카드도 자동으로 붙는다. */
  var EXT = {};
  var EXT_ORDER = [];
  /* games.js 안에 직접 들어 있는 게임들 — 주소로 들어올 때 확인용 */
  var BUILTIN = {
    defense: 1, race: 1, mole: 1, erase: 1, spell: 1, flip: 1, dig: 1, fire: 1
  };

  /* 아이템 — 아이템이 붙은 낱말을 쳐서 없애면 효과가 걸린다.
     게임 성격에 맞는 곳에만 넣는다 (두더지는 칸이 빽빽해 넣지 않음). */
  var ITEMS = {
    freeze: { icon: '❄', name: '3초 멈춤', color: '#5ad4e6' },
    bomb: { icon: '💥', name: '모두 없애기', color: '#ff8fab' },
    heal: { icon: '❤', name: '방어선 회복', color: '#6ee7a0' },
    double: { icon: '★', name: '점수 2배', color: '#ffcc5c' },
    boost: { icon: '⚡', name: '앞으로 쭉', color: '#ffd166' },
    slowai: { icon: '🐢', name: '컴퓨터 느리게', color: '#7ee7c4' },
    blast: { icon: '💫', name: '큰 피해', color: '#ff8a5c' },
    potion: { icon: '❤', name: '체력 회복', color: '#6ee7a0' },
    wild: { icon: '⭐', name: '만능 자모', color: '#ffcc5c' }
  };
  var ITEM_KEYS = ['freeze', 'bomb', 'heal', 'double'];
  var GAME_ITEMS = {
    defense: ['freeze', 'bomb', 'heal', 'double'],
    race: ['boost', 'slowai', 'double'],
    spell: ['blast', 'potion', 'double'],
    mole: [],                      // 두더지는 칸이 빽빽해 넣지 않음
    erase: []                      // 낱말 지우개는 시간 퍼즐이라 넣지 않음
  };

  var sel = { level: 2, diff: 'first' };
  var G = null;        // 진행 중인 게임 상태

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* =========================================================
     소리 — 짧은 톤 몇 개. 파일을 받지 않고 그 자리에서 만든다.
     아이가 잘했는지 못했는지 화면만 보고는 잘 모른다는 지적이 있었다.
     ========================================================= */
  var actx = null;
  var SFX = {
    hit: [660, 0.07, 'triangle', 0.16],      // 낱말 하나 맞힘
    big: [0, 0, 'big', 0],                   // 큰 보상 (아래에서 따로 만든다)
    bad: [180, 0.16, 'sawtooth', 0.14],      // 틀림·놓침
    tick: [1040, 0.04, 'square', 0.08]       // 한 글자
  };
  function sfx(name) {
    if (!APP.rec || APP.rec.mute) return;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      if (name === 'big') { chord([523, 659, 784, 1047]); return; }
      var s = SFX[name];
      if (!s) return;
      tone(s[0], s[1], s[2], s[3], 0);
    } catch (e) { /* 소리는 없어도 게임은 된다 */ }
  }
  function tone(hz, len, type, vol, at) {
    var t0 = actx.currentTime + (at || 0);
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g); g.connect(actx.destination);
    o.start(t0); o.stop(t0 + len + 0.02);
  }
  function chord(hzs) {
    hzs.forEach(function (hz, i) { tone(hz, 0.42, 'triangle', 0.13, i * 0.06); });
  }

  /* =========================================================
     큰 보상 — 그 게임에서 제일 좋은 순간에만 쓴다.
     작은 토스트(flashItem) 로는 100점 유니콘과 10점 토끼가 화면상 똑같았다.
     ========================================================= */
  function cheer(info) {
    var st = $('stage');
    if (!st) return;
    sfx('big');
    var el = document.createElement('div');
    el.className = 'gcheer';
    el.innerHTML =
      '<span class="ic">' + esc(info.icon || '★') + '</span>' +
      '<span class="tx">' + esc(info.name || '') + '</span>' +
      (info.sub ? '<span class="sb">' + esc(info.sub) + '</span>' : '');
    if (info.color) el.style.setProperty('--ch', info.color);
    st.appendChild(el);
    st.classList.add('flashwin');
    setTimeout(function () { st.classList.remove('flashwin'); }, 420);
    setTimeout(function () { el.remove(); }, 1500);
  }
  function diffOf() {
    for (var i = 0; i < DIFFS.length; i++) if (DIFFS[i].id === sel.diff) return DIFFS[i];
    return DIFFS[1];
  }
  function keyLen(w) { return HG.textToKeys(w).length; }

  function wordPool() {
    // 학생 게임은 단계(자리표) 제한 없이 전체 낱말을 쓴다
    if (G && G.student) {
      var all = DATA.WORDS;
      if (G.shortWords) {
        var ss = all.filter(function (w) { return keyLen(w) <= 8; });
        if (ss.length > 25) return ss;
      }
      return all;
    }
    var p = DATA.WORD_UPTO[sel.level] || [];
    if (!p.length) p = DATA.WORDS;
    // 쉬운 난이도에서는 짧은 낱말만 — 처음 치는 아이가 긴 낱말에 막히지 않게
    if (diffOf().shortOnly) {
      var s = p.filter(function (w) { return keyLen(w) <= 8; });
      if (s.length > 25) return s;
    }
    return p;
  }
  function randWord(avoid) {
    var p = wordPool();
    for (var t = 0; t < 30; t++) {
      var w = p[Math.floor(Math.random() * p.length)];
      if (!avoid || avoid.indexOf(w) < 0) return w;
    }
    return p[Math.floor(Math.random() * p.length)];
  }

  /** 긴 낱말은 천천히 떨어지게 — 치는 데 걸리는 시간을 맞춰 준다 */
  function speedFactor(word) {
    var n = keyLen(word);
    var f = 6 / (n + 1.2);
    return Math.max(0.5, Math.min(1.2, f));
  }

  /* =========================================================
     게임 선택 화면
     ========================================================= */

  // 이름과 팀명은 실제 게임 등록 정보에서 가져온다.
  const PRACTICE_GAMES = [
   ['defense','낱말 방어전','위에서 내려오는 낱말을 쳐서 방어선을 지켜요.','떨어지는 낱말을 끝까지 읽어요.'],
   ['race','컴퓨터와 달리기','낱말을 하나씩 쳐서 결승선까지 달려요.','여러 낱말을 이어서 쳐요.'],
   ['mole','두더지 타자','갈색 몸의 두더지가 든 낱말만 골라요.','글자를 치기 전에 몸 색과 모양을 봐요.'],
   ['erase','낱말 맞추기','흩어진 자음과 모음을 모아 낱말을 만들어요.','같은 자모로 다른 낱말도 만들 수 있어요.'],
   ['spell','마법사 주문','약점에 맞는 주문을 골라 보스를 물리쳐요.','어느 낱말을 칠지 먼저 골라요.']
  ];
  const STUDENT_INFO = {
   flip:['전체 자리','컴퓨터의 낱말을 쳐서 판을 내 색으로 바꿔요.','가장 짧은 낱말부터 찾아요.','처음에는 25칸씩 가져요. 판 상점에서 산 만큼 내 칸이 늘어요.'],
   dig:['과자 이름','봉지에 적힌 과자 이름을 쳐서 과자를 캐요.','긴 이름은 두 덩어리로 나눠 읽어요.','게임에 정해 둔 과자 이름이 나와요.'],
   fire:['전체 자리','심지가 다 타기 전에 폭죽의 낱말을 쳐요.','폭탄을 피해 폭죽에 적힌 글만 읽어요.','제한 시간은 2분이에요.'],
   claw:['자체 7단계','제시된 낱말을 쳐서 인형을 뽑아요.','처음에는 기본 자리 낱말을 쳐요.','한 단계에 3문제씩 총 21문제예요.'],
   bomb:['기본 → 전체','안전한 칸의 낱말을 골라요. 폭탄이면 한 번 더 쳐서 심지를 꺼요.','주변 여덟 칸의 숫자도 살펴봐요.','첫 단계는 아홉 칸에 폭탄 하나예요.'],
   zoo:['난이도 3종','우리를 나온 동물의 낱말을 쳐서 잡아요.','하이에나의 낱말은 지나가게 둬요.','쉬움은 기본 자리부터 시작해요.'],
   base:['단계 선택','공에 적힌 낱말을 쳐서 안타를 날려요.','수비할 때 맞히면 아웃을 잡아요.','3회까지 공격과 수비를 번갈아 해요. 동점이면 최대 6회까지 해요.'],
   doble:['자체 4단계','두 카드에서 같은 낱말을 찾아요.','같은 낱말 하나를 골라 정확하게 쳐요.','첫 문제는 25초예요. 다음 문제부터 조금씩 짧아져요.'],
   gun:['단계 선택 · 마우스','낱말을 쳐서 장전하고 마우스로 몬스터를 맞혀요.','한 손은 마우스로 옮겨야 해요.','시작하기 전에 마우스를 준비해요.']
  };

  const ORIGINAL_PDF = { flip: 'game_vibe/20260813104500.pdf', dig: 'game_vibe/20260813104514.pdf', fire: 'game_vibe/20260813104526.pdf' };
  let chosenStudent = 'claw', chosenPractice = 'defense', lastVersion = -1, ticket = 0;

  function info(id) {
    const entry = STUDENT_INFO[id];
    const general = PRACTICE_GAMES.find(g => g[0] === id);
    return {
      name: GAME_NAME[id], credit: STUDENT_CREDIT[id], student: !!entry,
      tag: entry?.[0] || sel.level + '단계 · ' + diffOf().name,
      desc: entry?.[1] || general?.[2] || EXT[id]?.desc,
      tip: entry?.[2] || general?.[3], rule: entry?.[3],
      pdf: EXT[id]?.pdf || ORIGINAL_PDF[id]
    };
  }

  function paintGuestBar() {
    document.querySelectorAll('[data-guestbar]').forEach(el => {
      el.hidden = !GUEST.isGuest();
      if (el.hidden) return;
      const r = GUEST.remainToday();
      el.innerHTML = UI.icon('clock', 20) +
        '<span>한 판 1분 · 이 기기에서 하루 5분 · 오늘 남은 시간 <b>' + GUEST.mmss(r) + '</b></span>' +
        UI.link('rejoin', '우리 반 연결', 'class');
    });
  }

  function message(reason) {
    if (!GUEST.canPlay()) return { title: '오늘 게임 체험을 마쳤어요', text: '이 기기에서 하루 5분을 모두 썼어요. 연습과 마을 엽서는 더 할 수 있어요.', guest: true };
    if (!reason.open) return { title: reason.checking ? '게임 시간을 확인하고 있어요' :
      reason.retry ? '지금은 게임 시간을 알 수 없어요' : '지금은 연습할 시간이에요',
      text: reason.checking ? '' : reason.msg, checking: reason.checking, retry: reason.retry };
    return null;
  }

  function showBlocked(reason) {
    const box = $('game-blocked');
    $('gallery-content').hidden = true;
    box.hidden = false;
    box.innerHTML = `<h2>${esc(reason.title)}</h2><p>${esc(reason.text)}</p>
      <div class="actions">${UI.primary('start', '연습 시작하기', 'enter')}${UI.link('village', '마을 둘러보기')}
      ${reason.guest ? UI.link('rejoin', '우리 반 연결') : reason.checking ? '' : UI.soft('retry-games', '시간 다시 확인')}</div>`;
    const retry = box.querySelector('[data-do="retry-games"]');
    if (retry) retry.onclick = () => openGallery(document.body.dataset.screen === 'studentsel');
    if (!reason.checking) box.querySelector('.primary').focus({ preventScroll: true });
  }

  function gameOptions() {
    const tip = { first: '처음 키보드를 만날 때', easy: '자리가 조금 익숙해졌을 때',
      normal: '자리를 다 외웠을 때', hard: '빠르게 칠 수 있을 때' };
    const build = (el, rows, prop) => {
      el.replaceChildren();
      rows.forEach(([value, label, desc]) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.title = desc;
        b.setAttribute('aria-pressed', value === sel[prop]);
        b.onclick = () => {
          sel[prop] = value;
          Array.from(el.children).forEach(btn => btn.setAttribute('aria-pressed', btn === b));
          renderDetail(chosenPractice);
          $('diff-tip').textContent = tip[sel.diff];
        };
        el.appendChild(b);
      });
    };
    build($('game-levels'), DATA.LEVELS.map(l => [l.no, l.no + '단계', l.hint]), 'level');
    build($('game-diffs'), DIFFS.map(d => [d.id, d.name, tip[d.id]]), 'diff');
    $('diff-tip').textContent = tip[sel.diff];
  }

  function renderDetail(id) {
    const item = info(id);
    const bests = Object.keys(APP.rec.games).filter(k => k.startsWith(id + '_student'));
    const best = item.student ? Math.max(0, ...bests.map(k => APP.rec.games[k])) :
      APP.rec.games[id + '_' + sel.level + '_' + sel.diff] || 0;
    const title = item.student ? '기획 · ' + item.credit : item.tag;
    const pdf = item.pdf ? `<a class="link" target="_blank" rel="noopener noreferrer" href="${UI.esc(item.pdf)}"
      aria-label="${UI.esc(item.name)} 손글씨 기획서 PDF, 새 창">손글씨 기획서 ${UI.icon('book', 18)}</a>` : '';
    const rule = item.rule || (id === 'defense' ? '눈꽃은 멈춤, 폭탄은 한꺼번에 지우기, 하트는 방어선 회복, 별은 두 배 점수예요.' : '');
    const panel = $('game-detail');
    const shot = `<img src="img/games/${id}.jpg${item.student ? '?v=2' : ''}" alt="" width="640" height="360">`;
    const headline = `<div class="game-title"><h2>${esc(item.name)}</h2><span>${esc(title)}</span></div>`;
    const preview = `<button class="game-image" aria-description="${esc(item.name)}" aria-haspopup="dialog">
        ${item.student ? STUDENT_ART.poster(id) : shot}
        <span>${item.student ? shot : UI.icon('eye', 19)} ${item.student ? '게임 화면과 규칙' : '규칙 살펴보기'}</span>
      </button>`;
    panel.innerHTML = (item.student ? preview + headline : headline + preview) + `
      <p class="game-desc">${esc(item.desc)} <span>${esc(item.tip || '')}</span></p>
      <div class="game-actions">
        <button class="primary" data-start-game="${id}">게임 시작 ${UI.icon('enter')}</button>${pdf}
        ${best ? `<span class="small">${item.student ? '이 작품 ' : '이 설정 '}최고 ${Number(best).toLocaleString()}점</span>` : ''}
      </div>`;
    panel.querySelector('.game-image').onclick = () => {
      UI.popup(item.name, `<img src="img/games/${id}.jpg${item.student ? '?v=2' : ''}" alt="${esc(item.name)} 게임 화면" class="full-game">
        <p class="small">${esc(title)}${item.student ? ' · ' + esc(item.tag) : ''}</p>
        <p>${esc(item.desc)} ${esc(rule)}</p><div class="popactions">${UI.soft('dismiss', '목록으로')}
        <button class="primary" data-start-game="${id}">게임 시작 ${UI.icon('enter')}</button></div>`, 'widepop');
    };
  }

  function listGames(student, focus) {
    const ids = student ? ['flip', 'dig', 'fire', ...EXT_ORDER] : PRACTICE_GAMES.map(g => g[0]);
    const active = student ? chosenStudent : chosenPractice;
    $('game-blocked').hidden = true;
    $('game-blocked').replaceChildren();
    $('gallery-content').hidden = false;
    $('game-options').hidden = student;
    $('game-store').hidden = !student;
    $('perk-line').hidden = student;
    $('game-list-title').textContent = student ? '학생 작품 ' + ids.length + '개' : '타자 게임 ' + ids.length + '개';
    $('game-list-sub').textContent = student ? '그림을 눌러 작품을 골라요' : '고른 단계의 자리만 나와요';
    const list = $('game-list');
    list.replaceChildren();
    ids.forEach((id, i) => {
      const row = info(id);
      const b = document.createElement('button');
      b.setAttribute(student ? 'data-sgame' : 'data-game', id);
      b.setAttribute('aria-pressed', id === active);
      b.setAttribute('aria-controls', 'game-detail');
      b.classList.toggle('selected', id === active);
      if (student) {
        b.innerHTML = `<span class="cover-art" aria-hidden="true">${STUDENT_ART.poster(id,true)}</span><b>${esc(row.name)}</b>
          <span class="cover-check">${UI.icon('check',16)}</span>`;
        b.setAttribute('aria-description', row.tag);
        b.addEventListener('keydown', e => {
          if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
          const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-3, ArrowDown:3}[e.key];
          if (!delta) return;
          e.preventDefault();
          list.children[(i + delta + ids.length) % ids.length].focus();
        });
      } else {
        b.innerHTML = `<span class="num">${String(i + 1).padStart(2, '0')}</span><b>${esc(row.name)}</b>
          <span class="gtag"></span>${UI.icon('right', 18)}`;
      }
      b.onclick = () => {
        if (student) chosenStudent = id;
        else chosenPractice = id;
        Array.from(list.children).forEach(btn => {
          btn.classList.toggle('selected', btn === b);
          btn.setAttribute('aria-pressed', btn === b);
        });
        renderDetail(id);
        $('game-detail').querySelector('[data-start-game]').focus({ preventScroll: true });
        if (matchMedia('(max-width:899px)').matches) $('game-detail').scrollIntoView({ block: 'start' });
      };
      list.appendChild(b);
    });
    if (student) renderStudent();
    else gameOptions();
    renderDetail(active);
    paintGuestBar();
    if (focus) list.querySelector('.selected').focus({ preventScroll: true });
  }

  function mountGallery(student) {
    const name = student ? 'studentsel' : 'gamesel';
    $('s-' + name).appendChild($('gallery'));
    $('gallery-label').textContent = student ? '신답초등학교 여름캠프' : '단계별 낱말 연습';
    $('gallery-heading').textContent = student ? '학생 작품관' : '타자 게임';
    ['student-tab', 'standard-tab'].forEach((id, i) => {
      const on = student === (i === 0);
      $(id).setAttribute('aria-pressed', on);
      $(id).classList.toggle('selected', on);
    });
    APP.show(name);
  }

  function resetSelection() {
    if (lastVersion === APP.version()) return;
    lastVersion = APP.version();
    chosenStudent = 'claw';
    chosenPractice = 'defense';
    sel = { level: APP.choice().level, diff: 'first' };
  }

  async function openGallery(student, id) {
    const request = ++ticket;
    resetSelection();
    if (student && STUDENT_CREDIT[id]) chosenStudent = id;
    const fromGame = document.body.dataset.screen === 'game';
    mountGallery(student);
    const page = APP.viewId();
    if (APP.rec.cloud) {
      showBlocked(message({ checking: true }));
      await CLOUD.fetchGameRule();
      if (request !== ticket || APP.viewId() !== page) return;
    }
    const reason = message(CLOUD.gameGate());
    if (reason) return showBlocked(reason);
    listGames(student, fromGame);
  }

  function openSelect() { return openGallery(false); }
  function openStudent(id) { return openGallery(true, id); }

  /* =========================================================
     공통 준비 / 정리
     ========================================================= */
  /* introHtml 을 주면 카운트다운 전에 인트로 화면을 한 장 띄운다 (엔터로 넘어간다) */
  function prepare(gameId, introHtml) {
    stop();
    STUDENT_STAGE.mount(gameId);
    var lv = DATA.getLevel(sel.level);
    var d = diffOf();

    G = {
      id: gameId, diff: d, level: lv,
      score: 0, combo: 0, bestCombo: 0,
      keys: 0, errors: 0,
      startAt: 0, elapsed: 0, running: false, over: false,
      raf: null, lastT: 0,
      locked: false,
      items: []      // 게임별 대상 목록
    };

    $('game-lv').textContent = lv.no + '단계 · ' + d.name;
    $('game-title').textContent = GAME_NAME[gameId];
    $('g-score').textContent = '0';
    $('g-combo').textContent = '0';
    $('g-cpm').textContent = '0';
    $('g-prog').style.width = '0%';

    var st = $('stage');
    st.innerHTML = '<div class="grid-bg"></div>';

    var input = $('gamein');
    input.value = '';
    input.disabled = false;

    APP.show('game');
    // 로그인 안 한 학생은 한 판 1분 — 스톱워치를 띄우고 시간이 다 되면 끝낸다
    if (window.GUEST) {
      GUEST.begin(function () { gameOver('⏱ 체험 시간이 끝났어요', false); });
    }
    // 주소에 게임을 적어 둔다 — 새로고침하면 이 게임이 다시 뜬다
    if (APP.route) APP.route('game/' + gameId);
    setKb(kbOn());          // 자판 안내를 켜 뒀으면 이 게임에도 그려 준다
    var go = function () {
      if (introHtml) {
        for (const child of st.children) child.inert=false;
      }
      G.running = true;
      G.startAt = Date.now();
      G.lastT = performance.now();
      G.raf = requestAnimationFrame(loop);
      input.focus();
    };
    if (introHtml) intro(introHtml, function () { countdown(go); });
    else countdown(go);
  }

  /* 게임 화면 위에 인트로 한 장. 엔터·스페이스·클릭으로 넘어간다 */
  function intro(html, done) {
    var st = $('stage');
    var ov = document.createElement('div');
    ov.className = 'gintro';
    ov.innerHTML = html;
    st.appendChild(ov);
    // 안내 화면 뒤의 상점·일시정지로 먼저 탭 이동하지 않게 한다.
    queueMicrotask(function () {
      if (!ov.isConnected || closed) return;
      for (const child of st.children) {
        if (child !== ov) child.inert=true;
      }
    });

    var closed = false;
    var next = function () {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      if (G) G._introKey = null;
      ov.inert=true;
      ov.classList.add('out');
      setTimeout(function () { ov.remove(); }, 260);
      done();
    };
    var onKey = function (e) {
      // 입력창이 포커스를 가진 채로 엔터가 오면 게임 쪽 처리로 새지 않게 막는다
      if (e.isComposing || e.keyCode === 229 || e.repeat || e.target.closest('dialog,button,input,select,a')) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); next(); }
    };
    document.addEventListener('keydown', onKey, true);
    G._introKey = onKey;
    ov.tabIndex = -1;
    ov.focus({ preventScroll: true });
    ov.onclick = function (e) {
      if (e.target.closest('[data-arc-go]')) next();
    };
  }

  function countdown(done) {
    var st = $('stage');
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="big">3</div><p>한/영 키로 한글 자판을 준비해요</p>';
    st.appendChild(ov);
    var n = 3;
    var big = ov.querySelector('.big');
    var tm = setInterval(function () {
      n--;
      if (n > 0) { big.textContent = n; }
      else if (n === 0) { big.textContent = '시작!'; big.classList.add('go'); }
      else {
        clearInterval(tm);
        ov.remove();
        done();
      }
    }, 800);
    G._cdTimer = tm;
  }

  function stop() {
    if (!G) return;
    $('toast').classList.remove('on');
    composing = false;
    wantCommit = false;
    if (window.GUEST) GUEST.end();
    if (G.raf) cancelAnimationFrame(G.raf);
    if (G._introKey) document.removeEventListener('keydown', G._introKey, true);
    if (G._cdTimer) clearInterval(G._cdTimer);
    if (G._spawnTimer) clearInterval(G._spawnTimer);
    G.running = false;
    G = null;
  }

  function loop(t) {
    if (!G || !G.running) return;
    var dt = Math.min((t - G.lastT) / 1000, 0.1);
    G.lastT = t;
    // 실제로 흐른 프레임만 더한다 — 탭을 잠깐 벗어나도 시간이 건너뛰지 않는다
    G.elapsed += dt;

    if (G.id === 'defense') stepDefense(dt);
    else if (G.id === 'race') stepRace(dt);
    else if (G.id === 'mole') stepMole(dt);
    else if (G.id === 'erase') stepErase(dt);
    else if (G.id === 'spell') stepSpell(dt);
    else if (G.id === 'flip') stepFlip(dt);
    else if (G.id === 'dig') stepDig(dt);
    else if (G.id === 'fire') stepFire(dt);
    else if (EXT[G.id] && EXT[G.id].step) EXT[G.id].step(dt);

    var cpm = G.elapsed > 1 ? Math.round(G.keys / (G.elapsed / 60)) : 0;
    $('g-cpm').textContent = cpm;
    G.cpm = cpm;

    if (G.running) G.raf = requestAnimationFrame(loop);
  }

  function addScore(word) {
    G.combo++;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    var base = keyLen(word) * 10;
    /* 콤보 상한 — 20 에서 멈추면 잘 치는 아이가 80 연속을 이어도 21번째부터
       보상이 하나도 안 늘었다. 40 까지 열어 둔다 (최대 3배). */
    var bonus = 1 + Math.min(G.combo, 40) * 0.05;
    if (G.doubleUntil > G.elapsed) bonus *= 2;
    G.score += Math.round(base * bonus);
    G.keys += keyLen(word);
    $('g-score').textContent = G.score;
    $('g-combo').textContent = G.combo;
  }
  function breakCombo() {
    G.combo = 0;
    $('g-combo').textContent = '0';
  }

  /* =========================================================
     입력 처리 — 여러 대상 중 맞는 것을 찾아 잠금
     ========================================================= */
  var composing = false;
  var wantCommit = false;

  function onGameInput(commit) {
    if (!G || !G.running) return;
    var input = $('gamein');
    if (input.disabled || G.gun?.paused) return;
    if (G.locked) { input.value = ''; return; }
    var v = input.value;

    /* 한글 IME 는 입력창을 비운 뒤에 조합 중이던 글자를 뒤늦게 밀어 넣는다.
       그래서 "낙지" 를 맞히고 나면 "지" 가 남아 다음 낱말이 "지알다" 가 됐다.
       방금 처리한 낱말의 꼬리 글자가 조합이 끝난 채로 혼자 들어오면 걷어낸다. */
    if (G.tail && performance.now() < G.tailUntil) {
      if (!composing && v && G.tail.indexOf(v) >= 0) {
        input.value = '';
        G.tail = '';
        return;
      }
      if (v && v !== G.tail) G.tail = '';      // 새로 치기 시작했으면 감시를 푼다
    }

    // 낱말을 통째로 확인해야 하는 게임은 엔터를 눌렀을 때만 판정한다
    if (G.id === 'erase') return eraseInput(v, commit);

    if (!v.length) {
      G.items.forEach(function (it) { it.lock = false; it.matched = 0; });
      input.style.borderColor = '';
      draw();
      return;
    }

    var best = null, bestJ = null;
    G.items.forEach(function (it) {
      if (it.dead) return;
      var j = HG.judge(it.word, v);
      if (j.ok && j.matched > 0) {
        // 예를 들어 ‘말랑’ 뒤의 ‘말’도 맞힐 수 있게, 같은 타수라면 완성한 낱말을 고른다.
        if (!best || j.matched > bestJ.matched ||
            (G.student && j.matched === bestJ.matched && j.complete && !bestJ.complete)) {
          best = it;
          bestJ = j;
        }
      }
    });

    G.items.forEach(function (it) { it.lock = false; it.matched = 0; });

    if (!best) {
      input.style.borderColor = 'var(--warn)';
      if (!G.wasBad) { G.errors++; G.wasBad = true; breakCombo(); sfx('bad'); }
      // 한/영 키가 영문 상태인지 살펴서 알려 준다
      var eng = G.items.some(function (it) {
        return !it.dead && HG.judge(it.word, v).engMode;
      });
      if (eng) showEngWarn();
      draw();
      return;
    }
    G.wasBad = false;
    input.style.borderColor = '';
    best.lock = true;
    best.matched = bestJ.charDone;

    // 조합이 끝나야(엔터·스페이스 등) 성공 처리한다 — IME 상태를 깨지 않기 위해
    if (bestJ.complete && !composing) {
      var done = best.word;
      sfx('hit');
      hit(best);
      clearInput(done);
    }
    draw();
  }

  /** 한/영 키를 안 눌렀을 때 크게 알려 준다 */
  function showEngWarn() {
    var st = $('stage');
    if (!st || st.querySelector('.engwarn')) return;
    var w = document.createElement('div');
    w.className = 'engwarn';
    w.textContent = '한/영 키를 눌러 한글 자판으로 바꿔 주세요';
    st.appendChild(w);
    setTimeout(function () { w.remove(); }, 2200);
  }

  /** 낱말을 처리한 뒤 입력창을 비운다.
      뒤늦게 들어올 수 있는 조합 잔여 글자를 걷어내려고 꼬리를 기억해 둔다. */
  function clearInput(word) {
    var el = $('gamein');
    G.locked = true;
    el.value = '';
    G.tail = word ? String(word).slice(-2) : '';
    G.tailUntil = performance.now() + 700;
    var owner = G;
    setTimeout(function () {
      if (G !== owner) return;
      el.value = '';
      G.locked = false;
      if (!G.over) el.focus();
    }, 0);
  }

  function hit(item) {
    // 바깥 파일 게임은 점수 규칙을 스스로 정한다 (덫·감점이 있는 게임이 많다)
    if (EXT[G.id]) { EXT[G.id].hit(item); return; }
    // 치면 안 되는 동물은 점수를 주지 않고 깎는다
    if (G.id === 'mole' && item.bad) { moleBadHit(item); return; }
    // 폭죽 놀이는 점수 규칙이 다르고(+5점 고정) 폭탄 판정이 있어서 따로 처리한다
    if (G.id === 'fire') { fireHit(item); return; }
    addScore(item.word);
    if (G.id === 'defense') killFalling(item);
    else if (G.id === 'race') raceHit(item);
    else if (G.id === 'mole') moleHit(item);
    else if (G.id === 'spell') spellHit(item);
    else if (G.id === 'flip') flipHit(item);
    else if (G.id === 'dig') digHit(item);
  }

  function draw() {
    if (!G) return;
    hintKey();
    if (G.id === 'defense') drawDefense();
    else if (G.id === 'mole') drawMole();
    else if (G.id === 'race') drawRaceWord();
    else if (G.id === 'spell') drawSpell();
    else if (G.id === 'flip') drawFlip();
    else if (G.id === 'dig') drawDig();
    else if (G.id === 'fire') drawFire();
    else if (EXT[G.id] && EXT[G.id].draw) EXT[G.id].draw();
  }

  /* =========================================================
     게임 안 자판 안내
     아이가 게임에서 지는 진짜 이유는 "시간 안에 못 쳐서" 가 아니라
     "ㅁ이 어디 있는지 찾다가" 다. 이걸 켜면 아이들이 정한 수치를 하나도 안 건드리고
     여섯 게임이 다 할 만해진다. 켜고 끄는 것은 이 컴퓨터에 저장된다.
     ========================================================= */
  function kbOn() { return !!(APP.rec && APP.rec.gameKb); }

  function setKb(on) {
    APP.rec.gameKb = !!on;
    APP.save();
    var box = $('game-kb'), btn = $('btn-game-kb');
    if (btn) {
      btn.classList.toggle('on', !!on);
      btn.setAttribute('aria-pressed', String(!!on));
    }
    if (!box) return;
    box.hidden = !on;
    if (on) {
      var lv = G ? G.level : DATA.getLevel(sel.level);
      // 학생 게임은 자판 전체를 쓴다 (단계 제한이 없다)
      KB.render($('gkb'), $('gkb-hint'), (G && G.student) ? null : (lv && lv.allowed));
      hintKey();
    }
  }

  /** 지금 쳐야 할 다음 키를 자판에 밝힌다 */
  function hintKey() {
    if (!kbOn() || !G) return;
    var v = $('gamein') ? $('gamein').value : '';
    var it = null, alive = [];
    G.items.forEach(function (x) { if (!x.dead) alive.push(x); });
    // 치는 중인 낱말이 있으면 그것, 없고 대상이 하나뿐이면 그것
    for (var i = 0; i < alive.length; i++) if (alive[i].lock) { it = alive[i]; break; }
    if (!it && alive.length === 1) it = alive[0];
    if (!it) { KB.highlight(null); return; }
    KB.highlight(HG.nextKey(it.word, it.lock ? v : ''));
  }

  /** 낱말을 "친 부분 / 남은 부분" 으로 나눠 그린다 */
  function wordHtml(item) {
    var w = item.word, n = item.lock ? item.matched : 0;
    return '<span class="hit">' + esc(w.slice(0, n)) + '</span>' + esc(w.slice(n));
  }

  /* =========================================================
     1) 낱말 방어전
     ========================================================= */
  var DEF_TIME = 120;    // "언제 끝나요?" — 2분 버티면 승리

  function startDefense() {
    prepare('defense');
    var st = $('stage');
    var shield = document.createElement('div');
    shield.className = 'shieldline';
    var hp = document.createElement('div');
    hp.className = 'hpbar';
    hp.innerHTML = '<i style="width:100%"></i><span>방어선 100%</span>';
    st.appendChild(shield);
    st.appendChild(hp);

    var tm = document.createElement('div');
    tm.className = 'deftime';
    tm.id = 'def-time';
    tm.textContent = '남은 시간 ' + DEF_TIME + '초';
    st.appendChild(tm);

    var buff = document.createElement('div');
    buff.className = 'buffbar';
    buff.id = 'buffbar';
    st.appendChild(buff);

    G.hp = 100;
    G.hpEl = hp.querySelector('i');
    G.hpTx = hp.querySelector('span');
    G.spawnAcc = 0;
    G.spawnCount = 0;
    G.freezeUntil = -1;
    G.doubleUntil = -1;
    G.doubleOn = false;
    G.limitY = 84;    // 방어선 위치(%)
  }

  function stepDefense(dt) {
    // 시간을 다 버티면 승리
    var leftSec = Math.max(0, DEF_TIME - G.elapsed);
    var te = $('def-time');
    if (te) te.textContent = '남은 시간 ' + Math.ceil(leftSec) + '초';
    $('g-prog').style.width = Math.min(100, G.elapsed / DEF_TIME * 100) + '%';
    if (G.elapsed >= DEF_TIME) { gameOver('🏆 2분을 버텨냈어요! 방어 성공', true); return; }

    var d = G.diff;
    var ramp = 1 + Math.min(G.elapsed / 120, 1) * d.ramp;
    var speed = BASE_FALL * d.fall * ramp;                 // %/초
    var interval = Math.max(1.1, d.spawn / ramp);

    // 얼리기 아이템이 걸려 있으면 멈춘다
    var frozen = G.freezeUntil > G.elapsed;
    if (G.doubleUntil <= G.elapsed && G.doubleOn) { G.doubleOn = false; showBuff(); }

    var alive = 0;
    for (var i = 0; i < G.items.length; i++) if (!G.items[i].dead) alive++;

    if (!frozen) {
      G.spawnAcc += dt;
      if (G.spawnAcc >= interval) {
        G.spawnAcc = 0;
        if (alive < d.alive) spawnFalling();
      }
    }

    var leaked = false;
    if (!frozen) {
      G.items.forEach(function (it) {
        if (it.dead) return;
        it.y += speed * it.sf * dt;
        if (it.y >= G.limitY) {
          it.dead = true;
          it.el.classList.add('boom');
          var el = it.el;
          setTimeout(function () { el.remove(); }, 260);
          G.hp -= (window.CLOUD ? CLOUD.perks().defenseDmg : 10);   // 레벨 특전: 피해 감소
          leaked = true;
        }
      });
      G.items = G.items.filter(function (it) { return !it.dead || it.el.parentNode; });
    }

    if (leaked) {
      breakCombo();
      G.hp = Math.max(0, G.hp);
      updateHp();
      if (G.hp <= 0) { gameOver('방어선이 무너졌어요'); return; }
    }
    if (frozen) $('stage').classList.add('frozen');
    else $('stage').classList.remove('frozen');
    drawDefense();
  }

  function updateHp() {
    G.hpEl.style.width = G.hp + '%';
    G.hpTx.textContent = '방어선 ' + G.hp + '%';
    // 위쪽 진행바는 남은 시간이 담당한다 (stepDefense)
  }

  function spawnFalling() {
    var active = G.items.filter(function (it) { return !it.dead; })
      .map(function (it) { return it.word; });
    var w = randWord(active);
    var item = rollItem(0.17);

    var el = document.createElement('div');
    el.className = 'falling' + (item ? ' item' : '');
    var x = 12 + Math.random() * 76;
    el.style.left = 'clamp(min(23%, 92px), ' + x + '%, max(77%, 100% - 92px))';
    el.style.top = '0%';
    if (item) el.style.setProperty('--ic', ITEMS[item].color);
    $('stage').appendChild(el);

    G.items.push({
      word: w, el: el, x: x, y: 0, lock: false, matched: 0,
      dead: false, item: item, sf: speedFactor(w)
    });
  }

  function drawDefense() {
    G.items.forEach(function (it) {
      if (it.dead) return;
      it.el.style.top = it.y + '%';
      it.el.classList.toggle('lock', !!it.lock);
      it.el.innerHTML = (it.item ? '<span class="ii">' + ITEMS[it.item].icon + '</span>' : '') + wordHtml(it);
    });
  }

  function killFalling(item) {
    item.dead = true;
    item.el.classList.add('boom');
    var el = item.el;
    setTimeout(function () { el.remove(); }, 260);
    G.items = G.items.filter(function (it) { return it !== item; });
    if (item.item) applyItem(item.item);
  }

  /* ---------- 아이템 ---------- */
  /** 이 게임에서 아이템 하나를 뽑는다 (안 나올 수도 있다) */
  function rollItem(chance) {
    var pool = GAME_ITEMS[G.id] || [];
    if (!pool.length) return null;
    G.spawnCount = (G.spawnCount || 0) + 1;
    if (G.spawnCount <= 2) return null;              // 처음 두 번은 그냥
    if (Math.random() >= (chance || 0.17)) return null;
    var p = pool.slice();
    // 체력이 깎였으면 회복이 더 잘 나오게
    if (G.id === 'defense' && G.hp <= 50) p.push('heal', 'heal');
    if (G.id === 'spell' && G.myHp <= 50) p.push('potion', 'potion');
    return p[Math.floor(Math.random() * p.length)];
  }

  function applyItem(kind) {
    var info = ITEMS[kind];
    if (kind === 'boost') {
      G.myKeys = Math.min(G.totalKeys, G.myKeys + G.totalKeys * 0.12);
    } else if (kind === 'slowai') {
      G.aiSlowUntil = G.elapsed + 8;
    } else if (kind === 'blast') {
      G.bossHp -= 25;
      shakeStage(500);
      if (G.bossHp <= 0) { G.bossHp = 0; drawSpell(); flashItem(info); gameOver('🏆 보스를 물리쳤어요', true); return; }
    } else if (kind === 'potion') {
      G.myHp = Math.min(100, G.myHp + 28);
    } else if (kind === 'wild') {
      G.shelf.push('⭐');
    } else if (kind === 'freeze') {
      G.freezeUntil = G.elapsed + 3.2;
    } else if (kind === 'bomb') {
      var gone = G.items.slice();
      gone.forEach(function (it) {
        if (it.dead) return;
        it.dead = true;
        it.el.classList.add('boom');
        var el = it.el;
        setTimeout(function () { el.remove(); }, 260);
        G.score += 20;
      });
      G.items = [];
      $('g-score').textContent = G.score;
    } else if (kind === 'heal') {
      G.hp = Math.min(100, G.hp + 25);
      updateHp();
    } else if (kind === 'double') {
      G.doubleUntil = G.elapsed + 9;
      G.doubleOn = true;
    }
    flashItem(info);
    showBuff();
  }

  function flashItem(info) {
    var el = document.createElement('div');
    el.className = 'itemflash';
    el.style.setProperty('--ic', info.color);
    el.innerHTML = info.icon + ' ' + info.name;
    $('stage').appendChild(el);
    setTimeout(function () { el.remove(); }, 1100);
  }

  function showBuff() {
    var box = $('buffbar');
    if (!box) return;
    var out = '';
    if (G.freezeUntil > G.elapsed) out += '<span style="--ic:' + ITEMS.freeze.color + '">❄ 멈춤</span>';
    if (G.doubleUntil > G.elapsed) out += '<span style="--ic:' + ITEMS.double.color + '">★ 점수 2배</span>';
    box.innerHTML = out;
  }

  /* =========================================================
     2) 컴퓨터와 달리기
     ========================================================= */
  var RACE_WORDS = 12;

  function startRace() {
    prepare('race');
    var st = $('stage');
    var track = document.createElement('div');
    track.className = 'track';
    track.innerHTML =
      '<div class="lane me">' +
      '  <div class="who">🏃 나 <span class="pct" id="r-me-pct">0%</span></div>' +
      '  <div class="rail"><i id="r-me"></i></div>' +
      '  <div class="runner" id="r-me-run" style="left:0%">🏃</div>' +
      '</div>' +
      '<div class="lane ai">' +
      '  <div class="who">🤖 컴퓨터 <span class="pct" id="r-ai-pct">0%</span></div>' +
      '  <div class="rail"><i id="r-ai"></i></div>' +
      '  <div class="runner" id="r-ai-run" style="left:0%">🤖</div>' +
      '</div>' +
      '<div style="text-align:center;margin-top:6px">' +
      '  <div id="r-word" style="font-size:clamp(24px,5vh,44px);font-weight:800"></div>' +
      '  <div id="r-next" style="color:var(--dim2);font-size:13px;margin-top:6px"></div>' +
      '</div>';
    st.appendChild(track);
    var fin = document.createElement('div');
    fin.className = 'finish';
    st.appendChild(fin);

    // 낱말 목록을 미리 뽑아 총 타건 수를 정한다
    G.list = [];
    for (var i = 0; i < RACE_WORDS; i++) G.list.push(randWord(null));
    G.totalKeys = G.list.reduce(function (s, w) { return s + keyLen(w); }, 0);
    G.myKeys = 0;
    G.aiKeys = 0;
    G.wordIdx = 0;
    G.items = [{ word: G.list[0], lock: false, matched: 0 }];
    drawRaceWord();
  }

  function stepRace(dt) {
    // 처음 5초는 컴퓨터가 기다려 준다 — 아이가 화면을 읽을 시간
    var slow = G.aiSlowUntil > G.elapsed ? 0.4 : 1;
    if (G.elapsed > 5) G.aiKeys += (G.diff.aiCpm * slow / 60) * dt
      * (window.CLOUD ? CLOUD.perks().raceSlow : 1);   // 레벨 특전: 컴퓨터 감속
    if (G.aiSlowUntil && G.aiSlowUntil <= G.elapsed && G.slowOn) { G.slowOn = false; showBuff(); }

    var mp = Math.min(100, G.myKeys / G.totalKeys * 100);
    var ap = Math.min(100, G.aiKeys / G.totalKeys * 100);
    $('r-me').style.width = mp + '%';
    $('r-ai').style.width = ap + '%';
    $('r-me-pct').textContent = Math.round(mp) + '%';
    $('r-ai-pct').textContent = Math.round(ap) + '%';
    $('r-me-run').style.left = mp + '%';
    $('r-ai-run').style.left = ap + '%';
    $('g-prog').style.width = mp + '%';

    if (mp >= 100) { gameOver('🏆 이겼어요! 컴퓨터보다 빨랐습니다', true); return; }
    if (ap >= 100) { gameOver('컴퓨터가 먼저 들어왔어요'); return; }
  }

  function raceHit() {
    G.myKeys += keyLen(G.list[G.wordIdx]);
    G.wordIdx++;
    if (G.wordIdx < G.list.length) {
      G.items = [{ word: G.list[G.wordIdx], lock: false, matched: 0 }];
    } else {
      G.items = [];
      G.myKeys = G.totalKeys;
    }
    drawRaceWord();
  }

  function drawRaceWord() {
    if (G.id !== 'race') return;
    var wEl = $('r-word'), nEl = $('r-next');
    if (!wEl) return;
    if (!G.items.length) { wEl.textContent = '완주!'; nEl.textContent = ''; return; }
    wEl.innerHTML = wordHtml(G.items[0]);
    nEl.textContent = '다음  ' + G.list.slice(G.wordIdx + 1, G.wordIdx + 5).join('   ');
  }

  /* =========================================================
     3) 두더지 타자
     ========================================================= */
  var MOLE_TIME = 60;

  /* 두더지 그림 — 낱말 팻말을 들고 구멍에서 올라온다 */
  var MOLE_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="30" ry="7" fill="rgba(0,0,0,.35)"/>' +
    // 몸통
    '  <path d="M22 88 C18 58 28 38 50 38 C72 38 82 58 78 88 Z" fill="#7a6357"/>' +
    // 배
    '  <path d="M34 88 C31 66 38 54 50 54 C62 54 69 66 66 88 Z" fill="#c8ad97"/>' +
    // 머리
    '  <ellipse cx="50" cy="40" rx="27" ry="24" fill="#8d7365"/>' +
    // 볼
    '  <ellipse cx="38" cy="47" rx="10" ry="8" fill="#a8897a"/>' +
    '  <ellipse cx="62" cy="47" rx="10" ry="8" fill="#a8897a"/>' +
    // 눈
    '  <ellipse cx="41" cy="34" rx="4.6" ry="5.2" fill="#2b1f19"/>' +
    '  <ellipse cx="59" cy="34" rx="4.6" ry="5.2" fill="#2b1f19"/>' +
    '  <circle cx="42.6" cy="32.2" r="1.6" fill="#fff"/>' +
    '  <circle cx="60.6" cy="32.2" r="1.6" fill="#fff"/>' +
    // 코
    '  <ellipse cx="50" cy="45" rx="6" ry="4.6" fill="#e8a0a8"/>' +
    '  <ellipse cx="47.4" cy="44.2" rx="1.3" ry="1" fill="#8d5b62"/>' +
    '  <ellipse cx="52.6" cy="44.2" rx="1.3" ry="1" fill="#8d5b62"/>' +
    // 수염
    '  <g stroke="#5c4438" stroke-width="1.2" stroke-linecap="round">' +
    '    <path d="M42 49 L28 47"/><path d="M42 51 L29 53"/>' +
    '    <path d="M58 49 L72 47"/><path d="M58 51 L71 53"/>' +
    '  </g>' +
    // 앞니
    '  <rect x="47" y="49.5" width="6" height="5" rx="1.2" fill="#fff"/>' +
    '  <line x1="50" y1="49.5" x2="50" y2="54.5" stroke="#dcd2c8" stroke-width=".8"/>' +
    // 팻말 든 손
    '  <ellipse cx="24" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '  <ellipse cx="76" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '</svg>';

  /* 치면 안 되는 동물들 — 이 친구들이 든 낱말을 치면 점수가 깎인다 */
  var RABBIT_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="28" ry="6" fill="rgba(0,0,0,.35)"/>' +
    // 귀
    '  <ellipse cx="38" cy="20" rx="7" ry="20" fill="#eee7e1" transform="rotate(-10 38 20)"/>' +
    '  <ellipse cx="62" cy="20" rx="7" ry="20" fill="#eee7e1" transform="rotate(10 62 20)"/>' +
    '  <ellipse cx="38" cy="21" rx="3.4" ry="14" fill="#f2b8c6" transform="rotate(-10 38 21)"/>' +
    '  <ellipse cx="62" cy="21" rx="3.4" ry="14" fill="#f2b8c6" transform="rotate(10 62 21)"/>' +
    // 몸·머리
    '  <path d="M24 88 C21 64 30 46 50 46 C70 46 79 64 76 88 Z" fill="#efe9e3"/>' +
    '  <ellipse cx="50" cy="52" rx="25" ry="21" fill="#f6f1ec"/>' +
    // 눈
    '  <ellipse cx="41" cy="48" rx="4.2" ry="5" fill="#3a2a2a"/>' +
    '  <ellipse cx="59" cy="48" rx="4.2" ry="5" fill="#3a2a2a"/>' +
    '  <circle cx="42.4" cy="46.4" r="1.5" fill="#fff"/>' +
    '  <circle cx="60.4" cy="46.4" r="1.5" fill="#fff"/>' +
    // 코·입
    '  <path d="M50 58 L46.6 54.6 L53.4 54.6 Z" fill="#e08fa2"/>' +
    '  <path d="M50 58 v3.4" stroke="#c98096" stroke-width="1.4" stroke-linecap="round"/>' +
    '  <rect x="47" y="61.4" width="6" height="5" rx="1" fill="#fff" stroke="#ddd2c8" stroke-width=".6"/>' +
    '  <g stroke="#c9bdb2" stroke-width="1.1" stroke-linecap="round">' +
    '    <path d="M42 57 L28 54"/><path d="M42 59 L29 62"/>' +
    '    <path d="M58 57 L72 54"/><path d="M58 59 L71 62"/>' +
    '  </g>' +
    '</svg>';

  var FROG_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="30" ry="6" fill="rgba(0,0,0,.35)"/>' +
    '  <path d="M18 88 C16 62 28 46 50 46 C72 46 84 62 82 88 Z" fill="#5aa851"/>' +
    '  <ellipse cx="50" cy="76" rx="22" ry="13" fill="#d2ea9d"/>' +
    '  <ellipse cx="50" cy="52" rx="30" ry="19" fill="#6cbe61"/>' +
    // 튀어나온 눈
    '  <circle cx="33" cy="33" r="13" fill="#6cbe61"/>' +
    '  <circle cx="67" cy="33" r="13" fill="#6cbe61"/>' +
    '  <circle cx="33" cy="32" r="9" fill="#fff"/>' +
    '  <circle cx="67" cy="32" r="9" fill="#fff"/>' +
    '  <circle cx="33" cy="33" r="5" fill="#1e2b16"/>' +
    '  <circle cx="67" cy="33" r="5" fill="#1e2b16"/>' +
    '  <circle cx="34.8" cy="31" r="1.8" fill="#fff"/>' +
    '  <circle cx="68.8" cy="31" r="1.8" fill="#fff"/>' +
    // 입·콧구멍
    '  <path d="M31 57 Q50 69 69 57" stroke="#2f6b2c" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
    '  <circle cx="45" cy="47" r="1.5" fill="#2f6b2c"/>' +
    '  <circle cx="55" cy="47" r="1.5" fill="#2f6b2c"/>' +
    '</svg>';

  /* 두더지 가면을 쓴 토끼 — 귀와 흰 몸이 그대로 드러나 정체를 알 수 있다 */
  var MASKED_RABBIT_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="28" ry="6" fill="rgba(0,0,0,.35)"/>' +
    // 귀 — 가면 위로 그대로 드러나는 단서
    '  <ellipse cx="38" cy="20" rx="7" ry="20" fill="#eee7e1" transform="rotate(-10 38 20)"/>' +
    '  <ellipse cx="62" cy="20" rx="7" ry="20" fill="#eee7e1" transform="rotate(10 62 20)"/>' +
    '  <ellipse cx="38" cy="21" rx="3.4" ry="14" fill="#f2b8c6" transform="rotate(-10 38 21)"/>' +
    '  <ellipse cx="62" cy="21" rx="3.4" ry="14" fill="#f2b8c6" transform="rotate(10 62 21)"/>' +
    // 몸·머리 — 흰 토끼 그대로
    '  <path d="M24 88 C21 64 30 46 50 46 C70 46 79 64 76 88 Z" fill="#efe9e3"/>' +
    '  <ellipse cx="50" cy="52" rx="25" ry="21" fill="#f6f1ec"/>' +
    // 가면 끈
    '  <g stroke="#5c4438" stroke-width="2" stroke-linecap="round">' +
    '    <path d="M31 48 L26 45"/><path d="M69 48 L74 45"/>' +
    '  </g>' +
    // 두더지 얼굴 가면
    '  <ellipse cx="50" cy="53" rx="20" ry="16" fill="#8d7365" stroke="#5c4438" stroke-width="1.6"/>' +
    '  <ellipse cx="41" cy="58" rx="7" ry="5.5" fill="#a8897a"/>' +
    '  <ellipse cx="59" cy="58" rx="7" ry="5.5" fill="#a8897a"/>' +
    '  <ellipse cx="42" cy="48" rx="3.8" ry="4.4" fill="#2b1f19"/>' +
    '  <ellipse cx="58" cy="48" rx="3.8" ry="4.4" fill="#2b1f19"/>' +
    '  <circle cx="43.4" cy="46.4" r="1.3" fill="#fff"/>' +
    '  <circle cx="59.4" cy="46.4" r="1.3" fill="#fff"/>' +
    '  <ellipse cx="50" cy="56" rx="5" ry="3.8" fill="#e8a0a8"/>' +
    '  <rect x="47.5" y="59.8" width="5" height="4.2" rx="1" fill="#fff"/>' +
    '  <line x1="50" y1="59.8" x2="50" y2="64" stroke="#dcd2c8" stroke-width=".7"/>' +
    '</svg>';

  /* 두더지 가면을 쓴 개구리 — 튀어나온 왕눈과 초록 몸이 단서 */
  var MASKED_FROG_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="30" ry="6" fill="rgba(0,0,0,.35)"/>' +
    '  <path d="M18 88 C16 62 28 46 50 46 C72 46 84 62 82 88 Z" fill="#5aa851"/>' +
    '  <ellipse cx="50" cy="76" rx="22" ry="13" fill="#d2ea9d"/>' +
    '  <ellipse cx="50" cy="52" rx="30" ry="19" fill="#6cbe61"/>' +
    // 튀어나온 눈 — 가면 위로 드러나는 단서
    '  <circle cx="33" cy="33" r="13" fill="#6cbe61"/>' +
    '  <circle cx="67" cy="33" r="13" fill="#6cbe61"/>' +
    '  <circle cx="33" cy="32" r="9" fill="#fff"/>' +
    '  <circle cx="67" cy="32" r="9" fill="#fff"/>' +
    '  <circle cx="33" cy="33" r="5" fill="#1e2b16"/>' +
    '  <circle cx="67" cy="33" r="5" fill="#1e2b16"/>' +
    '  <circle cx="34.8" cy="31" r="1.8" fill="#fff"/>' +
    '  <circle cx="68.8" cy="31" r="1.8" fill="#fff"/>' +
    // 가면 끈
    '  <g stroke="#5c4438" stroke-width="2" stroke-linecap="round">' +
    '    <path d="M32 56 L24 53"/><path d="M68 56 L76 53"/>' +
    '  </g>' +
    // 두더지 얼굴 가면
    '  <ellipse cx="50" cy="57" rx="19" ry="13" fill="#8d7365" stroke="#5c4438" stroke-width="1.6"/>' +
    '  <ellipse cx="42" cy="61" rx="6" ry="4.6" fill="#a8897a"/>' +
    '  <ellipse cx="58" cy="61" rx="6" ry="4.6" fill="#a8897a"/>' +
    '  <ellipse cx="43" cy="53" rx="3.2" ry="3.8" fill="#2b1f19"/>' +
    '  <ellipse cx="57" cy="53" rx="3.2" ry="3.8" fill="#2b1f19"/>' +
    '  <circle cx="44.2" cy="51.6" r="1.1" fill="#fff"/>' +
    '  <circle cx="58.2" cy="51.6" r="1.1" fill="#fff"/>' +
    '  <ellipse cx="50" cy="59.5" rx="4.6" ry="3.4" fill="#e8a0a8"/>' +
    '  <rect x="47.8" y="62.6" width="4.4" height="3.8" rx="1" fill="#fff"/>' +
    '  <line x1="50" y1="62.6" x2="50" y2="66.4" stroke="#dcd2c8" stroke-width=".7"/>' +
    '</svg>';

  /* 토끼 가면을 쓴 두더지 — 갈색 몸과 손이 그대로라 두더지인 걸 알 수 있다 (쳐야 함) */
  var MOLE_RABBIT_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="30" ry="7" fill="rgba(0,0,0,.35)"/>' +
    // 가면에 달린 토끼 귀
    '  <ellipse cx="38" cy="16" rx="6" ry="16" fill="#f6f1ec" transform="rotate(-10 38 16)"/>' +
    '  <ellipse cx="62" cy="16" rx="6" ry="16" fill="#f6f1ec" transform="rotate(10 62 16)"/>' +
    '  <ellipse cx="38" cy="17" rx="2.8" ry="11" fill="#f2b8c6" transform="rotate(-10 38 17)"/>' +
    '  <ellipse cx="62" cy="17" rx="2.8" ry="11" fill="#f2b8c6" transform="rotate(10 62 17)"/>' +
    // 두더지 몸·배 — 정체의 단서
    '  <path d="M22 88 C18 58 28 38 50 38 C72 38 82 58 78 88 Z" fill="#7a6357"/>' +
    '  <path d="M34 88 C31 66 38 54 50 54 C62 54 69 66 66 88 Z" fill="#c8ad97"/>' +
    '  <ellipse cx="50" cy="40" rx="27" ry="24" fill="#8d7365"/>' +
    // 가면 끈
    '  <g stroke="#5c4438" stroke-width="2" stroke-linecap="round">' +
    '    <path d="M30 40 L25 37"/><path d="M70 40 L75 37"/>' +
    '  </g>' +
    // 토끼 얼굴 가면
    '  <ellipse cx="50" cy="40" rx="21" ry="17" fill="#f6f1ec" stroke="#ddd2c8" stroke-width="1.4"/>' +
    '  <ellipse cx="42" cy="36" rx="3.8" ry="4.4" fill="#3a2a2a"/>' +
    '  <ellipse cx="58" cy="36" rx="3.8" ry="4.4" fill="#3a2a2a"/>' +
    '  <circle cx="43.2" cy="34.6" r="1.3" fill="#fff"/>' +
    '  <circle cx="59.2" cy="34.6" r="1.3" fill="#fff"/>' +
    '  <path d="M50 45 L47 41.8 L53 41.8 Z" fill="#e08fa2"/>' +
    '  <rect x="47.5" y="46.4" width="5" height="4" rx="1" fill="#fff" stroke="#ddd2c8" stroke-width=".5"/>' +
    // 팻말 든 두더지 손
    '  <ellipse cx="24" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '  <ellipse cx="76" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '</svg>';

  /* 개구리 가면을 쓴 두더지 — 역시 갈색 몸이 단서 (쳐야 함) */
  var MOLE_FROG_SVG =
    '<svg class="msvg" viewBox="0 0 100 92" aria-hidden="true">' +
    '  <ellipse cx="50" cy="86" rx="30" ry="7" fill="rgba(0,0,0,.35)"/>' +
    // 두더지 몸·배 — 정체의 단서
    '  <path d="M22 88 C18 58 28 38 50 38 C72 38 82 58 78 88 Z" fill="#7a6357"/>' +
    '  <path d="M34 88 C31 66 38 54 50 54 C62 54 69 66 66 88 Z" fill="#c8ad97"/>' +
    '  <ellipse cx="50" cy="40" rx="27" ry="24" fill="#8d7365"/>' +
    // 가면 끈
    '  <g stroke="#5c4438" stroke-width="2" stroke-linecap="round">' +
    '    <path d="M30 42 L25 39"/><path d="M70 42 L75 39"/>' +
    '  </g>' +
    // 개구리 얼굴 가면
    '  <ellipse cx="50" cy="42" rx="21" ry="15" fill="#6cbe61" stroke="#4a9343" stroke-width="1.4"/>' +
    // 가면에 달린 왕눈
    '  <circle cx="36" cy="26" r="10" fill="#6cbe61"/>' +
    '  <circle cx="64" cy="26" r="10" fill="#6cbe61"/>' +
    '  <circle cx="36" cy="25" r="7" fill="#fff"/>' +
    '  <circle cx="64" cy="25" r="7" fill="#fff"/>' +
    '  <circle cx="36" cy="26" r="4" fill="#1e2b16"/>' +
    '  <circle cx="64" cy="26" r="4" fill="#1e2b16"/>' +
    '  <circle cx="37.4" cy="24.4" r="1.4" fill="#fff"/>' +
    '  <circle cx="65.4" cy="24.4" r="1.4" fill="#fff"/>' +
    // 콧구멍·입
    '  <circle cx="46" cy="38" r="1.4" fill="#2f6b2c"/>' +
    '  <circle cx="54" cy="38" r="1.4" fill="#2f6b2c"/>' +
    '  <path d="M37 46 Q50 55 63 46" stroke="#2f6b2c" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    // 팻말 든 두더지 손
    '  <ellipse cx="24" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '  <ellipse cx="76" cy="66" rx="8" ry="7" fill="#7a6357"/>' +
    '</svg>';

  var CRITTERS = {
    mole: { svg: MOLE_SVG, name: '두더지', bad: false },
    /* 가면을 쓴 두더지 — 겉은 토끼·개구리지만 진짜 두더지라 쳐야 한다 */
    moleRabbit: { svg: MOLE_RABBIT_SVG, name: '토끼 가면을 쓴 두더지', bad: false, masked: true },
    moleFrog: { svg: MOLE_FROG_SVG, name: '개구리 가면을 쓴 두더지', bad: false, masked: true },
    rabbit: { svg: RABBIT_SVG, name: '토끼', bad: true },
    frog: { svg: FROG_SVG, name: '개구리', bad: true },
    /* masked: 겉모습 단서(빨간 팻말·경고 글)를 주지 않는다 — 그림만 보고 알아채야 한다 */
    maskedRabbit: { svg: MASKED_RABBIT_SVG, name: '두더지 가면을 쓴 토끼', bad: true, masked: true },
    maskedFrog: { svg: MASKED_FROG_SVG, name: '두더지 가면을 쓴 개구리', bad: true, masked: true }
  };
  var BAD_KINDS = ['rabbit', 'frog', 'maskedRabbit', 'maskedFrog'];
  var DISGUISED_MOLES = ['moleRabbit', 'moleFrog'];
  /* 두더지가 가면을 쓰고 나올 확률 (쳐야 하는 건 그대로) */
  var DISGUISE_RATE = 0.25;
  /* 치면 안 되는 동물이 나올 확률 */
  var BAD_RATE = { first: 0.15, easy: 0.22, normal: 0.30, hard: 0.38 };

  function startMole() {
    prepare('mole');
    var st = $('stage');
    var wrap = document.createElement('div');
    wrap.className = 'moles';
    for (var i = 0; i < 9; i++) {
      var h = document.createElement('div');
      h.className = 'hole';
      h.innerHTML =
        '<div class="dirt"></div>' +
        '<div class="mole"></div>' +
        '<div class="timer"></div>';
      wrap.appendChild(h);
    }
    st.appendChild(wrap);
    G.holes = [].slice.call(wrap.children).map(function (el) {
      return {
        el: el, moleEl: el.querySelector('.mole'), wordEl: null,
        timerEl: el.querySelector('.timer'), item: null
      };
    });
    G.missed = 0;
    G.badHit = 0;
    G.spawnAcc = 0.4;

    // 규칙 안내 — 무엇을 치면 안 되는지 먼저 알려 준다
    var rule = document.createElement('div');
    rule.className = 'molerule';
    rule.innerHTML = '<b>갈색 몸</b>의 두더지만 쳐요. <span class="bad">토끼와 개구리</span>는 점수가 깎여요.';
    st.appendChild(rule);
  }

  function stepMole(dt) {
    var d = G.diff;
    var ramp = 1 + Math.min(G.elapsed / 90, 1) * d.ramp;
    var life = Math.max(2.4, d.life / ramp)
      * (window.CLOUD ? CLOUD.perks().moleLife : 1);   // 레벨 특전: 낱말이 오래 보임
    var interval = Math.max(1.0, (d.spawn * 0.7) / ramp);
    var maxUp = d.maxUp + (G.elapsed > 40 ? 1 : 0);

    var upCount = G.holes.filter(function (h) { return h.item; }).length;
    G.spawnAcc += dt;
    if (G.spawnAcc >= interval && upCount < maxUp) {
      G.spawnAcc = 0;
      popMole(life);
    }

    var missedNow = false;
    G.holes.forEach(function (h) {
      if (!h.item) return;
      h.item.t -= dt;
      h.timerEl.style.width = Math.max(0, h.item.t / h.item.life * 100) + '%';
      if (h.item.t <= 0) {
        // 토끼·개구리는 그냥 사라지는 게 맞다. 놓친 것으로 치지 않는다.
        var wasBad = h.item.bad;
        removeMole(h);
        if (!wasBad) { G.missed++; missedNow = true; }
      }
    });
    if (missedNow) breakCombo();

    var left = Math.max(0, MOLE_TIME - G.elapsed);
    $('g-prog').style.width = (G.elapsed / MOLE_TIME * 100) + '%';
    if (left <= 0) {
      var msg = '시간 종료! 놓친 두더지 ' + G.missed + '마리';
      if (G.badHit) msg += ' · 잘못 친 동물 ' + G.badHit + '마리';
      gameOver(msg, G.missed <= 3 && G.badHit === 0);
      return;
    }
    drawMole();
  }

  function popMole(life) {
    var empty = G.holes.filter(function (h) { return !h.item; });
    if (!empty.length) return;
    var h = empty[Math.floor(Math.random() * empty.length)];
    var active = G.items.map(function (it) { return it.word; });
    var w = randWord(active);

    // 가끔 치면 안 되는 동물이 나오고, 두더지도 가끔 가면을 쓰고 나온다
    var kind = 'mole';
    if (Math.random() < (BAD_RATE[G.diff.id] || 0.25)) {
      kind = BAD_KINDS[Math.floor(Math.random() * BAD_KINDS.length)];
    } else if (Math.random() < DISGUISE_RATE) {
      kind = DISGUISED_MOLES[Math.floor(Math.random() * DISGUISED_MOLES.length)];
    }
    var c = CRITTERS[kind];

    var item = {
      word: w, hole: h, t: life, life: life,
      lock: false, matched: 0, kind: kind, bad: c.bad
    };
    h.item = item;
    G.items.push(item);

    // 가면을 쓴 동물은 팻말도 두더지와 똑같다 — 경고 표시를 붙이지 않는다
    var warn = c.bad && !c.masked;
    h.moleEl.innerHTML = c.svg +
      '<div class="sign' + (warn ? ' bad' : '') + '"><div class="word"></div></div>';
    h.wordEl = h.moleEl.querySelector('.word');
    h.el.classList.toggle('badhole', warn);
    h.el.classList.add('up');
    h.timerEl.style.width = '100%';
  }

  function removeMole(h) {
    if (!h.item) return;
    G.items = G.items.filter(function (it) { return it !== h.item; });
    h.item = null;
    h.el.classList.remove('up', 'lock');
    var el = h.moleEl;
    // 내려간 뒤에 지운다 — 내려가는 모습이 보이게
    setTimeout(function () {
      if (el && !el.parentNode.classList.contains('up')) el.innerHTML = '';
    }, 300);
    h.wordEl = null;
  }

  function moleHit(item) {
    var h = item.hole;
    h.el.classList.add('pop');
    setTimeout(function () { h.el.classList.remove('pop'); }, 260);
    removeMole(h);
  }

  /** 토끼·개구리를 쳐 버렸을 때 */
  function moleBadHit(item) {
    var h = item.hole;
    var c = CRITTERS[item.kind];
    var pen = keyLen(item.word) * 12;
    G.score = Math.max(0, G.score - pen);
    G.badHit++;
    breakCombo();
    $('g-score').textContent = G.score;

    h.el.classList.add('wrong');
    setTimeout(function () { h.el.classList.remove('wrong'); }, 500);
    // 토끼·개구리 모두 받침이 없어서 조사는 '는' 으로 붙는다
    flashItem({ icon: '✋', name: c.name + '는 치면 안 돼요 · ' + pen + '점 깎임', color: '#ff6b81' });
    removeMole(h);
  }

  function drawMole() {
    G.holes.forEach(function (h) {
      if (!h.item || !h.wordEl) return;
      h.wordEl.innerHTML = wordHtml(h.item);
      h.el.classList.toggle('lock', !!h.item.lock);
    });
  }

  /* =========================================================
     4) 낱말 맞추기 — 자모 카드를 보고 낱말을 알아낸다

     앞선 설계(자모를 판에 흩뿌리기)는 두 가지가 무너졌다.
     하나는 짧은 낱말만 반복해도 목표가 채워진 것, 다른 하나는
     "칠 수 있는 낱말" 힌트를 띄우니 학생이 판을 보지 않고 힌트만 읽은 것이다.

     그래서 자모를 낱말 단위 카드에 담았다. 카드에 든 자모가 딱 그 낱말 분량이라
     힌트 없이도 답이 나온다. 카드 자체가 문제다.
     ========================================================= */
  var CARD_COUNT = { first: 5, easy: 7, normal: 10, hard: 14 };
  var CARD_TIME = { first: 150, easy: 130, normal: 110, hard: 90 };
  /* 자모 자리를 몇 번 바꿀지.
     한 번에 두 자모가 서로 자리를 바꾼다. -1 이면 전부 섞는다.
     순서를 조금씩 흐트러뜨려야 난이도가 계단처럼 올라간다. */
  var CARD_MIX = { first: 1, easy: 2, normal: 4, hard: -1 };
  var MIX_NOTE = {
    first: '자모 자리가 한 군데 바뀌어 있어요',
    easy: '자모 자리가 두 군데 바뀌어 있어요',
    normal: '자모 자리가 네 군데 바뀌어 있어요',
    hard: '자모가 완전히 섞여 있어요'
  };

  /** 자모 순서를 정해진 횟수만큼 자리바꿈한다 */
  function mixJamo(list, swaps) {
    var a = list.slice();
    if (a.length < 2) return a;
    if (swaps < 0) return DATA.shuffle(a);

    for (var s = 0, guard = 0; s < swaps && guard < 200; guard++) {
      var i = Math.floor(Math.random() * a.length);
      var j = Math.floor(Math.random() * a.length);
      if (i === j || a[i] === a[j]) continue;   // 같은 자리·같은 자모면 바꿔도 티가 안 난다
      var t = a[i]; a[i] = a[j]; a[j] = t;
      s++;
    }
    return a;
  }

  /** 낱말을 기본 자모로 풀어낸다 (겹받침·겹모음도 낱개로) */
  function jamosOfWord(w) {
    var out = [];
    HG.textToKeys(w).forEach(function (k) {
      var j = HG.KEYMAP[k];
      if (j) out.push(j);
    });
    return out;
  }

  /** 자모 묶음을 견주기 좋게 정렬한 문자열로 */
  function jamoKey(list) {
    return list.slice().sort().join('');
  }

  function startErase() {
    prepare('erase');
    var st = $('stage');
    var wrap = document.createElement('div');
    wrap.className = 'cardwrap';
    wrap.innerHTML =
      '<div class="chead">' +
      '  <span id="c-left">남은 시간</span>' +
      '  <span id="c-count"></span>' +
      '</div>' +
      '<div class="cards" id="c-cards"></div>' +
      '<div class="cnote" id="c-note"></div>';
    st.appendChild(wrap);

    // 두 글자 이상만 — 한 글자는 자모 두세 개뿐이라 문제가 되지 않는다
    var pool = (DATA.WORD_UPTO[sel.level] || DATA.WORDS)
      .filter(function (w) { return w.length >= 2; });
    var n = Math.min(CARD_COUNT[G.diff.id] || 8, pool.length);
    var picks = DATA.shuffle(pool.slice()).slice(0, n);

    var swaps = CARD_MIX[G.diff.id];
    if (swaps === undefined) swaps = 2;
    G.cards = picks.map(function (w) {
      var j = jamosOfWord(w);
      return {
        word: w,
        key: jamoKey(j),
        show: mixJamo(j, swaps),
        done: false,
        hint: false
      };
    });
    G.dictSet = {};
    pool.forEach(function (w) { G.dictSet[w] = 1; });

    G.total = G.cards.length;
    G.solved = 0;
    G.left = (CARD_TIME[G.diff.id] || 110)
      + (window.CLOUD ? CLOUD.perks().eraseBonus : 0);   // 레벨 특전: 추가 시간
    G.stuck = 0;                       // 못 맞힌 채 흐른 시간
    G.note = (MIX_NOTE[G.diff.id] || '') + ' · 낱말을 알아내 치고 엔터';
    var cn = $('c-note');
    if (cn) cn.textContent = G.note;
    drawCards();
  }

  function stepErase(dt) {
    G.left -= dt;
    G.stuck += dt;

    var le = $('c-left');
    if (le) le.textContent = '남은 시간 ' + Math.max(0, Math.ceil(G.left)) + '초';
    $('g-prog').style.width = (G.solved / G.total * 100) + '%';

    // 한참 막혀 있으면 아직 못 맞힌 카드 하나에 첫 글자만 슬쩍 보여 준다
    var wait = G.diff.id === 'hard' ? 30 : G.diff.id === 'normal' ? 24 : 18;
    if (G.stuck >= wait) {
      G.stuck = 0;
      var todo = G.cards.filter(function (c) { return !c.done && !c.hint; });
      if (todo.length) {
        todo[0].hint = true;
        drawCards();
        flashItem({ icon: '💡', name: '첫 글자를 보여 줄게요', color: '#ffcc5c' });
      }
    }

    if (G.solved >= G.total) {
      gameOver('🏆 카드를 모두 맞혔어요! ' + Math.ceil(G.left) + '초 남김', true);
      return;
    }
    if (G.left <= 0) {
      gameOver((G.solved >= Math.ceil(G.total / 2) ? '🏆 ' : '시간 종료 · ') +
        G.total + '장 중 ' + G.solved + '장 맞혔어요', G.solved >= Math.ceil(G.total / 2));
    }
  }

  function drawCards() {
    var box = $('c-cards');
    if (!box) return;
    box.innerHTML = G.cards.map(function (c, i) {
      if (c.done) {
        return '<div class="wcard done"><div class="wans">' + esc(c.word) + '</div></div>';
      }
      var tiles = c.show.map(function (j) {
        return '<span class="wj">' + esc(j) + '</span>';
      }).join('');
      return '<div class="wcard' + (c.hint ? ' hinted' : '') + '">' +
        '<div class="wjs">' + tiles + '</div>' +
        '<div class="wmeta">' + c.word.length + '글자' +
        (c.hint ? ' · <b>' + esc(c.word[0]) + '</b> 로 시작' : '') +
        '</div></div>';
    }).join('');

    var cc = $('c-count');
    if (cc) cc.innerHTML = '맞힌 카드 <b>' + G.solved + '</b> / ' + G.total;
  }

  function eraseInput(v, commit) {
    var input = $('gamein');
    if (!commit) { input.style.borderColor = ''; return; }
    var w = v.trim();
    if (!w) return;

    if (w.length < 2) { badErase('두 글자 이상 낱말을 쳐 주세요'); return; }
    if (!G.dictSet[w]) { badErase('우리가 배운 낱말이 아니에요'); return; }

    // 자모 구성이 똑같은 카드를 찾는다.
    // 카드에 적힌 낱말이 아니어도, 그 자모로 만들어지는 다른 낱말이면 맞는 것으로 친다.
    var key = jamoKey(jamosOfWord(w));
    var card = null;
    for (var i = 0; i < G.cards.length; i++) {
      if (!G.cards[i].done && G.cards[i].key === key) { card = G.cards[i]; break; }
    }
    if (!card) { badErase('어느 카드와도 자모가 맞지 않아요'); return; }

    card.done = true;
    card.word = w;                       // 학생이 찾아낸 낱말로 적어 준다
    G.solved++;
    G.stuck = 0;
    G.combo++;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    var lenBonus = 1 + (w.length - 2) * 0.35;
    G.score += Math.round(w.length * 40 * lenBonus * (1 + Math.min(G.combo, 15) * 0.05));
    G.keys += HG.textToKeys(w).length;
    $('g-score').textContent = G.score;
    $('g-combo').textContent = G.combo;
    input.style.borderColor = '';
    flashItem({ icon: '✦', name: w + ' 맞혔어요', color: '#3ee0c0' });
    clearInput(w);
    drawCards();
  }

  function badErase(msg) {
    var input = $('gamein');
    input.style.borderColor = 'var(--warn)';
    G.errors++;
    breakCombo();
    var h = $('c-note');
    if (h) h.innerHTML = '<span style="color:var(--warn)">' + esc(msg) + '</span>';
    setTimeout(function () {
      if (G && G.running && h) h.textContent = G.note || '낱말을 알아내 치고 엔터';
    }, 1600);
  }

  /* =========================================================
     5) 마법사 주문 — 속성을 맞춰 쳐야 큰 피해가 들어간다
     ========================================================= */
  var ELEMS = {
    fire: { name: '불', icon: '🔥', color: '#ff8a5c', beats: 'wind' },
    wind: { name: '바람', icon: '🌪', color: '#7ee7c4', beats: 'ice' },
    ice: { name: '얼음', icon: '❄', color: '#5ad4e6', beats: 'fire' }
  };
  var ELEM_KEYS = ['fire', 'wind', 'ice'];

  function startSpell() {
    prepare('spell');
    var st = $('stage');
    var wrap = document.createElement('div');
    wrap.className = 'spellwrap';
    wrap.innerHTML =
      '<div class="boss" id="s-boss">' +
      '  <div class="bico" id="s-bico">👹</div>' +
      '  <div class="belem" id="s-belem"></div>' +
      '  <div class="bhp"><i id="s-bhp"></i><span id="s-bhptx"></span></div>' +
      '</div>' +
      '<div class="spells" id="s-cards"></div>' +
      '<div class="myhp"><span>내 체력</span><div class="bhp"><i id="s-mhp"></i><span id="s-mhptx"></span></div></div>';
    st.appendChild(wrap);

    G.bossHp = 100;
    G.myHp = 100;
    G.atkAcc = 0;
    G.elem = pick(ELEM_KEYS);
    G.elemAcc = 0;
    newSpells();
    drawSpell();
  }

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function newSpells() {
    var used = [];
    G.items = [];
    for (var i = 0; i < 3; i++) {
      // 주문이 한 글자면 너무 싱겁다 — 두 글자 이상을 고른다
      var w = randWord(used);
      for (var t = 0; t < 20 && w.length < 2; t++) w = randWord(used);
      used.push(w);
      G.items.push({ word: w, elem: ELEM_KEYS[i], lock: false, matched: 0 });
    }
    // 속성 순서를 섞는다
    G.items.forEach(function (it) { it.elem = pick(ELEM_KEYS); });
    // 적어도 하나는 약점 속성이 나오게 한다
    var weak = weakness(G.elem);
    if (!G.items.some(function (it) { return it.elem === weak; })) {
      G.items[Math.floor(Math.random() * 3)].elem = weak;
    }
  }

  /** 보스 속성을 이기는 속성 */
  function weakness(bossElem) {
    for (var k in ELEMS) if (ELEMS[k].beats === bossElem) return k;
    return ELEM_KEYS[0];
  }

  function stepSpell(dt) {
    var d = G.diff;
    // 보스 공격 주기 — 난이도가 낮을수록 느리다
    var period = { first: 9, easy: 7, normal: 5, hard: 3.6 }[d.id] || 6;
    // 공격 2초 전부터 기를 모은다 — 예고가 있어야 긴장이 생긴다
    var wind = period - 2;
    if (!G.charging && G.atkAcc >= wind) {
      G.charging = true;
      var bico = $('s-bico');
      if (bico) bico.classList.add('charge');
    }

    G.atkAcc += dt;
    if (G.atkAcc >= period) {
      G.atkAcc = 0;
      G.charging = false;
      bossAttack();
      if (G.myHp <= 0) { G.myHp = 0; drawSpell(); gameOver('마법사가 쓰러졌어요'); return; }
    }
    // 보스가 가끔 속성을 바꾼다
    G.elemAcc += dt;
    if (G.elemAcc >= period * 2.5) {
      G.elemAcc = 0;
      G.elem = pick(ELEM_KEYS);
      newSpells();
    }
    $('g-prog').style.width = (100 - G.bossHp) + '%';
    drawSpell();
  }

  /* ---------- 보스 공격 연출 ---------- */
  function shakeStage(ms) {
    var st = $('stage');
    if (!st) return;
    st.classList.add('shake');
    setTimeout(function () { st.classList.remove('shake'); }, ms || 420);
  }

  function bossAttack() {
    var e = ELEMS[G.elem];
    G.myHp -= Math.round(12 * (window.CLOUD ? CLOUD.perks().spellGuard : 1));   // 레벨 특전: 피해 감소
    breakCombo();

    var st = $('stage');
    var bico = $('s-bico');
    if (bico) {
      bico.classList.remove('charge');
      bico.classList.add('roar');
      setTimeout(function () { if (bico) bico.classList.remove('roar'); }, 620);
    }

    // 보스 입에서 화면 아래로 뻗어 나가는 숨결
    if (st) {
      var breath = document.createElement('div');
      breath.className = 'breath ' + G.elem;
      breath.style.setProperty('--ec', e.color);
      breath.innerHTML = e.icon + e.icon + e.icon;
      st.appendChild(breath);
      setTimeout(function () { breath.remove(); }, 800);

      // 화면 전체가 그 속성 색으로 번쩍
      var flash = document.createElement('div');
      flash.className = 'hitflash';
      flash.style.setProperty('--ec', e.color);
      st.appendChild(flash);
      setTimeout(function () { flash.remove(); }, 520);
    }
    shakeStage(520);
    flashItem({ icon: '💢', name: e.name + ' 공격 · 12 피해', color: '#ff6b81' });
  }

  function spellHit(item) {
    var weak = weakness(G.elem);
    var strong = item.elem === weak;
    var dmg = strong ? 22 : 7;
    G.bossHp -= dmg;

    // 내 주문이 보스에게 날아가는 연출
    var st = $('stage');
    if (st) {
      var bolt = document.createElement('div');
      bolt.className = 'bolt' + (strong ? ' strong' : '');
      bolt.style.setProperty('--ec', ELEMS[item.elem].color);
      bolt.textContent = ELEMS[item.elem].icon;
      st.appendChild(bolt);
      setTimeout(function () { bolt.remove(); }, 520);
    }
    var bico = $('s-bico');
    if (bico) {
      bico.classList.add(strong ? 'bighit' : 'hit');
      setTimeout(function () {
        if (bico) bico.classList.remove('bighit', 'hit');
      }, strong ? 560 : 320);
    }
    if (strong) shakeStage(380);

    flashItem({
      icon: ELEMS[item.elem].icon,
      name: strong ? '약점 적중! ' + dmg : dmg + ' 피해',
      color: ELEMS[item.elem].color
    });
    if (G.bossHp <= 0) {
      G.bossHp = 0; drawSpell();
      gameOver('🏆 보스를 물리쳤어요', true);
      return;
    }
    newSpells();
    drawSpell();
  }

  function drawSpell() {
    if (G.id !== 'spell') return;
    var e = ELEMS[G.elem];
    var be = $('s-belem');
    if (!be) return;

    // 몰릴수록 커지고 붉어진다
    var bico = $('s-bico');
    if (bico) {
      var rage = G.bossHp <= 35;
      bico.classList.toggle('rage', rage);
      bico.style.setProperty('--grow', (1 + (100 - G.bossHp) / 100 * 0.35).toFixed(3));
      bico.style.setProperty('--ec', e.color);
    }
    be.innerHTML = '<span style="--ec:' + e.color + '">' + e.icon + ' ' + e.name + ' 보스</span>' +
      '<em>약점 · ' + ELEMS[weakness(G.elem)].icon + ' ' + ELEMS[weakness(G.elem)].name + '</em>';
    $('s-bhp').style.width = G.bossHp + '%';
    $('s-bhptx').textContent = G.bossHp + '%';
    $('s-mhp').style.width = G.myHp + '%';
    $('s-mhptx').textContent = G.myHp + '%';
    $('s-mhp').style.background = G.myHp > 40
      ? 'linear-gradient(90deg,var(--ok),var(--accent))'
      : 'linear-gradient(90deg,#c0392b,var(--warn))';

    var weak = weakness(G.elem);
    $('s-cards').innerHTML = G.items.map(function (it) {
      var el = ELEMS[it.elem];
      return '<div class="spell' + (it.lock ? ' lock' : '') + (it.elem === weak ? ' weak' : '') +
        '" style="--ec:' + el.color + '">' +
        '<div class="se">' + el.icon + ' ' + el.name + (it.elem === weak ? ' · 약점' : '') + '</div>' +
        '<div class="sw">' + wordHtml(it) + '</div></div>';
    }).join('');
  }

  /* =========================================================
     학생이 만든 게임 3종
     여름캠프 학생들이 종이에 그린 기획서(game_vibe/*.pdf)를 그대로 옮겼다.
     기획서의 수치(판 25개, 코인 20, 도화선 10초, +5점, 목숨 3개, 제한 2분,
     판 가격 100~1000코인)는 임의로 고치지 않는다.
     단계(자리표) 제한 없이 전체 낱말을 쓴다.
     ========================================================= */

  /** 타자코인·산 판 개수 — 판뒤집기 상점용 저장 공간 */
  function stu() {
    if (!APP.rec.student) APP.rec.student = { coin: 0, boards: 0 };
    return APP.rec.student;
  }
  function renderStudent() {
    var el = $('tycoin');
    if (el) el.textContent = '타자코인 ' + (APP.rec.student?.coin || 0) + '개';
    var b = document.querySelector('[data-best="student"]');
    if (b) b.textContent = stu().coin ? '🪙 타자코인 ' + stu().coin : '';
  }

  /* ---------- 1) 타자 판뒤집기 (기획 · 남자팀) ---------- */
  var FLIP_START = 25;        // 기획서: 각 팀에 판 25개씩
  var FLIP_WIN_COIN = 20;     // 기획서: 승리하면 타자코인 20

  function startFlip() {
    prepare('flip', STUDENT_STAGE.intro('flip', [
      '<b>파란 판</b>의 낱말을 치면 내 빨간 판이 돼요.',
      '선물 상자를 치면 컴퓨터 판을 한꺼번에 가져와요.',
      '끝날 때 내 판이 더 많으면 타자코인 <b>' + FLIP_WIN_COIN + '개</b>를 받아요.'
    ]));
    G.student = true;
    G.shortWords = true;      // 판이 작아서 짧은 낱말 위주
    $('game-lv').textContent = '학생 게임 · 기획 남자팀';

    var st = $('stage');
    var bar = document.createElement('div');
    bar.className = 'flipbar';
    bar.innerHTML = STUDENT_STAGE.badge(true) + '<span class="me">나 0</span>' +
      '<div class="meter"><i id="f-meter"></i></div>' +
      '<span class="ai">컴퓨터 0</span>' + STUDENT_STAGE.badge(false) +
      '<span class="timeleft" id="f-time"></span>';
    st.appendChild(bar);

    var wrap = document.createElement('div');
    wrap.className = 'flipwrap';
    st.appendChild(wrap);

    // 상점에서 산 판만큼 내 판이 많은 상태로 시작한다 (기획서 원문)
    var extra = Math.min(stu().boards, 10);
    var owners = [];
    var total = FLIP_START * 2 + extra;
    wrap.classList.toggle('extra', extra > 0);
    for (var i = 0; i < total; i++) owners.push(i < FLIP_START + extra ? 'me' : 'ai');
    for (var s = owners.length - 1; s > 0; s--) {
      var r = Math.floor(Math.random() * (s + 1));
      var tmp = owners[s]; owners[s] = owners[r]; owners[r] = tmp;
    }

    var used = [];
    G.panels = [];
    owners.forEach(function (o) {
      var w = randWord(used); used.push(w);
      var el = document.createElement('div');
      wrap.appendChild(el);
      G.panels.push({ word: w, owner: o, box: false, el: el, lock: false, matched: 0, dead: false });
    });

    // 기획서: 제한시간은 10분 내로 랜덤 결정된다 → 수업용으로 1분30초~3분 사이 랜덤
    G.timeLimit = 90 + Math.floor(Math.random() * 90);
    G.aiAcc = 0;
    G.boxAcc = 0;
    G.bonusGiven = false;
    syncFlipItems();
    drawFlip();
  }

  function syncFlipItems() {
    // 칠 수 있는 것 = 컴퓨터 판(랜덤박스 포함). 내 판은 쳐도 변화 없음
    G.items = G.panels.filter(function (p) { return p.owner === 'ai'; });
  }
  function countOwner(o) {
    var n = 0;
    for (var i = 0; i < G.panels.length; i++) if (G.panels[i].owner === o) n++;
    return n;
  }
  function popPanel(p) {
    p.el.classList.add('pop');
    setTimeout(function () { p.el.classList.remove('pop'); }, 200);
  }

  function stepFlip(dt) {
    // 컴퓨터가 내 판을 빼앗아 간다 — 시간이 갈수록 조금씩 빨라진다
    // (처음 치는 아이가 10낱말/분 정도인 걸 감안해 컴퓨터는 그보다 느리게 시작)
    var gap = Math.max(4.5, 7.0 - G.elapsed / 60);
    G.aiAcc += dt;
    if (G.aiAcc >= gap) {
      G.aiAcc = 0;
      var mine = G.panels.filter(function (p) { return p.owner === 'me'; });
      if (mine.length) {
        var p = mine[Math.floor(Math.random() * mine.length)];
        p.owner = 'ai'; p.box = false; p.lock = false;
        popPanel(p);
        syncFlipItems();
        drawFlip();
      }
    }
    // 기획서: 중간에 곳곳에 상자 판이 나온다
    G.boxAcc += dt;
    if (G.boxAcc >= 12) {
      G.boxAcc = 0;
      var ais = G.panels.filter(function (p) { return p.owner === 'ai' && !p.box; });
      if (ais.length) {
        ais[Math.floor(Math.random() * ais.length)].box = true;
        drawFlip();
      }
    }

    var left = Math.max(0, G.timeLimit - G.elapsed);
    $('g-prog').style.width = Math.min(100, G.elapsed / G.timeLimit * 100) + '%';
    var ft = $('f-time');
    if (ft) ft.textContent = Math.ceil(left) + '초';

    if (left <= 0) {
      var me = countOwner('me'), ai = countOwner('ai');
      if (me === ai && !G.bonusGiven) {
        // 기획서: 판 개수가 같다면 보너스 시간이 랜덤으로 주어진다
        G.bonusGiven = true;
        G.timeLimit += 6 + Math.floor(Math.random() * 10);
        flashItem({ icon: '⏱', name: '동점! 보너스 시간', color: '#ffcc5c' });
      } else {
        flipEnd(me, ai);
      }
    }
  }

  function flipHit(item) {
    item.lock = false;
    if (item.box) {
      // 기획서: 상자 판을 치면 상대 판 중 n개를 랜덤으로 가져온다
      var n = 2 + Math.floor(Math.random() * 3);
      item.box = false; item.owner = 'me'; popPanel(item);
      var ais = G.panels.filter(function (p) { return p.owner === 'ai'; });
      var got = 0;
      for (var i = 0; i < n && ais.length; i++) {
        var k = Math.floor(Math.random() * ais.length);
        var p = ais.splice(k, 1)[0];
        p.owner = 'me'; p.box = false; p.lock = false;
        popPanel(p); got++;
      }
      flashItem({ icon: STUDENT_STAGE.gift(), name: '선물 상자! 컴퓨터 판 ' + got + '개 획득', color: '#ffcc5c' });
    } else {
      item.owner = 'me';
      popPanel(item);
    }
    syncFlipItems();
    drawFlip();
  }

  function flipEnd(me, ai) {
    var win = me > ai;
    if (win) {
      stu().coin += FLIP_WIN_COIN;   // 기획서: 승리하면 타자코인 20
      APP.save();
      renderStudent();
    }
    var msg = win ? '이겼어요!' : me === ai ? '비겼어요' : '컴퓨터가 이겼어요';
    gameOver(msg, win, { detail: '나 ' + me + '장 · 컴퓨터 ' + ai + '장' + (win ? ' · 타자코인 +' + FLIP_WIN_COIN : '') });
  }

  function drawFlip() {
    if (!G || G.id !== 'flip') return;
    var me = 0, ai = 0;
    G.panels.forEach(function (p) {
      if (p.owner === 'me') me++; else ai++;
      var popping = p.el.classList.contains('pop');
      p.el.className = 'fpanel ' + p.owner + (p.box ? ' box' : '') + (p.lock ? ' lock' : '') + (popping ? ' pop' : '');
      p.el.innerHTML = (p.box ? STUDENT_STAGE.gift() : '') + '<span>' + wordHtml(p) + '</span>';
    });
    var bar = $('stage').querySelector('.flipbar');
    if (bar) {
      bar.querySelector('.me').textContent = '나 ' + me;
      bar.querySelector('.ai').textContent = '컴퓨터 ' + ai;
      var m = $('f-meter');
      if (m) m.style.width = (me / (me + ai) * 100) + '%';
    }
  }

  /* ---------- 2) 과자 캐기 (기획 · 쭈꾸미) ---------- */
  var DIG_COUNT = 14;
  var DIG_GEM_RATE = 0.18;     // 기획서: 운이 좋으면 가끔 보석
  var DIG_GEM_BONUS = 50;
  /* 호미 — 이모지가 없어서 직접 그렸다. 나무 자루 + 굽은 쇠날 */
  var HOE_SVG =
    '<svg viewBox="0 0 60 60" aria-hidden="true">' +
    '  <rect x="44" y="2" width="7" height="38" rx="3.5" fill="#a8734b" transform="rotate(28 47.5 21)"/>' +
    '  <rect x="44" y="2" width="3" height="38" rx="1.5" fill="#c99569" transform="rotate(28 47.5 21)"/>' +
    '  <path d="M34 36 C20 34 10 40 6 52 C16 48 24 50 32 56 C38 50 40 42 34 36 Z" fill="#5a6472"/>' +
    '  <path d="M34 36 C24 35 15 39 10 47 C18 44 26 46 32 51 C36 46 37 40 34 36 Z" fill="#7b8694"/>' +
    '</svg>';
  /* 봉지에는 진짜 과자 이름이 적혀 있다 — 기획서 디자인2가 실제 과자 봉지 그림이었다.
     (포카칩·바나나킥·누룽지팝은 기획서에 그려진 것) */
  var SNACK_NAMES = [
    '포카칩', '바나나킥', '새우깡', '누룽지팝', '꼬깔콘', '홈런볼', '초코파이', '오징어집',
    '양파링', '콘칩', '맛동산', '죠리퐁', '빼빼로', '칸쵸', '웨하스', '몽쉘',
    '오예스', '에이스', '계란과자', '별뽀빠이', '조청유과', '감자깡', '고구마깡', '자갈치',
    '꿀꽈배기', '캐러멜콘', '치즈볼', '쌀로별'
  ];

  function startDig() {
    prepare('dig', STUDENT_STAGE.intro('dig', [
      '도둑이 동굴에 숨긴 <b>과자 봉지</b>를 찾아요.',
      '봉지에 적힌 이름을 치면 호미로 과자를 캐요. 보석을 찾으면 <b>' + DIG_GEM_BONUS + '점</b>을 더 받아요.',
      '과자를 <b>' + DIG_COUNT + '개</b> 모두 캐면 성공이에요.'
    ]));
    G.student = true;
    $('game-lv').textContent = '학생 게임 · 기획 쭈꾸미';

    var st = $('stage');
    var cave = document.createElement('div');
    cave.className = 'cave';
    cave.innerHTML = STUDENT_STAGE.cave() + '<div class="cave-count">캔 과자 <b id="dig-count">0</b> / ' + DIG_COUNT + '</div>';
    st.appendChild(cave);
    G.cave = cave;

    // 동굴 벽을 따라 봉지가 삐죽 나와 있다 (기획서 그림)
    var slots = [
      [10, 16], [29, 19], [50, 16], [71, 19], [90, 16],
      [11, 50], [30, 50], [70, 50], [89, 50],
      [10, 84], [29, 81], [50, 84], [71, 81], [90, 84]
    ];
    // 과자 이름을 섞어서 14개 뽑는다
    var names = SNACK_NAMES.slice();
    for (var s = names.length - 1; s > 0; s--) {
      var r = Math.floor(Math.random() * (s + 1));
      var t = names[s]; names[s] = names[r]; names[r] = t;
    }

    G.items = [];
    for (var i = 0; i < DIG_COUNT; i++) {
      var w = names[i];
      var el = document.createElement('div');
      el.className = 'snack';
      el.style.setProperty('--slot-x', (i === 13 ? 83.33 : (i % 3 + .5) * 100 / 3) + '%');
      el.style.setProperty('--slot-y', (Math.floor(i / 3) * 20 + 10) + '%');
      var x = slots[i][0] + (Math.random() * 4 - 2);
      var y = slots[i][1] + (Math.random() * 2 - 1);
      el.style.left = x + '%';
      el.style.top = y + '%';
      el.style.setProperty('--rot', (Math.random() * 14 - 7).toFixed(1) + 'deg');
      var flavor = ['버터', '바나나', '새우', '별', '초코'].findIndex(function (name) { return w.includes(name); });
      if (flavor < 0) flavor = /감자|포카칩|콘칩/.test(w) ? 0 : /칸쵸|몽쉘|에이스|오예스|쿠키|과자|볼/.test(w) ? 4 : 3;
      el.innerHTML = STUDENT_ART.svg(STUDENT_ART.pouch(i, flavor), '-54 -59 108 118', 'bag-svg', 'none') +
        '<div class="sword"></div>';
      cave.appendChild(el);
      G.items.push({
        word: w, el: el, wEl: el.querySelector('.sword'),
        x: x, y: y, lock: false, matched: 0, dead: false
      });
    }
    G.dug = 0;
    drawDig();
  }

  function stepDig() {
    $('g-prog').style.width = (G.dug / DIG_COUNT * 100) + '%';
  }

  function digHit(item) {
    item.dead = true;
    G.dug++;
    $('dig-count').textContent = G.dug;

    var cave = G.cave;
    const rect = item.el.getBoundingClientRect(), area = cave.getBoundingClientRect();
    const x = (rect.left + rect.width / 2 - area.left) / area.width * 100;
    const y = (rect.top + rect.height / 2 - area.top) / area.height * 100;

    // 호미가 날아와 두 번 내려찍고, 그다음 봉지가 뽑혀 나온다
    var hoe = document.createElement('div');
    hoe.className = 'hoe';
    hoe.innerHTML = HOE_SVG;
    hoe.style.left = x + '%';
    hoe.style.top = y + '%';
    cave.appendChild(hoe);
    setTimeout(function () { hoe.remove(); }, 1050);

    (function (el) {
      setTimeout(function () { el.classList.add('dug'); }, 320);
      setTimeout(function () { el.remove(); }, 1000);
    })(item.el);

    if (Math.random() < DIG_GEM_RATE) {
      G.score += DIG_GEM_BONUS;
      $('g-score').textContent = G.score;
      // 보석이 캐낸 자리에서 반짝이며 튀어나온다
      setTimeout(function () {
        if (!cave.parentNode) return;
        var gem = document.createElement('div');
        gem.className = 'gempop';
        gem.innerHTML = STUDENT_ART.svg(STUDENT_ART.gem(),'-28 -26 56 54') + '<span class="gtag">보석 +' + DIG_GEM_BONUS + '</span>';
        gem.style.left = x + '%';
        gem.style.top = y + '%';
        cave.appendChild(gem);
        for (var s = 0; s < 3; s++) {
          var sp = document.createElement('div');
          sp.className = 'gemspark';
          sp.innerHTML = STUDENT_ART.svg(STUDENT_ART.twinkle(0,0,1, '#ffdd70'),'-14 -17 28 34');
          sp.style.left = (x + (Math.random() * 10 - 5)) + '%';
          sp.style.top = (y + (Math.random() * 8 - 4)) + '%';
          cave.appendChild(sp);
          (function (e) { setTimeout(function () { e.remove(); }, 950); })(sp);
        }
        setTimeout(function () { gem.remove(); }, 1650);
      }, 480);
      flashItem({ icon: STUDENT_ART.svg(STUDENT_ART.gem(),'-28 -26 56 54'), name: '보석을 캤어요! +' + DIG_GEM_BONUS, color: '#5ad4e6' });
    }

    G.items = G.items.filter(function (it) { return it !== item; });
    if (!G.items.length) {
      G.dug = DIG_COUNT;
      stepDig();
      gameOver('과자를 다 캤어요!', true, {detail:'걸린 시간 ' + Math.round(G.elapsed) + '초'});
      return;
    }
    drawDig();
  }

  function drawDig() {
    if (!G || G.id !== 'dig') return;
    G.items.forEach(function (it) {
      it.wEl.innerHTML = wordHtml(it);
      it.el.classList.toggle('lock', !!it.lock);
    });
  }

  /* ---------- 3) 폭죽 놀이 (기획 · 3학년 아이들) ---------- */
  var FIRE_TIME = 120;    // 기획서: 제한시간 2분
  var FIRE_FUSE = 10;     // 기획서: 불이 폭죽에 닿을 때까지 10초
  var FIRE_POINT = 5;     // 기획서: 낱말을 쓰면 +5점
  var FIRE_LIVES = 3;     // 기획서: 목숨 3개

  function startFire() {
    prepare('fire', STUDENT_STAGE.intro('fire', [
      '<b>줄무늬 폭죽</b>에 적힌 낱말을 쳐요. 하나에 ' + FIRE_POINT + '점이에요.',
      '심지는 <b>' + FIRE_FUSE + '초</b> 동안 타요. 시간이 지나면 하트가 하나 줄어요.',
      '<b>둥근 폭탄</b>은 치지 마세요. 하트가 두 개 줄어요.'
    ], {button: '폭죽 놀이 시작'}));
    G.student = true;
    $('game-lv').textContent = '학생 게임 · 기획 3학년 아이들';

    var st = $('stage');
    var sky = document.createElement('div');
    sky.className = 'fwsky';
    sky.innerHTML = STUDENT_STAGE.night() + '<div class="fw-time" id="fw-time">2:00</div><div class="fwlives" id="fw-lives" role="img"></div>';
    st.appendChild(sky);
    G.sky = sky;
    G.lives = FIRE_LIVES;
    G.spawnDelay = 0.6;
    drawLives();
  }

  function drawLives() {
    var el = $('fw-lives');
    if (!el) return;
    var h = '';
    for (var i = 0; i < FIRE_LIVES; i++) {
      h += STUDENT_ART.svg(STUDENT_ART.heart(0,0,1,i < G.lives ? '#ff637a' : '#6c789e'),'-35 -32 70 65');
    }
    el.setAttribute('aria-label', '남은 하트 ' + Math.max(0,G.lives) + '개');
    el.innerHTML = h;
  }

  function makeRocket(w, x, bomb) {
    var el = document.createElement('div');
    el.className = 'rocket' + (bomb ? ' bombitem' : '');
    el.style.left = 'clamp(min(20%, 80px), ' + x + '%, max(80%, 100% - 80px))';
    el.innerHTML =
      (bomb ? '<div class="warns">치지 마세요</div>' : '') +
      '<div class="rico">' + (bomb ? STUDENT_ART.svg(STUDENT_ART.fireBomb(),'-54 -88 108 144') :
        STUDENT_ART.svg(STUDENT_ART.rocket(G.combo % 2 ? '#ffb822' : '#fc5469',true),'-54 -80 108 144')) + '</div>' +
      '<div class="rword"></div>' +
      '<div class="fuse"><i></i></div>';
    G.sky.appendChild(el);
    return {
      word: w, el: el, wEl: el.querySelector('.rword'), fuseEl: el.querySelector('.fuse i'),
      t: FIRE_FUSE, bomb: bomb, x: x, lock: false, matched: 0, dead: false
    };
  }

  function spawnFire() {
    var used = G.items.map(function (i) { return i.word; });
    var w = randWord(used);
    var x = 25 + Math.random() * 40;
    var target = makeRocket(w, x, false);
    G.items.push(target);
    // 기획서: 또 폭탄이 있는데, 폭탄의 낱말은 쓰면 안 된다
    if (Math.random() < 0.35) {
      used.push(w);
      var trap = makeRocket(randWord(used), x < 45 ? x + 30 : x - 30, true);
      target.el.classList.add(x < 45 ? 'left-lane' : 'right-lane');
      trap.el.classList.add(x < 45 ? 'right-lane' : 'left-lane');
      G.items.push(trap);
    }
    drawFire();
  }

  function stepFire(dt) {
    // 기획서: 폭죽이 하나씩 나온다
    if (!G.items.length) {
      G.spawnDelay -= dt;
      if (G.spawnDelay <= 0) { G.spawnDelay = 0.8; spawnFire(); }
    }
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      it.t -= dt;
      it.fuseEl.style.width = Math.max(0, it.t / FIRE_FUSE * 100) + '%';
      if (it.t <= 0) {
        it.el.remove();
        G.items.splice(i, 1);
        if (!it.bomb) {
          // 기획서: 낱말을 안 쓰면 목숨이 하나 없어진다
          G.lives--;
          breakCombo();
          drawLives();
          shakeStage(380);
          flashItem({ icon: STUDENT_STAGE.burst(), name: '불이 닿았어요! 목숨 -1', color: '#ff6b81' });
          if (G.lives <= 0) { fireEnd(false); return; }
        }
      }
    }
    var left = Math.max(0, FIRE_TIME - G.elapsed);
    var seconds = Math.ceil(left);
    if (G.fireSecond !== seconds) {
      G.fireSecond = seconds;
      $('fw-time').textContent = GUEST.mmss(seconds);
    }
    $('g-prog').style.width = Math.min(100, G.elapsed / FIRE_TIME * 100) + '%';
    if (left <= 0) { fireEnd(G.lives > 0); return; }
  }

  function fireHit(item) {
    G.items = G.items.filter(function (i) { return i !== item; });
    if (item.bomb) {
      // 기획서: 폭탄에 있는 낱말을 쓰면 목숨 두 개가 없어진다
      item.el.remove();
      G.lives -= 2;
      breakCombo();
      drawLives();
      shakeStage(500);
      flashItem({ icon: STUDENT_ART.svg(STUDENT_ART.fireBomb(),'-53 -86 106 142'), name: '폭탄이었어요! 목숨 -2', color: '#ff6b81' });
      if (G.lives <= 0) fireEnd(false);
      return;
    }
    // 기획서: 성공하면 +5점
    G.score += FIRE_POINT;
    G.keys += keyLen(item.word);
    G.combo++;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    $('g-score').textContent = G.score;
    $('g-combo').textContent = G.combo;

    // 폭죽이 날아올라 하늘에서 터진다
    item.el.classList.add('launch');
    var el = item.el;
    setTimeout(function () { el.remove(); }, 750);
    var burst = document.createElement('div');
    burst.className = 'fwburst';
    burst.innerHTML = STUDENT_STAGE.burst(G.combo % 3);
    burst.style.left = item.x + '%';
    burst.style.top = (12 + Math.random() * 25) + '%';
    var sky = G.sky;
    setTimeout(function () {
      if (!sky.parentNode) return;
      sky.appendChild(burst);
      setTimeout(function () { burst.remove(); }, 950);
    }, 450);
  }

  function fireEnd(survived) {
    drawLives();
    gameOver(survived ? '끝까지 버텼어요!' : '폭죽 놀이를 마쳤어요', survived);
  }

  function drawFire() {
    if (!G || G.id !== 'fire') return;
    G.items.forEach(function (it) {
      it.wEl.innerHTML = wordHtml(it);
      it.el.classList.toggle('lock', !!it.lock);
    });
  }

  /* ---------- 판 상점 (기획서의 Shop 화면) ---------- */
  function openShop() {
    var s = stu();
    const back = document.createElement('dialog');
    back.className = 'shop-back';
    back.setAttribute('aria-label', '판 상점');
    back.onclose = () => back.remove();
    var items = '';
    for (var i = 1; i <= 10; i++) {
      var price = i * 100;    // 기획서: 판 1개 100코인 … 판 10개 1000코인
      var cls = i <= s.boards ? ' owned' : (i === s.boards + 1 ? '' : ' locked');
      var owned = i <= s.boards;
      var current = i === s.boards + 1;
      var art = STUDENT_ART;
      var pic = current || owned ? art.tile(true) : art.tile(false, false);
      items += '<div class="shop-item' + cls + '">' +
        art.svg(art.at(0, 0, 1, pic, current ? -10 : 0), '-78 -74 156 158', 'shop-board') +
        '<div class="no">' + i + '번째 판</div>' +
        '<div class="price">' + (owned ? '보유 중' : price + '코인') + '</div>' +
        (current
          ? '<button class="btn sm primary" data-buy="' + i + '" aria-label="' + i + '번째 판 ' + price + '코인에 사기"' +
          (s.coin < price ? ' disabled' : '') + '>사기</button>' : '') +
        '</div>';
    }
    back.innerHTML =
      '<div class="shop"><div class="board-top"><h3>판 상점</h3>' +
      '<span class="tycoin">타자코인 ' + s.coin + '개</span>' +
      '<button class="btn" id="shop-close" autofocus>닫기</button></div>' +
      '<div class="board-stock"><p class="desc">타자 판뒤집기에서 이길 때마다 <b>20코인</b>을 받아요. ' +
      '판을 순서대로 사면 처음부터 내 빨간 판이 더 많아져요.</p>' +
      '<div class="board-count"><span>다음 경기</span> <strong>내 판 ' + (FLIP_START + s.boards) +
      '개</strong> · 컴퓨터 판 ' + FLIP_START + '개</div>' +
      '<div class="shop-grid">' + items + '</div>' +
      '<div class="shop-foot"><span>기획 · 남자팀</span><b>' + (s.boards >= 10 ? '모든 판을 모았어요!' :
        s.coin < (s.boards + 1) * 100 ? '다음 판까지 ' + ((s.boards + 1) * 100 - s.coin) + '코인 남았어요.' :
        (s.boards + 1) + '번째 판을 살 수 있어요.') + '</b></div></div></div>';
    document.body.appendChild(back);
    back.showModal();
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.id === 'shop-close') { back.close(); return; }
      var buy = e.target.getAttribute && e.target.getAttribute('data-buy');
      if (buy) {
        var n = parseInt(buy, 10), cost = n * 100;
        if (s.coin >= cost && n === s.boards + 1) {
          s.coin -= cost;      // 기획서: 판을 사면 돈은 없어진다
          s.boards = n;
          APP.save();
          renderStudent();
          back.close();
          openShop();
        }
      }
    });
  }

  /* =========================================================
     게임 종료
     ========================================================= */
  function gameOver(msg, win, details) {
    if (!G || G.over) return;
    G.over = true;
    G.running = false;
    if (G.raf) cancelAnimationFrame(G.raf);
    if (window.GUEST) GUEST.end();
    $('gamein').disabled = true;

    /* 최고 기록 키.
       학생 게임은 예전에 게임당 하나뿐이었다. 그런데 네 게임이 끝 화면에 "다음단계" 를
       달아 놔서, 그 버튼을 누르는 순간 아이가 자기 최고 기록을 다시는 못 넘겼다.
       게임이 스스로 단계·난이도를 갖고 있으면 G.recKey 에 적어 두고, 그러면 키가 갈린다. */
    var key = G.student
      ? G.id + '_student' + (G.recKey ? '_' + G.recKey : '')
      : G.id + '_' + G.level.no + '_' + G.diff.id;
    var prev = APP.rec.games[key] || 0;
    var isNew = G.score > prev;
    if (isNew) { APP.rec.games[key] = G.score; APP.save(); }

    var acc = G.keys + G.errors > 0
      ? Math.round(G.keys / (G.keys + G.errors) * 100) : 100;

    APP.logGame({
      game: G.id, name: GAME_NAME[G.id],
      level: G.student ? '-' : G.level.no,
      diff: G.student ? 'student' : G.diff.id,
      diffName: G.student ? '학생 게임' : G.diff.name,
      score: G.score, cpm: G.cpm || 0, acc: acc,
      keys: G.keys, err: G.errors, combo: G.bestCombo,
      sec: Math.round(G.elapsed), win: !!win, at: Date.now()
    });

    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML =
      '<h3>' + esc(msg) + '</h3>' +
      '<div class="result-grid" style="margin:6px 0">' +
      '<div class="rcard b"><div class="k">점수</div><div class="v">' + G.score + '</div>' +
      '<div class="sub">최고 ' + Math.max(prev, G.score) + '</div></div>' +
      '<div class="rcard a"><div class="k">타수</div><div class="v">' + (G.cpm || 0) + '</div><div class="sub">타/분</div></div>' +
      '<div class="rcard c"><div class="k">정확도</div><div class="v">' + acc + '%</div><div class="sub">오타 ' + G.errors + '번</div></div>' +
      '<div class="rcard"><div class="k">최고 연속</div><div class="v">' + G.bestCombo + '</div><div class="sub">연속 성공</div></div>' +
      '</div>' +
      (isNew ? '<div class="newrec">🏆 <span>최고 점수를 세웠어요!</span></div>' : '') +
      guestNote() +
      '<div class="btnrow">' +
      '<button class="btn primary" id="go-again">다시 하기</button>' +
      '<button class="btn" id="go-sel">게임 고르기</button>' +
      '<button class="btn ghost" id="go-home">처음으로</button>' +
      '</div>';
    $('stage').appendChild(ov);

    var id = G.id, wasStudent = !!G.student;
    var gLogin = $('go-login');
    if (gLogin) {
      gLogin.onclick = function () {
        stop();
        APP.show('home');
        CLOUD.openModal();
      };
    }
    if (window.GUEST && !GUEST.canPlay()) {
      var ag = $('go-again');
      ag.disabled = true;
      ag.className = 'btn ghost';
      ag.textContent = '오늘 체험 끝';
    }
    $('go-again').onclick = function () { start(id); };
    // 학생 게임은 학생 게임 선택 화면으로 돌아간다
    $('go-sel').onclick = function () { stop(); if (wasStudent) openStudent(); else openSelect(); };
    $('go-home').onclick = function () { stop(); APP.show('home'); };
    if (wasStudent) {
      const shop = $('stage').querySelector('.gun-shopwrap');
      if (shop) shop.remove();
      STUDENT_STAGE.result(ov, id, details);
    }
    var focusBtn = $('go-again').disabled ? ($('go-login') || $('go-home')) : $('go-again');
    (ov.querySelector('.btnrow .primary') || focusBtn).focus({ preventScroll:true });
  }

  /** 로그인 안 한 학생에게 끝 화면에서 남은 체험 시간을 알려 준다 */
  function guestNote() {
    if (!window.GUEST || !GUEST.isGuest()) return '';
    var r = GUEST.remainToday();
    return '<div class="guestnote">'
      + '<span class="gt">' + (r > 0
        ? '⏱ 오늘 남은 체험 시간 <b>' + GUEST.mmss(r) + '</b>'
        : '⏱ 오늘 체험 시간을 다 썼어요') + '</span>'
      + '<span class="gs">우리 반에 연결하면 선생님이 정한 시간에 게임을 할 수 있어요.</span>'
      + '<button class="btn primary sm" id="go-login">우리 반 연결하기</button>'
      + '</div>';
  }

  /* =========================================================
     시작 / 초기화
     ========================================================= */
  async function start(id) {
    if (!Object.hasOwn(GAME_NAME, id)) return;
    resetSelection();
    const request = ++ticket, page = APP.viewId();
    const student = !!STUDENT_CREDIT[id];
    if (student) chosenStudent = id; else chosenPractice = id;
    if ($('choices').open) $('choices').close();
    if (APP.rec.cloud) {
      APP.toast('우리 반 게임 시간을 확인하고 있어요.');
      await CLOUD.fetchGameRule();
      if (request !== ticket || APP.viewId() !== page) return;
      $('toast').classList.remove('on');
    }
    const reason = message(CLOUD.gameGate());
    if (reason) {
      stop();
      mountGallery(student);
      return showBlocked(reason);
    }
    // 남은 시간은 상단 시계에 표시한다. 입력칸 위를 알림이 가리지 않게 한다.
    $('toast').classList.remove('on');
    if (id === 'defense') startDefense();
    else if (id === 'race') startRace();
    else if (id === 'mole') startMole();
    else if (id === 'erase') startErase();
    else if (id === 'spell') startSpell();
    else if (id === 'flip') startFlip();
    else if (id === 'dig') startDig();
    else if (id === 'fire') startFire();
    else if (EXT[id]) EXT[id].start();
  }

  /* =========================================================
     바깥 파일 게임 등록 — js/g-*.js 가 부르는 창구
     ========================================================= */
  /**
   * @param id     게임 아이디 (영문 소문자, 다른 게임과 겹치지 않게)
   * @param def    { name, credit, icon, desc, pdf, start, step, hit, draw }
   *   name   화면에 나오는 게임 이름 (기획서의 이름 그대로)
   *   credit 기획한 모둠 닉네임
   *   icon   홈 카드 아이콘 (이모지 1~2자)
   *   desc   홈 카드 설명 한두 줄
   *   pdf    기획서 원본 경로 (game_vibe/…pdf)
   *   start  게임 시작. GAMES.api.prepare(id, introHtml) 로 시작한다
   *   step   매 프레임 (dt 초). 없어도 된다
   *   hit    낱말을 다 쳤을 때 (item). 점수도 스스로 준다
   *   draw   낱말 표시 갱신. 없어도 된다
   */
  function register(id, def) {
    if (EXT[id]) return;
    GAME_NAME[id] = def.name;
    STUDENT_CREDIT[id] = def.credit;
    EXT[id] = def;
    EXT_ORDER.push(id);
  }

  /* 게임 파일들이 쓰는 공용 도구 — 여기 있는 것만 쓴다 */
  var api = {
    el: $, esc: esc, keyLen: keyLen,
    /** 게임 화면을 띄우고 인트로·카운트다운 뒤 시작한다 */
    prepare: function (id, introHtml) {
      prepare(id, introHtml);
      G.student = true;
      $('game-lv').textContent = '학생 게임 · 기획 ' + (STUDENT_CREDIT[id] || '');
    },
    state: function () { return G; },
    stage: function () { return $('stage'); },
    randWord: randWord, wordPool: wordPool,
    wordHtml: wordHtml, flashItem: flashItem, clearInput: clearInput,
    gameOver: gameOver,
    /** 그 게임에서 제일 좋은 순간에만 쓴다 — 화면 가운데 큰 글자 + 소리 + 번쩍임.
        {icon, name, sub, color} */
    cheer: cheer,
    /** 짧은 소리. 'hit'(맞힘) 'big'(큰 보상) 'bad'(틀림) 'tick'(한 글자) */
    sfx: sfx,
    /** 게임이 단계·난이도를 스스로 가질 때 최고 기록을 그 단위로 나눠 준다.
        예: A.recKey('3단계-하드') */
    recKey: function (k) { if (G) G.recKey = k; },
    addScore: addScore, breakCombo: breakCombo,
    /** 점수를 그냥 더하거나 뺀다 (기획서에 점수가 딱 정해진 게임용). 0 밑으로는 안 내려간다 */
    bump: function (n) {
      G.score += n;
      if (G.score < 0) G.score = 0;
      $('g-score').textContent = G.score;
      return G.score;
    },
    /** 진행 막대 (0~1) */
    progress: function (r) {
      $('g-prog').style.width = Math.max(0, Math.min(1, r)) * 100 + '%';
    }
  };

  function init() {
    document.addEventListener('click', e => {
      const launch = e.target.closest('[data-start-game]');
      if (launch) start(launch.dataset.startGame);
    });
    document.addEventListener('keydown', e => {
      if (document.body.dataset.screen !== 'game' || e.key !== 'Escape' || e.isComposing || composing || e.keyCode === 229) return;
      if (e.target !== $('gamein') && !document.querySelector('dialog[open]')) $('btn-game-exit').click();
    });
    var shopBtn = $('btn-shop');
    if (shopBtn) shopBtn.onclick = openShop;
    var kbBtn = $('btn-game-kb');
    if (kbBtn) {
      kbBtn.onclick = function () {
        setKb(!kbOn());
        var i = $('gamein');
        if (G && !G.running && !G.over) {
          var introBox = $('stage').querySelector('.gintro');
          if (introBox) introBox.focus({ preventScroll: true });
        } else if (i && !i.disabled) i.focus();
      };
      kbBtn.classList.toggle('on', kbOn());
    }
    renderStudent();
    var gi = $('gamein');
    gi.addEventListener('input', onGameInput);
    gi.addEventListener('compositionstart', function () { composing = true; });
    gi.addEventListener('compositionend', function () {
      composing = false;
      var c = wantCommit; wantCommit = false;
      setTimeout(function () { onGameInput(c); }, 0);
    });
    gi.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.isComposing && !composing && e.keyCode !== 229) {
        var wasStudent = G && G.student;
        stop();
        if (wasStudent) openStudent(); else openSelect();
        return;
      }
      if (e.key === 'Enter') {
        // 조합 중이면 IME 가 먼저 글자를 확정한다 → compositionend 에서 이어받는다
        wantCommit = true;
        if (!e.isComposing) {
          e.preventDefault();
          composing = false; wantCommit = false;
          onGameInput(true);
        }
        return;
      }
      if (e.key === ' ' && !e.isComposing) {
        e.preventDefault();
        composing = false;
        onGameInput(true);
      }
    });
    $('btn-game-exit').onclick = function () {
      // 학생 게임에서 나가면 학생 게임 선택 화면으로
      var wasStudent = G && G.student;
      stop();
      if (wasStudent) openStudent(); else openSelect();
    };
    $('s-game').addEventListener('mousedown', function (e) {
      if (G && G.running && !e.target.closest('button, input, dialog, .gintro')) {
        setTimeout(function () { var i = $('gamein'); if (!i.disabled) i.focus(); }, 0);
      }
    });
  }

  return {
    init, info, openSelect, openStudent,
    start: start, stop: stop, renderStudent: renderStudent,
    /** 주소(#game/○○)에 적힌 것이 진짜 있는 게임인지 확인한다 */
    has: function (id) { return Object.hasOwn(GAME_NAME, id) && !!(EXT[id] || BUILTIN[id]); },
    register: register, api: api, paintGuestBar: paintGuestBar
  };
})();
