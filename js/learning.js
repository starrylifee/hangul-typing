/* 두벌식 단계, 한 줄 복습과 시범 자료. 입력 원문과 학생 정보는 받지 않는다. */
var LEARNING = (function () {
  'use strict';

  const POST_LINES=[
   ['엄마랑 나랑','강아지랑 나랑','개미 네 마리','커다란 크레인','마을 한가운데 분수가 솟아요.','동네 강아지가 꼬리를 흔들어요.','넓은 길을 따라 가게에 들러요.'],
   ['인어랑 아이','바다 바람','갈매기 네 마리','파란 바다 작은 배','조개 두 개를 나란히 놓아요.','파도가 하얗게 부서졌어요.','배 위에서 하얀 등대를 찾아요.'],
   ['나리랑 미나리','거미랑 아기 나비','개미야 어디 가니','크게 자란 잎','새가 나무 그늘에서 노래해요.','토끼가 풀밭에서 잠들었어요.','맑은 물에 나뭇잎을 띄워요.'],
   ['멀리 날아','아기 나비가 날아','별 네 개','커다란 별자리','하늘 가득 구름이 흘러요.','하늘에 별이 반짝여요.','구름 위로 무지개가 떠올라요.'],
   ['얼마나 멀리','긴 장갑','내 장갑 네 장갑','차디찬 바람','눈사람에게 모자를 선물해요.','눈길에 발자국이 찍혔어요.','하얀 눈 위에 꽃을 그려요.']
  ];

  const COMPOUNDS = [
   ['운동장 옆 넓은 길을 천천히 걸어요.', '겹받침', 'ㄼ'],
   ['책을 읽고 나서 떠오른 생각을 적어요.', '겹받침','ㄺ'],
   ['물에 삶은 감자를 반으로 나눠요.', '겹받침','ㄻ'],
   ['바위 아래에서 작은 게를 찾았어요.', '겹모음','ㅟ'],
   ['나뭇잎 위에 고인 빗물이 반짝여요.', '겹모음','ㅟ'],
   ['왼손으로 동그라미를 그려 보세요.', '겹모음','ㅚ'],
   ['우리 반 화분에 새싹이 돋았어요.', '겹모음','ㅘ'],
   ['왜 아침마다 그림자 길이가 다를까요?', '겹모음','ㅙ'],
   ['연필 한 자루의 값을 알아봐요.', '겹받침','ㅄ'],
   ['종이배를 접어 물 위에 띄워요.', '겹모음','ㅢ'],
   ['둥근 달을 보며 소원을 빌었어요.', '겹모음','ㅝ'],
   ['맑은 날에는 먼 산까지 잘 보여요.', '겹받침','ㄺ']
  ];

  const BOARD_LINES=[
   [],
   ['나라 나이 아이','엄마 머리 이마','언니 마리 어머'],
   ['기린 가방 감자','나비 바다 아기','거미 가지 낙지'],
   ['개미 매미 게임','겨자 내일 냄비','냉면 내년 대답'],
   ['크림 치마 그림','트리 카드 마트','파티 치킨 카트'],
   ['하늘 학교 나무','우유 호수 유리','노래 시소 가족'],
   ['딸기 까치 꽃병','빵집 뚜껑 계란','얘기 꿀벌 땅콩'],
   ['사과 과일 참외','열쇠 의자 화분','읽다 넓다 맑다']
  ];

  function pickShortLines(level) {
    const old = DATA.SHORT_UPTO[level] || [];
    const pool = DATA.shuffle([...new Set(old.length ? old : DATA.SHORT_TEXTS)]);
    if (level !== 7) return pool.slice(0, 8);
    // 같은 물리 키를 배우는 6단계와 달리 겹자모를 명시해서 네 줄 배정한다.
    const fresh = ['겹모음', '겹받침'].flatMap(type =>
      DATA.shuffle(COMPOUNDS.filter(x => x[1] === type)).slice(0, 2).map(x => x[0])
    );
    return DATA.shuffle([...new Set([...fresh, ...pool])].slice(0, 8));
  }

  // 직접 넣은 긴 문단도 한 줄에 수천 개의 span을 만들지 않는다.
  // 원문은 보관하고, 연습할 때만 줄바꿈과 자판으로 칠 수 없는 여백을 정리한다.
  function longLines(text) {
    const lines = [];
    for (const raw of text.normalize('NFC').split(/\r\n?|\n|\u2028|\u2029/)) {
      let line = raw.replace(/[\u200b\uFEFF]/g, '').replace(/[^\S ]/g, ' ').trim();
      while (line.length > 72) {
        const head = line.slice(0, 65);
        const end = Math.max(...['. ', '? ', '! '].map(mark => head.lastIndexOf(mark)));
        let cut = end >= 28 ? end + 1 : head.lastIndexOf(' ');
        if (cut < 24) cut = /[\uD800-\uDBFF]/.test(head[63]) ? 63 : 64;
        lines.push(line.slice(0, cut).trimEnd());
        line = line.slice(cut).trimStart();
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function reviewKey(target, judge) {
    if (judge.ok || judge.engMode || !/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(target[judge.badFrom] || '')) return null;
    const key = HG.textToKeys(target)[judge.matched];
    return HG.KEYMAP[key] ? key : null;
  }

  function reviewWords(level, key) {
    const keys = DATA.getLevel(level).keys;
    if (!HG.KEYMAP[key] || !keys[key]) return [];
    const words = new Set(DATA.WORD_UPTO[level]);
    const intro = level === 2 && key === 'r' ? ['기린', '가방', '감자'] : [];
    const pool = new Set([...intro, ...DATA.WORD_BY_LEVEL[level], ...words]);
    const result = [];
    for (const word of pool) {
      if (word.length < 2 || word.length > 4 || !words.has(word)) continue;
      if (HG.textToKeys(word).includes(key) && HG.isTypableWith(word, keys)) result.push(word);
      if (result.length === 3) break;
    }
    return result;
  }

  function recommendation(level, miss) {
    // 같은 횟수면 먼저 틀린 자리 순. 긴 글은 모든 자리에서 뽑는다.
    for (const key of Object.keys(miss).sort((a, b) => miss[b] - miss[a])) {
      const words = reviewWords(level || 7, key);
      if (words.length) return { key, words, count: miss[key], level: level || 7 };
    }
    return null;
  }

  function lastChoice(days) {
    let last = null, level = 1;
    for (const day of Object.keys(days).sort().reverse()) {
      const log = days[day]?.practice || [];
      for (let i = log.length - 1; i >= 0; i--) {
        const r = log[i];
        if (!r) continue;
        const n = Number(r.level);
        const valid = ['place', 'word', 'short'].includes(r.mode) && Number.isInteger(n) && n >= 1 && n <= 7;
        if (!last && r.mode === 'long') last = { mode: 'long', title: r.title };
        if (valid) return { mode: r.mode, ...last, level: n };
        if (!last) return { mode: 'place', level };
      }
    }
    return { mode: 'place', ...last, level };
  }

  function excluded(keys, ms, cpm) {
    if (keys < 30) return '30타 이상 쳐야 기록에 남아요.';
    if (ms < 3000) return '실제로 글을 친 시간이 3초 이상이어야 기록에 남아요.';
    if (cpm > 1000) return '분당 1,000타를 넘어 이번 기록은 제외했어요.';
    return '';
  }

  function seasonPoints(student, key) {
    if (!student.season) return student.points || 0;
    return student.season.key === key ? student.season.sp || 0 : 0;
  }

  return { POST_LINES, BOARD_LINES, COMPOUNDS, pickShortLines, longLines, reviewKey, reviewWords,
    recommendation, lastChoice, excluded, seasonPoints };
})();
if (typeof module !== 'undefined') module.exports = LEARNING;
