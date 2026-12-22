/* node --test tests/learning.test.cjs */
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.HG = require('../js/hangul');
global.DATA = require('../js/data');
const L = require('../js/learning');
const met = require('../js/typing-goal');

test('1~7단계 모든 복습 후보가 해당 글쇠와 출제 범위에 맞는다', () => {
  let covered = 0;
  for (const level of DATA.LEVELS) {
    for (const key of level.keyList) {
      const words = L.reviewWords(level.no, key);
      assert.ok(words.length >= 2 && words.length <= 3, level.no + ' ' + key);
      assert.equal(new Set(words).size, words.length);
      for (const word of words) {
        assert.ok(word.length >= 2 && word.length <= 4);
        assert.ok(DATA.WORD_UPTO[level.no].includes(word));
        assert.ok(HG.textToKeys(word).includes(key));
        assert.ok(HG.isTypableWith(word, level.keys));
      }
      covered++;
    }
  }
  assert.equal(covered, 145);
  assert.deepEqual(L.reviewWords(2, 'r'), ['기린', '가방', '감자']);
  assert.deepEqual(L.reviewWords(2, 'R'), []);
  assert.equal(L.reviewWords(6, 'O').length, 2);
  assert.equal(L.recommendation(7, { R: 1, r: 2 }).key, 'r');
  assert.equal(L.recommendation(7, { R: 2, r: 2 }).key, 'R');
  assert.equal(L.recommendation(0, { R: 1 }).level, 7);
  assert.equal(L.recommendation(2, {}), null);
});

test('복습에는 한글 지문의 눌렀어야 할 키만 사용한다', () => {
  function check(expected, typed, key) {
    assert.equal(L.reviewKey(expected, HG.judge(expected, typed)), key, expected + ' / ' + typed);
  }
  check('기린', '니', 'r');
  check('기린', '가', 'l');
  check('기린', 'rl', null);
  check('기린', '기린이', null);
  check('까치', '가', 'R');
  check('길.', '길,', null);
  check('길 2', '길2', null);
  check('a', 'ㄱ', null);
  for (const input of ['ㄱ', '기', '길', '기리', '기린']) assert.ok(HG.judge('기린', input).ok);
  for (const input of ['ㄴ', '너', '널', '넓', '넓ㅇ', '넓으', '넓은']) assert.ok(HG.judge('넓은', input).ok);
  assert.equal(HG.nextKey('기린', 'ㄱ'), 'l');
  assert.equal(HG.FINGER_NAME[HG.fingerOf('l')], '오른손 약지');
});

test('마을 엽서 35개와 칠판 21줄은 해당 단계로 칠 수 있다', () => {
  assert.equal(L.POST_LINES.length, 5);
  assert.equal(new Set(L.POST_LINES.flat()).size, 35);
  assert.equal(L.BOARD_LINES.flat().length, 21);
  for (const lv of DATA.LEVELS) {
    const lines = [...L.POST_LINES.map(row => row[lv.no - 1]), ...L.BOARD_LINES[lv.no]];
    assert.equal(lines.length, 8);
    for (const line of lines) assert.ok(line && HG.isTypableWith(line, lv.keys), line);
  }
});

test('7단계 짧은 글은 매번 겹받침 둘, 겹모음 둘과 기존 문장 넷을 뽑는다', () => {
  assert.equal(L.COMPOUNDS.length, 12);
  for (const [line, , goal] of L.COMPOUNDS) {
    assert.ok([...line].flatMap(HG.decompose).includes(goal), line);
    assert.ok(HG.isTypableWith(line, DATA.getLevel(7).keys));
  }
  for (let i = 0; i < 150; i++) {
    const lines = L.pickShortLines(7);
    assert.equal(lines.length, 8);
    assert.equal(new Set(lines).size, 8);
    assert.equal(lines.filter(l => DATA.SHORT_UPTO[7].includes(l)).length, 4);
    for (const label of ['겹받침', '겹모음']) {
      assert.equal(L.COMPOUNDS.filter(([t, kind]) => kind === label && lines.includes(t)).length, 2);
    }
  }
  for (let i = 1; i < 7; i++) {
    const texts = L.pickShortLines(i);
    assert.ok(texts.length && texts.length <= 8);
    assert.ok(texts.every(l => DATA.SHORT_UPTO[i].includes(l)));
  }
});

test('마지막으로 마친 모드와 단계, 긴 글, 활동이 없는 첫날', () => {
  assert.deepEqual(L.lastChoice({}), { mode: 'place', level: 1 });
  const a = { practice: [{ mode: 'word', level: 4 }] };
  const b = { practice: [{ mode: 'long', title: '직접 넣은 글', level: 0 }] };
  assert.deepEqual(L.lastChoice({ a, b }), { mode: 'long', title: '직접 넣은 글', level: 4 });
  assert.deepEqual(L.lastChoice({ a, b: { games: [{}] } }), { mode: 'word', level: 4 });
  assert.deepEqual(L.lastChoice({ a, b: { practice: [{ mode: 'short', level: 20 }] } }), { mode: 'place', level: 1 });
});

test('정규 기록의 세 경계와 시즌 0P를 보존한다', () => {
  assert.equal(L.excluded(30, 3000, 1000), '');
  assert.match(L.excluded(29, 3000, 1000), /30타/);
  assert.match(L.excluded(30, 2999, 1000), /3초/);
  assert.match(L.excluded(30, 3000, 1001), /1,000타/);
  assert.equal(L.seasonPoints({ points: 350 }, 'now'), 350);
  assert.equal(L.seasonPoints({ points: 350, season: { key: 'now', sp: 0 } }, 'now'), 0);
  assert.equal(L.seasonPoints({ points: 350, season: { key: 'past', sp: 300 } }, 'now'), 0);
});

test('서버 판정과 안내가 일치하고 남은 시간은 1초까지 보인다', () => {
  const goal = { min: 10, acc: 90, cpm: 50 };
  assert.equal(met(null, null), null);
  assert.equal(met({}, {}), false);
  assert.equal(met({ modes: { word: 1 } }, {}), true);
  assert.equal(met.time(599), '9분 59초');
  assert.equal(met.time(600), '10분');
  for (const sec of [0, 580, 599, 600, 700]) {
    for (const acc of [0, 88, 90, 100]) {
      for (const cpm of [0, 49, 50, 1000, 1001]) {
        const day = { keys: 500, sec, acc, cpm };
        const actual = met.details(day, goal);
        const expected = sec >= 600 && acc >= 90 && cpm >= 50 && cpm <= 1000;
        assert.equal(actual.met, expected);
        assert.equal(met(day, goal), !actual.reasons.length);
        if (sec === 599) assert.equal(actual.reasons[0], '1초 더');
        if (sec === 580) assert.equal(actual.reasons[0], '20초 더');
      }
    }
  }
});


test('긴 글의 줄바꿈과 낱말은 유지하고 긴 문단만 나눈다', () => {
  for (const text of DATA.LONG_TEXTS) {
    assert.deepEqual(L.longLines(text.body), text.body.split('\n').map(s => s.trim()).filter(Boolean));
  }
  const words = '바람이 살랑살랑 불고 마당에는 들꽃이 피었어요. 학교에서 돌아오는 길에 고양이를 만났어요. ';
  const original = words.repeat(100);
  const split = L.longLines(original);
  assert.ok(split.length === 100 && split.every(s => s.length <= 72 && s.length));
  assert.equal(split.join(' '), original.trim());
  assert.deepEqual(L.longLines('  한글\t연습\r\n\n가\u00a0나\u200b\u2028오늘'.normalize('NFD')),
    ['한글 연습', '가 나', '오늘']);
  const glued = '이야기'.repeat(21) + '🌱' + '그림'.repeat(50);
  assert.equal(L.longLines(glued).join(''), glued);
  for (const line of L.longLines(glued)) assert.doesNotMatch(line, /[\uD800-\uDBFF]$/);
});
