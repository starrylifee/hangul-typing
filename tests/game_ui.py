"""Local-only gallery, game and schedule regressions. Run with python -B -X utf8 tests/game_ui.py."""
from datetime import datetime, timedelta, timezone
from urllib.parse import unquote
from playwright.sync_api import sync_playwright, expect
from renewal_ui import Local, ROOT
from student_ui import join

STANDARD = ['defense', 'race', 'mole', 'erase', 'spell']
STUDENT = ['flip', 'dig', 'fire', 'claw', 'bomb', 'zoo', 'base', 'doble', 'gun']


def setup(browser, width=1366, height=768, start='index.html', fixture=False, guest=None, rec=None):
    t = Local(browser, width, height)
    # Only speed up the 3, 2, 1 countdown. Keep the guest clock and rendering loop intact.
    t.page.add_init_script("""{
      const native=window.setInterval;
      window.setInterval=(fn,n,...a)=>native(fn,n===800?80:n,...a);
    }""")
    t.load(start, fixture=fixture, guest=guest, rec=rec)
    return t


def gallery(browser):
    t = setup(browser, start='index.html#studentsel', rec={'student': {'coin': 250, 'boards': 0}})
    t.state('studentsel')
    p = t.page
    pdfs = set()
    expect(p.locator('#game-list button')).to_have_count(9)
    for name in STUDENT:
        p.locator(f'[data-sgame="{name}"]').click()
        a = p.locator('#game-detail a')
        path = unquote(a.get_attribute('href'))
        assert path.startswith('game_vibe/') and (ROOT/path).read_bytes().startswith(b'%PDF')
        assert a.get_attribute('target') == '_blank'
        pdfs.add(path)
        p.locator('#game-detail img').evaluate('async e=>await e.decode()')
        p.locator('#game-detail .game-image').click()
        expect(p.locator(f'#choices [data-start-game="{name}"]')).to_be_visible()
        p.keyboard.press('Escape')
    assert len(pdfs) == 9
    p.locator('#btn-shop').click()
    expect(p.locator('.shop-item')).to_have_count(10)
    p.locator('[data-buy="1"]').click()
    expect(p.locator('[data-buy="2"]')).to_be_disabled()
    p.locator('.shop-back[open] #shop-close').click()
    expect(p.locator('#tycoin')).to_contain_text('150')
    assert p.evaluate("JSON.parse(localStorage.getItem('hangul_typing_v1')).student") == dict(coin=150, boards=1)
    p.locator('#standard-tab').click()
    t.state('gamesel')
    expect(p.locator('#game-list button')).to_have_count(5)
    for level in range(7):
        p.locator('#game-levels button').nth(level).click()
        for i, diff in enumerate(['first', 'easy', 'normal', 'hard']):
            p.locator('#game-diffs button').nth(i).click()
            expect(p.locator('#game-detail .game-title')).to_contain_text(f'{level+1}단계')
            expect(p.locator('#game-diffs [aria-pressed=true]')).to_have_count(1)
            assert p.locator('#diff-tip').text_content()
    p.locator('[data-game=race]').click()
    p.locator('#game-detail [data-start-game=race]').click()
    t.state('game')
    assert p.evaluate('[GAMES.api.state().level.no, GAMES.api.state().diff.id]') == [7, 'hard']
    p.keyboard.press('Escape')
    t.state('gamesel')
    expect(p.locator('[data-game=race]')).to_be_focused()
    assert not t.requests
    t.close()
    print('PASS 9 originals and 9 rule previews, shop persistence, 28 configurations, exit during countdown')


def play(t, name):
    p = t.page
    t.state('game')
    if p.locator('.gintro').count():
        p.keyboard.press('Enter')
    p.wait_for_function("GAMES.api.state()?.running", timeout=9500)
    expect(p.locator('#gamein')).to_be_focused()
    p.wait_for_timeout(310)
    assert p.evaluate("GAMES.api.state().id") == name
    off = p.evaluate("""()=>[...document.querySelectorAll('#stage,#gamein,#btn-game-exit,#btn-game-kb,#s-game button')]
      .filter(e=>{const r=e.getBoundingClientRect();return r.width>0 &&
        (r.right>innerWidth+1 || r.left<-1 || r.bottom>innerHeight+1 || r.top<-1)})
      .map(e=>e.id||e.className)""")
    assert not off, (name, off)
    if name == 'zoo':
        expect(p.locator('.zoo-sign').first).to_be_visible()
        assert p.evaluate("""()=>[...document.querySelectorAll('.zoo-sign')].every(el=>
          el.getBoundingClientRect().left >= document.querySelector('#stage').getBoundingClientRect().left)""")
    if name == 'claw':
        expect(p.locator('#claw-got')).to_be_visible()


def all_games(browser, width, height):
    t = setup(browser, width, height)
    p = t.page
    p.locator('[data-page=games]').click()
    for name in STUDENT + STANDARD:
        if name == STANDARD[0]:
            p.locator('#standard-tab').click()
        src = 'sgame' if name in STUDENT else 'game'
        p.locator(f'[data-{src}="{name}"]').click()
        p.locator(f'#game-detail [data-start-game="{name}"]').click()
        play(t, name)
        if name == 'race':
            p.wait_for_function("GAMES.api.state().items.length")
            word = p.evaluate("GAMES.api.state().items[0].word")
            p.locator('#gamein').fill(word)
            p.keyboard.press('Enter')
            p.wait_for_function("GAMES.api.state().keys > 0")
        if name in ['defense', 'zoo', 'base']:
            p.locator('#btn-game-kb').click()
            expect(p.locator('#gamein')).to_be_in_viewport(ratio=0.95)
            p.locator('#btn-game-kb').click()
        p.keyboard.press('Escape')
        t.state('studentsel' if name in STUDENT else 'gamesel')
        assert not p.evaluate('!!GAMES.api.state()')
    assert not p.evaluate('Object.keys(APP.rec.days).length')
    t.close()
    print(f'PASS all 14 playable at {width}×{height}, controls, keyboard, scoring, exit without record')


def guest_limits(browser):
    today = datetime.now(timezone(timedelta(hours=9))).date()
    t = setup(browser, start='index.html#game/race', guest={'date': today.isoformat(), 'used': 299})
    p = t.page
    play(t, 'race')
    expect(p.locator('#go-again')).to_be_disabled(timeout=4500)
    assert p.evaluate("GUEST.remainToday()===0 && JSON.parse(localStorage.getItem('hangul_guest_v1')).used===300")
    assert p.evaluate("APP.rec.days[APP.todayKey()].games.length") == 1
    p.locator('#go-login').click()
    expect(p.locator('#cloud-modal')).to_be_visible()
    p.keyboard.press('Escape')
    for url in ['#game/flip', '#gamesel', '#studentsel', '#game/zoo', '#game/defense']:
        p.evaluate("url=>location.hash=url", url)
        expect(p.locator('#game-blocked')).to_contain_text('하루 5분')
        assert not p.evaluate('!!GAMES.api.state()')
    p.locator('#game-blocked [data-do=start]').click()
    t.state('play')
    t.close()
    t = setup(browser, guest={'date': (today-timedelta(days=1)).isoformat(), 'used': 300})
    assert t.page.evaluate('[GUEST.roundSec(),GUEST.remainToday()]') == [60,300]
    t.close()
    print('PASS last guest second, disabled replay, linked routes, unlimited practice and next day reset')


def schedule(browser):
    t = setup(browser, fixture=True)
    p = t.page
    join(p)
    # A class with a schedule can start on the first minute and stops offering new
    # games on the closing minute. These dates are a Wednesday and Thursday in Korea.
    results = p.evaluate("""async()=>{
      const real = Date.now;
      const test = [];
      try {
        fixture.data[fixture.room].game={on:true,days:[3],from:'10:00',to:'10:35'};
        for (const time of ['23T09:59','23T10:00','23T10:34','23T10:35','24T10:10']) {
          Date.now = () => Date.parse('2026-12-'+time+':00+09:00');
          await CLOUD.fetchGameRule();
          test.push(CLOUD.gameGate().open);
        }
      } finally {
        Date.now=real;
        fixture.data[fixture.room].game={on:true};
        await CLOUD.fetchGameRule();
      }
      return test;
    }""")
    assert results == [False, True, True, False, False], results
    p.locator('[data-page=games]').click()
    expect(p.locator('#game-list button')).to_have_count(9)
    p.evaluate('fixture.data[fixture.room].game.on=false')
    p.locator('#game-detail [data-start-game=claw]').click()
    expect(p.locator('#game-blocked')).to_contain_text('선생님이 게임을 닫아')
    assert not p.evaluate('!!GAMES.api.state()')
    p.evaluate("location.hash='game/zoo'")
    p.wait_for_function("location.hash==='#studentsel'")
    expect(p.locator('#game-blocked')).to_contain_text('선생님이 게임을 닫아')
    p.evaluate('fixture.down.add(fixture.room)')
    p.locator('#game-blocked [data-do=retry-games]').click()
    expect(p.locator('#game-blocked')).to_contain_text('인터넷 연결')
    p.evaluate('fixture.down.clear(); fixture.data[fixture.room].game.on=true')
    p.locator('#game-blocked [data-do=retry-games]').click()
    expect(p.locator('#gallery-content')).to_be_visible()
    p.locator('#standard-tab').click()
    p.locator('#game-detail [data-start-game=defense]').click()
    play(t, 'defense')
    p.evaluate('fixture.data[fixture.room].game.on=false')
    assert p.evaluate("GAMES.api.state().running")
    p.evaluate("GAMES.api.gameOver('연습을 마쳤어요', true)")
    p.locator('#go-again').click()
    expect(p.locator('#game-blocked')).to_contain_text('선생님이 게임을 닫아')
    assert not p.evaluate('!!GAMES.api.state()')
    p.locator('[data-page=home]').click()
    p.evaluate('fixture.data[fixture.room].game.on=true;fixture.delays[fixture.room]=400')
    p.locator('[data-page=games]').click()
    p.locator('[data-page=report]').click()
    p.wait_for_function("CLOUD.state().config==='ready'")
    t.state('report')
    t.close()
    print('PASS class hours and days in KST, last-moment closing, offline retry, replay, stale response')


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        gallery(b)
        guest_limits(b)
        schedule(b)
        for w, h in [(1280, 720), (360, 740), (320, 568)]:
            all_games(b, w, h)
        b.close()
