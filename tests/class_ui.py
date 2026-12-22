"""Run with python -X utf8 tests/class_ui.py. All users and network results are synthetic."""
import json
from playwright.sync_api import sync_playwright, expect
from renewal_ui import Local


def board_private(p):
    assert not p.locator('#staff-private, #stu-rows, #class-select, #td-title, #gr-key, #toast').count()
    text = p.locator('body').evaluate('s => s.innerHTML')
    for part in ['654321', '345678', 'teacher@example.test', '연습 1반', '목표 문구', '지급', '조약돌', '종달새', '새학생']:
        assert part not in text, part


def teacher(browser):
    t = Local(browser)
    t.load('teacher.html', fixture=True)
    p = t.page
    rows = p.locator('#stu-rows tr')
    expect(rows).to_have_count(8)
    expect(p.locator('#stu-count')).to_contain_text('기록 도착 6명')
    assert p.locator('#student-filters b').all_inner_texts() == ['8', '3', '2', '3']
    expect(rows.nth(1)).to_contain_text('9분 59초')
    expect(rows.nth(1)).to_contain_text('1초 더')
    expect(rows.nth(2)).to_contain_text('목표 달성')
    expect(rows.nth(4)).to_contain_text('1분 59초 더 · 정확도 81% → 90%')
    t.shot('teacher', True)
    for kind, count in [('help', 3), ('empty', 2), ('done', 3), ('all', 8)]:
        p.locator('[data-filter="' + kind + '"]').click()
        expect(rows).to_have_count(count)
    # Current-season zero must not display lifetime points. Old and new payment markers agree.
    p.evaluate("""() => {
      fixture.data[fixture.mine].season = { key: VILLAGE.seasonOf().key, sp: 0 };
      fixture.emit();
    }""")
    for index, expected in [(0, '시즌 포인트'), (2, '지급 완료'), (5, '지급 완료'), (7, '거래 내역 확인 필요')]:
        name = rows.nth(index).locator('button.row-name')
        name.click()
        expect(p.locator('#td-body')).to_contain_text(expected)
        if not index:
            expect(p.locator('.td-card .v').first).to_have_text('0P')
            t.shot('detail')
        p.keyboard.press('Escape')
        expect(name).to_be_focused()
    yesterday = p.evaluate('fixture.yesterday')
    p.locator('#stu-date').fill(yesterday)
    expect(p.locator('#history-note')).to_be_visible()
    expect(p.locator('#teacher-title')).to_contain_text(yesterday)
    assert p.locator('#student-filters b').all_inner_texts() == ['8', '0', '0', '8']
    p.locator('#btn-today').click()
    # All updates on the board are aggregate only, including when the staff page is detached.
    p.locator('#open-board').click()
    expect(p.locator('#board-foot')).to_contain_text('6명')
    board_private(p)
    t.shot('board')
    for level in range(1, 8):
        p.locator('#board-level').select_option(str(level))
        lines = p.evaluate('i => LEARNING.BOARD_LINES[i]', level)
        for line in lines:
            expect(p.locator('#board-line')).to_have_text(line)
            p.locator('#board-next').click()
        expect(p.locator('#board-line')).to_have_text(lines[0])
    t.shot('board7')
    p.evaluate("""() => {
      fixture.data[fixture.roster + '새학생'] = { no: 19, days: { [fixture.date]: fixture.day(600, 95, 144) } };
      fixture.emit();
    }""")
    expect(p.locator('#board-foot')).to_contain_text('7명')
    expect(p.locator('#board-foot')).to_contain_text('4명')
    board_private(p)
    p.locator('#board-hide').click()
    expect(p.locator('#board-foot')).not_to_contain_text('명')
    p.keyboard.press('Escape')
    expect(p.locator('#board-return')).to_be_visible()
    p.keyboard.press('Escape')
    p.keyboard.press('Enter')
    board_private(p)
    t.shot('cover')
    p.locator('#board-resume').click()
    expect(p.locator('#board-foot')).not_to_contain_text('명')
    if p.evaluate('!!document.fullscreenElement'):
        p.evaluate('document.exitFullscreen()')
    else:
        p.locator('#board-cover').click()
    expect(p.locator('#board-return')).to_be_visible()
    board_private(p)
    p.locator('#board-return').click()
    expect(rows).to_have_count(9)
    expect(rows.last).to_contain_text('새학생')
    assert not t.requests, t.requests

    # An interrupted watch cannot be interpreted as an empty class.
    p.evaluate("fixture.down.add(fixture.room + '/students'); fixture.emit()")
    expect(p.locator('#stu-empty')).to_contain_text('확인하지 못했어요')
    expect(p.locator('#btn-send-grownd')).to_be_disabled()
    p.evaluate("fixture.down.clear(); fixture.cache.add(fixture.room + '/students')")
    p.locator('#btn-refresh').click()
    expect(p.locator('#stu-count')).to_contain_text('연결 확인 중')
    p.evaluate('fixture.cache.clear(); fixture.emit()')
    expect(p.locator('#stu-count')).to_contain_text('기록 도착 7명')
    with p.expect_download() as download:
        p.locator('#btn-backup').click()
    info = json.loads(download.value.path().read_text(encoding='utf8'))
    assert len(info['students']) == 9 and 'pinHash' not in str(info) and 'apiKey' not in str(info)
    # Cancelled administrative commands cannot mutate data. Approved commands affect only this fixture.
    t.accept = False
    rows.last.locator('button.iconbtn').click()
    p.locator('#td-pin').click()
    p.locator('#td-remove').click()
    assert not p.evaluate('fixture.writes.length')
    t.accept = True
    p.locator('#td-pin').click()
    expect(p.locator('#stu-modal')).not_to_be_visible()
    assert p.evaluate("fixture.data[fixture.roster+'새학생/auth/pin'].ownerUid === null")
    rows.last.locator('button.iconbtn').click()
    p.locator('#td-remove').click()
    expect(rows).to_have_count(8)
    assert p.evaluate("!fixture.data[fixture.roster+'새학생/auth/pin']")
    p.locator('#open-board').click()
    p.reload()
    expect(p.locator('#board-resume')).to_be_visible()
    board_private(p)
    p.locator('#board-resume').click()
    p.evaluate('fixture.auth.signOut()')
    expect(p.locator('#board-return')).to_be_visible()
    expect(p.locator('#board-resume')).to_be_hidden()
    board_private(p)
    p.locator('#board-return').click()
    expect(p.locator('#btn-google')).to_be_visible()
    assert not p.evaluate("fixture.watchers.size")
    assert not p.locator('#stu-rows tr').count()
    t.shot('login')
    t.close()
    print('PASS teacher filters, selected date, exact goals, board isolation and 21 lines, watch failure, backup and class controls')


def receipts(browser):
    t = Local(browser)
    t.load('teacher.html', fixture=True)
    p = t.page
    expect(p.locator('#stu-rows tr')).to_have_count(8)
    p.locator('[data-tab=grownd]').click()
    send = p.locator('#btn-send-grownd')
    expect(send).to_be_enabled()
    send.click()
    expect(p.locator('#gr-result')).to_contain_text('1명은 제외')
    assert not t.requests and not t.dialogs
    p.evaluate("""() => {
      const f = fixture;
      f.data[f.mine].days[f.date] = f.day(610, 90, 75);
      f.data[f.roster+'목화'].days[f.date] = f.day(650, 99, 120);
      f.data[f.room+'/growndRewards/'+f.date+'_7'] =
        {date:f.date, no:7, status:'sending', points:12, attempt:3};
      f.emit();
    }""")
    expect(p.locator('#gr-issues')).to_contain_text('처리 중')
    t.accept = False
    send.click()
    assert '학생 1명' in t.dialogs[-1] and '2명은 제외' in t.dialogs[-1] and not t.requests
    t.accept = True
    send.click()
    expect(p.locator('#gr-result')).to_contain_text('2명은 제외')
    assert len(t.requests) == 1
    assert t.requests[0][1] == dict(action='manual', code='654321', nick='구름', date=p.evaluate('fixture.date'))
    t.close()
    print('PASS manual payment excludes old and current paid markers, unknown and in-progress receipts')


def settings(browser):
    t = Local(browser)
    t.load('teacher.html', fixture=True)
    p = t.page
    expect(p.locator('#stu-rows tr')).to_have_count(8)
    p.locator('[data-tab=game]').click()
    p.locator('[data-day="3"]').click()
    p.locator('#game-from').fill('10:00')
    p.locator('#btn-save-game').click()
    expect(p.locator('#toast')).to_contain_text('둘 다')
    p.locator('#game-to').fill('09:00')
    p.locator('#btn-save-game').click()
    expect(p.locator('#toast')).to_contain_text('빨라야')
    assert not p.evaluate('fixture.writes.length')
    p.locator('#game-to').fill('10:35')
    p.locator('#btn-save-game').click()
    expect(p.locator('#game-now')).to_have_text('시간 지정')
    assert p.evaluate('fixture.data[fixture.room].game') == {'on': True, 'from': '10:00', 'to': '10:35', 'days': [3]}
    p.locator('[data-tab=goal]').click()
    p.locator('#goal-min').fill('9999')
    p.locator('#btn-save-goal').click()
    assert len(p.evaluate('fixture.writes')) == 1
    p.locator('#goal-min').fill('10')
    p.locator('#goal-cpm').fill('200')
    p.locator('#btn-save-goal').click()
    expect(p.locator('#goal-now')).to_contain_text('200타')
    expect(p.locator('#stu-rows tr').nth(1)).to_contain_text('1초 더 · 최고 144타 → 200타')
    assert len(t.requests) == 1 and t.requests[0][1]['action'] == 'catchup'
    p.locator('[data-tab=grownd]').click()
    expect(p.locator('#gr-issues')).to_contain_text('지급 내역 확인 필요')
    t.accept = False
    p.locator('#gr-issues button').first.click()
    assert len(t.requests) == 1
    # A slow response for the first class must not populate the second class.
    p.locator('[data-tab=students]').click()
    p.evaluate("fixture.delays[fixture.room+'/students'] = 400")
    p.locator('#btn-refresh').click()
    p.locator('#class-select').select_option('345678')
    expect(p.locator('#stu-rows tr')).to_have_count(1)
    expect(p.locator('#stu-rows')).to_contain_text('다른학생')
    expect(p.locator('#goal-now')).to_have_text('없음')
    expect(p.locator('#game-now')).to_have_text('닫힘')
    expect(p.locator('[data-filter=done]')).to_be_disabled()
    assert p.evaluate('fixture.watchers.size') == 2
    p.wait_for_timeout(420)
    expect(p.locator('#stu-rows tr')).to_have_count(1)
    expect(p.locator('#gr-issues')).to_be_empty()
    expect(p.locator('#gr-key')).to_have_value('')
    p.locator('#btn-logout').click()
    p.evaluate("fixture.auth.switch('test-student')")
    expect(p.locator('#btn-google')).to_be_visible()
    p.locator('#btn-google').click()
    expect(p.locator('#btn-new-class')).to_be_visible()
    p.locator('#btn-new-class').click()
    p.locator('#newclass-name').fill('새로운 반')
    p.locator('#newclass-ok').click()
    expect(p.locator('#backup-modal')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.locator('#class-select option:checked')).to_contain_text('새로운 반')
    expect(p.locator('#stu-empty')).to_contain_text('아직 연결한 학생이 없어요')
    t.close()
    print('PASS teacher goal and game settings, stale class callbacks, anonymous access and class creation')


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        teacher(b)
        settings(b)
        receipts(b)
        b.close()
