/* =========================================================
   report.js — 오늘 학습 리포트 · PDF 내려받기 · 어제 PDF 이어붙이기
   ========================================================= */
var REPORT = (function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* PDF 안에 넣는 데이터 블록 표시 */
  var MARK_A = 'TYPING-DATA-v1';
  var MARK_B = 'END-TYPING-DATA';

  /* 오늘 목표.
     컴퓨터를 처음 만지는 아이 기준으로 넉넉하게 잡았다.
     떨어뜨리기 위한 기준이 아니라, 오늘 무엇을 했는지 보여 주기 위한 눈금이다. */
  var DEFAULT_GOALS = {
    minutes: 10,
    acc: 85,
    cpm: { 1: 40, 2: 45, 3: 50, 4: 55, 5: 60, 6: 65, 7: 70 }
  };

  function goals() {
    var g = APP.rec.goals;
    if (!g) return JSON.parse(JSON.stringify(DEFAULT_GOALS));
    var d = JSON.parse(JSON.stringify(DEFAULT_GOALS));
    if (g.minutes) d.minutes = g.minutes;
    if (g.acc) d.acc = g.acc;
    if (g.cpm) for (var k in g.cpm) d.cpm[k] = g.cpm[k];
    return d;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(key) {
    var p = key.split('-');
    return p[0] + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }
  function fmtMin(sec) {
    if (sec < 60) return sec + '초';
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + '분' + (s ? ' ' + s + '초' : '');
  }

  /* =========================================================
     하루치 집계
     ========================================================= */
  function summarize(dayKey) {
    // 아직 아무것도 안 한 날도 빈 집계를 돌려준다.
    // 아침에 어제 리포트만 불러오고 바로 PDF를 받는 경우가 있다.
    var d = APP.rec.days[dayKey] || { practice: [], games: [], miss: {} };
    var pr = d.practice || [], gm = d.games || [];
    var sec = 0, keys = 0, err = 0, bestCpm = 0;

    pr.forEach(function (p) {
      sec += p.sec || 0; keys += p.keys || 0; err += p.err || 0;
      if (p.cpm > bestCpm) bestCpm = p.cpm;
    });
    gm.forEach(function (g) {
      sec += g.sec || 0; keys += g.keys || 0; err += g.err || 0;
      if (g.cpm > bestCpm) bestCpm = g.cpm;
    });

    var acc = (keys + err) > 0 ? Math.round(keys / (keys + err) * 100) : 0;

    // 단계별 최고 기록
    var byLevel = {};
    pr.forEach(function (p) {
      if (!p.level) return;
      var b = byLevel[p.level] || (byLevel[p.level] = { n: 0, cpm: 0, acc: 0, modes: {} });
      b.n++;
      if (p.cpm > b.cpm) b.cpm = p.cpm;
      if (p.acc > b.acc) b.acc = p.acc;
      b.modes[p.mode] = true;
    });

    var modes = {};
    pr.forEach(function (p) { modes[p.mode] = (modes[p.mode] || 0) + 1; });
    if (gm.length) modes.game = gm.length;

    return {
      date: dayKey, sec: sec, keys: keys, err: err, acc: acc,
      cpm: bestCpm, byLevel: byLevel, modes: modes,
      miss: d.miss || {}, practice: pr, games: gm
    };
  }

  /** 오늘 통과했는가 */
  function judgeDay(sum) {
    var g = goals();
    var checks = [];
    var minOk = sum.sec >= g.minutes * 60;
    checks.push({
      label: '연습 시간 ' + g.minutes + '분 이상',
      got: fmtMin(sum.sec), ok: minOk
    });
    var accOk = sum.acc >= g.acc;
    checks.push({
      label: '정확도 ' + g.acc + '% 이상',
      got: sum.keys || sum.err ? sum.acc + '%' : '측정 전', ok: accOk
    });

    // 오늘 연습한 단계 중 목표 타수를 넘긴 게 있는가
    var levelPass = [], levelFail = [];
    for (var lv in sum.byLevel) {
      var target = g.cpm[lv] || 100;
      if (sum.byLevel[lv].cpm >= target) levelPass.push(lv);
      else levelFail.push(lv);
    }
    var lvOk = levelPass.length > 0;
    checks.push({
      label: '단계 목표 타수 달성',
      got: levelPass.length ? levelPass.join('·') + '단계 통과' : '아직 없음',
      ok: lvOk
    });

    var done = (minOk ? 1 : 0) + (accOk ? 1 : 0) + (lvOk ? 1 : 0);
    var passed = done === 3;
    // 떨어뜨리는 판정이 아니라 오늘 어디까지 왔는지 보여 주는 말이다
    var grade = done === 3 ? '아주 잘했어요'
      : done === 2 ? '거의 다 왔어요'
        : done === 1 ? '잘하고 있어요'
          : '오늘도 시작';
    return {
      passed: passed, grade: grade, done: done, checks: checks,
      levelPass: levelPass, levelFail: levelFail
    };
  }

  /** 자주 틀린 자리 */
  function missTop(miss, n) {
    var arr = [];
    for (var k in miss) {
      var f = HG.fingerOf(k);
      arr.push({
        key: k, jamo: HG.KEYMAP[k] || k, count: miss[k],
        finger: HG.FINGER_NAME[f] || '', fi: f
      });
    }
    arr.sort(function (a, b) { return b.count - a.count; });
    return arr.slice(0, n || 5);
  }

  /* =========================================================
     누적 이력 — 오늘 기록 + 어제 PDF에서 불러온 것
     ========================================================= */
  function history() {
    var out = {}, k;
    // PDF 로 불러온 지난 기록
    var imp = APP.rec.imported || {};
    for (k in imp) out[k] = imp[k];
    // 이 컴퓨터에 남은 기록이 우선
    for (k in APP.rec.days) {
      var s = summarize(k);
      // 아무것도 안 한 날은 이력에 넣지 않는다
      if (s && (s.keys > 0 || s.sec > 0)) {
        out[k] = { sec: s.sec, keys: s.keys, err: s.err, acc: s.acc, cpm: s.cpm };
      }
    }
    var list = [];
    for (k in out) list.push({ date: k, d: out[k] });
    list.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return list;
  }

  /* =========================================================
     화면 그리기
     ========================================================= */
  var MODE_LABEL = {
    place: '자리 연습', word: '낱말 연습', short: '짧은 글',
    long: '긴 글', game: '타자 게임'
  };
  var ALL_MODES = ['place', 'word', 'short', 'long', 'game'];

  var aiComment = null, requested = false, requestNo = 0;

  function render() {
    const today = APP.todayKey();
    const sum = summarize(today), jd = judgeDay(sum), g = goals(), hist = history();
    const top = missTop(sum.miss, 5);
    const did = ALL_MODES.filter(m => sum.modes[m]);
    const notYet = ALL_MODES.filter(m => !sum.modes[m]);
    const active = did.length > 0;
    const { link, icon, metric } = UI;
    const joined = !!APP.rec.cloud;
    const cardTitle = active ? '이 기기의 오늘 기록' : '아직 기록이 없어요';
    const checks = jd.checks.map((c, i) => {
      const target = [g.minutes + '분', g.acc + '%', '한 단계 이상 도달'][i];
      const got = i === 2 && c.ok ? jd.levelPass.join('·') + '단계' : c.got;
      return `<div class="checkrow">${icon(c.ok ? 'circle' : 'clock', 20)}
        <span class="sr">${c.ok ? '도달' : '연습 중'}</span>
        <div>${['하루 연습', '정확도', '단계별 타수'][i]}<small>${esc(target)}</small></div>
        <b>${esc(got)}</b></div>`;
    }).join('');
    const activity = did.map(m => `<span>${MODE_LABEL[m]} <b>${sum.modes[m]}회</b></span>`).join('');
    const name = APP.rec.name || '';
    $('report-date').textContent = (name ? name + ' · ' : '') + fmtDate(today);
    let h = `<div id="report-notice" role="status">${STUDENT.notice()}</div>
      <div id="report-goal">${joined ? STUDENT.goalBlock(true) : ''}</div>
      <div class="report-grid"><div>
        <div class="row between"><h2>${cardTitle}</h2>${link('start', '연습 시작하기', 'enter')}</div>
        <dl class="metrics">${metric('연습 시간', fmtMin(sum.sec))}${metric('정확도', sum.keys ? sum.acc + '%' : '측정 전')}
          ${metric('최고 타수', sum.cpm + '타')}${metric('고쳐 친 횟수', sum.err + '번')}</dl>
        <div class="note">${icon('info', 19)}<div>
          <div id="report-sync" role="status">${active ? STUDENT.syncLine() : ''}</div>
          <span id="class-check"></span>
          ${joined ? '반에 도착한 기록으로 목표를 확인해요. 그라운드 지급 여부는 선생님이 확인해요.' : '정규 연습과 게임만 하루 합계에 더해요. 복습과 엽서는 따로 세지 않아요.'}
        </div></div>
        <div class="line-title"><h3>오늘 한 활동 · ${sum.keys.toLocaleString()}타</h3>${link('village', joined ? '마을 ' + VILLAGE.points() + 'P' : '마을 둘러보기')}</div>
        <div class="mode-summary">${activity || '첫 연습을 마치면 여기에 기록이 생겨요.'}</div>
        ${notYet.length && active ? '<p class="small untried">아직 안 한 연습 · ' + notYet.map(m => MODE_LABEL[m]).join(' · ') + '</p>' : ''}
        ${STUDENT.reviewLink()}
      </div>
      <div class="personal"><div class="row between"><h2>내 연습 기준</h2><strong>${jd.done} / 3</strong></div>
        <p class="small">내가 살펴보는 기준이에요. 학급 목표와 따로 확인해요.</p>${checks}
        <button class="link" id="level-detail">단계별 타수 기준 보기 ${icon('down', 18)}</button>
      </div></div>
      <div class="report-note">
        <button class="link" id="report-name">${icon('class')}${name ? '이름표 바꾸기' : '이름표 고르기'}</button>
        <span class="small">PDF에는 이름표와 날짜별 기록이 들어가요. 다른 사람과 공유할 때 주의해 주세요.</span>
      </div>`;

    if (active) {
      if (!aiComment) aiComment = ruleComment(sum, jd, top);
      h += `<section class="rep-box comment-box"><h3 id="comment-title">${requested ? 'AI 총평' : '오늘의 연습 안내'}</h3>
        <p id="ai-comment" role="status">${esc(aiComment)}</p>
        <div class="comment-option">
          <p class="small">AI 총평을 요청하면 앱 서버를 거쳐 Upstage에 오늘의 시간, 타수, 정확도, 단계별 요약, 연습 종류와 횟수, 자주 고친 글쇠와 개인 기준을 보내요. 이름표와 입력한 글은 보내지 않아요.</p>
          <button class="soft" id="request-comment" ${requested ? 'hidden' : ''}>AI 총평 받기</button>
        </div></section>`;
    }

    /* --- 단계별 --- */
    h += '<section class="rep-box" tabindex="-1" id="level-results"><h3>단계별 기록</h3><p class="small">자리, 낱말, 짧은 글에서 한 단계라도 목표 타수에 닿으면 통과해요.</p>';
    var lvRows = '';
    DATA.LEVELS.forEach(function (lv) {
      var b = sum.byLevel[lv.no];
      var target = g.cpm[lv.no];
      if (!b) {
        lvRows += '<tr class="off"><td>' + lv.no + '단계</td><td>' + lv.name + '</td>' +
          '<td colspan="3" class="c dim">오늘 안 함</td><td class="c">' + target + '타</td></tr>';
        return;
      }
      var ok = b.cpm >= target;
      lvRows += '<tr class="' + (ok ? 'pass' : '') + '">' +
        '<td>' + lv.no + '단계</td><td>' + lv.name + '</td>' +
        '<td class="c">' + b.n + '번</td>' +
        '<td class="c"><b>' + b.cpm + '타</b></td>' +
        '<td class="c">' + b.acc + '%</td>' +
        '<td class="c">' + target + '타' + (ok ? ' <span class="ok">통과</span>' : '') + '</td></tr>';
    });
    h += '<table class="rep-table"><thead><tr>' +
      '<th>단계</th><th>이름</th><th class="c">횟수</th><th class="c">최고 타수</th>' +
      '<th class="c">정확도</th><th class="c">목표</th></tr></thead>' +
      '<tbody>' + lvRows + '</tbody></table></section>';

    /* --- 자주 틀린 자리 --- */
    h += '<div class="rep-two">';
    h += '<section class="rep-box"><h3>오늘 자주 고친 자리</h3>';
    if (top.length) {
      h += '<div class="miss-list">';
      top.forEach(function (t) {
        h += '<div class="miss">' +
          '<span class="mj" style="--fc:' + (KB.FCOLOR[t.fi] || 'var(--dim)') + '">' + esc(t.jamo) + '</span>' +
          '<span class="mf">' + esc(t.finger) + '</span>' +
          '<span class="mc">' + t.count + '번</span>' +
          '</div>';
      });
      h += '</div><p class="hintnote">자리 연습에서 이 글쇠를 한 번 더 눌러 봐요.</p>';
    } else {
      h += '<p class="empty good">자주 틀린 자리가 없어요.</p>';
    }
    h += '</section>';

    /* --- 게임 --- */
    h += '<section class="rep-box"><h3>오늘 한 게임</h3>';
    if (sum.games.length) {
      h += '<table class="rep-table"><thead><tr><th>게임</th><th class="c">단계</th>' +
        '<th class="c">난이도</th><th class="c">점수</th><th class="c">타수</th></tr></thead><tbody>';
      sum.games.slice(-6).forEach(function (gm) {
        h += '<tr><td>' + esc(gm.name) + '</td><td class="c">' + gm.level + '</td>' +
          '<td class="c">' + esc(gm.diffName) + '</td>' +
          '<td class="c"><b>' + gm.score + '</b></td><td class="c">' + gm.cpm + '타</td></tr>';
      });
      h += '</tbody></table>';
    } else {
      h += '<p class="empty">오늘은 아직 게임 기록이 없어요.</p>';
    }
    h += '</section>';
    h += '</div>';

    /* --- 지난 날과 견주기 (캠프가 길어질 수 있어 최근 것만 그린다) --- */
    if (hist.length) {
      var first = hist[0], last = hist[hist.length - 1];
      var totalKeys = 0, totalSec = 0;
      hist.forEach(function (x) { totalKeys += x.d.keys || 0; totalSec += x.d.sec || 0; });
      var grew = last.d.cpm - first.d.cpm;

      h += '<section class="rep-box"><h3>지금까지 쌓인 기록</h3>';
      h += '<div class="rep-cards sm">' +
        card('연습한 날', hist.length + '일', first.date.slice(5).replace('-', '/') + ' 부터', true) +
        card('모두 친 글자', totalKeys.toLocaleString() + '타', '총 ' + fmtMin(totalSec), true) +
        card('첫날 타수', first.d.cpm + '타', fmtDate(first.date).slice(6), true) +
        card('늘어난 타수', (grew >= 0 ? '+' : '') + grew + '타', '첫날과 견주어', grew >= 0) +
        '</div>';

      var show = hist.slice(-21);
      var maxCpm = 1;
      show.forEach(function (x) { if (x.d.cpm > maxCpm) maxCpm = x.d.cpm; });
      h += '<div class="daily-bars" aria-label="최근 21일의 최고 타수">';
      show.forEach(function (x) {
        const pct = Math.max(1, Math.min(100, Math.round(x.d.cpm / maxCpm * 100)));
        const when = x.date.slice(5).replace('-', '/');
        h += `<div class="daily-bar${x.date === today ? ' is-today' : ''}"><b>${esc(x.d.cpm)}</b>
          <div><i style="height:${pct}%"></i></div><span>${esc(when)}</span></div>`;
      });
      h += '</div><p class="hintnote">최근 21일의 가장 빠른 타수예요. PDF로 불러온 날도 함께 보여요.</p>';
      h += '<details><summary>날짜별 기록 보기</summary><table class="rep-table"><thead><tr><th>날짜</th><th>시간</th><th>타건 수</th><th>정확도</th><th>최고 타수</th></tr></thead><tbody>';
      for (const { date, d } of hist.slice().reverse()) {
        h += `<tr><td>${esc(date)}</td><td>${fmtMin(d.sec)}</td><td>${esc(d.keys)}</td><td>${esc(d.acc)}%</td><td>${esc(d.cpm)}타</td></tr>`;
      }
      h += '</tbody></table></details></section>';
    }

    /* --- 내 마을 (반에 로그인한 학생만) --- */
    h += villageSection();

    $('report-body').innerHTML = h;
    $('report-body').querySelectorAll('table').forEach(table => {
      const holder = document.createElement('div');
      holder.className = 'table-scroll';
      holder.setAttribute('role', 'region');
      holder.setAttribute('aria-label', table.closest('section').querySelector('h3').textContent);
      holder.tabIndex = 0;
      table.before(holder);
      holder.appendChild(table);
    });
    $('level-detail').onclick = () => $('level-results').focus();
    $('report-name').onclick = () => APP.askName(false);
    const request = $('request-comment');
    if (request) request.onclick = () => fetchComment(sum, jd, top);
    STUDENT.updateState();
    return { sum: sum, judge: jd, top: top, hist: hist };
  }

  /* =========================================================
     내 마을 — 이번 시즌에 무엇을 얼마나 모았는지
     반에 로그인한 학생만 보인다 (마을이 반 기능이라서).
     ========================================================= */
  function villageSection() {
    var c = APP.rec.cloud;
    if (!c || !window.VILLAGE) return '';
    // VILLAGE.season() 을 거쳐야 한다. 시즌제 이전부터 하던 학생은
    // 여기서 누적 포인트를 시즌 시작값으로 물려받는다.
    var s = VILLAGE.season() || { sp: 0, vg: {}, label: '' };
    var sum = VILLAGE.summary(s.sp || 0);

    var h = '<section class="rep-box"><h3>내 마을 · ' + esc(s.label || '이번 시즌') + '</h3>';
    h += '<div class="rep-cards sm">' +
      card('시즌 포인트', (s.sp || 0) + 'P', '평생 ' + (c.points || 0) + 'P · Lv.' + (c.level || 1), true) +
      card('모은 것', sum.got + ' / ' + sum.total + '개', sum.chapter + '장 ' + sum.chapterName, true) +
      card('시즌 끝까지', VILLAGE.daysLeft() + '일', '지난 마을도 다시 볼 수 있어요', true) +
      card('다음 목표', sum.done ? '모두 완성' : sum.nextName,
        sum.done ? '🏆 대단해요!' : (sum.nextIn + 'P 남음'), true) +
      '</div>';

    /* 장별 진행 */
    h += '<div class="vg-rep-chs">';
    VILLAGE.CHAPTERS.forEach(function (ch) {
      var got = ch.items.filter(function (m) { return (s.sp || 0) >= m.p; }).length;
      var open = (s.sp || 0) >= ch.from;
      h += '<div class="vg-rep-ch' + (got === ch.items.length ? ' done' : open ? '' : ' lock') + '">' +
        '<span class="i">' + (open ? ch.icon : '🔒') + '</span>' +
        '<span class="n">' + ch.no + '장 ' + esc(ch.name) + '</span>' +
        '<span class="bar"><i style="width:' + Math.round(got / ch.items.length * 100) + '%"></i></span>' +
        '<span class="c">' + got + '/' + ch.items.length + '</span>' +
        (got === ch.items.length ? '<span class="m">🏅</span>' : '') +
        '</div>';
    });
    h += '</div>';

    /* 최근에 받은 것 — "이 아이콘이 왜 생겼지" 에 대한 답 */
    var got = [];
    VILLAGE.CHAPTERS.forEach(function (ch) {
      ch.items.forEach(function (m) {
        var r = s.vg && s.vg[m.key];
        if (r && r.at) got.push({ name: m.name, ch: ch.no, r: r });
      });
    });
    got.sort(function (a, b) { return b.r.at - a.r.at; });
    if (got.length) {
      h += '<table class="rep-table"><thead><tr><th>최근에 생긴 것</th><th class="c">장</th>' +
        '<th class="c">받은 날</th><th class="c">그때 레벨</th><th>무엇을 하다가</th></tr></thead><tbody>';
      got.slice(0, 6).forEach(function (x) {
        var d = new Date(x.r.at);
        h += '<tr><td><b>' + esc(x.name) + '</b></td>' +
          '<td class="c">' + x.ch + '장</td>' +
          '<td class="c">' + (d.getMonth() + 1) + '/' + d.getDate() + '</td>' +
          '<td class="c">Lv.' + (x.r.lv || 1) + '</td>' +
          '<td>' + esc(x.r.by || '—') + '</td></tr>';
      });
      h += '</tbody></table>';
    } else {
      h += '<p class="empty">새 그림이 생기면 받은 날을 보여 드려요.</p>';
    }

    /* 지난 시즌 */
    var pk = c.past ? Object.keys(c.past).sort().reverse() : [];
    if (pk.length) {
      h += '<p class="hintnote">지난 시즌 — ' + pk.map(function (k) {
        var o = c.past[k], ps = VILLAGE.summary(o.sp || 0);
        return esc(o.label || k) + ' ' + (o.sp || 0) + 'P (' + ps.got + '/' + ps.total + '개)';
      }).join('   ·   ') + '</p>';
    }
    h += '</section>';
    return h;
  }

  function card(k, v, sub, ok) {
    return '<div class="rcard2' + (ok ? '' : ' warn') + '">' +
      '<div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div>' +
      '<div class="s">' + esc(sub) + '</div></div>';
  }

  /* =========================================================
     평가 문장 — Solar 서버리스, 안 되면 규칙으로
     ========================================================= */
  function ruleComment(sum, jd, top) {
    if (sum.keys === 0) {
      return '기록에 남은 타수가 없어요. 자리 연습부터 해 볼까요?';
    }
    var s = [];
    s.push('오늘 ' + fmtMin(sum.sec) + ' 동안 ' + sum.keys.toLocaleString() + '타를 쳤어요.');
    if (!sum.err) s.push('한 번도 틀리지 않았어요.');
    else if (sum.acc >= 98) s.push('거의 틀리지 않고 정확하게 쳤어요.');
    else if (sum.acc >= 95) s.push('정확도가 높아요. 속도를 조금씩 올려 봐요.');
    else if (sum.acc >= 88) s.push('다음엔 한 줄을 틀리지 않고 쳐 봐요.');
    else s.push('글쇠를 하나씩 확인하면서 천천히 쳐 봐요.');

    if (top.length) {
      s.push(top[0].jamo + ' 자리를 ' + top[0].count + '번 틀렸어요. ' +
        top[0].finger + '로 천천히 눌러 봐요.');
    }
    if (jd.passed) s.push('내 연습 기준 세 가지를 모두 채웠어요.');
    else if (sum.sec < goals().minutes * 60) s.push('내 시간 기준까지 ' + fmtMin(goals().minutes * 60 - sum.sec) + ' 남았어요.');
    return s.join(' ');
  }

  function fetchComment(sum, jd, top) {
    const version = APP.version(), serial = ++requestNo, btn = $('request-comment');
    btn.disabled = true;
    btn.textContent = '총평을 받고 있어요…';

    // 학생 이름은 보내지 않는다
    var payload = {
      sec: sum.sec, keys: sum.keys, err: sum.err, acc: sum.acc, cpm: sum.cpm,
      levels: Object.keys(sum.byLevel).map(function (lv) {
        return { level: Number(lv), cpm: sum.byLevel[lv].cpm, acc: sum.byLevel[lv].acc };
      }),
      modes: sum.modes,
      missTop: top.map(function (t) { return { jamo: t.jamo, finger: t.finger, count: t.count }; }),
      grade: jd.grade,
      goals: goals()
    };

    const done = function (txt) {
      if (APP.version() !== version || requestNo !== serial || sum.date !== APP.todayKey() || !btn.isConnected) return;
      btn.disabled = false;
      if (!txt) {
        $('comment-title').textContent = '오늘의 연습 안내 · AI 총평을 받지 못했어요';
        btn.textContent = '다시 요청하기';
        return;
      }
      aiComment = txt;
      requested = true;
      $('comment-title').textContent = 'AI 총평';
      $('ai-comment').textContent = txt;
      btn.hidden = true;
    };

    if (sum.keys === 0 || location.protocol === 'file:') { done(null); return; }

    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 12000);

    fetch('/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('bad');
      return r.json();
    }).then(function (j) {
      done(typeof j?.comment === 'string' ? j.comment : null);
    }).catch(function () {
      clearTimeout(timer);
      done(null);
    });
  }

  return {
    render: render,
    summarize: summarize,
    judgeDay: judgeDay,
    missTop: missTop,
    history: history,
    goals: goals,
    DEFAULT_GOALS: DEFAULT_GOALS,
    MARK_A: MARK_A, MARK_B: MARK_B,
    fmtDate: fmtDate, fmtMin: fmtMin,
    resetComment: function () { aiComment = null; requested = false; requestNo++; },
    commentTitle: () => requested ? 'AI 총평' : '오늘의 연습 안내',
    getComment: function () { return aiComment; }
  };
})();
