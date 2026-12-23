/* 작품의 표지, 안내와 게임판. 점수 계산과 저장은 원래 게임이 담당한다. */
(function () {
  'use strict';
  const art = STUDENT_ART;
  const { svg, at, ink, paper, gold, blue, path, line, shape, dot, box, oval, word, many, star, cloud } = art;
  const hints = {
    flip:'파란 판의 낱말을 쳐요', dig:'봉지의 과자 이름을 쳐요', fire:'줄무늬 폭죽의 낱말만 쳐요',
    claw:'기계 위에 나온 낱말을 쳐요', bomb:'폭탄이면 같은 낱말을 한 번 더 쳐요',
    zoo:'하이에나는 그냥 보내요', base:'공에 적힌 낱말을 쳐요',
    doble:'두 카드에서 같은 낱말을 찾아요', gun:'낱말로 장전하고 마우스로 쏴요'
  };

  function turtleTitle() {
    return svg(box(0,0,600,300,0,'#bdeee7','none')+cloud(65,75,1.1)+cloud(521,62,1.3)+
      shape('M0 239Q180 177 300 211Q500 178 600 248V300H0Z','#8ed87c')+
      oval(294,264,216,14,'#67b573')+
      at(176,223,1,box(-23,-22,46,63,19,'#bada68'),9)+at(359,223,1,box(-23,-22,46,63,19,'#bada68'),-10)+
      path('M399 178Q433 183 437 140C402 81 480 44 519 99Q560 158 476 158Q471 213 415 222Z','#c6e977',ink,5)+
      art.eye(490,111,5,8)+oval(481,130,11,5,'#fa9875')+line('M503 134Q509 141 523 134',ink,4)+
      path('M103 216C103-30 421-27 421 216Z','#4fb588',ink,5)+
      path('M121 211L139 146L180 93L238 53L295 53L365 96L407 207Z','#235d56','none')+
      box(90,206,345,33,15,'#ffdb77',ink,5)+line('M115 217H396',paper,4)+
      word(268,144,'탈출하는 동물을',34,paper)+word(268,190,'잡아라!',45,gold)+star(103,120,.64,gold,-14)+star(394,54,.5),
      '0 0 600 300','game-poster');
  }

  // 한 번에 읽을 행동은 세 줄 이내로, 단계 선택 등은 기존 게임의 버튼을 쓴다.
  function intro(id, rules, opt = {}) {
    const item = GAMES.info(id);
    const picture = id === 'zoo' ? turtleTitle() : art.poster(id);
    const button = opt.button || '시작하기';
    return `<div class="camp-intro">
      <div class="camp-cover">
        ${picture}
        <div class="camp-caption"><h2>${UI.esc(item.name)}</h2><span>기획 · ${UI.esc(item.credit)}</span></div>
        ${opt.sample || ''}
      </div>
      <div class="camp-how">
        <ol>${rules.map(r=>`<li>${r}</li>`).join('')}</ol>
        ${opt.controls || ''}
        <div class="camp-buttons">
          <button type="button" class="camp-go" data-arc-go ${opt.buttonId ? `id="${opt.buttonId}"` : ''}>${button} ${UI.icon('enter',23)}</button>
          ${opt.extra || '<span>엔터를 눌러도 돼요</span>'}
        </div>
      </div>
    </div>`;
  }

  function mount(id) {
    const game = document.getElementById('s-game');
    const input = document.getElementById('gamein');
    const active = Object.hasOwn(hints,id);
    if (active) game.dataset.art = id;
    else delete game.dataset.art;
    const hint = game.querySelector('.arc-hint');
    hint.hidden = !active;
    hint.textContent = active ? hints[id] : '';
    game.querySelector('.arc-keys').hidden = !active;
    input.placeholder = active ? '여기에 낱말을 쳐요' : '낱말을 치고 엔터';
    input.style.borderColor = '';
    game.querySelector('#btn-game-kb').innerHTML = active ? UI.icon('place',21) + '자판' : '⌨️ 자판';
    game.querySelector('#btn-game-exit').innerHTML = active ? UI.icon('back',20) + '나가기' : '← 나가기';
  }

  function gift() {
    return svg(box(-22,-4,44,28,4,'#ffcb41')+
      path('M0-12C-26-42-32-9 0-12C26-42 32-9 0-12','#ff6471')+
      box(-26,-13,52,14,3,gold)+box(-5,-13,10,37,2,'#ff656a',ink,2.5),'-30 -28 60 56','arc-gift');
  }

  function badge(me) {
    return svg(art.tile(me),'-68 -68 136 144','arc-team');
  }

  // 어두운 동굴의 앞쪽과 멀리 보이는 산을 따로 그린다. 봉지와 탐험가는 화면에 맞춰 배치한다.
  function cave() {
    const left = shape('M0 0H430L300 85L264 134L225 141L174 240L208 281L284 328L339 408L442 460H0Z','#644757')+
      shape('M0 0H293L265 40L196 95L142 146L156 207L116 269L149 363L246 402L178 458H0Z','#483850')+
      shape('M0 265L64 228L122 323L60 379L0 356ZM166 122L240 74L194 115L178 177ZM134 425L177 344L276 368L320 420Z','#80585d')+
      shape('M0 0H250L209 52L201 29L156 65L99 57L35 126L0 114ZM0 382L83 321L73 364L130 418L139 450H0Z','#312c48')+
      shape('M139 0L164 66L173 23L223 64L251 0ZM28 0L63 100L74 56L127 0Z','#3b3048')+
      line('M14 284L60 252L86 277M145 411L187 360L219 370','#ad785f',4);
    const sky = box(0,0,1000,450,0,'#ffcc68','none')+
      art.beam(505,178,19,'#ffe599')+dot(505,178,69,'#fff9ce')+
      cloud(366,159,.85,'#fff1bb')+cloud(595,143,.66,'#fff1bb')+
      shape('M157 303L296 170L371 225L430 176L557 255L642 152L778 210L842 312V450H157Z','#e7a958')+
      shape('M157 303L367 211L468 290L590 234L663 260L825 193L842 312V450H157Z','#be8353')+
      shape('M154 220L357 309L398 269L518 340L657 267L805 234V450H154Z','#985f52');
    return svg(sky+left+groupMirror(left)+
        shape('M0 450V388L156 411L244 352L403 393L576 404L701 356L796 384L926 324L1000 386V450Z','#3e3046')+
        shape('M0 450L144 421L278 433L499 357L697 410L804 400L975 430L1000 416V450Z','#2e283e'),
        '0 0 1000 450','arc-scenery','none')+
      svg(art.explorer(),'-95 -86 217 200','cave-guide')+
      [[5,8,12],[95,11,17],[30,61,-23],[68,61,21],[12,77,16],[92,77,-15]].map(([x,y,a]) =>
        `<span class="cave-gem" style="left:${x}%;top:${y}%;transform:translate(-50%,-50%) rotate(${a}deg)">${svg(art.gem() + art.twinkle(18,-14,.8),'-28 -33 57 59')}</span>`).join('');
  }
  function groupMirror(left) {
    return art.group(left,'translate(1000 0) scale(-1 1)');
  }

  function burst(i=0) {
    const colors = [['#ff838c','#ffe052','#83faff'],['#70efdf','#ff97d4','#fff6c7'],['#fff1b4','#ffc14c','#ff7f9e']];
    return svg(art.spray(0,0,1,colors[i % 3]),'-54 -54 108 108','arc-flower');
  }
  function night() {
    const sky = box(0,0,1000,450,0,'#1e2857','none')+
      many(64,i=>dot((i*83+161)%991,(i*i*11+63)%276,1+i%3*.6,['#b5bcfd','#fff9b6','#7c9ef6'][i%3]))+
      art.glints([[228,101,.78],[445,84,.84],[646,52,.7],[893,166,.86],[372,171,.56],[786,127,.66]])+
      shape('M0 178Q135 148 269 189T601 169T1000 150V450H0Z','#363876')+
      shape('M0 232L170 155L278 210L426 249L638 158L793 205L896 141L1000 203V450H0Z','#554683')+
      shape('M0 201L106 236L183 218L341 252L489 196L637 246L726 228L879 175L1000 200V450H0Z','#292957')+
      box(0,263,1000,187,0,'#314989','none')+
      many(26,i=>line(`M${i*137%976} ${275+i*23%102}h${13+i*17%98}`,['#4065ad','#4760a4','#213871'][i%3],4));
    const houses = many(32,i=>{
      const x=i*34-10,y=216+i*27%31;
      return box(x,y,40,266-y,0,'#1b2046','none')+
        shape(`M${x-3} ${y}l23-15 21 15Z`,'#161b3e')+
        many(3,j=>box(x+6+j*10,y+5,5,7,1,(i+j)%3?'#ffc670':'#667ab9','none'))+
        ((i%4) ? '' : line(`M${x+12} 275h14m-19 10h23m-14 11h12m-5 11h8`,'#d9a073',3.3));
    });
    const dock = box(0,384,1000,66,0,'#151c37','none')+
      box(0,366,1000,23,0,'#323052','none')+
      many(15,i=>line(`M${i*74} 368l${i*8-54} 21`,'#222143',3))+
      line('M0 389H1000','#8e6887',5)+line('M0 410H1000M0 441H1000','#333659',3);
    return svg(sky+houses+dock,'0 0 1000 450','arc-scenery','none')+
      svg(dot(0,0,32,'#ffed9b')+dot(13,-10,30,'#1e2857')+star(16,-8,.33,'#fff7af',-10,'#fff7af'),
        '-35 -42 82 80','fw-moon')+
      `<div class="fw-static">${burst(1)}${burst(2)}</div>`;
  }

  function toySky() {
    return svg(box(0,0,500,250,0,'#a8e3fa','none')+
      cloud(69,127,1.36)+cloud(394,130,1.45)+cloud(193,89,.7,'#daf5ff')+
      shape('M0 152Q81 107 168 159Q280 98 373 166Q427 121 500 142V250H0Z','#d6f7fc')+
      shape('M0 0H90L6 227H0ZM101 0H145L68 224H23ZM480 0H500V39L440 200H404Z','#ffffff4d')+
      art.glints([[44,75,.96],[230,115,.7],[369,72,.94],[436,88,.8]]),'0 0 500 250','','none');
  }

  function meadow() {
    const ridge = cloud(171,64,1.14)+cloud(687,49,.84)+cloud(963,84,1.42)+
      shape('M0 144L98 64L139 93L220 44L341 103L436 72L548 114L741 68L832 115L931 65L1000 91V190H0Z','#8cd6b0')+
      shape('M0 103Q155 66 321 108Q452 42 575 102Q791 56 1000 108V175H0Z','#4fba89');
    const shrubs = many(41,i=>dot(i*25,123-i%4*6,25+i%3*4,['#3aa46f','#298e67','#60bc6c','#6abf7a'][i%4]))+
      many(32,i=>dot(i*33,126-i%3*8,19+i%4*3,['#9cd957','#6aca72','#6eb755'][i%3]));
    const park = shape('M0 114Q130 102 322 121T600 116T1000 114V450H0Z','#bdec83')+
      many(5,i=>shape(`M0 ${132+i*62}Q254 ${125+i*62} 580 ${136+i*62}T1000 ${133+i*62}v42Q665 ${188+i*62} 389 ${174+i*62}T0 ${180+i*62}Z`,i%2?'#c4ea7c':'#d7ec8f'))+
      many(56,i=>at((i*131)%970,142+((i*47)%286),.65+(i%4)*.15,line('M-7-5L-4 0M1-6L1-2M6 1L9-3','#80bf5b',2.6)))+
      many(20,i=>at((i*277)%978,140+(i*67)%310,.68,dot(0,0,4.8,paper)+dot(0,-1,2.6,gold)));
    const fore = shape('M0 428Q90 412 235 434T522 438T812 432T1000 408V450H0Z','#89d669')+
      many(13,i=>dot(i*19,449-i%4*4,20,['#4eb26a','#51af63','#389360'][i%3]))+
      many(9,i=>dot(843+i*23,454-i%3*6,24,['#50b263','#2d9c6c','#6fc760'][i%3]));
    const scene = svg(box(0,0,1000,450,0,'#9ae2ee','none')+ridge+shrubs+park+fore,
      '0 0 1000 450','arc-scenery','none');
    const fence = line('M8 0Q45 50 66 137M0 12Q34 42 53 166M54 228Q30 339 0 369M47 201Q30 276-2 346','#773939',7)+
      many(6,i=>at(5+i*10,11+i*24,1,box(-21,-10,49,21,3,'#ef7256',ink,2.4)+dot(13,0,2.8,'#a13926'),i===5?38:-21))+
      many(6,i=>at(54-i*10,224+i*24,1,box(-21,-10,49,21,3,'#ef7256',ink,2.4)+dot(13,0,2.8,'#a13926'),i===0?-16:24))+
      line('M58 168L64 178M38 167L28 174M64 199L73 191','#f19239',4);
    return scene+svg(fence,'0 0 93 382','zoo-fence','none')+
      '<div class="zoo-keeperbox">'+svg(art.ranger(),'-127 -145 207 292','zoo-keeper')+'</div>';
  }

  // 모든 베이스의 중심은 g-base.js BASEPOS와 같다. 관중석과 펜스는 그라운드 밖에 있다.
  function bleachers(defending) {
    const bank = (defending?'':shape('M0 0H1000V125H0Z','#8bdbff'))+
      shape('M0 15Q500-37 1000 15V143H0Z','#4279bc')+
      many(3,i=>line(`M0 ${i*19+33}Q500 ${i*19-24} 1000 ${i*19+33}`,'#214f87',12))+
      many(104,i=>{
        const x=i%52*20-10,y=Math.round((x-500)**2*.000115)+(i%7)*1.5+Math.floor(i/52)*17;
        return dot(x,y,4.6,['#ffdb62','#eadacf','#8acde8','#da6a60','#f9efd1'][i%5]);
      })+
      shape('M0 72Q500-2 1000 72V154H0Z','#24476b')+
      line('M0 73Q500-1 1000 73','#fce08f',5);
    if (!defending) return bank;
    return svg(box(0,0,1000,500,0,'#92deff','none')+
      cloud(211,121,1.25)+cloud(272,93,.9)+cloud(691,177,1.8)+cloud(902,303,1.2)+
      shape('M0 473L0 336L86 309L136 328L264 297L457 361L605 331L716 295L1000 351V488Z','#5db4b0')+
      at(0,368,1,bank)+shape('M0 453Q448 502 1000 453V500H0Z','#80ca69')+
      many(6,i=>at(52+i*183,327+(i%3)*8,1,line('M0 54V0','#3d5875',4)+path('M0 0L40 11L0 22Z',i%2 ? blue : '#fc5b62',ink,2))),
      '0 0 1000 500','base-fieldsvg','none');
  }
  function baseballField() {
    const chalk = '#ffefca';
    const base = path('M-26 6L0-10L26 6L0 22Z','#d5b787','#be7144',2.5)+path('M-26 0L0-15L26 0L0 15Z','#fff7de','#be7144',2.5);
    const field = box(0,0,1000,500,0,'#63bd68','none')+
      many(11,i=>shape(`M${i*140-303} 500L${i*70+94} 0h35L${i*140-233} 500Z`,'#7dc96d'))+
      many(43,i=>at(i*233%994+4,130+(i*197%367),.64,line('M-8-4L-4 0M4 0L9-5','#a2df8c',4)))+
      bleachers(false)+
      shape('M0 103Q500-29 1000 103V177H0Z','#79c76d')+
      many(10,i=>shape(`M${i*117-205} 178l42-67 34-3 -15 70Z`,'#71c26b'))+
      line('M0 103Q500-29 1000 103','#d9eff3',5)+
      path('M32 261L500 41L968 261L500 493Z','#e58247','#bf6635',2.5)+
      shape('M49 258L500 45L951 258L500 483Z','#f39952')+
      path('M209 258L500 112L791 258L500 405Z','#70c46a','#d7793e',4)+
      shape('M351 189L415 156L367 336L306 306ZM482 122L529 129L532 388L500 402L466 385ZM592 160L650 190L699 302L635 335Z','#8ad377')+
      line('M28 215L500 440L972 215',chalk,3.5)+
      line('M120 260L500 70L880 260','#ffce82',3)+
      oval(500,233,123,38,'#d48242')+oval(500,227,123,36,'#ef9958')+
      oval(500,221,94,24,'#f2a863')+box(469,222,62,7,2,chalk,'none')+
      oval(500,435,173,55,'#f39c56')+
      line('M424 400H365V472H424ZM576 400H635V472H576Z',chalk,3.6)+
      at(120,260,1.25,base)+at(500,70,.84,base)+at(880,260,1.25,base)+
      path('M475 424H525V444L500 461L475 444Z','#fffbe8','#cd7745',3)+
      many(28,i=> {
        const x=i*121%842+79, y=458-Math.abs(x-500)*.5+(i*13%19-11);
        return oval(x,y,4+i%3,2,'#d8864c');
      });
    return svg(field,'0 0 1000 500','base-fieldsvg','none');
  }
  function athlete(role) {
    const jersey='var(--jersey)', cap='var(--cap)', skin=role==='pitch'?'#f2bd89':'#ffcf9c';
    const capSide = role==='bat'? 1: -1;
    const head = oval(1,-29,36,35,'#472e39',ink)+
      oval(0,-28,32,29,skin,ink)+
      oval(-32,-24,7,9,skin,ink,3)+oval(32,-24,7,9,skin,ink,3)+
      at(3,-25,1,art.eyes(15)+art.cheeks(21,'#f79276')+art.smile)+
      at(0,-37,1,path('M-36 3Q-42-36 0-37Q43-37 36 4Z',cap)+
        path('M-18-1Q-17-36 0-37Q17-33 16-2Z',jersey,ink,2.7)+
        at(capSide*4,0,1,path('M-36-2Q-3-10 35-5Q55-3 43 6Q24 9 2 4L-36 5Z',cap))+
        star(0,-19,.28,gold,2,ink),capSide*6);
    const torso = path('M-26 40L-27 6L-13-6Q0-11 17-6L28 2L26 40Z',jersey)+
      path('M-13-4L1 9L14-4L1-1Z',cap,ink,2.6)+line('M0 9V33',ink,2.5)+dot(4,16,1.7)+dot(4,23,1.7)+
      box(-24,33,49,10,3,cap,ink,3)+box(-5,33,11,10,1,gold,ink,2);
    const legs=path('M-24 37H23L40 69L19 74L0 52L-17 74L-36 68Z',paper)+
      line('M-24 50L-30 62M24 48L33 64',cap,4)+
      box(-46,65,32,14,7,cap)+box(18,64,32,14,7,cap);
    const sleeve=(x,y,a)=>at(x,y,1,box(-10,-6,22,29,7,jersey)+line('M-9 15H9',cap,4),a);
    const palm=(x,y)=>dot(x,y,9,skin,ink,3);
    const throwArm=path('M22 7Q65 8 62-30L49-31L45-6L26-9Z',skin)+
      sleeve(24,3,-87)+palm(57,-28);
    const gloveArm=path('M-16 7L-32 26L-52 11L-48 1L-33 7Z',skin)+
      sleeve(-19,4,32)+at(-41,9,.37,art.mitt(),-39);
    const batArm=at(50,-8,.69,art.bat(),10)+
      path('M19 4L32 20L49 16L53 24L32 36L18 24M-18 0L-8 19L42 16L48 25L-7 35Q-32 29-28 13',skin)+
      sleeve(-23,6,-29)+palm(46,27)+palm(46,12);
    const moving = (cls,x,y,piece) => `<g transform="translate(${x} ${y})"><g class="${cls}">${piece}</g></g>`;
    const leg = box(-8,3,19,34,4,paper)+box(-9,29,29,14,6,cap);
    const arm = box(-7,-2,17,32,8,jersey)+palm(1,31);
    const player = role==='run' ?
      moving('rlg a',-13,33,leg)+moving('rlg b',13,33,leg)+moving('rar b',18,9,arm)+
        torso+head+moving('rar a',-20,9,arm) :
      legs+torso+head+(role==='pitch' ? gloveArm+throwArm : `<g class="swing-hands">${batArm}</g>`);
    return svg(oval(0,76,48,8,'#21373340')+player,'-77 -83 154 169','base-player');
  }

  function defenseGlove() {
    return svg(path('M-34 35L-9 132L58 126L28 34Z','#ffc692')+
      path('M-9 126L-17 97L56 88L61 132Z','var(--jersey)')+
      line('M-9 105L52 97','var(--cap)',6)+at(0,0,1,art.mitt(),-14),
      '-84 -79 168 204','base-glovesvg');
  }

  // 평범한 사람들 팀이 그린 오락실. 움직이는 도깨비는 배경과 별개의 조준 대상이다.
  function carnival() {
    const canvas = '#523379';
    const wheel = dot(0,0,118,'none','#8867c1',8)+dot(0,0,95,'none','#9a73d5',4)+
      many(10,i=>at(0,0,1,line('M0 0V-118','#8962bf',3)+
        at(0,-118,1,box(-12,-9,24,22,5,i%2?'#f8b48d':'#78dbe8','#825dba',3)+
          line('M-9-3H9','#ffefc6',7),-i*36),i*36))+
      line('M-60 144L0 0L58 144','#8052b3',12)+dot(0,0,20,'#ffe795','#8256ae',6)+
      star(0,-1,.45,'#c079bd');
    const tent=(x,y,s,c)=>at(x,y,s,
      line('M0-139V-72',canvas,4)+path('M0-137L48-124L0-108Z',gold,canvas,3)+
      path('M-128 7Q-43-20 0-99Q42-18 128 7Z',c,canvas,4)+
      shape('M-90 5Q-29-21 0-94Q-22-19-43 6ZM43 5Q24-18 0-94Q28-23 90 5Z',paper)+
      box(-116,7,232,92,1,'#533778',canvas)+
      many(7,i=>box(i*34-119,3,34,29,12,i%2?paper:c,canvas,3)));
    const lights = line('M0-22Q212 140 403-28','#7752af',4)+
      many(11,i=>{
        const x=i*39+8, y= -13+.75*x-.00194*x*x;
        return at(x,y,1,path('M-13 0H13L0 33Z',[gold,'#ff94c0','#56dfdc',paper][i%4],'#7151a3',2.7),(x-200)*-.15);
      });
    const bg = box(0,0,1200,360,0,'#b7abfd','none')+
      oval(605,382,493,292,'#d2c2ff')+oval(608,415,377,273,'#f0d3f6')+
      cloud(77,123,1.17)+cloud(905,91,.77)+cloud(777,183,1)+cloud(440,147,.65)+
      at(985,210,1,wheel)+
      shape('M0 206Q100 122 231 201T485 231Q529 172 697 232Q828 148 969 213T1200 193V352H0Z','#957bd0')+
      tent(80,257,1.21,'#e076ab')+tent(287,280,.83,'#69badd')+tent(1150,267,1.07,'#e076ab')+
      shape('M0 285Q56 256 110 275Q171 232 256 284Q327 253 400 276Q440 227 533 282Q575 257 642 282Q720 225 812 272Q851 241 944 270Q1016 229 1075 282Q1150 239 1200 266V343H0Z','#765ab7')+
      lights+at(1200,0,1,art.group(lights,'scale(-1 1)'))+
      art.glints([[279,125,.73],[660,30,.94],[824,105,.78],[1082,136,.84],[421,79,.76],[736,99,1.08],[190,156,.79]])+
      box(-5,296,1210,78,6,'#473771',ink,4)+box(-5,298,1210,17,3,'#ffb557',ink,4)+
      many(38,i=>dot(8+32*i,336,7,'#fff5ad','#f6ac5a',3));
    return svg(bg,'0 0 1200 360','gun-scene','none');
  }
  function keyboardHands() {
    const skin='#ffc492';
    const palm=path('M-31 79L-29 18L-41-15Q-44-25-37-27Q-32-29-25-18L-23-33Q-21-42-15-42Q-8-42-8-34L-7-44Q-4-56 4-50Q10-48 9-36L10-27Q10-41 17-39Q26-39 25-28L27 3L34-5Q44-17 51-8Q55-2 50 6L27 37L31 79Z',skin)+
      line('M-25-18L-20-3M-8-33L-6-14M10-28L10-12M27 3Q20 9 17 18','#ce7547',3)+
      box(-36,38,71,31,8,blue)+line('M-29 52H27','#87caff',5);
    return svg(at(89,52,1,palm,14)+at(279,52,1,art.group(palm,'scale(-1 1)'),-14),
      '0 0 368 120','gun-hands');
  }

  // 공통 점수표와 기획서의 다음 단계 버튼을 한 화면에 둔다.
  function result(overlay, id, details = {}) {
    overlay.classList.add('camp-result');
    overlay.setAttribute('role','region');
    overlay.setAttribute('aria-labelledby','camp-ending');
    const get = sel=>overlay.querySelector(sel);
    const title=get('h3'), stats=get('.result-grid'), record=get('.newrec'),
      guest=get('.guestnote'), buttons=get('.btnrow'), again=get('#go-again');
    title.id='camp-ending';
    title.textContent=title.textContent.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u,'');
    const sheet=document.createElement('div');
    sheet.className='camp-sheet';
    sheet.innerHTML=`<div class="camp-award">${art.poster(id)}<div class="camp-verdict"></div></div>
      <div class="camp-tally"></div>`;
    const award=sheet.querySelector('.camp-verdict'), tally=sheet.querySelector('.camp-tally');
    award.append(title);
    if (details.detail) {
      const p=document.createElement('p');
      p.textContent=details.detail;
      award.append(p);
    }
    if (record) {
      record.replaceChildren(record.querySelector('span'));
      record.insertAdjacentHTML('afterbegin',svg(star(0,0,1,gold,8,ink),'-36 -36 72 72'));
      award.append(record);
    }
    if (guest) {
      const label=guest.querySelector('.gt');
      label.firstChild.textContent=label.firstChild.textContent.replace('⏱ ','');
    }
    buttons.querySelector('#go-sel').textContent='작품관';
    tally.append(stats);
    if (details.pick && !again.disabled) {
      const row=document.createElement('div');
      row.className='camp-replay-pick';
      row.setAttribute('role','group');
      row.setAttribute('aria-label','난이도 골라서 시작하기');
      details.pick.forEach((item,i)=>{
        const b=document.createElement('button');
        b.className='zoo-dchip';
        b.textContent=item;
        b.dataset.d=i;
        b.setAttribute('aria-pressed',String(i===details.index));
        b.onclick=()=>details.select(i);
        row.append(b);
      });
      award.append(row);
    }
    if (details.next && !again.disabled) {
      const next=document.createElement('button');
      next.className='btn primary';
      next.id=details.next.id;
      next.textContent=details.next.label || '다음 단계';
      next.onclick=details.next.go;
      again.classList.remove('primary');
      buttons.prepend(next);
    }
    if (details.store) {
      const store=document.createElement('button');
      store.className='btn';
      store.id='gun-eshop';
      store.textContent='상점';
      store.onclick=details.store;
      buttons.insertBefore(store,get('#go-sel'));
    }
    tally.append(buttons);
    if (guest) sheet.append(guest);
    overlay.replaceChildren(sheet);
    for (const el of overlay.parentElement.children) {
      if (el!==overlay) el.inert=true;
    }
  }

  window.STUDENT_STAGE = Object.freeze({ result, carnival, keyboardHands, baseballField, bleachers, athlete, defenseGlove, meadow, toySky, gift, badge, cave, night, burst, mount, intro });
})();
