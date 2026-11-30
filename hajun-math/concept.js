/* 📖 개념 수업 (2026-11-28)
   - concept_data.js(window.CONCEPT_DATA)의 단원별 수업을 한 장씩 넘기며 읽는다:
     도입 → 핵심 생각(예제 포함) → 자주 틀리는 것 → 직접 해 보기(채점) → 새 낱말·예제
   - 미션의 '개념' 단계(mode 'mission')와 언제든 다시 보는 '개념 노트'(mode 'note')에서 같이 쓴다.
   - mission.html의 전역(esc, grade, S, save, render, finishStep, byUnit)을 쓴다. */
(function () {
  const L = () => window.CONCEPT_DATA || {};
  function lesson(uid) { return L()[uid] || null; }
  function pages(ls) { return 1 + ls.ideas.length + 3; }      // 도입 + 생각들 + 실수 + 직접 해 보기 + 낱말
  function newState() { return { page: 0, chk: [] }; }
  function css() {
    if (document.getElementById('cp-css')) return;
    const st = document.createElement('style'); st.id = 'cp-css';
    st.textContent = `.cp-nav{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:14px}.cp-dots{display:flex;gap:5px;flex-wrap:wrap}.cp-dots i{width:9px;height:9px;border-radius:50%;background:#dfe4ee;display:inline-block}.cp-dots i.on{background:#3b5bdb}.cp-dots i.done{background:#9fb3f0}
.cp-hook{font-size:18px;line-height:1.7;background:#fff8e6;border:1px solid #f4dfa4;border-radius:14px;padding:14px}.cp-goal{margin-top:12px;padding:12px 14px;background:var(--soft,#eef2ff);border-radius:12px}
.cp-idea h3{font-size:21px;margin:4px 0 8px}.cp-idea .t{font-size:18px;line-height:1.7}.cp-ex{margin-top:12px;background:#f3fbf6;border:1px solid #bfe8d2;border-radius:14px;padding:12px 14px}.cp-ex b.q{font-size:19px;display:block;margin-bottom:6px}.cp-ex ol{margin:4px 0 6px;padding-left:22px;line-height:1.7}.cp-tip{margin-top:10px;padding:10px 12px;background:#fff3f3;border-left:4px solid #e36b6b;border-radius:8px;font-size:15px}
.cp-vs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}.cp-vs div{border-radius:12px;padding:12px}.cp-vs .w{background:#fdeeee;border:1px solid #f3c9c9}.cp-vs .r{background:#e6f7ee;border:1px solid #bfe8d2}.cp-vs b{display:block;margin-bottom:6px}
.cp-chk{margin-top:12px;padding:12px;border:1px solid #d6e1ff;border-radius:14px}.cp-chk .q{font-size:18px}.cp-chk input{font-size:20px;padding:8px 10px;border:2px solid #c9d3ea;border-radius:10px;width:160px}.cp-chk .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
.cp-words{display:grid;gap:8px;margin-top:8px}.cp-words div{background:#f6f8fc;border-radius:10px;padding:10px 12px}.cp-words b{color:#3b5bdb}
@media (max-width:520px){.cp-vs{grid-template-columns:1fr}}`;
    document.head.appendChild(st);
  }
  // 분수 답 세 칸 (2026-11-30, mission.html·drill.html 과 같은 모양): 자연수 · 분자/분모
  function isFrac(c) { return !!(c.a && (c.a.simp || /\d\s*\/\s*\d/.test(String(c.a.value || '')))); }
  function fracBoxes(i, v) {
    const m = String(v || '').match(/^\s*(\d+)?\s*(?:와|과)?\s*(?:(\d+)\s*\/\s*(\d+))?\s*$/), f = m && (m[1] || m[2]) ? { w: m[1] || '', n: m[2] || '', d: m[3] || '' } : { w: '', n: '', d: '' };
    const box = k => `<input id="cin${i}${k}" inputmode="numeric" autocomplete="off" value="${esc(f[k])}" oninput="this.value=this.value.replace(/\\D/g,'')" onkeydown="if(event.key==='Enter'){event.preventDefault();CONCEPT.check(${i})}">`;
    return `<div class="fracin"><div class="fcol">${box('w')}<span>자연수</span></div><div class="fcol"><div class="fstack">${box('n')}${box('d')}</div><span>분자 / 분모</span></div></div>`;
  }
  // ---------- 화면 ----------
  function html(ls, st, mode, extra) {
    css();
    const n = pages(ls), p = Math.max(0, Math.min(n - 1, st.page)), k = ls.ideas.length, u = unitById[ls.unit_id];
    const dots = `<div class="cp-dots">${Array.from({ length: n }, (_, i) => `<i class="${i === p ? 'on' : i < p ? 'done' : ''}"></i>`).join('')}</div>`;
    let body = '', title = '';
    if (p === 0) { title = `📖 ${esc(u.title)} · 오늘 배울 것`;
      body = `<div class="cp-hook">${esc(ls.hook)}</div><div class="cp-goal">🎯 <b>오늘 배우면</b> ${esc(ls.goal)}</div>
        <p class="muted" style="margin-top:12px">핵심 생각 ${k}개: ${ls.ideas.map((x, i) => `${i + 1}. ${esc(x.title)}`).join(' · ')}</p>`; }
    else if (p <= k) { const d = ls.ideas[p - 1], ex = d.example; title = `💡 핵심 생각 ${p} / ${k}`;
      body = `<div class="cp-idea"><h3>${esc(d.title)}</h3><div class="t">${esc(d.text)}</div>
        <div class="cp-ex"><b class="q">예제: ${esc(ex.q)}</b><ol>${ex.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><div>답: <b>${esc(ex.a)}</b></div></div>
        ${d.tip ? `<div class="cp-tip">⚠️ ${esc(d.tip)}</div>` : ''}</div>`; }
    else if (p === k + 1) { const m = ls.mistake; title = '🚫 자주 틀리는 것';
      body = `<div class="q">${esc(m.q)}</div><div class="cp-vs"><div class="w"><b>❌ 이렇게 하면 틀려요</b>${esc(m.wrong)}</div><div class="r"><b>⭕ 바른 풀이</b>${esc(m.right)}</div></div>
        <div class="cp-tip" style="background:#eef2ff;border-color:#3b5bdb">💬 ${esc(m.why)}</div>`; }
    else if (p === k + 2) { title = '✍️ 직접 해 보기';
      body = `<p class="muted">배운 대로 풀어 보세요. 두 번 틀리면 답을 보여 줘요.${mode === 'mission' ? ' 두 문제를 끝내면 다음으로 갈 수 있어요.' : ''}</p>` +
        ls.check.map((c, i) => { const s = st.chk[i] || (st.chk[i] = { tries: 0, ok: false, shown: false, input: '' });
          const done = s.ok || s.shown;
          return `<div class="cp-chk"><div class="q">${i + 1}. ${esc(c.q)}</div>
            ${done ? `<div class="fb ${s.ok ? 'ok' : 'info'}" style="margin-top:8px">${s.ok ? `⭕ 정답! ${esc(c.a.value)}${c.a.unit ? ' ' + esc(c.a.unit) : ''}` : `답은 <b>${esc(c.a.value)}${c.a.unit ? ' ' + esc(c.a.unit) : ''}</b>이에요. ${esc(c.hint || '')}`}</div>`
                 : `<div class="row">${isFrac(c) ? fracBoxes(i, s.input) : `<input id="cin${i}" inputmode="decimal" value="${esc(s.input)}" placeholder="답" onkeydown="if(event.key==='Enter'){event.preventDefault();CONCEPT.check(${i})}">`}${c.a.unit ? `<span>${esc(c.a.unit)}</span>` : ''}<button class="btn small" onclick="CONCEPT.check(${i})">확인</button></div>
                    ${s.msg ? `<div class="fb no" style="margin-top:8px;padding:10px">${esc(s.msg)}${s.tries >= 1 && c.hint ? `<br>💡 힌트: ${esc(c.hint)}` : ''}</div>` : ''}`}</div>`; }).join(''); }
    else { title = '📚 새 낱말과 예제 하나 더';
      body = `<div class="cp-words">${ls.words.map(w => `<div><b>${esc(w[0])}</b> — ${esc(w[1])}</div>`).join('')}</div>${extra || ''}`; }
    const canNext = p < n - 1 && !(mode === 'mission' && p === k + 2 && !ls.check.every((c, i) => st.chk[i] && (st.chk[i].ok || st.chk[i].shown)));
    const last = p === n - 1;
    const nav = `<div class="cp-nav"><button class="btn ghost small" onclick="CONCEPT.go(-1)" ${p === 0 ? 'disabled' : ''}>← 이전</button>${dots}
      ${last ? (mode === 'mission' ? `<button class="btn" onclick="finishStep('concept')">이해했어요! 문제 풀러 가기 →</button>` : `<button class="btn" onclick="CONCEPT.close()">닫기</button>`)
             : `<button class="btn ${canNext ? '' : 'ghost'} small" onclick="CONCEPT.go(1)" ${canNext ? '' : 'disabled'}>다음 →</button>`}</div>`;
    return `<div class="card"><h3 style="margin:0 0 10px">${title} <span class="muted" style="font-weight:400">${p + 1}/${n}</span></h3>${body}${nav}</div>`;
  }
  // ---------- 상태 ----------
  let cur = null;                       // {ls, st, mode}
  function bind(ls, st, mode) { cur = { ls, st, mode }; }
  function go(d) { if (!cur) return; const n = pages(cur.ls); cur.st.page = Math.max(0, Math.min(n - 1, cur.st.page + d)); save(); render(); window.scrollTo(0, 0); }
  function check(i) { if (!cur) return; const c = cur.ls.check[i], s = cur.st.chk[i] || (cur.st.chk[i] = { tries: 0, ok: false, shown: false, input: '' });
    const el = document.getElementById('cin' + i), fw = document.getElementById(`cin${i}w`);
    if (fw) { const g = k => (document.getElementById(`cin${i}${k}`).value || '').replace(/\D/g, ''); const w = g('w'), n = g('n'), d = g('d'); s.input = (n || d) ? `${w ? w + ' ' : ''}${n}/${d}` : w; }
    else s.input = el ? el.value : s.input;
    const g = grade({ a: { value: c.a.value, unit: c.a.unit || '', simp: !!c.a.simp } }, s.input);
    if (g.ok) { s.ok = true; s.msg = ''; }
    else if (g.retry || g.empty) s.msg = g.msg;             // 형식 오류는 횟수로 세지 않음
    else { s.tries++; s.msg = s.tries >= 2 ? '' : '아직 아니에요. 한 번 더 생각해 봐요.'; if (s.tries >= 2) s.shown = true; }
    save(); render(); const el2 = document.getElementById('cin' + i); if (el2) el2.focus(); }
  function close() { if (cur && cur.mode === 'note') { page = 'home'; cur = null; render(); window.scrollTo(0, 0); } }
  // 둘째 날부터: 요약(목표·핵심 생각 제목·자주 틀리는 것) + 전체 다시 읽기
  function summary(ls, u) { css(); const m = ls.mistake;
    return `<div class="card"><h3 style="margin:0 0 10px">💡 개념 다시 보기 · ${esc(u.title)}</h3><div class="cp-goal">🎯 ${esc(ls.goal)}</div>
      <ol style="line-height:1.8;margin:12px 0 4px;padding-left:22px">${ls.ideas.map(d => `<li><b>${esc(d.title)}</b> — ${esc(d.tip || d.text)}</li>`).join('')}</ol>
      <div class="q" style="margin-top:12px">🚫 ${esc(m.q)}</div><div class="cp-vs"><div class="w"><b>❌</b>${esc(m.wrong)}</div><div class="r"><b>⭕</b>${esc(m.right)}</div></div>
      <div class="cp-nav"><button class="btn ghost small" onclick="S.active.cpFull=true;save();render()">📖 전체 다시 읽기</button><button class="btn" onclick="finishStep('concept')">기억나요! 문제 풀러 가기 →</button></div></div>`; }
  window.CONCEPT = { lesson, html, summary, newState, bind, go, check, close, pages };
})();
