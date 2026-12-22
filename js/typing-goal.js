/* 학생과 교사에게 안내한 부족 조건이 지급 서버의 판정과 일치해야 한다. */
function typingGoalMet(day, goal) {
  return typingGoalMet.details(day, goal).met;
}

typingGoalMet.time = function (sec) {
  const n = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(n / 60), s = n % 60;
  return [m ? m + '분' : '', s || !m ? s + '초' : ''].filter(Boolean).join(' ');
};

typingGoalMet.describe = function (goal) {
  if (!goal) return '아직 정한 목표가 없어요';
  return [goal.min ? goal.min + '분' : '', goal.acc ? '정확도 ' + goal.acc + '%' : '',
    goal.cpm ? '최고 ' + goal.cpm + '타' : ''].filter(Boolean).join(' · ') || '활동 한 번';
};

typingGoalMet.details = function (day, goal) {
  const active = !!day && (day.keys > 0 || day.sec > 0 || Object.values(day.modes || {}).some(n => n > 0));
  const speed = !day || day.cpm > 1000 ? 0 : (day.cpm || 0);
  const reasons = [];
  if (!goal) return { active, speed, met: null, reasons };
  if (!active) return { active, speed, met: false, reasons: ['기록 없음'] };
  const sec = (goal.min || 0) * 60 - (day.sec || 0);
  if (!(sec <= 0)) reasons.push(typingGoalMet.time(sec) + ' 더');
  if (!((day.acc || 0) >= (goal.acc || 0))) reasons.push('정확도 ' + (day.acc || 0) + '% → ' + goal.acc + '%');
  if (!(speed >= (goal.cpm || 0))) reasons.push('최고 ' + speed + '타 → ' + goal.cpm + '타');
  return { active, speed, met: !reasons.length, reasons };
};

if (typeof module !== 'undefined') module.exports = typingGoalMet;
