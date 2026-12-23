"""Run locally with python -B -X utf8 tests/student_art_ui.py.
No external network, auth, reward service or real class. The UI consumes real Hangul input.
"""
from playwright.sync_api import sync_playwright, expect
from game_ui import setup

S = 'GAMES.api.state()'


def enter(p, word):
    """Two consecutive words can share an IME tail. Wait out the existing 700 ms guard."""
    inp = p.locator('#gamein')
    p.wait_for_function(S+'?.locked===false')
    if p.evaluate("w=>{const s=GAMES.api.state();return s.tail && s.tail.includes(w) && performance.now()<s.tailUntil}", word):
        p.wait_for_timeout(770)
    inp.fill(word)


def launch(t, name, select=None):
    p = t.page
    p.evaluate("name=>GAMES.start(name)", name)
    t.state('game')
    expect(p.locator('[data-arc-go]')).to_be_in_viewport(ratio=.98)
    if select:
        p.locator(select).click()
        expect(p.locator(select)).to_have_attribute('aria-pressed', 'true')
    p.locator('[data-arc-go]').click()
    p.wait_for_function(S + '?.running')
    expect(p.locator('#gamein')).to_be_focused()


def inside(p, sel, labels=True):
    outside = p.evaluate("""([selector,labels])=>{
      const area=document.querySelector('#stage').getBoundingClientRect();
      return Array.from(document.querySelectorAll(selector)).filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width>0 && (r.left<area.left-1 || r.right>area.right+1 ||
          r.top<area.top-1 || r.bottom>area.bottom+1 ||
          (labels && (el.scrollWidth>el.clientWidth+2 || el.scrollHeight>el.clientHeight+2)));
      }).map(e=>[e.className,e.textContent.slice(0,25),e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight]);
    }""",[sel,labels])
    assert not outside, outside


def first_three(b,width,height):
    t=setup(b,width,height,rec={'student':{'coin':170,'boards':10}})
    p=t.page
    launch(t, 'flip')
    expect(p.locator('.fpanel.me')).to_have_count(35)
    expect(p.locator('.fpanel.ai')).to_have_count(25)
    inside(p,'.fpanel')
    enter(p,p.evaluate(S+'.items[0].word'))
    expect(p.locator('.fpanel.me')).to_have_count(36)
    p.evaluate(S+'.boxAcc=12')
    expect(p.locator('.fpanel.box')).to_have_count(1)
    inside(p,'.fpanel.box')
    enter(p,p.evaluate(S+'.items.find(a=>a.box).word'))
    assert 39<=p.locator('.fpanel.me').count()<=41
    # Test the last timer tick with a real lead, no guest quota change.
    p.evaluate('()=>{const s=GAMES.api.state();s.elapsed=s.timeLimit-.01}')
    expect(p.locator('#go-again')).to_be_visible()
    assert p.evaluate('APP.rec.student')==dict(coin=190,boards=10)
    p.locator('#go-sel').click()
    launch(t,'dig')
    inside(p,'.snack .sword')
    for _ in range(14):
        enter(p,p.evaluate(S+'.items.find(i=>!i.dead).word'))
    expect(p.locator('#go-again')).to_be_visible()
    assert p.evaluate(S+'.dug')==14
    p.locator('#go-sel').click()
    launch(t,'fire')
    p.wait_for_function(S+'.items.length>0')
    inside(p,'.rocket .rword')
    enter(p,p.evaluate(S+'.items.find(i=>!i.bomb).word'))
    assert p.evaluate(S+'.score')==5
    expect(p.locator('.fwburst')).to_have_count(1)
    assert p.evaluate(S+'.lives')==3
    p.keyboard.press('Escape')
    t.state('studentsel')
    assert p.evaluate('APP.rec.days[APP.todayKey()].games.length') == 2
    t.close()
    print('PASS 60 tiles, gift, 20 coins, 14 snacks, 5 points per firework',width)


def claw_and_bomb(b,width,height):
    t=setup(b,width,height)
    p=t.page
    launch(t,'claw')
    p.wait_for_function(S+".claw.phase==='play'")
    assert p.evaluate(S+'.claw.timeLeft')==5
    inside(p,'.claw-bword,.claw-doll.tgt .claw-word,#claw-got',False)
    enter(p,p.evaluate(S+'.items[0].word'))
    expect(p.locator('.claw-mini')).to_have_count(1)
    assert p.evaluate(S+'.score')>=10
    expect(p.locator('#claw-got')).to_have_text('1')
    p.keyboard.press('Escape')
    launch(t,'bomb')
    assert p.evaluate(S+'.items.slice(0,3).map(x=>x.word)')==['어머니','마미','머니']
    expect(p.locator('.bomb-cell.shown')).to_have_count(0)
    word=p.evaluate(S+'.items.find(i=>i.bomb).word')
    enter(p,word)
    expect(p.locator('.bomb-cell.fusing')).to_have_count(1)
    inside(p,'.bomb-cell.fusing .bw')
    enter(p,word)
    expect(p.locator('.bomb-cell.defused')).to_have_count(1)
    for stage,n in enumerate([7,12,10],1):
        assert p.evaluate(S+'.stage.no')==stage
        inside(p,'.bomb-cell,.bomb-cell .bw')
        if stage==2:
            expect(p.locator('.bomb-board')).to_contain_text('수산화나트륨')
            p.locator('#btn-game-kb').click()
            inside(p,'.bomb-cell,.bomb-cell .bw')
            p.locator('#btn-game-kb').click()
        for i in range(n):
            enter(p,p.evaluate(S+'.items.find(i=>!i.bomb).word'))
            assert p.evaluate(S+'.hits')==i+1
        if stage<3:
            p.wait_for_timeout(365)
            inside(p,'.bomb-corner.on,.bomb-corner .cw')
            enter(p,p.evaluate(S+'.items.find(i=>i.corner).word'))
    expect(p.locator('#go-again')).to_be_visible()
    assert p.evaluate('APP.rec.days[APP.todayKey()].games.at(-1).win') is True
    t.close()
    print('PASS claw, 3 bomb stages, defuse, long words, keyboard, corners',width)


def zoo_and_base(b,width,height,capture=False):
    t=setup(b,width,height)
    p=t.page
    launch(t, 'zoo', '.zoo-dchip[data-d="2"]')
    assert p.evaluate(S+'.recKey')=='어려움'
    p.wait_for_function(S+'.items.length >= 2')
    inside(p,'.zoo-sign,.zoo-w',False)
    p.evaluate(S+'.zoo.spawnAcc=12')
    p.wait_for_function(S+'.items.length >= 3')
    # Prompt a real animal capture. A trap never increments the counter.
    for _ in range(10):
        candidate=p.evaluate(S+".items.find(it=>it.kind!=='hyena')?.word")
        if candidate:
            break
        enter(p,p.evaluate(S+'.items[0].word'))
        assert p.evaluate(S+'.zoo.caught')==0
        p.evaluate(S+'.zoo.spawnAcc=12')
        p.wait_for_function(S+'.items.length>=2')
    assert candidate
    enter(p,candidate)
    expect(p.locator('#zoo-caught')).to_have_text('1')
    assert p.evaluate(S+'.score')>=10
    p.keyboard.press('Escape')
    t.state('studentsel')
    launch(t,'base','.base-chip[data-lv="5"]')
    assert p.evaluate(S+'.recKey').startswith('5단계-')
    p.wait_for_function(S+".base.phase==='fly'")
    assert 8<=p.evaluate(S+'.base.fly')<=10
    inside(p,'.base-tag,.base-word,.base-board',False)
    if capture:
        t.shot('ba-start-'+str(width))
    p.locator('#btn-game-kb').click()
    inside(p,'.base-tag,.base-word,.base-board',False)
    if capture:
        t.shot('ba-kb-'+str(width))
    p.locator('#btn-game-kb').click()
    # Exercise the final at-bat of the first half inning with real input.
    p.evaluate(S+'.base.pa=5')
    enter(p,p.evaluate(S+'.base.ball.word'))
    assert p.evaluate(S+'.base.pa')==6
    expect(p.locator('.base-banner.on')).to_be_visible()
    p.wait_for_function(S+".base.top===false && "+S+".base.phase==='fly'")
    inside(p,'.base-tag,.base-word,.base-board',False)
    if capture:
        t.shot('bd-start-'+str(width))
        p.evaluate(S+'.base.t='+S+'.base.fly*.67')
        p.wait_for_timeout(60)
        t.shot('bd-near-'+str(width))
    enter(p,p.evaluate(S+'.base.ball.word'))
    expect(p.locator('#base-o1')).to_have_class('o on')
    assert p.evaluate(S+'.base.outs')==1
    assert p.evaluate(S+'.combo')==2
    p.keyboard.press('Escape')
    t.state('studentsel')
    t.close()
    print('PASS zoo difficulty and catch, baseball teams, batting and fielding',width)


def doble(b,width,height,capture=False):
    t=setup(b,width,height)
    p=t.page
    launch(t, 'doble')
    assert p.evaluate(S+'.doble.pile.length')==18
    assert p.evaluate(S+'.doble.limit')==25
    def check():
        expect(p.locator('.doble-w')).to_have_count(10)
        inside(p,'.doble-w,.doble-top,.doble-lb',False)
        assert p.evaluate("""()=>{
          const cards = ['#doble-my','#doble-pile'].map(sel=>Array.from(document.querySelectorAll(sel+' .doble-w')));
          const matches = cards[0].filter(w=>cards[1].some(v=>v.textContent===w.textContent && getComputedStyle(w).color===getComputedStyle(v).color));
          if (matches.length!==1 || matches[0].textContent!==GAMES.api.state().items[0].word) return false;
          return cards.every(words=>words.every((w,i)=>{
            const a=w.getBoundingClientRect();
            return words.slice(i+1).every(v=>{
              const d=v.getBoundingClientRect();
              return a.left>=d.right || a.right<=d.left || a.bottom<=d.top || a.top>=d.bottom;
            });
          }));
        }""")
    p.wait_for_timeout(370)
    check()
    p.locator('#btn-game-kb').click()
    p.wait_for_timeout(220)
    check()
    if capture:
        t.shot('doble-keys-'+str(width))
    p.locator('#btn-game-kb').click()
    enter(p,p.evaluate(S+'.items[0].word'))
    p.wait_for_function(S+".doble.phase==='play'")
    expect(p.locator('#doble-mycnt')).to_have_text('2')
    assert p.evaluate(S+'.doble.bonusSum')>0
    assert p.evaluate(S+'.doble.limit')==24.2
    p.evaluate(S+'.doble.timeLeft=.01')
    expect(p.locator('#doble-aicnt')).to_have_text('2')
    expect(p.locator('#doble-left')).to_have_text('16')
    for i in range(9):
        p.wait_for_function(S+".doble.phase==='play'")
        p.wait_for_timeout(320)
        check()
        enter(p,p.evaluate(S+'.items[0].word'))
    expect(p.locator('#doble-next')).to_be_visible()
    assert p.evaluate(S+'.doble.myN')==11
    if capture:
        t.shot('doble-result-'+str(width))
    p.locator('#doble-next').click()
    expect(p.locator('.gintro [data-arc-go]')).to_contain_text('2단계')
    assert p.evaluate(S+'.recKey')=='2단계'
    p.keyboard.press('Escape')
    t.state('studentsel')
    t.close()
    print('PASS 20-card deck, matching words, timer, bonus, early win, next level',width)


def gun(b,width,height,capture=False):
    saved={'money':6600,'gun':'basic','owned':['basic'],'skins':['c2'],'skin':'c2',
           'pity':20,'best':{'score':99999,'acc':95}}
    t=setup(b,width,height)
    p=t.page
    # Seed just once. setup(rec=...) would reinsert the fixture on each navigation.
    p.evaluate('shop=>{APP.rec.gunShop=shop;APP.save()}',saved)
    p.reload()
    t.state('home')
    p.evaluate("()=>GAMES.start('gun')")
    t.state('game')
    expect(p.locator('#gun-ishop')).to_be_visible()
    p.locator('#gun-ishop').click()
    shop=p.locator('.gun-shopwrap')
    expect(shop).to_be_visible()
    assert p.evaluate('APP.rec.gunShop')==saved
    expect(p.locator('#gun-shopx')).to_be_focused()
    assert p.evaluate("document.querySelector('.gun-shopwrap').matches(':modal')")
    if capture:
        t.shot('gun-shop-'+str(width))
    assert shop.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    p.locator('[data-buy="mid"]').focus()
    p.keyboard.press('Enter')
    assert p.evaluate('APP.rec.gunShop.money')==1600
    assert p.evaluate('APP.rec.gunShop.gun')=='mid'
    assert not p.evaluate(S+'.running')
    p.locator('#gun-draw').click()
    assert p.evaluate('APP.rec.gunShop.pity')==0
    assert p.evaluate('APP.rec.gunShop.skins')==['c2','l1']
    assert p.evaluate('APP.rec.gunShop.money')==1100
    if capture:
        t.shot('gun-draw-'+str(width))
    p.keyboard.press('Escape')
    expect(shop).to_have_count(0)
    expect(p.locator('#gun-ishop')).to_be_focused()
    p.locator('.gun-lvc[data-lv="5"]').click()
    p.locator('#gun-play').click()
    p.wait_for_function(S+'?.running')
    assert p.evaluate(S+'.recKey')=='5단계'
    assert p.evaluate(S+'.gun.cap')==5
    assert p.evaluate(S+'.gun.left')==67
    assert p.evaluate(S+'.gun.wait')>0
    inside(p,'.gun-card,.gun-wait,.gun-timebar')
    # The toy overlaps its counter by design. Check its full bounds within the field.
    inside(p,'.gun-magbox,.gun-mini,#gun-magnum',False)
    enter(p,p.evaluate(S+'.items[0].word'))
    assert p.evaluate(S+'.gun.ammo')==1
    assert p.evaluate('APP.rec.gunShop.money')==1120
    p.locator('#gun-pause').click()
    expect(p.locator('#gamein')).to_be_disabled()
    paused=p.evaluate(S+'.gun.wait')
    p.wait_for_timeout(125)
    assert p.evaluate(S+'.gun.wait')==paused
    p.keyboard.press('Enter')
    expect(p.locator('#gamein')).to_be_focused()
    p.locator('#btn-game-kb').click()
    inside(p,'.gun-card,.gun-magbox,.gun-wait,.gun-timebar',False)
    if capture:
        t.shot('gun-keys-'+str(width))
    p.locator('#btn-game-kb').click()
    p.locator('#gun-shop').click()
    assert p.evaluate(S+'.gun.paused')
    p.keyboard.press('Escape')
    expect(p.locator('#gamein')).to_be_focused()
    assert not p.evaluate(S+'.gun.paused')
    p.wait_for_function(S+'.gun.wait<=0')
    if capture:
        t.shot('gun-loaded-'+str(width))
    # Real pointer event in the centre of the moving target.
    r=p.locator('#gun-mon').bounding_box()
    p.mouse.click(r['x']+r['width']/2, r['y']+r['height']/2)
    assert p.evaluate(S+'.gun.hits')==1
    assert p.evaluate(S+'.gun.ammo')==0
    assert p.evaluate(S+'.gun.speed')==14.2
    assert p.evaluate('APP.rec.gunShop.money')==1220
    p.evaluate(S+'.gun.left=.01')
    expect(p.locator('#gun-next')).to_be_visible()
    expect(p.locator('#gun-eshop')).to_be_visible()
    assert p.evaluate('APP.rec.gunShop.best.score')==99999
    assert p.evaluate('APP.rec.games.gun_student_5단계')>0
    if capture:
        t.shot('gun-end-'+str(width))
    p.locator('#gun-next').click()
    assert p.evaluate(S+'.recKey')=='6단계'
    p.keyboard.press('Escape')
    t.state('studentsel')
    p.reload()
    t.state('studentsel')
    assert p.evaluate('APP.rec.gunShop.owned')==['basic','mid']
    assert p.evaluate('APP.rec.gunShop.money')==1220
    assert p.evaluate('APP.rec.gunShop.skin')=='l1'
    t.close()
    print('PASS saved equipment, keyboard shop, draw, ammo, pause, hit, records and reload',width)


def quick_return(b,width=1366,height=657,capture=False):
    t=setup(b,width,height)
    p=t.page
    launch(t,'bomb')
    enter(p,p.evaluate(S+'.items.find(it=>it.bomb).word'))
    p.evaluate(S+'.items.find(it=>it.fusing).fuse=.001')
    p.wait_for_function(S+'.blast')
    p.keyboard.press('Escape')
    t.state('studentsel')
    p.evaluate("()=>GAMES.start('bomb')")
    t.state('game')
    p.wait_for_timeout(1275)
    expect(p.locator('.gintro')).to_be_visible()
    expect(p.locator('#go-again')).to_have_count(0)
    assert not p.evaluate(S+'.over'), 'A previous explosion ended a new game'
    p.keyboard.press('Enter')
    p.wait_for_function(S+'?.running')
    # A completed word takes priority over the start of a longer word.
    p.evaluate("""()=>{
      const s=GAMES.api.state(), bomb=s.items.find(i=>i.bomb), safe=s.items.find(i=>!i.bomb);
      bomb.word='말랑';
      safe.word='말';
      s.items=[bomb,safe]
    }""")
    enter(p,'말')
    assert p.evaluate(S+'.hits')==1
    assert not p.evaluate(S+'.items[0].fusing')
    p.keyboard.press('Escape')
    launch(t,'doble')
    enter(p,p.evaluate(S+'.items[0].word'))
    assert p.evaluate(S+'.doble.phase')=='anim'
    p.keyboard.press('Escape')
    p.evaluate("()=>GAMES.start('doble')")
    t.state('game')
    mine=p.evaluate(S+'.doble.my')
    p.wait_for_timeout(800)
    assert p.evaluate(S+'.doble.my')==mine
    assert p.evaluate(S+'.doble.myId')==0
    p.keyboard.press('Escape')
    t.state('studentsel')
    assert not p.evaluate("APP.rec.days[APP.todayKey()]?.games?.length")
    t.close()
    print('PASS immediate re-entry during explosion and card animation, no ghost records')


if __name__ == '__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        for width,height in [(1366,657),(360,740),(320,568)]:
            first_three(b,width,height)
            claw_and_bomb(b,width,height)
            zoo_and_base(b,width,height)
            doble(b,width,height)
            gun(b,width,height)
        quick_return(b)
        b.close()
