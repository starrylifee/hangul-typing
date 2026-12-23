/* 학생 기획 게임의 원화. 표지와 무대가 같은 그림을 크기별로 나눠 쓴다.
   각 부품은 (0,0)을 중심으로 그린다. 학생이 입력한 문자열은 이곳에 넣지 않는다. */
(function () {
  'use strict';

  const ink = '#202d42', paper = '#fffaf0', gold = '#ffd349', red = '#fe5860', blue = '#3876ed';
  const paint = (fill, stroke, w) => `fill="${fill}" stroke="${stroke}" stroke-width="${w}"`;
  const path = (d, fill = 'none', s = ink, w = 4) => `<path d="${d}" ${paint(fill,s,w)}/>`;
  const shape = (d, fill) => path(d, fill, 'none', 0);
  const line = (d, s = ink, w = 4) => path(d, 'none', s, w);
  const box = (x,y,width,height,rx,fill,s = ink,w = 4) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" ${paint(fill,s,w)}/>`;
  const oval = (cx,cy,rx,ry,fill,s = 'none',w = 4) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${paint(fill,s,w)}/>`;
  const dot = (x,y,r,c = ink,s,w) => oval(x,y,r,r,c,s,w);
  const group = (content,t = '',attrs = '') => `<g transform="${t}" ${attrs}>${content}</g>`;
  const at = (x,y,k,content,a = 0) => group(content, `translate(${x} ${y}) rotate(${a}) scale(${k})`);
  const many = (n,f) => Array.from({length:n},(_,i) => f(i)).join('');
  const svg = (content, view, cls = '', fit = 'xMidYMid meet') =>
    `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" aria-hidden="true" focusable="false" viewBox="${view}" preserveAspectRatio="${fit}" stroke-linejoin="round" stroke-linecap="round">${content}</svg>`;
  const word = (x,y,text,size,fill = ink) =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" fill="${fill}" font-family="Pretendard, sans-serif" font-weight="900">${text}</text>`;
  const twinkle = (x,y,k = 1,c = '#fff',a = 0) =>
    at(x,y,k,shape('M0-17Q2-2 13 0Q2 2 0 17Q-2 2-13 0Q-2-2 0-17',c),a);
  const starD = 'M-5-29Q0-39 5-29L12-14L28-13Q41-12 31-3L19 9L23 25Q25 36 15 30L0 21L-15 30Q-25 36-23 25L-19 9L-31-3Q-41-12-28-13L-12-14Z';
  const star = (x,y,k=1,c=gold,a=0,s=ink) => at(x,y,k,path(starD,c,s,3.8)+line('M-8-10L-4-18M-16-9L-15-9','#fff9d0',4),a);
  const heartD = 'M0 28C-9 23-31 7-31-10C-31-30-9-34 0-19C9-34 31-30 31-10C31 7 9 23 0 28Z';
  const heart = (x,y,k=1,c='#ff5164',a=0) =>
    at(x,y,k,path(heartD,c,ink,4)+line('M-22-12Q-21-19-16-19','#fff',5),a);
  const cloud = (x,y,k,c = '#fffbea') => at(x,y,k,shape('M-48 6Q-50-4-35-4Q-36-23-14-19C-4-46 32-37 30-13Q46-14 45-2Q63-5 63 6Z',c));
  const beam = (x,y,n,c) => many(n,i=>at(x,y,1,shape('M0 0L-65-760H65Z',c),i*360/n));
  const confetti = (x,y,a,c = paper,k=1) => at(x,y,k,shape('M-8-11H1Q9-5 9 9H1Q0-2-8-11',c),a);
  const glints = (r, c) => r.map(([x,y,k,a]) => twinkle(x,y,k,c,a)).join('');
  const eye = (x,y,rx=4,ry=6) => oval(x,y,rx,ry,ink)+dot(x-1,y-ry*.33,rx*.34,'#fff');
  function cheeks(space=20,c='#ff937f') {
    return oval(-space,6,6.5,3.6,c)+oval(space,6,6.5,3.6,c);
  }
  const eyes = (s = 16) => eye(-s,0)+eye(s,0);
  const smile = line('M-6 3Q0 12 6 3',ink,3.3);
  const mouth = path('M-10 3Q0 5 10 3C10 24-10 24-10 3Z','#ff7474',ink,3.3);
  const wing = (x,y,k,tilt) => at(x,y,k,path('M0-10Q-11-24-26-22Q-41-21-30-7Q-44-4-33 6Q-39 17-24 16Q-11 17 1 7Z',paper)+line('M-30-7L-21-4M-33 6L-23 5',ink,3),tilt);

  // 판뒤집기. 기획서의 빨강·파랑을 유지하고 두 편에 다른 표정을 줬다.
  function tile(me,face=true) {
    const c = me ? red : blue;
    const bg = me ? '#bd3044' : '#2346ad';
    return box(-62,-51,124,122,21,bg,ink,5)+box(-62,-62,124,121,21,c,ink,5)+
      line('M-50-27V-37Q-50-50-37-50H9M22-50H29',me?'#ffadb1':'#90dbff',6)+
      line('M36 49Q52 49 52 31',bg,5)+
      (face ? (me ? at(0,-1,1.48,cheeks(24,'#ff9993')+eyes(18)+mouth) :
        at(0,-1,1.46,box(-32,-10,64,23,11,'#17284e',ink,2)+
          line('M-18-2V6M18-2V6','#96f5ff',5)+line('M-5 19L5 19',ink,3))) : '');
  }
  function flip() {
    const sw = 'M-56-69Q-10-107 64-91L57-109Q54-118 62-114L105-77L46-55Q37-52 41-60L49-74Q-5-92-56-69Z';
    return shape('M0 0H315L187 300H0Z','#9bcffb')+shape('M352 0H600V300H228Z','#ff9a99')+
      beam(300,150,14,'#ffffff32')+
      at(52,235,.45,tile(false,false),20)+at(525,60,.5,tile(true,false),-22)+
      at(317,146,1.06,path(sw,'#fff',ink,3.5),-10)+at(283,155,1.06,path(sw,paper,ink,3.5),170)+
      at(184,163,1.12,tile(false),-15)+at(404,130,1.17,tile(true),13)+
      at(294,148,.92,path('M-3-35L-36 5L-7 4L-16 37L26-10L-3-7L10-35Z',gold,ink,4),9)+
      star(83,62,.57,gold,-19)+star(507,239,.65,gold,20)+
      glints([[98,123,.92],[228,49,.5],[494,112,.7],[432,242,.89],[281,180,.48]]);
  }

  // 과자 캐기. 들쭉날쭉한 봉지, 호미와 동굴이 보이는 탐험가.
  const bagColors = [['#7ce4ff','#1ba6d7'],['#ff9a45','#ea5a32'],['#6fe2a5','#1f9e84'],
    ['#ff7877','#d74355'],['#ffdf50','#f09d29'],['#bcabfb','#9668da']];
  function pouch(i, flavor=i%5) {
    const [c,d] = bagColors[i%6];
    const top = 'M-50-56l10 6 10-6 10 6 10-6 10 6 10-6 10 6 10-6 10 6 10-6';
    const icon = [
      oval(0,0,16,20,'#ffd25a',ink,3)+line('M-6 3L-1 6M8-5L9-3M-7-8L-6-9','#db862c',3),
      path('M-21 9Q5 8 10-18L19-15Q20 20-17 18Z',gold,ink,3)+line('M10-13L16-11',ink,3),
      path('M-21-9Q-4-24 15-10C26-1 13 15-2 15Q7 2-2 1Q-16 8-21-9Z','#ff9e6a',ink,3)+dot(-11,-7,3)+line('M4-9L1-4M12-3L7-1',ink,3),
      at(0,0,.58,star(0,0,1,gold,10)),
      dot(0,0,18,'#bd713d',ink,3)+dot(-7,-3,3)+dot(5,7,3)+dot(4,-10,2.6)+dot(-8,9,2)
    ][flavor];
    return path(top+'Q43 0 50 56l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6Q-43 0-50-56Z',c,ink,4)+
      shape('M-45 4Q-18-20 45-7L47 26Q18 11-44 26Z',d)+
      line('M-44-40H44M-44 40H44',d,4)+line('M-34-30L-34-19','#fff9cf',6)+
      at(0,-12,1,dot(0,0,25,paper,ink,3)+icon,-13)+
      line('M-29 26H25',paper,8)+twinkle(32,-18,.59);
  }
  function gem(k=1) {
    return at(0,0,k,path('M-24-6L-14-19H14L24-6L0 23Z','#3ccdf7',ink,3.6)+
      shape('M-22-6H22L0-17Z','#cbfffd')+shape('M7-6L0 19L22-6Z','#3880d6')+
      shape('M-7-6L0 17L-3-6Z','#fff')+line('M-19-6H19',ink,2.1));
  }
  function explorer() {
    const hat = path('M-59-24C-59-95 57-99 58-24Z','#ff9b26',ink,5)+
      path('M-25-70Q-10-85 20-76L28-27L-28-26Z',gold)+
      box(-60,-40,116,17,6,'#704548')+
      path('M-70-33Q0-21 67-35Q88-31 70-19Q10-2-68-15Q-91-24-70-33Z','#ffc337',ink,4.4)+
      dot(8,-41,22,'#455068',ink,4)+dot(8,-42,15,'#fff1a9',ink,3)+
      line('M-1-44Q1-51 8-51','#fff',5)+line('M-42-45Q-40-54-34-56','#ffed9f',6);
    const tool = box(-8,-51,16,117,7,'#ca7651')+
      path('M-25-51Q5-74 46-42Q24-48 19-28L14-6Q6-19 7-37Q-5-47-25-40Z','#bbd1d5')+
      line('M-3-53Q8-54 19-50','#fff',4);
    return box(-68,48,57,62,11,'#b56138')+path('M-47 115Q-49 42 1 42T48 115Z',gold,ink,5)+
      line('M-33 64L-28 104M21 64L16 103','#7b523b',10)+
      path('M-35 52Q-10 83 39 48L53 62L24 60L-4 84Z','#f4654d')+
      at(75,58,1,tool,17)+oval(57,84,17,15,paper,ink,4)+
      oval(-3,10,57,49,'#584235',ink,5)+oval(-55,9,13,14,'#ffbd82',ink,4)+
      path('M-37-22Q53-51 54 11C59 60-40 68-40 18L-32 9Q-21-2-37-22Z','#ffdaab')+
      at(13,13,1.1,cheeks(25)+eyes(17)+mouth)+hat;
  }
  function dig() {
    return beam(314,76,15,'#fff4a1')+
      shape('M0 218L180 114L266 199L422 96L600 186V300H0Z','#eaaa5f')+
      shape('M0 290L92 164L240 212L452 147L600 253V300H0Z','#c88355')+
      shape('M0 0V300H600V0ZM42 226L143 77L263 15L386 23L503 95L549 204L455 300H147Z','#604252')+
      shape('M0 0H208L149 62L103 66L55 178L0 189ZM600 2L526 30L536 99L600 155Z','#886052')+
      shape('M0 300V224L70 195L156 242L231 300ZM600 300H383L456 245L527 185L600 223Z','#453347')+
      at(295,183,1.25,explorer(),-4)+
      at(143,177,1.1,pouch(0),-18)+at(482,139,.95,pouch(1),18)+
      at(204,61,.65,pouch(2),18)+at(522,237,1.12,gem(),12)+at(77,245,.92,gem(),-16)+
      glints([[74,78,1.1],[464,62,1.25],[238,181,.9],[168,264,.86],[532,182,.94],[408,105,.7]]);
  }

  // 폭죽 놀이. 원뿔 모자와 흰 사선을 쓴 폭죽, 동그란 파랑 폭탄.
  function spray(x,y,r,palette) {
    const ray = (i,len,c,w,off=0) => at(x,y,r,line('M0-'+len+'v-16M0-'+(len+24)+'v-4',c,w),i*30+off);
    return many(12,i=>ray(i,20,palette[i%3],4.5)+ray(i,7,palette[(i+1)%3],2,15))+dot(x,y,4*r,'#fff7ce');
  }
  function rocket(c = '#fc556c', face=false) {
    return path('M-23 13Q-51 29-45 55L-19 46M23 13Q51 29 45 55L19 46',gold)+
      box(-15,43,30,15,5,'#62708d')+box(-27,-36,54,84,12,paper)+
      shape('M-25-33H25V-19L-25 3ZM-25 21L25-1V18L-25 40ZM-8 46L25 33Q25 46 17 46Z',c)+
      path('M-38-27L-7-72Q0-81 7-72L38-27Q0-20-38-27Z',c)+
      line('M-18-38L-6-56','#fff4d6',5)+
      (face?dot(0,-1,26,gold,ink,3.5)+at(0,-2,.68,eyes(16)+cheeks(24)+mouth):star(0,4,.54,gold,0,ink));
  }
  function fireBomb() {
    return line('M1-31Q17-38 14-55Q10-76 28-71',ink,10)+line('M1-31Q17-38 14-55Q10-76 28-71','#ce8358',5)+
      star(33,-71,.37,'#ff7258',18)+box(-13,-54,26,21,4,'#668197')+
      dot(0,0,45,'#83e8ff',ink,4)+path('M-40-19Q-32-36-16-39L43 6Q40 19 30 30Z',paper,'none')+
      path('M-43-2L16 40Q-7 49-28 33Z',paper,'none')+line('M-19-14L-9-7M19-14L9-7M-6 8L6 8',ink,5);
  }
  function fire() {
    const c = ['#ff8f87','#ffdc55','#80edff'];
    return shape('M0 244Q80 215 171 248T358 251T600 225V300H0Z','#414491')+
      shape('M0 268Q64 223 126 273T272 270T403 261T600 238V300H0Z','#111c42')+
      spray(145,100,1.88,c)+spray(413,171,2.12,['#63d7ff','#c6adff','#fff3b1'])+spray(482,52,.8,c)+
      path('M233 217Q218 267 156 300H235Q247 271 254 224','#ffc331','none')+
      shape('M249 221Q236 264 210 274Q225 252 231 208','#fff9d3')+
      at(293,145,1.57,rocket('#ff4565',true),33)+at(117,225,.75,rocket('#ffb936'),-15)+
      at(490,226,.8,fireBomb(),23)+glints([[53,179,1],[202,190,.8],[345,218,.9],[539,119,.8],[241,51,.78],[358,61,.66],[68,27,.42]])+
      star(382,72,.43,gold,-16,'#ffe7af')+star(548,189,.34,gold,6,'#ffe7af');
  }

  // 낱말 뽑기. 둥근 유리 캡슐 안의 일곱 인형.
  function doll(id) {
    const head = (c) => oval(0,0,32,28,c,ink);
    const face = at(0,0,.82,cheeks(24)+eyes()+smile);
    switch(id) {
      case 'cat':
        return path('M-32 1L-29-32Q-29-37-24-34L-9-25Q1-26 10-24L25-34Q31-37 31-30L33 1Q35 26 1 26Q-33 27-32 1Z','#ffc059')+
          line('M0-23V-16M-10-22V-17M10-22V-17','#e67748',4)+
          line('M-27 6L-39 1M-26 12L-37 13M27 6L39 1M26 12L37 13',ink,2.8)+
          at(0,0,.8,eyes()+path('M-4 3H4L0 7Z',ink)+line('M0 6Q-3 17-10 10M0 6Q3 17 10 10',ink,3));
      case 'dog':
        return head('#ffe3ad')+at(-31,-9,.92,oval(0,0,11,18,'#b97046',ink),20)+
          at(31,-9,.92,oval(0,0,11,18,'#b97046',ink),-20)+
          oval(0,9,13,11,paper)+oval(0,5,6,4,ink)+at(0,-2,.8,eyes())+line('M-4 12Q0 16 4 12',ink,2.6);
      case 'rabbit':
        return path('M-20-14C-40-54-10-66-6-18H6C10-66 40-54 20-14C45 0 31 29 0 29C-31 29-45 0-20-14Z',paper)+
          line('M-16-35L-14-25M16-35L14-25','#ffaeac',5)+at(0,3,.93,face);
      case 'fish':
        return path('M27-6L39-16L39 15L26 6C6 35-27 19-35-1C-22-29 9-26 27-6Z','#72dff5')+
          line('M1-19Q16-4 1 17M16-3L14 4',ink,3)+eye(-15,-3)+oval(-16,7,6,3,'#ff927d');
      case 'star': return star(0,0,1.08,'#ffde58')+at(0,2,.85,face);
      case 'clover':
        return path('M-3-19C-21-51-52-22-22 0C-51 20-22 50 0 19C22 50 51 20 22 0C52-22 21-51 3-19Z','#70dc96')+face;
      default: return path(heartD,'#ff7995')+at(0,-5,.82,face);
    }
  }
  function capsule(id,c = '#ffeda3') {
    return dot(0,0,48,c,ink,4)+path('M-42 17Q-1 49 43 12Q36 47-2 46Q-31 46-42 17Z','#14264725','none')+
      at(0,3,.96,doll(id))+line('M-36-15Q-32-27-22-33M-13-36L-11-37','#fff',5);
  }
  function claw() {
    const tongs = line('M0-81V-34',ink,10)+line('M0-81V-34','#829bb1',4)+
      line('M-8-30Q-67-4-31 34M8-30Q67-4 31 34',ink,14)+line('M-8-30Q-67-4-31 34M8-30Q67-4 31 34','#bfdce6',6)+
      box(-18,-50,36,31,8,'#fc606e')+dot(0,-34,6.5,gold,ink,3);
    return many(17,i=>line('M'+(i*56-300)+' 300l300-300','#ffdae47a',23))+
      box(155,-96,290,440,29,'#ff7f9e',ink,5)+box(172,-90,256,296,12,'#a4dff6',ink,4)+
      shape('M176 0H235L174 108V67ZM247 0H284L175 187V122Z','#cdf5ff')+
      cloud(367,68,.87,'#def4ff')+at(219,154,.9,capsule('cat','#fff0b6'),-10)+
      at(379,154,.86,capsule('dog','#ffc5ad'),8)+at(296,166,.78,capsule('clover','#d1f5a5'),12)+
      at(300,78,1.24,capsule('rabbit','#ffc2d3'),-10)+at(300,64,1.33,tongs)+
      box(166,213,266,42,10,'#ffdb5b')+box(195,271,94,44,7,'#ec444f')+box(203,279,79,33,2,'#5d383b')+
      box(372,271,34,10,4,ink)+box(198,224,44,17,8,'#e79535')+
      line('M220 229L211 195',ink,10)+dot(209,193,13,'#3b4353',ink)+dot(205,188,4,'#fff')+
      oval(344,234,16,10,'#ff6d75',ink,3)+oval(391,234,16,10,'#59cfb2',ink,3)+
      at(128,177,1.11,capsule('star','#fff0a2'),-15)+at(460,113,1.13,capsule('heart','#ffd7e9'),16)+
      at(501,235,.78,capsule('fish','#b1eff8'),-12)+star(102,67,.65,gold,-10)+
      glints([[63,128,.83],[112,255,.84],[515,46,.9],[548,173,1.31],[343,193,.55],[234,106,.81]]);
  }

  function liveBomb() {
    return line('M12-37Q10-82 31-68T64-69',ink,13)+
      line('M12-37Q10-82 31-68T64-69','#e79948',6)+
      path('M61-66L45-80L58-78L57-96L69-82L82-91L80-76L97-71L79-65L86-48L69-54L61-43L60-57L41-53Z','#ff5545',ink,3)+
      star(68,-69,.43,gold,13,'#ffde59')+
      at(11,-47,1,box(-17,-17,36,30,7,'#697b99')+line('M-8-8V0','#aacee2',5),14)+
      dot(0,0,56,'#344369',ink,5)+
      shape('M-52 8Q-39 39-9 35Q43 36 50-16Q62 11 39 36Q24 55-8 53Q-42 50-52 8Z','#253050')+
      line('M-42-16Q-39-27-31-32M-22-38L-19-39','#a6caff',7)+
      at(3,-5,1.37,oval(-15,0,5.3,8.4,paper)+oval(15,0,5.3,8.4,paper)+
        oval(0,11,4,5,ink)+cheeks(22,'#f78179'));
  }
  function bomb() {
    const pad = (n,c) => box(-36,-29,72,72,11,'#d7883e')+box(-36,-36,72,70,10,c)+
      line('M-26-15V-24H-10','#fff',5)+word(0,14,n,43);
    return beam(293,160,13,'#ffe281')+
      at(122,145,1.13,pad('?',paper),-13)+at(462,197,1.25,pad('!',paper),15)+
      at(220,58,.73,pad('?',gold),15)+at(163,251,.76,pad('!',gold),9)+
      at(295,186,1.63,liveBomb(),-6)+
      at(455,65,.68,shape('M0 0Q-6 24 18 36Q51 34 43 3Q40-7 31-11L17-29Q0-12 0 0','#6ad9ff'),23)+
      line('M89 68L69 49M123 54L120 35M69 90L49 81M517 140L542 127M503 116L515 97',ink,5)+
      star(509,64,.5,paper,12)+star(73,238,.49,'#ff8a75',-14)+
      glints([[218,85,.87],[493,266,1.3],[365,106,.96],[426,253,.88],[163,80,1]]);
  }

  // 동물들은 오른쪽으로 달린다. 작은 크기에서도 얼굴과 종이 구분되도록 그린다.
  function tigerHead() {
    return dot(-29,-26,14,'#fa8e38',ink)+dot(29,-26,14,'#fa8e38',ink)+
      dot(-29,-26,7,'#954128')+dot(29,-26,7,'#954128')+
      oval(0,0,43,37,'#ffa031',ink,4)+
      shape('M-42-10L-29-6L-42-2M-41 5L-30 7L-39 13M41-10L29-6L42-2M41 5L30 7L39 13M-4-36L0-21L5-36M-20-34L-13-21L-11-34M12-35L14-22L20-34',ink)+
      oval(0,19,25,16,paper)+cheeks(24,'#f68365')+
      at(0,-2,1,eyes(17)+path('M-5 5H5L0 9Z',ink,ink,2)+
        path('M-9 13Q0 16 9 13Q9 25 0 25Q-8 25-9 13Z','#fa6769',ink,2.6));
  }
  function turtle() {
    return path('M-24 9Q-38 21-27 24Q-21 26-15 14M3 12Q3 26 12 25Q19 24 14 10','#a6db5b',ink,3.6)+
      path('M0 11Q14 15 33 5C56 4 46-30 26-23Q15-18 20-8L5-4Z','#abdf68',ink,3.5)+
      path('M-37 8C-35-29 13-30 19 9Z','#55b878',ink,3.5)+
      line('M-24 5L-18-9L-4-9L3 2M-4-9L-3-17M-17-10L-20-16M3 2L14-1M-23 3L-33-3','#29735d',3)+
      box(-39,5,61,10,4,'#ffda74',ink,3)+eye(32,-13,2.6,3.5)+
      line('M37-6Q39-4 42-6',ink,2.5)+oval(26,-7,3.5,2.4,'#ff9780');
  }
  function tiger() {
    return line('M-35 18Q-68 33-71 10T-84-12',ink,16)+line('M-35 18Q-68 33-71 10T-84-12','#ff9e30',9)+
      line('M-73 1L-66-1M-73 13L-66 10',ink,4)+
      path('M-45 6L-65 2Q-82 1-73 14L-48 33L-33 45Q-21 50-18 36L13 29Q30 43 42 32L63 18Q73 3 56 2L27 8C12-7-26-19-45 6Z','#ff9b31')+
      path('M-48 32Q-30 2 18 21L-10 36L-28 34Q-33 29-48 32Z',paper,'none')+
      line('M-36 2L-32 10M-25-2L-22 8',ink,5)+at(17,-14,1,tigerHead(),7);
  }
  function fence() {
    return box(0,0,162,18,6,'#d04f42')+box(0,45,162,15,5,'#ac3e39')+
      many(4,i=>at(19+i*39,16,1,path('M-15 63V-35L0-50L15-35V63Z','#ec6452',ink,3.5)+
        line('M-6-31V-9','#ffb674',5)+dot(0,6,3)+dot(0,36,3),i===3?13:0));
  }
  function zoo() {
    const hill = 'M0 162Q93 31 230 153T477 133Q562 70 600 118V300H0Z';
    return cloud(222,65,.95)+cloud(477,116,1.4)+dot(420,74,45,'#fff398')+
      shape(hill,'#75c680')+shape('M0 147Q137 181 274 151Q470 117 600 175V300H0Z','#b9e676')+
      shape('M0 242Q287 184 600 239V300H0Z','#ffe099')+
      at(-54,102,1,fence(),-10)+at(536,106,1,fence(),14)+
      oval(320,238,98,10,'#9e734437')+oval(135,257,50,6,'#9e734437')+
      line('M129 116H176M110 134H149M175 210H228M432 149H467',paper,6)+
      at(311,153,1.62,tiger(),-10)+at(110,217,1.25,turtle(),-7)+
      at(478,196,1.17,oval(0,20,23,23,paper,ink)+oval(17,32,14,9,paper,ink)+
        oval(-24,36,14,9,paper,ink)+at(6,-4,1,doll('rabbit'),-10),14)+
      star(126,72,.7,gold,-12)+glints([[197,97,1],[390,48,.98],[406,221,.92],[517,176,.85]])+
      line('M89 284L75 274M99 281L103 268M522 277L529 264M516 278L505 268','#69974b',4);
  }

  function ball(face=false,c='#fffef2') {
    const seam = line('M-46-42Q-13 0-46 42','#d74351',3)+
      many(7,i=>at(-29-1.3*(i-3)**2,(i-3)*11,1,line('M-5-3L0 1L5-3','#dc4a55',2.6),14*(i-3)));
    return dot(0,0,62,c,ink,4.5)+
      shape('M-59 6Q-35 54 10 43Q45 38 58-12Q66 35 22 56Q-46 75-59 6Z','#d9e2f0')+seam+at(0,0,1,seam,180)+
      (face ? at(0,-3,1.12,cheeks(18,'#ffbbb4')+eyes(14)+mouth):'');
  }
  function bat() {
    return path('M-9 79L-19-72Q-17-89 0-88Q17-89 19-72L9 79Z','#efa454',ink,4)+
      line('M-11-58Q-12-79 3-78M-9-40L-9-50','#ffeab3',6)+
      box(-10,27,20,52,4,blue)+line('M-7 41L7 34M-7 55L7 48M-7 69L7 62','#9ddaff',4)+box(-16,74,32,11,5,'#efae60');
  }
  function mitt() {
    return path('M-37 49C-39 27-66 3-57-21Q-51-36-30-11L-30-50Q-27-66-10-56Q6-73 17-57Q40-65 42-40Q58-45 59-25C64-4 47 21 37 41L37 56Z','#cd703a',ink,4)+
      path('M-20 2C-4-25 36-25 35-5L24 31L-15 37Q-19 12-35-8Z','#f39853','#a24a2d',3)+
      line('M-10-55L-8-23M17-57L13-25M42-40L36-18M-28-9L-14 7M-20 32Q-1 22 27 29',ink,3.4)+
      line('M-25-35Q10-52 47-27M-20-45L-11-31M-1-48L5-35M25-44L21-30M41-35L34-23','#ffca6d',4.5)+
      box(-39,32,77,26,6,'#bd582e')+box(-21,37,41,15,5,paper,ink,3)+star(0,44,.16,red,0,red);
  }
  function base() {
    return cloud(82,118,1.75)+cloud(460,82,1.18)+cloud(301,124,.95)+
      shape('M0 139Q300 235 600 139V300H0Z','#fffbe6')+
      shape('M0 152Q300 240 600 152V300H0Z','#3774bf')+
      shape('M0 186Q300 258 600 186V300H0Z','#71cf76')+
      shape('M43 300L300 219L559 300H480L300 246L119 300Z','#ffa96d')+
      line('M42 144V40M536 156V54',ink,4)+path('M43 39L103 56L43 76Z',red,ink,3)+path('M536 53L588 69L536 87Z',blue,ink,3)+
      at(443,155,1.24,bat(),28)+at(147,179,1.09,mitt(),-22)+
      line('M145 61L305 138M121 73L217 118','#fffcef',10)+
      at(301,138,1.43,ball(true),-16)+
      star(196,49,.55,gold,-12)+star(373,237,.51,gold,23)+
      glints([[82,189,.82],[399,86,.84],[187,112,.6],[245,236,1],[512,153,.85],[355,43,.65]]);
  }
  function card(c,answers) {
    return dot(0,6,81,ink,ink,4)+dot(0,0,81,paper,ink,4)+dot(0,0,72,paper,c,5)+
      word(0,-34,answers[0],22,'#a84422')+word(-33,1,answers[1],18,'#116852')+
      word(29,4,answers[2],24,'#255db9')+word(-24,32,answers[3],17,'#814384')+word(15,50,answers[4],17,'#286854');
  }
  function back() {
    return dot(0,0,67,'#2751a2',ink,4)+dot(0,0,56,'#4284ca','#c4edff',3)+
      line('M-49 0H49M0-49V49M-33-33L33 33M33-33L-33 33','#8bd3f0',3)+
      star(0,0,1.33,gold,0,ink)+at(0,1,.75,eyes()+smile);
  }
  function doble() {
    const lens = box(-11,29,22,63,9,'#ff7846',ink,4)+
      dot(0,0,40,'#d5f6ff',ink,5)+dot(0,0,33,'#fbffff','#7acafa',4)+
      at(0,0,1,word(0,10,'아이',31,'#255db9'),34);
    return many(10,i=>line('M'+i*68+' 0v300','#ffffff1c',34))+
      at(91,110,.78,back(),-17)+at(511,187,.74,back(),19)+
      at(197,154,1.16,card('#ff856d',['놀이','미아','아이','머리','오리']),-11)+
      at(386,137,1.2,card('#3d98ce',['모녀','허리','아이','아빠','나비']),10)+
      at(235,142,.98,lens,-34)+line('M398 164Q415 172 446 162',blue,5)+
      star(468,52,.65,gold,18)+star(108,237,.54,paper,-17)+
      glints([[91,49,.8],[150,49,.64],[321,45,.78],[506,264,.92],[486,111,.85],[351,251,.9]]);
  }

  // 평범한 사람들의 빨간 도깨비. 날개와 가슴의 하트는 학생 그림에 있던 모양이다.
  function monster() {
    const fin = path('M41 9Q75-26 97-18Q76-7 91 9Q75 5 75 24Q63 14 53 34Z','#ec4950')+
      line('M56 18L78-6','#ad2d42',3.5);
    const horn = path('M17-38Q43-41 50-72Q64-40 43-18Z','#ffce6b')+
      line('M39-43L49-36M46-54L52-51','#dd7946',3.6);
    return fin+group(fin,'scale(-1 1)')+
      line('M30 43Q67 63 74 39',ink,10)+line('M30 43Q67 63 74 39','#e54957',4)+
      path('M62 43L75 28L84 47Z',red,ink,3)+horn+group(horn,'scale(-1 1)')+
      oval(-25,54,15,11,'#802f56',ink)+oval(25,54,15,11,'#802f56',ink)+
      path('M-41-28Q-35-48 0-48Q35-48 41-28C62 32 41 59 0 59C-41 59-62 32-41-28Z',red,ink,4.3)+
      shape('M-44 16Q-20 56 20 37Q42 30 45 0Q48 57 0 57Q-43 54-44 16Z','#d83348')+
      line('M-27-31Q-24-36-15-36','#ff9b96',5)+
      at(-19,-13,1,oval(0,0,12,10,'#ffe674',ink,3)+eye(2,0,4,7),18)+
      at(19,-13,1,oval(0,0,12,10,'#ffe674',ink,3)+eye(-2,0,4,7),-18)+
      path('M-19 3Q0 7 19 3L13 15L6 6H-7L-13 15Z',paper,ink,3)+heart(0,33,.63,'#ffbdd4')+
      oval(-41,28,10,12,'#ff7372',ink,3)+oval(41,28,10,12,'#ff7372',ink,3);
  }
  function blaster(c=gold,grip='#516389') {
    return box(-50,-17,77,36,9,'#e2e6f5')+box(-60,-23,18,48,6,'#ff8458')+
      path('M-25 25H6Q6 46-15 46H-25Z',paper)+box(4,4,30,64,7,grip)+
      box(-16,-28,68,53,13,c)+box(0,-33,21,9,4,'#ff7654',ink,3)+
      star(17,-2,.44,paper,15)+line('M14 39H25M14 49H25','#99c2d5',4);
  }
  function gun() {
    return beam(293,137,13,'#ffffff12')+
      path('M0 228L72 188L51 185L135 124L88 179L118 177L66 234L0 278ZM550 114L422 178L484 104L450 119L570 26L518 94Z','#ffda56','none')+
      at(297,136,1.5,monster(),-7)+at(103,214,.86,group(blaster(),'scale(-1 1)'),-18)+
      at(498,216,.9,blaster(),18)+
      star(147,76,.58,gold,-22)+star(447,62,.49,paper,16)+
      at(306,273,1,oval(0,0,93,9,'#40265c66'))+glints([[72,99,1.19],[454,132,1],[377,213,.76],[215,222,.81],[350,48,.54],[549,172,.82]]);
  }

  // 사육장의 동물. 오른쪽으로 달리는 모습을 작은 팻말 옆에서도 알아보도록 한다.
  function runner(c, sole=paper) {
    return path('M-46 12L-53 39Q-46 51-32 42L-23 25L10 26L29 40Q43 42 43 28L22 3Z',c)+
      path('M-46 26Q-59-7-25-17Q-1-24 24-15Q50-5 34 22Q21 42-11 41Q-32 42-46 26Z',c)+
      path('M-38 15L-49 33Q-50 46-36 43L-14 26M20 14L42 26Q59 29 51 10L33 0',c)+
      oval(-6,31,16,6,sole);
  }
  function animal(id) {
    const c = {rabbit:paper,meerkat:'#db975d',tiger:'#f7983a',lion:'#ffc24a',giraffe:'#ffcd5e',
      elephant:'#97bddc',rhino:'#a1aec4',hyena:'#b89573',unicorn:'#fff4fb'}[id];
    let body = '';
    if (id === 'tiger') body = at(7,0,.96,tiger());
    if (id === 'turtle') body = at(-3,0,1.55,turtle());
    if (id === 'rabbit') {
      body = dot(-49,6,15,paper,ink)+runner(c,'#ffdec7')+
        at(16,-21,1.12,doll('rabbit'),9)+oval(-18,34,19,12,paper,ink)+line('M-5 36V40',ink,3);
    }
    if (id === 'meerkat') {
      body = line('M-5 20Q-40 57-57 8',ink,14)+line('M-5 20Q-40 57-57 8',c,7)+
        oval(-14,46,13,7,c,ink)+oval(17,46,13,7,c,ink)+oval(3,15,23,31,c,ink)+
        oval(6,21,15,22,'#ffe5b4')+line('M-12 12L-4 24M19 11L11 23',ink,5)+
        at(6,-24,1,dot(-28,-16,11,'#905236',ink)+dot(28,-16,11,'#905236',ink)+
          oval(0,0,36,27,c,ink)+at(-15,0,1,oval(0,0,12,10,'#914832'),-24)+
          at(15,0,1,oval(0,0,12,10,'#914832'),24)+eyes(15)+oval(0,11,15,11,'#ffebcb')+oval(0,6,6,4,ink)+
          line('M-4 12Q0 19 4 12',ink,2.9),-11);
    }
    if (id === 'elephant') {
      body = line('M-30 10Q-58 17-63-6',ink,5)+runner(c,'#c4deee')+
        at(17,-9,1,oval(29,-8,20,28,'#80b1d6',ink)+oval(-33,-9,30,32,c,ink)+oval(-35,-8,20,22,'#ffbfbb')+
          oval(6,-4,32,31,c,ink)+at(11,-6,1,eyes(15))+
          path('M0 6Q0 37 22 39Q54 42 46 15Q39 8 34 18Q29 29 22 24Q17 23 16 7',c)+
          line('M5 11H10M7 17L11 16M11 23L15 21','#487393',2.6)+oval(-13,4,6,3,'#fc9d96')+
          line('M-1-22Q6-25 11-23','#d5edfa',4),-6);
    }
    if (id === 'giraffe') {
      body = line('M-35 8Q-57 26-65 0',ink,5)+at(-66,0,1,oval(0,0,7,10,'#9c4627',ink,3),-19)+
        at(-11,12,.82,runner(c,'#f7d986'))+
        path('M-8 10L3-41L28-31L20 21',c)+
        dot(-32,9,7,'#bc662f')+dot(-17,21,6,'#bc662f')+dot(4,-5,6,'#bc662f')+
        at(21,-38,.85,
          line('M-12-13L-16-30M13-12L15-29',ink,7)+
          dot(-16,-33,6,'#ba592f',ink)+dot(16,-33,6,'#ba592f',ink)+
          path('M-26-6Q-54-6-47-23Q-26-24-18-15M22-13Q33-23 47-20Q51-2 24-4',c)+
          oval(0,0,31,26,c,ink)+eyes(17)+oval(4,18,25,13,'#ffd79e',ink,3)+dot(-1,16,2.7)+dot(12,16,2.7),12);
    }
    if (id === 'rhino') {
      body = line('M-31 18Q-59 18-62-5',ink,5)+at(-6,4,1.04,runner(c,'#c7d2df'))+
        at(16,-10,1,oval(-24,-27,10,14,'#8696b1',ink)+oval(21,-27,10,14,'#8696b1',ink)+
          oval(5,-1,39,31,c,ink)+oval(22,12,33,16,'#b9cad8',ink)+
          path('M21 5L37-27Q35-9 47 4Z',paper)+
          eye(-6,-4,4,5)+dot(43,13,3)+line('M11 17Q15 22 22 19',ink,3));
    }
    if (id === 'lion') {
      body = line('M-34 15Q-64 13-58-11',ink,8)+at(-57,-15,1,oval(0,0,8,12,'#da6e30',ink),-18)+
        runner(c)+at(13,-14,1,
          path('M-35-25Q-30-48-11-41Q6-57 23-37Q44-42 45-19Q62-3 44 12Q46 33 23 33Q9 49-8 39Q-28 47-33 28Q-53 25-47 5Q-60-12-35-25Z','#db7331')+
          dot(-23,-19,10,c,ink,3)+dot(25,-19,10,c,ink,3)+oval(4,0,31,27,c,ink,3)+
          at(4,0,1,eyes(16)+oval(0,13,17,10,'#fff2bc')+oval(0,5,6,4,ink)+line('M-6 12Q0 21 6 12',ink,2.5)),8);
    }
    if (id === 'unicorn') {
      body = path('M-31 3Q-68-13-70 19Q-49 13-59 34Q-41 36-30 20Z','#fd92c4')+
        runner(c,'#ffc3e0')+path('M-17-4C-27-53 25-64 34-28L16 0L-10 20Z','#bf94ed')+
        path('M-1 5L2-33Q0-45 9-42L19-34L40-39Q44-20 58-12Q67 6 54 10L31 8L24 20',c)+
        path('M31-34L47-60L46-25Z',gold)+line('M39-38L43-35','#c7794e',3)+
        path('M5-36Q25-56 40-39Q31-25 11-25L14-34Z','#ffacd4')+
        eye(25,-15)+oval(25,-4,6,3,'#ff928a')+dot(51,-4,2.5)+
        star(-21,9,.31,gold)+twinkle(-41,-27,.91,gold)+twinkle(59,-30,.65,gold);
    }
    if (id === 'hyena') {
      body = path('M-33 3Q-56-10-67 18L-43 14L-34 26Z','#714b45')+
        path('M-31-11L-37-28L-16-20L-14-36L0-22L13-39L26-8Z','#744939')+runner(c,'#d9bd96')+
        dot(-25,-1,6,'#734435')+dot(-31,13,4,'#734435')+dot(-11,14,6,'#734435')+
        at(21,-16,1,dot(-24,-22,13,'#725353',ink)+dot(24,-22,13,'#725353',ink)+oval(0,0,34,29,c,ink)+
          line('M-22-11L-7-4M22-11L7-4',ink,5)+dot(-12,-2,4)+dot(12,-2,4)+oval(2,13,24,11,'#795148')+
          path('M-14 10Q4 18 22 9Q9 29-14 10',paper,ink,2.7)+dot(2,5,6),10);
    }
    return svg(body,'-78 -75 156 135','zoo-draw');
  }

  function ranger() {
    return oval(13,135,64,10,'#253c443f')+
      line('M-10 74L-18 124M36 74L46 124',ink,28)+line('M-10 74L-18 124M36 74L46 124','#8c6243',18)+
      box(-46,116,41,19,8,'#70483e')+box(20,116,41,19,8,'#70483e')+
      box(-30,66,83,32,9,'#658455')+line('M9 96V82',ink,4)+
      path('M-28 80L-32 29Q-20 0 28 8Q52 16 55 75Q20 89-28 80Z','#f6c36c')+
      path('M-9 26L11 50L29 24','#ff7950')+box(22,48,20,15,4,'#de924f',ink,3)+
      path('M40 28Q66 28 60 58L41 67L35 48','#f5bd67')+oval(40,61,14,14,'#ffcd94',ink)+
      line('M-16 46L-55 50',ink,26)+line('M-16 46L-55 50','#f5bd67',17)+
      line('M-65 77L-78-65',ink,10)+line('M-65 77L-78-65','#c7843b',4)+
      at(-85,-102,1,oval(0,0,32,40,'none',ink,8)+oval(0,0,32,40,'none','#f8cf65',4),-15)+
      oval(-69,47,14,14,'#ffcf99',ink)+
      oval(9,-7,49,44,'#6d3f36',ink)+oval(0,-4,43,41,'#ffdbac',ink)+
      oval(44,-5,12,12,'#ffc58d',ink)+at(-8,-4,1,cheeks(24)+eyes(17)+mouth)+
      path('M-29-35Q-24-81 8-72Q57-82 55-28Z','#448957')+
      path('M-28-43Q6-48 54-40L56-26L-29-30Z','#265347')+
      path('M-56-32Q-38-49 49-36Q96-22 46-19Q-20-31-56-21Q-69-23-56-32Z','#77bd62')+
      star(8,-48,.42,gold,-11);
  }

  const scenes = {
    flip: ['#ffecb0', flip], dig: ['#ffcc54', dig], fire: ['#202657', fire],
    claw: ['#ffc1d7', claw], bomb: ['#ffcf4e', bomb], zoo: ['#9de3e2', zoo],
    base: ['#98dcff', base], doble: ['#74cabc', doble], gun: ['#7754b3', gun]
  };
  function poster(id,small=false) {
    const [color,draw] = scenes[id];
    return svg(box(0,0,600,300,0,color,'none')+draw(), small?'16 0 568 300':'0 0 600 300','game-poster','xMidYMid slice');
  }

  window.STUDENT_ART = Object.freeze({
    poster, path, shape, line, box, oval, dot, group, at, many, svg, word, ink, paper, gold, red, blue,
    star, heart, twinkle, cloud, beam, glints, confetti, eye, eyes, cheeks, smile, mouth,
    tile, pouch, gem, explorer, spray, rocket, fireBomb, doll, capsule, liveBomb,
    animal, ranger, tigerHead, tiger, fence, turtle, ball, bat, mitt, back, monster, blaster
  });
})();
