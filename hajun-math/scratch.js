/* ✏️ 연습장 (2026-12-02)
   - 문제 아래에 손가락·애플펜슬로 식을 쓰는 흰 칸. 미션(기본·응용·오답 확인·테스트·금요일 복습)과 복습 판에 붙인다. 연산 훈련은 빠르게 치는 곳이라 뺀다.
   - 그린 내용은 저장하지 않는다(기록이 커져서 동기화가 느려짐). 대신 "식을 썼는지"(wrote)만 시도 기록에 pad:true/false 로 남겨서
     주간 분석에서 "식을 쓴 문제와 안 쓴 문제의 정답률"을 비교할 수 있게 한다.
   - 문제마다 종이가 따로다(열쇠 key). 같은 화면 안에서 문제 사이를 오가면 그 문제의 종이가 다시 나온다. 화면을 떠나면 사라진다.
   - 쓰는 법: 화면 HTML에 SCRATCH.html(key) 를 넣고, 그려진 뒤 SCRATCH.bind() 를 한 번 부른다. SCRATCH.wrote(key) 로 썼는지 확인.
   - 애플펜슬을 한 번이라도 쓰면 그 뒤로는 손가락 터치는 무시한다(손바닥이 닿아도 선이 안 생김). */
(function () {
  const papers = {};                       // key → { strokes: [[{x,y}], ...], big: false }
  let penSeen = false;
  const INK = '#1d2a44', PEN_W = 3, ERASE_W = 26, H_SMALL = 230, H_BIG = 440;
  const paper = key => papers[key] || (papers[key] = { strokes: [], big: false });
  const css = `.scratch{margin:12px 0 6px;border:2px dashed #cfd6e4;border-radius:14px;background:#fff;overflow:hidden}
.scratch .sbar{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#f6f8fc;border-bottom:1px solid #e6eaf2;flex-wrap:wrap}
.scratch .sbar b{font-size:14px;color:#5a6680;margin-right:auto}
.scratch .sbar button{border:1px solid #dfe5f0;background:#fff;border-radius:10px;padding:6px 10px;font-size:14px;font-family:inherit;cursor:pointer;color:#1d2a44;touch-action:manipulation}
.scratch .sbar button.on{background:#2f5bd3;color:#fff;border-color:#2f5bd3}
.scratch canvas{display:block;width:100%;touch-action:none;background:repeating-linear-gradient(#fff 0 29px,#eef2f9 29px 30px)}`;
  function ensureStyle() { if (document.getElementById('scratchCss')) return; const s = document.createElement('style'); s.id = 'scratchCss'; s.textContent = css; document.head.appendChild(s); }
  // 화면에 넣을 HTML. 한 화면에 연습장은 하나만 둔다(id 고정).
  function html(key, label) {
    const p = paper(key);
    return `<div class="scratch" id="scratch" data-key="${String(key).replace(/"/g, '')}"><div class="sbar"><b>✏️ ${label || '연습장 · 식을 먼저 써요'}</b>
      <button id="scPen" class="on" onclick="SCRATCH.tool('pen')">✏️ 펜</button><button id="scEr" onclick="SCRATCH.tool('eraser')">🧽 지우개</button>
      <button onclick="SCRATCH.undo()">↩ 되돌리기</button><button onclick="SCRATCH.clear()">🗑 다 지우기</button><button id="scBig" onclick="SCRATCH.big()">${p.big ? '▲ 작게' : '▼ 더 넓게'}</button></div>
      <canvas id="scCv" height="${p.big ? H_BIG : H_SMALL}"></canvas></div>`;
  }
  let cv = null, ctx = null, key = null, tool = 'pen', drawing = null, dpr = 1;
  function fit() {
    const p = paper(key), w = cv.clientWidth || 600, h = p.big ? H_BIG : H_SMALL; dpr = window.devicePixelRatio || 1;
    cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    redraw();
  }
  function strokePath(s) {
    if (!s.pts.length) return;
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'; ctx.strokeStyle = INK; ctx.lineWidth = s.erase ? ERASE_W : PEN_W;
    ctx.beginPath(); ctx.moveTo(s.pts[0].x, s.pts[0].y);
    if (s.pts.length === 1) ctx.lineTo(s.pts[0].x + 0.1, s.pts[0].y);
    for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
    ctx.stroke();
  }
  function redraw() { if (!ctx) return; ctx.clearRect(0, 0, cv.width, cv.height); paper(key).strokes.forEach(strokePath); ctx.globalCompositeOperation = 'source-over'; }
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function down(e) {
    if (e.pointerType === 'pen') penSeen = true; else if (penSeen && e.pointerType === 'touch') return;   // 펜을 쓰면 손바닥(터치)은 무시
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    drawing = { id: e.pointerId, pts: [pos(e)], erase: tool === 'eraser' }; paper(key).strokes.push(drawing); strokePath(drawing);
  }
  function move(e) {
    if (!drawing || e.pointerId !== drawing.id) return; e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; evs.forEach(x => drawing.pts.push(pos(x)));
    // 마지막 몇 점만 그리면 되지만 간단히 그 선 전체를 다시 그린다 (지우개는 겹쳐 그려도 결과 같음)
    const s = drawing, n = s.pts.length; if (n < 2) return;
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'; ctx.strokeStyle = INK; ctx.lineWidth = s.erase ? ERASE_W : PEN_W;
    ctx.beginPath(); ctx.moveTo(s.pts[Math.max(0, n - 1 - evs.length)].x, s.pts[Math.max(0, n - 1 - evs.length)].y);
    for (let i = Math.max(1, n - evs.length); i < n; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y); ctx.stroke();
  }
  function up(e) { if (!drawing || e.pointerId !== drawing.id) return; drawing = null; ctx.globalCompositeOperation = 'source-over'; }
  // 화면을 그린 뒤 한 번 부른다: 캔버스에 손을 연결하고 그 문제의 종이를 다시 그린다
  function bind() {
    const el = document.getElementById('scCv'), box = document.getElementById('scratch'); if (!el || !box) { cv = null; ctx = null; key = null; return false; }
    ensureStyle(); cv = el; key = box.dataset.key; drawing = null;
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    setTool(tool); fit(); return true;
  }
  function setTool(t) { tool = t; const p = document.getElementById('scPen'), er = document.getElementById('scEr'); if (p) p.classList.toggle('on', t === 'pen'); if (er) er.classList.toggle('on', t === 'eraser'); }
  // 썼는지: 펜 선이 하나라도 있고, 점을 찍은 정도(3점 미만)가 아니면 쓴 것으로 본다
  const wrote = k => paper(k).strokes.some(s => !s.erase && s.pts.length >= 3);
  window.addEventListener('resize', () => { if (cv && document.body.contains(cv)) fit(); });
  window.SCRATCH = {
    html, bind, wrote,
    tool: setTool,
    undo: () => { if (!key) return; const st = paper(key).strokes; st.pop(); redraw(); },
    clear: () => { if (!key) return; paper(key).strokes = []; redraw(); },
    big: () => { if (!key) return; const p = paper(key); p.big = !p.big; const b = document.getElementById('scBig'); if (b) b.textContent = p.big ? '▲ 작게' : '▼ 더 넓게'; fit(); },
    forget: k => { delete papers[k]; },
    reset: () => { Object.keys(papers).forEach(k => delete papers[k]); },
  };
})();
