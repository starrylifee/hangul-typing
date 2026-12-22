/* 학생 명단과 분리하는 수업 화면. 숫자로 제한한 목표와 인원 합계만 받는다. */
function createClassBoard(staff, onReturn) {
  'use strict';
  const surface = document.createElement('main');
  const { icon, esc } = UI;
  const staffTitle = document.title;
  const find = id => surface.querySelector('#' + id);
  let view = 'private', level = 1, line = 0, hidden = false, summary = null;
  let previousScroll = 0;
  surface.id = 'class-board';
  surface.tabIndex = -1;

  function mount() {
    if (view !== 'private') return;
    previousScroll = window.scrollY;
    document.title = '수업용 전자칠판 · 한글 타자 연습';
    // 로그인 정보, 상세 창, 토스트까지 포함한 교사 DOM 전체를 떼어 낸다.
    staff.replaceWith(surface);
    history.replaceState(null, '', '#board');
    document.body.dataset.board = 'active';
    window.scrollTo(0, 0);
  }

  function refresh() {
    if (view !== 'board') return;
    const g = summary?.goal;
    const counts = !hidden && summary?.ready ?
      `<div><small>기록 도착</small><b>${summary.arrived}명</b></div>
       <div><small>목표 달성</small><b>${g ? summary.met + '명' : '—'}</b></div>` : '';
    find('board-foot').innerHTML = `<div><small>${esc(summary?.date || '오늘')} · 우리 반 목표</small>
      <strong>${esc(typingGoalMet.describe(g))}</strong></div>${counts}`;
  }

  function prompt() {
    const lv = DATA.getLevel(level);
    const keys = level === 1 ? 'ㅁㄴㅇㄹ ㅓㅏㅣ' : lv.hint.replace(/^\+ /, '');
    find('board-step').textContent = '다 같이 치기 · ' + level + '단계 낱말';
    find('board-line').textContent = LEARNING.BOARD_LINES[level][line];
    find('board-keys').textContent = keys;
    find('board-hint').textContent = lv.desc;
  }

  function render() {
    mount();
    view = 'board';
    const options = DATA.LEVELS.map(l => `<option value="${l.no}">${l.no}단계</option>`).join('');
    surface.className = 'board';
    surface.innerHTML = `<div class="board-head">
      <div>${icon('teacher', 34)} 수업용 전자칠판</div>
      <div class="board-controls">
        <select id="board-level" aria-label="시범 낱말의 단계">${options}</select>
        <button id="board-hide" class="outline-light">${hidden ? '인원 보기' : '인원 숨기기'}</button>
        <button id="board-cover" class="outline-light">화면 가리기 ${icon('close', 23)}</button>
      </div></div>
      <div class="board-body">
        <div class="eyebrow" id="board-step"></div>
        <h1 id="board-line" aria-live="polite"></h1>
        <div class="board-prompt"><span id="board-keys"></span><b id="board-hint"></b></div>
        <button id="board-next" class="primary">다음 줄 ${icon('arrow')}</button>
      </div>
      <div class="board-foot" id="board-foot"></div>`;
    find('board-level').value = level;
    find('board-level').onchange = function () { level = Number(this.value); line = 0; prompt(); };
    find('board-next').onclick = () => { line = (line + 1) % LEARNING.BOARD_LINES[level].length; prompt(); };
    find('board-cover').onclick = cover;
    find('board-hide').onclick = function () {
      hidden = !hidden;
      this.textContent = hidden ? '인원 보기' : '인원 숨기기';
      refresh();
    };
    prompt();
    refresh();
    find('board-next').focus({ preventScroll: true });
  }

  function show() {
    render();
    if (surface.requestFullscreen && !document.fullscreenElement) {
      surface.requestFullscreen().catch(() => { /* 전체 화면을 지원하지 않아도 칠판을 쓸 수 있다. */ });
    }
  }

  function cover() {
    mount();
    view = 'cover';
    surface.className = 'veil';
    surface.innerHTML = `<div class="cover">${icon('teacher', 64)}
      <h1>화면을 가렸어요</h1>
      <p>화면 공유를 멈춘 다음 교사 화면을 열어 주세요.</p>
      <div class="actions"><button id="board-resume" class="outline-light">칠판으로 돌아가기</button>
      <button id="board-return" class="soft">교사 화면 열기 ${icon('right')}</button></div></div>`;
    find('board-resume').hidden = !summary;
    find('board-resume').onclick = show;
    find('board-return').onclick = () => {
      view = 'private';
      if (document.fullscreenElement === surface) document.exitFullscreen().catch(() => {});
      surface.replaceWith(staff);
      surface.replaceChildren();
      document.title = staffTitle;
      history.replaceState(null, '', location.pathname + location.search);
      delete document.body.dataset.board;
      window.scrollTo(0, previousScroll);
      onReturn();
    };
    // Escape나 엔터를 연속으로 눌러도 개인 화면을 열지 않는다.
    surface.focus({ preventScroll: true });
  }

  function update(data) {
    if (!data) {
      summary = null;
      if (view !== 'private') cover();
      return;
    }
    const g = data.goal;
    summary = {
      goal: g && { min: Number(g.min) || 0, acc: Number(g.acc) || 0, cpm: Number(g.cpm) || 0 },
      date: data.date, arrived: Number(data.arrived), met: Number(data.met), ready: data.ready
    };
    if (view === 'cover') find('board-resume').hidden = false;
    refresh();
  }

  document.addEventListener('keydown', e => {
    if (view === 'board' && e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      cover();
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (view === 'board' && !document.fullscreenElement) cover();
  });
  if (location.hash === '#board') cover();
  return { show, update, active: () => view !== 'private' };
}
