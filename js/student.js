/* 학생 화면의 표시만 담당한다. 연습 기록은 APP.finish에서 한 번만 확정한다. */
var STUDENT = (function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { icon, esc, link, primary, button, soft, band, metric } = UI;
  const time = typingGoalMet.time;

  function syncText() {
    if (!APP.rec.cloud) return '';
    const state = CLOUD.state();
    return ({
      waiting: '반 기록을 확인하고 있어요', busy: '반에 보내고 있어요',
      saved: '반에 도착했어요', error: '반에 보내지 못했어요',
      owner: '다시 로그인해 주세요', conflict: '반에 있는 기록과 이 기기의 기록이 달라요',
      idle: '아직 보낼 기록이 없어요'
    })[state.sync] || '';
  }

  function notice() {
    const state = CLOUD.state();
    const info = [];
    if (!APP.saved()) info.push(['기기에 저장하지 못했어요. 저장 공간을 확인하거나 내 기록에서 PDF를 받아 두세요.', 'save-local', '다시 저장']);
    if (APP.rec.cloud) {
      if (state.sync === 'owner') info.push(['반에 기록을 보내려면 별명과 핀 번호로 다시 연결해 주세요.', 'rejoin', '다시 연결']);
      else if (state.sync === 'error') info.push(['반에 보내지 못했어요. 인터넷 연결을 확인해 주세요.', 'resend', '다시 보내기']);
      else if (state.sync === 'conflict') info.push(['다른 기기의 기록이 있어 반 기록을 그대로 두었어요. 선생님과 함께 확인해 주세요.', 'refresh', '기록 확인']);
      if (state.config === 'error') info.push(['우리 반 목표와 게임 시간을 확인하지 못했어요.', 'rules', '다시 확인']);
    }
    return info.map(([text, action, name]) => `<div class="alertline">
      <div>${icon('warn')}<span>${text}</span></div>${soft(action, name)}</div>`).join('');
  }

  function goalBlock(inReport = false) {
    const local = REPORT.summarize(APP.todayKey());
    const personal = REPORT.goals();
    const joined = !!APP.rec.cloud, state = CLOUD.state();
    const ready = state.config === 'ready';
    const goal = joined ? (ready && state.goal) : { min: personal.minutes, acc: personal.acc };
    // 반 판정은 서버에 도착한 날짜별 요약만 쓴다. 보내는 중인 수치에는 출처를 표시한다.
    const useClass = joined && !!state.day && state.sync !== 'busy';
    const day = useClass ? state.day : local;
    const info = typingGoalMet.details(day, goal);
    const tag = joined ? (useClass ? '우리 반 목표' : '우리 반 목표 · 이 기기 기준') : '오늘의 연습';
    const text = joined ? (ready ? typingGoalMet.describe(goal) : state.config === 'error' ? '목표 확인 필요' : '목표 확인 중') :
      (info.active ? '내 연습 기준' : '내 속도로 차근차근');
    const met = useClass && info.met && state.sync === 'saved';
    let remaining = '첫 연습을 시작해요';
    if (joined && ['busy', 'waiting', 'error', 'owner', 'conflict'].includes(state.sync)) {
      remaining = syncText();
    } else if (info.active) {
      if (!joined) remaining = '내 기준 ' + REPORT.judgeDay(day).done + ' / 3';
      else if (!goal) remaining = '오늘의 활동';
      else if (useClass) remaining = met ? '조건을 채웠어요' : info.reasons.join(' · ');
      else remaining = '반 기록 확인 전';
    }
    const value = info.active ? time(day.sec) : '연습 전';
    const limit = goal?.min ? ' / ' + goal.min + '분' : '';
    const tail = inReport ? '' : link('report', '기록 보기');
    return `<div class="goalblock">
      <div class="goal-summary"><span>${icon('mark')}${tag}</span>
        <strong>${esc(text)}</strong></div>
      <div class="progressbox"><div class="row between">
        <span>${esc(value + limit)}</span><b>${day.keys ? '정확도 ' + esc(day.acc) + '%' : ''}</b></div>
        ${goal?.min ? band(day.sec, goal.min * 60, met ? 'green' : 'blue') : ''}</div>
      <div class="goal-tail"><strong class="${met ? 'green' : remaining.length > 12 ? 'several' : ''}">${met ? icon('circle') : ''}${esc(remaining)}</strong>${tail}</div>
    </div>`;
  }

  function syncLine() {
    return `<span>${APP.saved() ? '이 기기에 저장했어요' : '기기 저장 실패'}</span>${APP.rec.cloud ? ' · ' + syncText() : ''}`;
  }

  function updateState() {
    const page = document.body.dataset.screen;
    if (page === 'home' || page === 'report') {
      const id = page === 'home' ? 'home' : 'report';
      const goal = $(id + '-goal'), alert = $(id + '-notice');
      if (goal) goal.innerHTML = page === 'report' && !APP.rec.cloud ? '' : goalBlock(page === 'report');
      if (alert) alert.innerHTML = notice();
      if (page === 'home') peek();
    }
    if (page === 'result' || page === 'report') {
      const sync = $(page + '-sync');
      if (sync) sync.innerHTML = page === 'report' && !typingGoalMet.details(REPORT.summarize(APP.todayKey()), null).active ? '' : syncLine();
      if (page === 'report' && $('class-check')) {
        const state = CLOUD.state();
        $('class-check').textContent = state.checked && APP.rec.cloud ?
          '반 기록 확인 ' + new Date(state.checked).toLocaleTimeString('ko-KR') + ' · ' : '';
      }
      if (page === 'result' && $('result-notice')) $('result-notice').innerHTML = notice();
    }
  }

  function peek() {
    const joined = !!APP.rec.cloud;
    const p = VILLAGE.points(), next = VILLAGE.nextOne(p);
    const art = VILLAGE_ART[joined && next ? next.key : 'house1'];
    const subtitle = joined ? (next ? next.name + '까지 ' + (next.p - p) + 'P' : '이번 시즌의 마을 완성') : '엽서 한 줄과 학생 작품 9개';
    $('home-village').innerHTML = `<span class="sketch" aria-hidden="true">${art}</span>
      <span class="peektext"><b>${joined ? '내 마을' : '마을 둘러보기'}</b><small>${subtitle}</small></span>${icon('right')}`;
  }

  function reviewLink() {
    const r = APP.lastResult();
    if (!r?.review || r.reviewed) return '';
    return `<div class="review-link">${icon('loop')}<span>방금 고친 <b>${HG.KEYMAP[r.review.key]}</b> 자리</span>
      ${link('review', '한 줄 복습하기')}</div>`;
  }

  function keys(level) {
    return level.no === 1 ? 'ㅁㄴㅇㄹ ㅓㅏㅣ' : level.hint.replace(/^\+ /, '');
  }

  function home() {
    const choice = APP.choice();
    const { mode, level } = choice;
    const long = mode === 'long', text = long && APP.book();
    const title = long ? (text?.title || '글 고르기') : DATA.getLevel(level).name;
    const lv = DATA.getLevel(level);
    $('home-mode').innerHTML = `<span>${long ? '글 한 편' : level + '단계'}</span><i></i>${APP.MODE_NAME[mode]}`;
    $('home-title').textContent = title;
    $('home-title').classList.toggle('long-title', title.length > 7);
    $('home-hint').textContent = long ? (text ? '첫 두 줄을 소리 내어 읽고 시작해요.' : '연습할 글을 새로 골라요.') : lv.desc;
    $('practice-start').innerHTML = (long && !text ? '글 고르기' : APP.MODE_NAME[mode] + '하기') + icon('enter');
    $('change-level').innerHTML = (long ? '글 바꾸기' : '단계 바꾸기') + icon('down', 18);
    $('change-level').hidden = long && !text;
    const lit = level === 7 ? ['h', 'k', 'n', 'l', 'f', 'r', 'q'] : lv.newKeys;
    $('home-keys').innerHTML = long ?
      `<div class="paper-text"><span>${esc(text?.author || '긴 글 연습')}</span>${(text && text.title !== '직접 넣은 글' ?
        text.body.split('\n').filter(Boolean).slice(0, 2) : [text ? '이 기기에 보관한 글이에요.' : '시와 이야기, 속담을 만나 보세요.'])
        .map(t => '<p>' + esc(t) + '</p>').join('')}</div>` :
      UI.keyboard(level, lit, true) + `<div class="legend"><span></span><strong>${level === 7 ? '조합 예시' : '오늘 익힐 자리'}</strong><b>${keys(lv)}</b></div>`;
    document.querySelectorAll('.mode-list button').forEach(b => {
      const selected = b.dataset.do === 'mode:' + mode;
      b.classList.toggle('is-choice', selected);
      b.setAttribute('aria-pressed', selected);
    });
    $('student-name').textContent = APP.rec.name ? APP.rec.name + ' · 이름표 바꾸기' : '이름표 고르기';
    $('home-review').innerHTML = reviewLink();
    updateState();
  }

  function levels(forPost = false) {
    const current = APP.choice();
    const mode = forPost ? 'place' : current.mode;
    const rows = DATA.LEVELS.map(l => {
      const active = current.level === l.no;
      const best = APP.bestOf(mode + '_' + l.no);
      const status = best && !forPost ? `<small>최고 ${esc(best.cpm)}타</small>` : '';
      return button((forPost ? 'postlevel:' : 'level:') + l.no,
        `<span class="lvno">${l.no}</span><b>${l.name}</b>${status}
          <span class="lvkeys">${keys(l)}</span>${icon(active ? 'circle' : 'right', 20)}`,
        active ? 'is-choice' : '', (active ? 'autofocus ' : '') + `aria-pressed="${active}"`);
    });
    UI.popup('단계 고르기', `<p class="small">${forPost ? '엽서와 연습에 같은 단계를 써요.' : APP.MODE_NAME[mode] + '에 쓸 자리를 골라요. 어느 단계에서나 시작할 수 있어요.'}</p>
      <div class="lvlist">${rows.join('')}</div>`, 'widepop');
  }

  function result(r) {
    const { review, level, mode, counted } = r;
    const heading = !counted ? '이번에는 기록을 남기지 않았어요' :
      r.reviewed ? '한 줄 복습을 마쳤어요' :
      review ? `이번에 ${HG.KEYMAP[review.key]} 자리에서 ${review.count}번 고쳐 쳤어요` :
      r.err ? '끝까지 고쳐서 완성했어요' : '모든 줄을 정확하게 쳤어요';
    const modeText = mode === 'long' ? '긴 글 · ' + r.title : level + '단계 · ' + APP.MODE_NAME[mode];
    const next = mode === 'place' ? '낱말 연습하기' : mode === 'word' ? '짧은 글 연습하기' :
      mode === 'long' ? '다른 글 고르기' : level < 7 ? (level + 1) + '단계 살펴보기' : '새 문장 연습하기';
    let tip;
    if (!counted) {
      tip = `<b>${esc(r.excluded)}</b><div class="actions">${primary('again', '다시 연습하기', 'restart')}</div>`;
    } else if (review && !r.reviewed) {
      tip = `<div class="key-tip"><kbd>${HG.KEYMAP[review.key]}</kbd>
        <div><span>${esc(UI.finger(review.key))}</span><p>${review.words.join(' ')}</p></div></div>
        <div class="actions">${primary('review', HG.KEYMAP[review.key] + ' 한 줄 복습하기', 'loop')}${link('continue', next)}</div>
        <p class="small">복습은 한 줄이에요. 오늘 기록과 포인트는 그대로예요.</p>`;
    } else {
      tip = `<b>${r.reviewed ? review.words.join(' · ') : '다음 연습도 내 속도로 해 봐요.'}</b>
        <div class="actions">${primary('continue', next)}</div>`;
    }
    const prize = r.prize;
    const prizeText = prize ? prize.name + ' 획득' : '내 마을';
    const credit = r.earned ? '연습 +' + r.earned + 'P' : '오늘의 일반 적립을 마쳤어요';
    const town = APP.rec.cloud && counted ? button('village', `<span class="tiny-art" aria-hidden="true">${VILLAGE_ART[prize?.key || 'house1']}</span>
      <span>${prizeText}<small>${credit}${r.bonus ? ' · 여정 +' + r.bonus + 'P' : ''}</small></span>${icon('right')}`, 'view-prize') : '';
    const best = r.best ? r.best.cpm + '타' : '—';
    $('result-body').innerHTML = `<div class="eyebrow">${esc(modeText)} · ${r.lines}줄</div>
      <h1 id="res-title">${heading}</h1><div class="result-tip">${tip}</div>
      <dl class="metrics">${metric('분당 타수', counted ? r.cpm + '타' : '—')}${metric('정확도', r.acc + '%')}
        ${metric('고쳐 친 횟수', r.err + '번')}${metric('연습 시간', time(r.sec))}${metric(r.isNew ? '새 최고 기록' : '내 최고 기록', best)}</dl>
      <div class="result-info"><div>
        ${counted ? '<div class="small" id="result-sync" role="status">' + syncLine() + '</div>' : ''}
        <div class="actions">${counted ? link('again', '같은 연습 다시', 'restart') : ''}
          ${level > 0 && level < 7 ? link('next', (level + 1) + '단계로') : ''}
          ${link('report', '내 기록', 'report')}${link('home', '연습 홈', 'back')}</div></div>${town}</div>
      <div id="result-notice">${notice()}</div>`;
  }

  return { home, updateState, notice, syncLine, goalBlock, reviewLink, levels, keys, result };
})();
