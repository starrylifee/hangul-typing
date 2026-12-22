"""Browser regression suite. No API, Firebase, authentication or student traffic leaves the fixture."""
import json
from playwright.sync_api import sync_playwright, expect
from renewal_ui import Local, clock_for_typing, type_lines


def join(p, code='654321', nick='구름', number='1', wait=True):
    p.locator('#btn-login').click()
    for k, v in [('code', code), ('nick', nick), ('pin', '1111'), ('no', number)]:
        p.locator('#cloud-' + k).fill(v)
    p.locator('#cloud-ok').click()
    if wait:
        expect(p.locator('#cloud-modal')).to_be_hidden()
        p.wait_for_function('CLOUD.state().config === "ready" && CLOUD.state().sync !== "waiting"')


def disconnect(p):
    p.locator('#btn-login').click()
    p.locator('[data-do="disconnect"]').click()
    assert not p.evaluate('!!APP.rec.cloud')


def word(p):
    p.evaluate("""() => {
      const original = DATA.pickWords;
      DATA.pickWords = (...args) => ['기린', ...original(...args).slice(1)];
      APP.startPractice('word', 2);
    }""")


def saved(p):
    p.wait_for_function('CLOUD.state().sync === "saved"')


def school(browser):
    t = Local(browser)
    p = t.page
    t.load(fixture=True)
    join(p)
    assert p.evaluate("CLOUD.state().sync") == 'idle'
    assert p.evaluate("CLOUD.state().goal") == {'acc': 90, 'min': 10, 'cpm': 0}
    p.evaluate("""() => {
      APP.rec.cloud.pt = { date: APP.todayKey(), first:false, earned:10 };
      fixture.writes.length = 0;
      APP.save();
    }""")
    clock_for_typing(p)
    word(p)
    type_lines(p, seconds=25, errors=True)
    saved(p)
    expect(p.locator('#result-sync')).to_contain_text('반에 도착했어요')
    expect(p.locator('.view-prize')).to_contain_text('분수대 획득')
    expect(p.locator('.view-prize')).to_contain_text('연습 +15P')
    assert p.evaluate('[APP.rec.cloud.points, VILLAGE.points(),APP.rec.cloud.pt.earned]') == [505, 505, 25]
    assert p.evaluate("fixture.writes.length") == 2
    assert p.evaluate("fixture.writes.at(-1).path === fixture.mine + '/rewardQueue/' + fixture.date")
    assert len(t.requests) == 1 and t.requests[0][0] == '/api/grownd' and t.requests[0][1]['action'] == 'automatic'
    summary = p.evaluate('fixture.data[fixture.mine].days[fixture.date]')
    assert summary['sec'] == 150 and summary['miss'][0]['jamo'] == 'ㄱ'
    assert set(summary) == {'modes', 'byLevel', 'miss', 'sec', 'keys', 'err', 'acc', 'cpm'}
    assert '기린' not in json.dumps(summary, ensure_ascii=False)
    t.shot('prize')
    p.evaluate('CLOUD.sync()')
    assert p.evaluate('fixture.writes.length') == 2 and len(t.requests) == 1
    # A changed home choice cannot change which exercise the result's retry starts.
    t.do('home')
    t.do('mode:place')
    p.locator('#change-level').click()
    p.locator('[data-do="level:6"]').click()
    p.locator('#btn-open-report').click()
    expect(p.locator('#report-goal')).to_contain_text('7분 30초 더')
    t.shot('report-joined', True)
    before = p.evaluate('JSON.stringify(APP.rec)')
    t.do('review')
    expect(p.locator('#line-text')).to_have_text('기린 가방 감자')
    p.locator('#typein').fill('기린 가방 감자')
    t.state('result')
    assert p.evaluate('JSON.stringify(APP.rec)') == before
    t.do('again')
    expect(p.locator('#play-mode')).to_contain_text('낱말 연습')
    p.keyboard.press('Escape')
    p.locator('#btn-village').click()
    t.shot('village-joined')
    expect(p.locator('#vg-score')).to_have_text('505 / 800P')
    p.locator('#vg-preview').click()
    p.locator('#vg-tabs button').nth(4).click()
    p.locator('#btn-vg-post').click()
    p.locator('#typein').fill(p.locator('#line-text').text_content())
    t.state('post')
    p.locator('#post-again').click()
    p.locator('#typein').fill(p.locator('#line-text').text_content())
    p.locator('#post-back').click()
    t.state('village')
    assert p.evaluate("fixture.writes.length") == 2 and len(t.requests) == 1
    assert json.loads(p.evaluate('JSON.stringify(APP.rec)')) == json.loads(before)
    for kind in ['rank', 'journey', 'help']:
        p.locator('#btn-vg-' + kind).click()
        if kind == 'rank':
            expect(p.locator('#vg-rank-body')).to_contain_text('8명이')
        t.shot(kind)
        p.keyboard.press('Escape')
        expect(p.locator('#btn-vg-' + kind)).to_be_focused()
    # Complete a speed task. Daily activity points cap separately from season bonuses.
    p.evaluate("""() => {
      APP.rec.cloud.pt.earned = 98;
      const sample = {mode:'word', title:'낱말 연습', level:2, keys:90, acc:100, err:0, cpm:160, sec:34, at:Date.now()};
      APP.logPractice(sample);
    }""")
    saved(p)
    assert p.evaluate('[APP.rec.cloud.pt.earned, APP.rec.cloud.points, VILLAGE.points()]') == [100, 537, 537]
    assert p.evaluate("APP.rec.cloud.season.q.done.includes('cpm150')")
    p.evaluate("APP.logGame({ name:'연습 경기', win: false, sec: 10, keys: 30, err:0, cpm:100, at:Date.now() })")
    saved(p)
    assert p.evaluate('APP.rec.cloud.points') == 537
    assert p.evaluate('fixture.data[fixture.mine].days[fixture.date].modes.game') == 1
    assert len(t.requests) == 3
    t.close()
    print('PASS student joins, atomic record and queue, retry, class goal, 490→505P, one-line review and postcard, cap and bonus')


def storage_and_conflicts(browser):
    # Distinguish local data, the teacher's confirmed snapshot, and a failed write.
    t = Local(browser)
    p = t.page
    t.load(fixture=True)
    join(p)
    p.evaluate("fixture.down.add(fixture.mine)")
    clock_for_typing(p)
    word(p)
    type_lines(p, seconds=25)
    expect(p.locator('#result-sync')).to_contain_text('반에 보내지 못했어요')
    p.evaluate('fixture.down.clear()')
    t.do('resend')
    saved(p)
    assert len(t.requests) == 1
    expected = p.evaluate('[APP.rec.cloud.points, APP.rec.days[APP.todayKey()].practice.length]')
    assert expected == [515, 1]
    p.evaluate('fixture.forbid.add(fixture.mine)')
    t.do('again')
    type_lines(p, seconds=25)
    expect(p.locator('#result-notice')).to_contain_text('핀 번호로 다시 연결')
    assert len(t.requests) == 1
    p.evaluate('fixture.forbid.clear()')
    t.do('rejoin')
    p.locator('#cloud-pin').fill('1111')
    p.locator('#cloud-ok').click()
    expect(p.locator('#cloud-modal')).to_be_hidden()
    saved(p)
    assert len(t.requests) == 2
    assert p.evaluate('[APP.rec.cloud.points, APP.rec.days[APP.todayKey()].practice.length]') == [530, 2]
    p.evaluate("""() => {
      const f = fixture;
      f.data[f.mine].days[f.date] = f.day(599, 97, 79);
      f.writes = [];
      return CLOUD.sync();
    }""")
    expect(p.locator('#home-notice')).to_contain_text('다른 기기의 기록')
    assert p.evaluate('CLOUD.state().sync') == 'conflict'
    assert not p.evaluate('fixture.writes.length')
    assert p.evaluate('fixture.data[fixture.mine].days[fixture.date].sec') == 599
    # A delayed response for the old class must not reattach it.
    p.evaluate("""() => {
      const f = fixture;
      f.delays[f.room] = 500;
      f.delays[f.mine] = 500;
      CLOUD.fetchGameRule(); CLOUD.refresh();
    }""")
    disconnect(p)
    p.evaluate("""() => {
      const f = fixture;
      f.data[f.second + '/students/구름'] = { no: 1, points: 0, days: {} };
    }""")
    join(p, code='345678')
    p.wait_for_timeout(550)
    assert p.evaluate("APP.rec.cloud.code === '345678' && !CLOUD.state().goal && !CLOUD.gameGate().open")
    assert p.evaluate('APP.rec.cloud.points') == 0
    assert not p.evaluate('Object.keys(APP.rec.days).length')
    assert p.evaluate("!APP.lastResult()")
    assert not p.evaluate("fixture.writes.some(w => w.path.includes('rewardQueue'))")
    p.locator('#btn-village').click()
    p.locator('#btn-vg-rank').click()
    expect(p.locator('#vg-rank-body')).to_contain_text('다른학생')
    expect(p.locator('#vg-rank-body')).not_to_contain_text('조약돌')
    p.keyboard.press('Escape')
    disconnect(p)
    p.evaluate('fixture.delays = {}')
    join(p)
    assert p.evaluate('APP.rec.days[APP.todayKey()].practice.length') == 2
    assert p.evaluate('CLOUD.state().sync') == 'conflict'
    t.close()
    # User can cancel an unfinished join. A subsequent late response has no effect.
    t = Local(browser)
    p = t.page
    t.load(fixture=True)
    p.evaluate('fixture.delays[fixture.room] = 350')
    join(p, wait=False)
    p.keyboard.press('Escape')
    p.wait_for_timeout(450)
    assert not p.evaluate('APP.rec.cloud') and not p.evaluate('fixture.writes.length')
    p.evaluate("""() => {
      window.realStorageWrite = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('storage full', 'QuotaExceededError'); };
      APP.save(); APP.renderHome();
    }""")
    expect(p.locator('#home-notice')).to_contain_text('기기에 저장하지 못했어요')
    t.do('save-local')
    assert not p.evaluate('APP.saved()')
    clock_for_typing(p)
    word(p)
    type_lines(p, seconds=15)
    expect(p.locator('#result-sync')).to_contain_text('기기 저장 실패')
    original = p.evaluate('JSON.stringify(APP.rec)')
    p.evaluate('() => { Storage.prototype.setItem = window.realStorageWrite; }')
    t.do('save-local')
    expect(p.locator('#result-sync')).to_contain_text('이 기기에 저장했어요')
    expect(p.locator('#result-notice')).to_be_empty()
    assert p.evaluate("localStorage.getItem('hangul_typing_v1')") == original
    assert not p.evaluate('fixture.writes.length')
    t.close()
    print('PASS network failure, retry without duplicate points, owner recovery, two devices, reused nickname in two classes, storage denied')


def midnight(browser):
    t = Local(browser)
    p = t.page
    p.clock.set_fixed_time('2027-02-28T23:50:00+09:00')
    t.load(fixture=True)
    join(p)
    clock_for_typing(p)
    word(p)
    type_lines(p, seconds=15, errors=True)
    saved(p)
    assert p.evaluate("APP.todayKey() === '2027-02-28' && APP.lastResult().review.key === 'r'")
    before = p.evaluate("APP.rec.cloud.points")
    assert before == p.evaluate("VILLAGE.points()")
    p.locator('#btn-open-report').click()
    p.locator('#request-comment').click()
    expect(p.locator('#ai-comment')).to_have_text('테스트 총평입니다.')
    writes = p.evaluate('fixture.writes.length')
    p.clock.set_fixed_time('2027-03-01T00:00:01+09:00')
    p.evaluate("""() => {
      window.testMs = Date.parse('2027-03-01T00:00:01+09:00');
      window.dispatchEvent(new Event('focus'));
    }""")
    p.wait_for_function("CLOUD.state().sync==='idle' && CLOUD.state().config==='ready'")
    assert p.evaluate("APP.todayKey() === '2027-03-01' && !APP.lastResult() && !REPORT.getComment()")
    assert p.evaluate('Object.keys(APP.rec.days)') == ['2027-02-28']
    expect(p.locator('#report-goal')).to_contain_text('첫 연습')
    expect(p.locator('#report-body')).not_to_contain_text('테스트 총평입니다.')
    p.locator('#btn-village').click()
    assert p.evaluate("VILLAGE.seasonOf().key === '2027-봄' && VILLAGE.points() === 0")
    assert p.evaluate("APP.rec.cloud.past['2026-겨울'].sp") == before
    p.locator('#vg-season').select_option('2026-겨울')
    expect(p.locator('#vg-label')).to_contain_text('지난 마을')
    expect(p.locator('#vg-score')).to_contain_text(str(before))
    assert p.evaluate("APP.rec.cloud.points") == before
    assert p.evaluate('fixture.writes.length') == writes
    t.close()
    print('PASS midnight clears review and comment, preserves history, changes winter to spring without replay')


def goal_examples(browser):
    t = Local(browser)
    p = t.page
    t.load(fixture=True)
    join(p)
    for sec, acc, condition in [(580, 94, '20초 더'), (599, 97, '1초 더'), (600, 88, '정확도 88% → 90%'), (600, 90, '조건을 채웠어요')]:
        p.evaluate("""async ([sec, acc]) => {
          const f = fixture;
          f.data[f.mine].days[f.date] = f.day(sec, acc, 58);
          await CLOUD.refresh();
        }""", [sec,acc])
        expect(p.locator('#home-goal')).to_contain_text(condition)
    p.evaluate("""async () => {
      const f = fixture;
      const entry = { mode:'word', level:2, keys:880, err:120, acc:88, sec:600, cpm:58, at:Date.now() };
      APP.rec.days[f.date] = { practice:[entry], games:[], miss:{} };
      f.data[f.mine].days[f.date] = { ...entry, modes: { word: 1 } };
      await CLOUD.refresh();
    }""")
    p.locator('#btn-open-report').click()
    expect(p.locator('.personal')).to_contain_text('3 / 3')
    expect(p.locator('#report-goal')).to_contain_text('정확도 88% → 90%')
    p.evaluate('fixture.data[fixture.room].goal = null; CLOUD.fetchGameRule()')
    expect(p.locator('#report-goal')).to_contain_text('아직 정한 목표가 없어요')
    p.evaluate('fixture.down.add(fixture.room); CLOUD.fetchGameRule()')
    expect(p.locator('#report-notice')).to_contain_text('게임 시간을 확인하지 못했어요')
    expect(p.locator('#report-goal')).not_to_contain_text('정한 목표가 없어요')
    p.evaluate('fixture.down.clear(); fixture.data[fixture.room].goal = { min:0, acc:0, cpm:0 }')
    t.do('rules')
    expect(p.locator('#report-goal')).to_contain_text('활동 한 번')
    expect(p.locator('#report-goal')).to_contain_text('조건을 채웠어요')
    t.close()
    print('PASS personal and class goals disagree correctly, exact second thresholds and settings failure')


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        school(b)
        storage_and_conflicts(b)
        goal_examples(b)
        midnight(b)
        b.close()
