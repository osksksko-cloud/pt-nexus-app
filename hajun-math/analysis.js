/* 📊 주간 분석 (2026-11-29)
   - 기록(S)과 문제 데이터(D), 진도 규칙(P = PROGRESS)을 받아 한 주(월~일)의 공부 시간·문제 수·정답률·약한 유형·연산 실수를
     숫자로 정리하고, 다음 주에 나아갈 방향(규칙 기반 제안)을 만든다.
   - 브라우저(window.ANALYSIS)와 Node(analyze_week.js)에서 같이 쓴다. 화면 그리기는 하지 않는다(데이터만 돌려줌).
   - 시간은 '문제 푸는 시간'만 잰 것이다: 연산 판 sec, 복습 판 sec, 미션 답안지(기본·응용·연산 준비) sec, 단원 테스트·금요일 복습 sec.
     개념 수업을 읽는 시간은 기록에 없어서 들어가지 않는다(하루 3~5분쯤 더 걸린다고 보면 된다). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ANALYSIS = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const ymd = d => { const x = d instanceof Date ? d : new Date(d + 'T12:00:00'); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return ymd(x); };
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const dow = d => DOW[new Date(d + 'T12:00:00').getDay()];

  // 기본 설정(dose 2) 기준 하루 목표 문제 수 — 하루가 "꽉 찼는지" 비교하는 기준
  function plannedPerDay(S, P) { const c = P.missionCounts(S), r = P.rounds(S); return { drill: 8 * r, review: 6 * r, basic: c.basic, app: c.app }; }

  // 한 주(월~일) 요약
  function summarizeWeek(S, D, P, days) {
    const { byId, unitById } = P.index(D);
    const att = (S.attempts || []).filter(a => days.includes(a.date));
    const drillLog = ((S.drill && S.drill.log) || []).filter(r => days.includes(r.date));
    const dailyLog = ((S.daily && S.daily.log) || []).filter(r => days.includes(r.date));
    const sheets = (S.sheetLog || []).filter(r => days.includes(r.date));
    const tests = Object.entries(S.tests || {}).flatMap(([uid, list]) => list.filter(r => days.includes(r.date)).map(r => Object.assign({ uid }, r)));
    const R = P.rounds(S);
    const perDay = days.map(d => {
      const dl = drillLog.filter(r => r.date === d), rl = dailyLog.filter(r => r.date === d), sh = sheets.filter(r => r.date === d), ts = tests.filter(r => r.date === d);
      const day = (S.days || {})[d] || {};
      const mAtt = att.filter(a => a.date === d && a.src !== 'daily');
      const firstTry = mode => { const seen = new Set(); return mAtt.filter(a => a.mode === mode && !seen.has(a.qid) && seen.add(a.qid)); };
      const basic = firstTry('basic'), app = firstTry('app'), repair = mAtt.filter(a => a.mode === 'repair'), fri = mAtt.filter(a => a.mode === 'saturday');
      const arithSec = (day.arith && day.arith.sec) || 0;
      const sec = { drill: sum(dl, r => r.sec || 0), review: sum(rl, r => r.sec || 0), mission: sum(sh.filter(r => ['basic', 'app', 'arith'].includes(r.kind)), r => r.sec || 0) + (sh.some(r => r.kind === 'arith') ? 0 : arithSec),
                    test: sum(ts, r => r.sec || 0), friday: sum(sh.filter(r => r.kind === 'saturday'), r => r.sec || 0) };
      const minutes = Math.round(sum(Object.values(sec)) / 60);
      const n = { drill: sum(dl, r => r.n || 0), review: sum(rl, r => r.n || 0), basic: basic.length, app: app.length, repair: repair.length, test: sum(ts, r => r.n || 0), friday: fri.length };
      const courseDone = ((day.missions || 0) >= 1 || ['success', 'learning_done_check_pending'].includes(day.status)) && dl.length >= R;
      const starts = [...dl, ...rl, ...mAtt, ...ts].map(x => x.at).filter(Boolean).sort();
      return { date: d, dow: dow(d), minutes, sec, n, total: sum(Object.values(n)), drillRounds: dl.length, drillWrong: sum(dl, r => r.wrong || 0), reviewRounds: rl.length,
               reviewFirstOk: sum(rl, r => r.firstOk || 0), reviewN: sum(rl, r => r.n || 0), missions: day.missions || 0, unitId: day.unitId || null, status: day.status || null,
               basicOk: basic.filter(a => a.ok).length, appOk: app.filter(a => a.ok).length, hints: [...basic, ...app].filter(a => a.hint).length,
               tests: ts.map(t => ({ uid: t.uid, title: (unitById[t.uid] || {}).title || t.uid, ok: t.ok, n: t.n, verdict: t.verdict })), fridayOk: fri.filter(a => a.ok).length,
               courseDone, active: !!(dl.length || rl.length || mAtt.length || ts.length), feel: day.feel || null, note: day.note || null,
               startHour: starts.length ? new Date(starts[0]).getHours() : null };
    });
    const active = perDay.filter(x => x.active), weekdays = perDay.slice(0, 5);
    // 단계별 첫 시도 정답률 (미션의 기본·응용은 그날 처음 푼 시도만)
    const tot = k => sum(perDay, x => x[k]);
    const acc = { basic: pct(tot('basicOk'), sum(perDay, x => x.n.basic)), app: pct(tot('appOk'), sum(perDay, x => x.n.app)), review: pct(tot('reviewFirstOk'), tot('reviewN')),
                  drill: sum(perDay, x => x.n.drill) ? 100 - pct(tot('drillWrong'), sum(perDay, x => x.n.drill)) : null, friday: pct(tot('fridayOk'), sum(perDay, x => x.n.friday)),
                  hintRate: pct(tot('hints'), sum(perDay, x => x.n.basic + x.n.app)) };
    // ✏️ 연습장: 식을 쓴 문제와 안 쓴 문제의 정답률 (응용·기본·복습의 첫 시도, pad 기록이 있는 것만 · 2026-12-02)
    const padAtt = att.filter(x => x.pad != null && ['basic', 'app'].includes(x.mode)), padApp = padAtt.filter(x => x.mode === 'app');
    const pad = padAtt.length ? { n: padAtt.length, wrote: padAtt.filter(x => x.pad).length, rate: pct(padApp.filter(x => x.pad).length, padApp.length), appN: padApp.length,
                  okWrote: pct(padAtt.filter(x => x.pad && x.ok).length, padAtt.filter(x => x.pad).length), okBlank: pct(padAtt.filter(x => !x.pad && x.ok).length, padAtt.filter(x => !x.pad).length) } : null;
    // 😀😐😣 활동별 기분 (연산 판·복습 판은 2026-12-03부터, 미션은 돌아보기) — 어느 활동에서 기분이 떨어지는지
    const cnt = list => { const o = { '😀': 0, '😐': 0, '😣': 0, n: 0 }; list.forEach(f => { if (!f) return; const k = /😣|😫|😞/.test(f) ? '😣' : /😐|🙂/.test(f) ? '😐' : '😀'; o[k]++; o.n++; }); return o; };
    const moods = { drill: cnt(drillLog.map(r => r.feel)), review: cnt(dailyLog.map(r => r.feel)), mission: cnt(perDay.map(x => x.feel)),
                    drillBad: drillLog.filter(r => r.feel && /😣|😫|😞/.test(r.feel)).map(r => ({ date: r.date, skill: (P.DRILL.skills.find(k => k.id === r.skill) || {}).name || r.skill, wrong: r.wrong || 0, n: r.n || 0 })) };
    // 유형(가족)별 틀린 횟수 — 미션·복습·연산 준비 전부 (테스트·금요일 복습 포함)
    const fam = {};
    att.forEach(a => { if (!a.f) return; const q = byId[a.qid], o = fam[a.f] || (fam[a.f] = { f: a.f, u: a.u, skill: q ? q.skill : a.f, unit: (unitById[a.u] || {}).title || a.u, n: 0, wrong: 0, hint: 0, maybe: 0, modes: {} });
      o.n++; if (!a.ok) o.wrong++; if (a.hint) o.hint++; if (a.conf === 'maybe') o.maybe++; o.modes[a.mode] = (o.modes[a.mode] || 0) + 1; });
    const weak = Object.values(fam).filter(o => o.wrong >= 1).sort((a, b) => b.wrong - a.wrong || b.hint - a.hint || a.n - b.n);
    // 연산: 기술별 판 수·문제당 시간·틀린 수·실수 종류
    const skills = {};
    drillLog.forEach(r => { const o = skills[r.skill] || (skills[r.skill] = { skill: r.skill, name: (P.DRILL.skills.find(k => k.id === r.skill) || {}).name || r.skill, rounds: 0, n: 0, wrong: 0, sec: 0, why: {}, miss: [] });
      o.rounds++; o.n += r.n || 0; o.wrong += r.wrong || 0; o.sec += r.sec || 0; (r.miss || []).forEach(m => { o.why[m.why || '계산'] = (o.why[m.why || '계산'] || 0) + 1; if (o.miss.length < 6) o.miss.push(m); }); });
    Object.values(skills).forEach(o => { o.secPer = o.n ? Math.round(o.sec / o.n * 10) / 10 : null; o.wrongRate = pct(o.wrong, o.n); });
    // 단원
    const units = [...new Set(perDay.map(x => x.unitId).filter(Boolean))].map(uid => { const st = P.unitStage(S, D, uid); return { uid, title: (unitById[uid] || {}).title || uid, stage: st.stage, icon: st.icon, name: st.name }; });
    // 아직 고치지 못한 오답
    const voice = (S.voice || []).filter(x => days.includes(x.date)).map(x => { const q = byId[x.qid]; return { qid: x.qid, skill: q ? q.skill : x.f, dur: x.dur, seen: !!x.seen, path: x.path }; });   // 🎙️ (2026-12-09)
    const flags = (S.flags || []).filter(x => days.includes(x.date)).map(x => { const q = byId[x.qid]; return { qid: x.qid, skill: q ? q.skill : x.f, where: x.where, seen: !!x.seen }; });   // 🚩 (2026-12-09)
    const openWrong = (S.wrong || []).filter(w => w.repair !== 'success').map(w => { const q = byId[w.qid]; return { f: w.f, u: w.u, date: w.date, skill: q ? q.skill : w.f, unit: (unitById[w.u] || {}).title || w.u, repair: w.repair }; });
    return { days, perDay, activeDays: active.length, courseDays: weekdays.filter(x => x.courseDone).length, minutes: sum(perDay, x => x.minutes), problems: sum(perDay, x => x.total),
             avgMinutes: active.length ? Math.round(sum(active, x => x.minutes) / active.length) : 0, avgProblems: active.length ? Math.round(sum(active, x => x.total) / active.length) : 0,
             maxMinutes: Math.max(0, ...perDay.map(x => x.minutes)), acc, pad, moods, weak, skills: Object.values(skills), units, openWrong, flags, voice, tests: perDay.flatMap(x => x.tests),
             startHours: perDay.map(x => x.startHour).filter(h => h != null), feels: perDay.map(x => x.feel).filter(Boolean) };
  }

  // 다음 주 방향 — 규칙 기반 제안. level: 'red'(바로 손보기) 'yellow'(지켜보기) 'green'(잘하고 있음)
  function directions(cur, prev, S, D, P) {
    const out = [], plan = plannedPerDay(S, P);
    const push = (level, title, why, action) => out.push({ level, title, why, action });
    if (!cur.activeDays) { push('red', '이번 주 기록이 없어요', '연산·복습·미션 어느 것도 저장된 기록이 없어요.', '아이패드에서 공부한 기록이 맞는지, 내보낸 파일이 최신인지 확인해 주세요.'); return out; }
    // 1) 꾸준함
    if (cur.courseDays >= 4) push('green', `평일 코스 완주 ${cur.courseDays}일 — 꾸준함이 가장 큰 힘이에요`, `연산·복습·미션을 다 끝낸 날이 평일 5일 중 ${cur.courseDays}일이에요.`, '주말 게임 티켓 조건(4일)을 채웠어요. 칭찬 한마디가 다음 주 동력이 돼요.');
    else push(cur.courseDays >= 2 ? 'yellow' : 'red', `평일 코스 완주 ${cur.courseDays}일`, `평일 5일 중 ${cur.courseDays}일만 연산·복습·미션을 모두 끝냈어요. (공부한 날 ${cur.activeDays}일)`, '빠진 날은 "안 한 날"보다 "코스 중 하나만 한 날"이 많다면 순서를 연산 → 미션으로 줄이고 복습을 금요일에 몰아도 돼요. 아예 안 한 날이 많다면 시작 시각을 정해 두는 게 가장 효과가 커요.');
    // 2) 시간
    if (cur.maxMinutes > 60) push('red', `하루 ${cur.maxMinutes}분까지 걸린 날이 있어요`, '하준이는 1시간이 넘으면 많이 힘들어해요. 푸는 시간만 센 것이라 실제로는 더 걸렸어요.', '미션 설정을 "적게"(기본 2·응용 2)로 바꾸거나, 그날은 응용을 건너뛰어도 돼요. 시간이 긴 이유가 특정 단계(아래 표)에 있는지 보세요.');
    else if (cur.avgMinutes && cur.avgMinutes < 20 && cur.avgProblems < 20) push('yellow', `하루 평균 ${cur.avgMinutes}분, ${cur.avgProblems}문제 — 계획(약 30문제)보다 적어요`, '코스 일부만 하고 끝낸 날이 많아요.', '어느 단계를 빠뜨리는지 아래 하루 표에서 확인하고, 그 단계 하나만 먼저 챙기세요.');
    else if (cur.avgMinutes) push('green', `하루 평균 ${cur.avgMinutes}분, ${cur.avgProblems}문제`, '30~45분 범위 안이면 알맞은 양이에요.', '지금 양을 유지하세요.');
    // 3) 연산 정확도
    const dN = sum(cur.perDay, x => x.n.drill), dW = sum(cur.perDay, x => x.drillWrong);
    if (dN) {
      const whyAll = {}; cur.skills.forEach(s => Object.entries(s.why).forEach(([k, v]) => { whyAll[k] = (whyAll[k] || 0) + v; }));
      const topWhy = Object.entries(whyAll).sort((a, b) => b[1] - a[1])[0];
      if (dW === 0) push('green', `연산 ${dN}문제 중 실수 0`, '"연산 실수 없는 아이"라는 목표를 이번 주에 그대로 해냈어요.', '다음 주에도 실수 0이면 연산 속도를 올리는 단계(별 3개 시간 단축)로 가요.');
      else if (pct(dW, dN) >= 10) push('red', `연산 실수 ${dW}/${dN} (${pct(dW, dN)}%)`, `실수 종류: ${topWhy ? `"${topWhy[0]}" ${topWhy[1]}번이 가장 많아요.` : ''} 10%가 넘으면 속도보다 정확도 문제예요.`, '연산 판을 시간 재지 않는 기분으로 천천히, 답을 쓰기 전에 한 번 더 보는 습관을 연습해요. 틀린 문제는 연산 화면의 "틀린 문제" 표에서 같이 보세요.');
      else push('yellow', `연산 실수 ${dW}/${dN} (${pct(dW, dN)}%)`, `실수 종류: ${topWhy ? `"${topWhy[0]}" ${topWhy[1]}번.` : ''}`, '한 자리 숫자까지 다 맞히는 날을 늘려요. 실수 0인 판 3번이면 일요일 티켓이 나와요.');
    } else push('yellow', '연산 판 기록이 없어요', '⚡ 연산 단계를 한 번도 하지 않았어요.', '연산은 5분이면 끝나요. 코스의 첫 단계로 매일 한 판은 꼭 하도록 해 주세요.');
    // 4) 기본·응용 정답률
    if (cur.acc.basic != null) {
      if (cur.acc.basic < 70) push('red', `기본 문제 정답률 ${cur.acc.basic}%`, '기본이 70% 아래면 개념이 아직 안 잡힌 거예요. 응용으로 넘어가기 전에 다져야 해요.', '미션 첫 단계 "개념 다시 보기"에서 📖 전체 다시 읽기를 누르게 하고, 하루 더 같은 단원을 공부해요.');
      else if (cur.acc.basic >= 85) push('green', `기본 문제 정답률 ${cur.acc.basic}%`, '개념을 잘 익혔어요.', '');
      else push('yellow', `기본 문제 정답률 ${cur.acc.basic}%`, '괜찮지만 틀린 유형이 한쪽으로 몰려 있는지 아래 약한 유형을 보세요.', '');
    }
    if (cur.acc.app != null) {
      if (cur.acc.app < 50) push('red', `응용 문제 정답률 ${cur.acc.app}%`, '응용은 절반 아래면 문제를 읽고 식을 세우는 단계에서 막히는 거예요.', '응용 5문제 중 틀린 것은 해설의 "풀이 단계"를 소리 내어 읽게 하세요. 식을 먼저 쓰고 계산은 나중에 하는 습관이 핵심이에요.');
      else if (cur.acc.app >= 75) push('green', `응용 문제 정답률 ${cur.acc.app}%`, '사고력 문제도 잘 풀어요.', '단원이 🌳 능숙이 되면 심화 문제가 나와요. 그때 경시 사다리로 넘어갈 수 있어요.');
      else push('yellow', `응용 문제 정답률 ${cur.acc.app}%`, '응용은 60~75%가 알맞은 어려움이에요. 그대로 가면 돼요.', '');
    }
    if (cur.pad && cur.pad.appN >= 3) {
      if (cur.pad.rate < 50) push('yellow', `응용 문제에서 식을 쓴 비율 ${cur.pad.rate}%`, `연습장에 식을 쓴 문제 정답률 ${cur.pad.okWrote ?? '-'}% · 안 쓴 문제 ${cur.pad.okBlank ?? '-'}%.`, '응용은 답보다 식을 먼저 쓰는 게 목표예요. "식만 써도 반은 맞은 거야"라고 말해 주세요.');
      else push('green', `응용 문제에서 식을 쓴 비율 ${cur.pad.rate}%`, `식을 쓴 문제 정답률 ${cur.pad.okWrote ?? '-'}% · 안 쓴 문제 ${cur.pad.okBlank ?? '-'}%.`, '식 쓰는 습관이 잡히고 있어요. 그대로 가요.');
    }
    if (cur.acc.hintRate >= 30) push('yellow', `힌트 사용 ${cur.acc.hintRate}%`, '힌트를 보고 맞힌 문제는 복습 간격이 늘어나지 않아서 다시 나와요.', '힌트를 보기 전에 1분은 혼자 생각하기로 약속해요.');
    // 5) 약한 유형
    const top = cur.weak.filter(o => o.wrong >= 2).slice(0, 3);
    if (top.length) push('red', `이번 주 2번 이상 틀린 유형 ${top.length}개`, top.map(o => `· ${o.unit} — ${o.skill} (${o.wrong}/${o.n} 틀림)`).join('\n'), '이 유형들은 복습 판에 자동으로 다시 나와요. 아빠가 이 유형 문제를 하나 골라 하준이에게 "선생님처럼 설명해 달라"고 해 보세요. 설명할 수 있으면 넘어가도 돼요.');
    else if (cur.weak.length) push('green', '같은 유형을 두 번 틀린 적이 없어요', '틀린 유형이 있어도 한 번씩이라 복습으로 충분히 잡혀요.', '');
    if (cur.openWrong.length >= 6) push('yellow', `아직 못 고친 오답 ${cur.openWrong.length}개`, '오답 상자가 쌓이면 복습 판이 오답으로만 채워져요.', '금요일 복습에서 한 번에 최대 10문제씩 처리돼요. 2주 넘게 남은 것은 아빠와 같이 풀어 주세요.');
    // 6) 분수 (하준이 약점)
    const frac = cur.weak.filter(o => /분수|분모|약분|통분/.test(o.skill) || /^5-1-[456]/.test(o.u || ''));
    const fracSkill = cur.skills.find(s => /frac/.test(s.skill));
    if (frac.some(o => o.wrong >= 2) || (fracSkill && fracSkill.wrongRate >= 15)) push('red', '분수에서 자꾸 틀려요', `분수 관련 틀린 유형 ${frac.length}개${fracSkill ? `, 분수 연산 실수 ${fracSkill.wrong}/${fracSkill.n}` : ''}.`, '분수는 "같은 분모끼리만 더한다"와 "1 = 분모/분모"를 그림(피자·막대)으로 말로 설명하게 하세요. 연산 설정의 집중 훈련(분수 기초)이 짝수 날마다 나오게 되어 있어요.');
    else if (fracSkill && fracSkill.wrong === 0 && fracSkill.n >= 16) push('green', '분수 기초 연산이 안정됐어요', `분수 기초 ${fracSkill.n}문제 실수 0.`, '다음 단계는 분모가 다른 분수(5-1-5 약분과 통분)예요.');
    // 7) 테스트
    cur.tests.forEach(t => push(t.ok / t.n >= 0.8 ? 'green' : 'yellow', `단원 테스트 ${t.title}: ${t.ok}/${t.n} (${t.verdict})`, '', t.ok / t.n >= 0.8 ? '다음 단원으로 넘어가도 돼요.' : '틀린 단계(기본/응용/심화)에 맞춰 앱이 다음 할 일을 정해 줘요. 그대로 따라가면 돼요.'));
    // 8) 지난주와 비교
    if (prev && prev.activeDays) {
      const dm = cur.minutes - prev.minutes, dp = cur.problems - prev.problems;
      const da = cur.acc.basic != null && prev.acc.basic != null ? cur.acc.basic - prev.acc.basic : null;
      push(dp >= 0 ? 'green' : 'yellow', `지난주와 비교: 문제 ${dp >= 0 ? '+' : ''}${dp}개, 시간 ${dm >= 0 ? '+' : ''}${dm}분${da != null ? `, 기본 정답률 ${da >= 0 ? '+' : ''}${da}%p` : ''}`,
        `지난주 ${prev.problems}문제 ${prev.minutes}분 → 이번 주 ${cur.problems}문제 ${cur.minutes}분.`, da != null && da < -10 ? '정답률이 떨어졌어요. 새 단원이 어려워진 건지, 피곤한 시간에 했는지 봐 주세요.' : '');
    }
    // 9) 시작 시각
    if (cur.startHours.length >= 3) { const sorted = [...cur.startHours].sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)], spread = sorted[sorted.length - 1] - sorted[0];
      if (med >= 21) push('yellow', `주로 밤 ${med}시에 시작해요`, '늦은 시간에는 실수가 늘어요.', '저녁 식사 전후로 당기면 같은 양도 덜 힘들어요.');
      else if (spread >= 5) push('yellow', `시작 시각이 ${sorted[0]}시~${sorted[sorted.length - 1]}시로 들쭉날쭉해요`, '정해진 시각이 있으면 "해야 하나?" 고민하는 힘이 안 들어요.', '매일 같은 시각(예: 저녁 7시 반)에 시작하기로 해 보세요.');
      else push('green', `보통 ${med}시쯤 시작해요`, '시작 시각이 일정해요.', ''); }
    // 10) 느낌
    if (cur.moods) { const m = cur.moods;
      if (m.drill['😣'] >= 2) push('red', `연산 뒤 😣 ${m.drill['😣']}번`, '연산 한 판이 끝날 때 기분이 😣인 날이 여러 번이에요: ' + m.drillBad.map(x => `${x.date.slice(5)} ${x.skill}(${x.wrong}/${x.n} 틀림)`).join(', '), '그 연산은 판을 줄이거나(설정 rounds) 잠시 다른 연산으로 바꿔 주세요. 틀림이 쌓이기 전에 끊는 게 먼저예요.');
      else if (m.drill['😣'] === 1) push('yellow', '연산 뒤 😣 1번', m.drillBad.map(x => `${x.date.slice(5)} ${x.skill}(${x.wrong}/${x.n} 틀림)`).join(', '), '한 번은 지켜봐요. 다음 주에도 같은 연산이면 바꿔요.');
      if (m.review['😣'] >= 2) push('yellow', `복습 뒤 😣 ${m.review['😣']}번`, '복습 판 뒤 기분이 😣인 날이 여러 번이에요.', '복습 한 판 문제 수(설정 daily.perRound)를 잠시 줄여요.');
      const okN = m.drill['😀'] + m.review['😀'] + m.mission['😀'], allN = m.drill.n + m.review.n + m.mission.n;
      if (allN >= 4 && okN === allN) push('green', `기분 체크 ${allN}번 모두 😀`, '연산·복습·미션 끝에 전부 😀를 골랐어요.', ''); }
    if (cur.feels.length) { const bad = cur.feels.filter(f => /힘|어려|싫|짜증|hard|bad|😫|😣|😞/.test(String(f))).length;
      if (bad >= 2) push('yellow', `"힘들었다"고 적은 날 ${bad}일`, '돌아보기에서 힘들다고 표시한 날이 여러 날이에요.', '어떤 단계가 힘들었는지 물어보고, 그 단계만 하루 줄여도 괜찮아요.'); }
    return out.sort((a, b) => ({ red: 0, yellow: 1, green: 2 })[a.level] - ({ red: 0, yellow: 1, green: 2 })[b.level]);
  }

  // 메인: 기준 날짜가 들어 있는 주(월~일)와 그 전 주를 요약하고 방향을 만든다
  function weekReport(S, D, P, when) {
    const d = when ? new Date(when + 'T12:00:00') : new Date();
    const days = P.weekRange(d), prevDays = P.weekRange(new Date(d.getTime() - 7 * 864e5));
    const cur = summarizeWeek(S, D, P, days), prev = summarizeWeek(S, D, P, prevDays);
    const srs = P.srsState(S), boxes = [0, 0, 0, 0, 0, 0];
    Object.values(srs).forEach(x => { boxes[Math.min(5, x.box)]++; });
    return { week: { from: days[0], to: days[6] }, cur, prev, boxes, due: P.reviewDue(S, D), directions: directions(cur, prev, S, D, P), plan: plannedPerDay(S, P) };
  }

  // 글로 된 보고서 (터미널·복사용). 화면용은 parent.html 이 따로 그린다.
  function textReport(r) {
    const L = [], c = r.cur, lv = { red: '🔴', yellow: '🟡', green: '🟢' };
    L.push(`# 하준이 주간 분석 ${r.week.from} ~ ${r.week.to}`);
    L.push('');
    L.push(`공부한 날 ${c.activeDays}일 · 평일 코스 완주 ${c.courseDays}일 · 모두 ${c.problems}문제 · 푸는 시간 ${c.minutes}분 (하루 평균 ${c.avgMinutes}분, ${c.avgProblems}문제)`);
    L.push(`정답률 — 연산 ${c.acc.drill ?? '-'}% · 복습 ${c.acc.review ?? '-'}% · 기본 ${c.acc.basic ?? '-'}% · 응용 ${c.acc.app ?? '-'}% · 금요일 복습 ${c.acc.friday ?? '-'}% · 힌트 사용 ${c.acc.hintRate ?? 0}%`);
    if (c.moods) { const m = c.moods, f = o => o.n ? `😀${o['😀']} 😐${o['😐']} 😣${o['😣']}` : '기록 없음'; L.push(`기분 — 연산 ${f(m.drill)} · 복습 ${f(m.review)} · 미션 ${f(m.mission)}`); }
    if (c.flags && c.flags.length) L.push(`🚩 "문제가 이상해요" ${c.flags.length}번 — ${c.flags.map(x => x.skill + (x.seen ? '(확인함)' : '')).join(', ')}`);
    if (c.voice && c.voice.length) L.push(`🎙️ 말로 설명 ${c.voice.length}번 — ${c.voice.map(x => x.skill + ' ' + x.dur + '초' + (x.seen ? '(들음)' : '')).join(', ')}`);
    if (c.pad) L.push(`연습장 — 식을 쓴 문제 ${c.pad.wrote}/${c.pad.n} (응용에서 ${c.pad.rate ?? '-'}%) · 쓴 문제 정답률 ${c.pad.okWrote ?? '-'}% · 안 쓴 문제 ${c.pad.okBlank ?? '-'}%`);
    L.push(`복습 상자(간격 1→3→7→14→30일): ${r.boxes.map((n, i) => `${i === 0 ? '새로/틀림' : i + '단계'} ${n}`).join(' · ')} · 오늘 복습할 유형 ${r.due}개`);
    L.push('');
    L.push('## 하루하루');
    L.push('| 날짜 | 분 | 연산 | 복습 | 기본 | 응용 | 오답확인 | 테스트 | 금요복습 | 코스 |');
    L.push('|---|---|---|---|---|---|---|---|---|---|');
    c.perDay.forEach(x => L.push(`| ${x.date.slice(5)} ${x.dow} | ${x.active ? x.minutes : '-'} | ${x.n.drill ? `${x.n.drill - x.drillWrong}/${x.n.drill}` : '-'} | ${x.n.review ? `${x.reviewFirstOk}/${x.n.review}` : '-'} | ${x.n.basic ? `${x.basicOk}/${x.n.basic}` : '-'} | ${x.n.app ? `${x.appOk}/${x.n.app}` : '-'} | ${x.n.repair || '-'} | ${x.tests.map(t => `${t.ok}/${t.n}`).join(' ') || '-'} | ${x.n.friday ? `${x.fridayOk}/${x.n.friday}` : '-'} | ${x.courseDone ? '✅' : x.active ? '부분' : ''} |`));
    if (c.units.length) { L.push(''); L.push('## 단원: ' + c.units.map(u => `${u.icon} ${u.title}(${u.name})`).join(', ')); }
    if (c.skills.length) { L.push(''); L.push('## 연산'); c.skills.forEach(s => { L.push(`- ${s.name}: ${s.rounds}판 ${s.n}문제, 실수 ${s.wrong} (${s.wrongRate}%), 문제당 ${s.secPer}초${Object.keys(s.why).length ? ' · 실수 종류 ' + Object.entries(s.why).map(([k, v]) => `${k} ${v}`).join(', ') : ''}`);
      const seen = new Set(); s.miss.filter(m => !seen.has(m.q) && seen.add(m.q)).slice(0, 4).forEach(m => L.push(`    · ${m.q} → 썼던 답 ${m.a} / 정답 ${m.c}`)); }); }
    if (c.weak.length) { L.push(''); L.push('## 틀린 유형 (많이 틀린 순)'); c.weak.slice(0, 10).forEach(o => L.push(`- ${o.unit} — ${o.skill}: ${o.wrong}/${o.n} 틀림${o.hint ? `, 힌트 ${o.hint}` : ''}`)); }
    if (c.openWrong.length) { L.push(''); L.push(`## 아직 못 고친 오답 ${c.openWrong.length}개`); c.openWrong.slice(0, 8).forEach(o => L.push(`- ${o.date} ${o.unit} — ${o.skill} (${o.repair || 'todo'})`)); }
    L.push(''); L.push('## 다음 주 방향');
    r.directions.forEach(d => { L.push(`${lv[d.level]} **${d.title}**`); if (d.why) L.push(`   왜: ${d.why.replace(/\n/g, '\n   ')}`); if (d.action) L.push(`   어떻게: ${d.action}`); });
    return L.join('\n');
  }

  return { weekReport, summarizeWeek, directions, textReport, plannedPerDay };
});
