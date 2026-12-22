"""python -X utf8 tests/renewal_ui.py
Playwright Chromium. Every response comes from this checkout or a synthetic fixture.
No live authentication, class documents, model requests or payments.
"""
import json
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'out' / 'implementation' / 'frames'
BASE = 'https://typing.test/'
OUT.mkdir(exist_ok=True, parents=True)


def intercept(route, requests):
    req = route.request
    url = urlsplit(req.url)
    if url.hostname == 'www.gstatic.com' and url.path.startswith('/firebasejs/'):
        return route.fulfill(status=200, content_type='text/javascript', body='/* local fixture */')
    if url.hostname == 'typing.test':
        if url.path.startswith('/api/'):
            requests.append((url.path, req.post_data_json if req.post_data else None))
            return route.fulfill(json={'comment': '테스트 총평입니다.', 'ok': True, 'results': []})
        path = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if ROOT in path.parents and path.is_file() and path.suffix in ('.html', '.js', '.css', '.woff2', '.png', '.svg', '.ico', '.jpg', '.pdf'):
            return route.fulfill(path=path)
    requests.append(('blocked', url.hostname))
    route.abort()


class Local:
    def __init__(self, browser, width=1366, height=768):
        self.page = browser.new_page(viewport={'width': width, 'height': height},
                                     locale='ko-KR', timezone_id='Asia/Seoul', service_workers='block')
        self.errors, self.requests, self.dialogs = [], [], []
        self.accept = True
        self.page.route('**/*', lambda route: intercept(route, self.requests))
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('dialog', self.dialog)
        self.page.set_default_timeout(5000)
        self.page.set_default_navigation_timeout(18000)

    def dialog(self, d):
        self.dialogs.append(d.message)
        d.accept() if self.accept else d.dismiss()

    def load(self, suffix='index.html', rec=None, fixture=False, guest=None):
        p = self.page
        if fixture:
            p.add_init_script(path=ROOT / 'tests' / 'class_fixture.js')
        if rec is not None:
            p.add_init_script("localStorage.setItem('hangul_typing_v1', JSON.stringify(" + json.dumps(rec) + "));")
        if guest is not None:
            p.add_init_script("localStorage.setItem('hangul_guest_v1', JSON.stringify(" + json.dumps(guest) + "));")
        p.goto(BASE + suffix)
        p.evaluate('document.fonts.ready')
        assert not self.errors, self.errors

    def shot(self, name, full=False):
        self.page.mouse.move(1, 1)
        self.page.screenshot(path=OUT / (name + '.png'), full_page=full, animations='disabled')

    def state(self, screen):
        expect(self.page.locator('body')).to_have_attribute('data-screen', screen)
        assert not self.errors, self.errors

    def do(self, action):
        self.page.locator(f'.screen.on [data-do="{action}"]').first.click()

    def close(self):
        self.page.close()
        assert not self.errors, self.errors
        assert not [r for r in self.requests if r[0] == 'blocked'], self.requests


def clock_for_typing(p):
    # A monotonic test clock keeps the number of seconds deterministic. IME and DOM are real.
    p.evaluate('''() => {
      window.testMs = Date.now();
      Date.now = () => window.testMs;
    }''')


def type_lines(p, seconds=12, errors=False):
    """Complete every line of the currently displayed regular session."""
    count = int(p.locator('#st-prog').text_content().split('/')[1])
    for i in range(count):
        line = p.locator('#line-text').text_content()
        inp = p.locator('#typein')
        if i == 0 and errors:
            inp.fill('니')
            inp.fill('니이')
            expect(inp).to_have_attribute('aria-invalid', 'true')
            inp.fill('')
            inp.fill('rl')
            expect(p.locator('#hintline')).to_contain_text('한/영')
            inp.fill('')
            inp.fill('아')
            inp.fill('')
        inp.fill(line[:1])
        p.evaluate('(seconds) => window.testMs += seconds * 1000', seconds)
        inp.fill(line)
        if i + 1 < count:
            expect(p.locator('#st-prog')).to_have_text(f'{i + 2} / {count}')
    expect(p.locator('body')).to_have_attribute('data-screen', 'result')


def practice(browser):
    t = Local(browser)
    p = t.page
    t.load()
    clock_for_typing(p)
    start = p.locator('#practice-start')
    expect(start).to_be_focused()
    assert start.bounding_box()['height'] >= 60
    assert p.locator('#home-keys .letterkey.active').count() == 7
    t.shot('home')
    p.keyboard.press('Enter')
    t.state('play')
    expect(p.locator('#typein')).to_be_focused()
    t.shot('play')
    p.locator('#typein').fill('아')
    t.shot('bad')
    t.accept = False
    p.keyboard.press('Escape')
    t.state('play')
    expect(p.locator('#typein')).to_have_value('아')
    expect(p.locator('#typein')).to_be_focused()
    t.accept = True
    p.keyboard.press('Escape')
    t.state('home')
    assert not p.evaluate('Object.keys(APP.rec.days).length')
    p.locator('#change-level').click()
    expect(p.locator('#choices button[aria-pressed=true]')).to_be_focused()
    p.keyboard.press('Escape')
    expect(p.locator('#change-level')).to_be_focused()
    p.locator('#change-level').click()
    p.locator('[data-do="level:2"]').click()
    t.do('mode:word')
    # Deterministic first word from the real level 2 list, all remaining words from the generator.
    p.evaluate("""() => {
      const original = DATA.pickWords;
      DATA.pickWords = (...args) => ['기린', ...original(...args).slice(1)];
    }""")
    p.keyboard.press('Enter')
    expect(p.locator('#st-prog')).to_have_text('1 / 6')
    type_lines(p, errors=True)
    t.state('result')
    t.shot('result')
    expect(p.locator('#res-title')).to_contain_text('ㄱ 자리에서 2번')
    expect(p.locator('.key-tip p')).to_have_text('기린 가방 감자')
    before = p.evaluate('JSON.stringify(APP.rec)')
    data = json.loads(before)
    day = next(iter(data['days'].values()))
    assert len(day['practice']) == 1 and day['practice'][0]['err'] == 3 and day['miss'] == {'r': 2}, day
    assert day['practice'][0]['sec'] == 72
    p.locator('#btn-open-report').click()
    t.state('report')
    t.shot('report', True)
    assert not t.requests, t.requests
    t.do('review')
    t.state('play')
    expect(p.locator('#line-text')).to_have_text('기린 가방 감자')
    p.locator('#typein').fill('아')
    p.locator('#typein').fill('')
    cdp = p.context.new_cdp_session(p)
    for x in ['ㄱ', '기', '길', '기리', '기린', '기린 가방 감자']:
        cdp.send('Input.imeSetComposition', dict(text=x, selectionStart=len(x), selectionEnd=len(x)))
        expect(p.locator('#typein')).to_have_attribute('aria-invalid', 'false')
        if x == 'ㄱ':
            expect(p.locator('#finger-hint')).to_contain_text('오른손 약지')
    p.keyboard.press('Escape')
    p.keyboard.press('Enter')
    t.state('play')
    cdp.send('Input.insertText', {'text': '기린 가방 감자'})
    t.state('result')
    expect(p.locator('#res-title')).to_have_text('한 줄 복습을 마쳤어요')
    assert p.evaluate('JSON.stringify(APP.rec)') == before
    assert not p.locator('.screen.on [data-do="review"]').count()
    t.shot('reviewed')
    t.do('continue')
    t.state('play')
    expect(p.locator('#play-mode')).to_have_text('짧은 글')
    p.keyboard.press('Escape')
    # Refresh restores the latest *completed* session, not the abandoned mode.
    p.reload()
    expect(start).to_contain_text('낱말 연습하기')
    expect(p.locator('#home-title')).to_have_text('왼손 윗줄')
    t.do('start')
    clock_for_typing(p)
    type_lines(p, seconds=0)
    expect(p.locator('#res-title')).to_contain_text('기록을 남기지 않았어요')
    assert p.evaluate('JSON.stringify(APP.rec)') == before
    assert not t.requests, t.requests
    t.close()
    print('PASS practice, IME, exit/cancel, retry, restoration and review isolation')


def text_and_report(browser):
    t = Local(browser)
    p = t.page
    t.load()
    clock_for_typing(p)
    t.do('mode:long')
    t.state('long')
    assert p.locator('.text-card').count() == 10
    p.locator('#paste-area').fill('1')
    p.locator('#btn-paste-go').click()
    expect(p.locator('#paste-warn')).to_be_visible()
    text = '운동장 옆 넓은 길을 천천히 걸어요. 작은 새가 날아가요.\n아침에 맑은 물을 마시고 책을 읽어요. 나는 우리 동네를 좋아해요.'
    p.locator('#paste-area').fill(text)
    p.locator('#btn-paste-go').click()
    t.state('play')
    cdp = p.context.new_cdp_session(p)
    for x in ['ㅇ','우','운','운ㄷ','운도','운동','운동ㅈ','운동자','운동장','운동장 ','운동장 ㅇ','운동장 여',
              '운동장 옆','운동장 옆 ','운동장 옆 ㄴ','운동장 옆 너','운동장 옆 널','운동장 옆 넓','운동장 옆 넓ㅇ',
              '운동장 옆 넓으','운동장 옆 넓은']:
        cdp.send('Input.imeSetComposition', dict(text=x, selectionStart=len(x), selectionEnd=len(x)))
        assert p.locator('#typein').get_attribute('aria-invalid') == 'false', x
    cdp.send('Input.insertText', {'text':'운동장 옆 넓은'})
    type_lines(p, seconds=20)
    t.state('result')
    assert p.evaluate('APP.lastResult().err') == 0
    assert p.evaluate('APP.lastResult().level') == 0
    p.locator('#btn-open-report').click()
    assert not p.evaluate('REPORT.judgeDay(REPORT.summarize(APP.todayKey())).levelPass.length')
    assert not t.requests, t.requests
    p.locator('#request-comment').click()
    expect(p.locator('#ai-comment')).to_have_text('테스트 총평입니다.')
    assert len(t.requests) == 1 and t.requests[0][0] == '/api/review'
    assert set(t.requests[0][1]) == {'sec','keys','err','acc','cpm','levels','modes','missTop','grade','goals'}
    assert '운동장' not in json.dumps(t.requests, ensure_ascii=False)
    t.do('start')
    expect(p.locator('#line-text')).to_have_text(text.splitlines()[0])
    p.keyboard.press('Escape')
    p.locator('#btn-open-report').click()
    p.locator('#btn-pdf').click()
    p.locator('#name-input').fill('시험용별명')
    expect(p.locator('#name-ok')).to_have_text('PDF 내려받기')
    with p.expect_download(timeout=15000) as download:
        p.locator('#name-ok').click()
    fn = OUT.parent / 'roundtrip.pdf'
    download.value.save_as(fn)
    assert fn.read_bytes().startswith(b'%PDF')
    packed = p.evaluate('REPORT_IO.packHistory()')
    assert packed['v'] == 1 and packed['n'] == '시험용별명' and len(packed['r']) == 1
    p.reload()
    t.state('report')
    p.locator('#pdf-upload').set_input_files(str(fn))
    expect(p.locator('#toast')).to_contain_text('지난 기록이 이미', timeout=15000)
    assert p.evaluate('REPORT_IO.packHistory()') == packed
    t.close()
    print('PASS custom passage, combined syllables, AI opt-in and PDF roundtrip')


def shared_device(browser):
    # The PDF name prompt must not replace the just-completed unnamed session.
    t = Local(browser)
    p = t.page
    p.add_init_script("""localStorage.setItem('hangul_typing_profile_다른별명',
      JSON.stringify({name:'다른별명',days:{},best:{},games:{},cloud:{nick:'다른별명',code:'234567'}}));""")
    t.load('index.html#report', rec={'days': {'2026-08-12': {
        'practice': [{'keys': 120, 'sec': 21, 'acc': 100, 'cpm': 342, 'level': 2, 'mode': 'word'}]}}})
    t.state('report')
    original = p.evaluate('JSON.stringify(APP.rec)')
    p.locator('#btn-pdf').click()
    p.locator('#name-input').fill('다른별명')
    p.locator('#name-ok').click()
    expect(p.locator('#name-feedback')).to_contain_text('이미 다른 기록')
    p.keyboard.press('Escape')
    assert p.evaluate('JSON.stringify(APP.rec)') == original
    expect(p.locator('#btn-pdf')).to_be_focused()
    p.locator('#pdf-upload').set_input_files(str(OUT.parent / 'roundtrip.pdf'))
    expect(p.locator('#toast')).to_contain_text('1일치', timeout=15000)
    assert p.evaluate('APP.rec.name') == '시험용별명'
    assert p.evaluate('REPORT.history().length') == 2
    assert p.evaluate("""() => {
      const original = JSON.stringify(APP.rec);
      try {
        REPORT_IO.mergeHistory({v:1,n:'다른별명',r:[['260808',6,210,7,98,275],['260231',9,99,0,100,300]]});
        return false;
      } catch { return JSON.stringify(APP.rec) === original; }
    }""")
    assert not t.requests, t.requests
    t.close()
    print('PASS direct report link, same-name PDF protection, download and history merge')


def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        practice(b)
        text_and_report(b)
        shared_device(b)
        b.close()


if __name__ == '__main__':
    main()
