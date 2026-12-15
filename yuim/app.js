/* 유아임용 만점 합격LAB — 동작 코드
   - 문제 데이터: data/questions.js (window.YDB) ← tools/04_build_db.py 가 만듭니다.
   - 학습 기록: 이 브라우저의 localStorage('yuim.v1')에 저장되고, 열쇠가 있는 기기끼리는 Supabase(yuim_sync)로 자동 합쳐집니다.
   - 인터넷 배포판은 boot.js 가 잠긴 데이터를 풀어 window.YDB / window.YENC / window.YSYNC 를 준비한 뒤 이 파일을 실행합니다.
   구성: ①기본 도구 ②기록·통계 계산 ③문항 그리기 ④화면(오늘/문제은행/모의고사/복습/분석/설정) ⑤풀이·채점 흐름 ⑥기기 간 동기화 */
(function () {
'use strict';

/* ───────── ① 기본 도구 ───────── */
const DB = window.YDB || { built: '', areas: {}, items: [], mocks: [], cloze: [] };
const AR = DB.areas, ITEMS = DB.items, BY = {};
ITEMS.forEach(x => { BY[x.id] = x; });
const KEY = 'yuim.v1';
const SY = window.YSYNC || null;            // 열쇠가 있는 기기에서만: { code, key, link, url, apikey, just }
const DEV = (() => {                        // 이 브라우저(기기)의 번호: 날짜별 학습량을 기기별로 따로 세어 두 번 세지 않게 함
  try { let d = localStorage.getItem('yuim.dev'); if (!d || !/^[a-z0-9]{6,16}$/.test(d)) { d = Math.random().toString(36).slice(2, 10).padEnd(6, '0'); localStorage.setItem('yuim.dev', d); } return d; }
  catch (e) { return 'tmp' + Math.random().toString(36).slice(2, 8); }
})();
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dstr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dnum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const pct = (g, m) => m ? Math.round(g / m * 100) : 0;
const fmt = n => (Math.round(n * 10) / 10).toString();
const aName = c => (AR[c] ? AR[c].s : c);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const SETD = { goal: 4, examDate: '2027-11-06', old: false, hideT: false };       // 기기끼리 합치는 설정과 기본값
const DEF = () => ({ v: 1, goal: 4, examDate: '2027-11-06', old: false, theme: '', hideT: false, setT: {}, ep: 0,
  log: {}, sr: {}, dd: {}, notes: {}, notesT: {}, edits: {}, editsT: {}, marks: {}, marksT: {}, exams: [], today: null, cur: null, czd: {}, pads: {} });
const IS_IPAD = /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const PAD_ON = IS_IPAD || (() => { try { return localStorage.getItem('yuim.padforce') === '1'; } catch (e) { return false; } })();   // 연습장은 아이패드에서만(점검용 예외 표시)
const PID_RE = /^(it|pg)-[A-Za-z0-9_-]{2,40}$/;        // 연습장 번호: it-문항번호(문항 연습장) / pg-…(자유 연습장)
const itemPid = id => 'it-' + id;
const tnow = prev => Math.max(Date.now(), (prev || 0) + 1);   // 바뀐 시각: 기기 시계가 늦어도 이전 값보다는 항상 뒤
// 저장된 기록·가져온 백업의 모양을 하나하나 검사한다. 잘못된 값은 버리고 기본값으로 채워서,
// 손상되거나 조작된 파일 때문에 화면이 깨지거나 엉뚱한 코드가 끼어드는 일을 막는다.
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nn = v => (typeof v === 'number' && isFinite(v) && v >= 0) ? v : undefined;      // 0 이상의 숫자만 통과
const str = (v, d) => typeof v === 'string' ? v : d;
const strArr = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function omap(src, fn) { const r = {}; if (isObj(src)) for (const k of Object.keys(src)) { const v = fn(src[k], k); if (v !== undefined) r[k] = v; } return r; }
function sanitizeCur(c) {
  if (!isObj(c)) return null;
  const ids = strArr(c.ids); if (!ids.length) return null;
  const o = { mode: str(c.mode, 'practice'), ids, title: str(c.title, '학습'), i: Number.isInteger(c.i) && c.i >= 0 && c.i < ids.length ? c.i : 0,
    phase: c.phase === 'check' ? 'check' : 'solve', day: str(c.day, ''), t0: nn(c.t0) || Date.now(),
    ans: omap(c.ans, a => isObj(a) ? omap(a, v => str(v, undefined)) : undefined),
    sc: omap(c.sc, a => isObj(a) ? omap(a, nn) : undefined),
    res: Array.isArray(c.res) ? c.res.filter(r => isObj(r) && typeof r.id === 'string').map(r => r.read === true ? { id: r.id, g: 0, m: 0, read: true } : { id: r.id, g: nn(r.g) || 0, m: nn(r.m) || 0 }) : [] };
  if (c.v2 === true) o.v2 = true;
  if (isObj(c.exam)) { o.exam = { name: str(c.exam.name, '시험'), dur: nn(c.exam.dur) || 0, end: nn(c.exam.end) || 0 }; if (nn(c.exam.used) !== undefined) o.exam.used = c.exam.used; }
  return o;
}
function sanitize(d) {
  const o = DEF(); if (!isObj(d)) return o;
  o.goal = [2, 4, 6, 8].includes(d.goal) ? d.goal : 4;
  o.examDate = typeof d.examDate === 'string' && DAY.test(d.examDate) ? d.examDate : o.examDate;
  o.old = d.old === true; o.hideT = d.hideT === true; o.ep = nn(d.ep) || 0;
  o.setT = omap(d.setT, (v, k) => k in SETD ? nn(v) : undefined);
  if (nn(d.setAt)) for (const k in SETD) if (!o.setT[k]) o.setT[k] = d.setAt;          // 예전 형식(설정 전체에 시각 하나)
  o.theme = ['', 'light', 'dark'].includes(d.theme) ? d.theme : '';
  o.log = omap(d.log, L => Array.isArray(L) ? L.filter(isObj).slice(-6).map(x => { const e = { t: nn(x.t) || 0, s: omap(x.s, nn), c: str(x.c, '') }; if (isObj(x.a)) e.a = omap(x.a, v => str(v, undefined)); return e; }) : undefined);
  o.sr = omap(d.sr, x => isObj(x) && nn(x.due) !== undefined ? { ivl: nn(x.ivl) || 1, due: x.due } : undefined);
  const dayMap = m => omap(m, (x, k) => DAY.test(k) && isObj(x) ? { n: nn(x.n) || 0, g: nn(x.g) || 0, m: nn(x.m) || 0 } : undefined);
  o.dd = omap(d.dd, (m, dev) => /^[A-Za-z0-9]{3,16}$/.test(dev) && isObj(m) ? dayMap(m) : undefined);
  if (isObj(d.days) && !o.dd[DEV]) o.dd[DEV] = dayMap(d.days);        // 예전 형식(기기 구분 없음) → 이 기기 기록으로
  o.notesT = omap(d.notesT, nn); o.editsT = omap(d.editsT, nn); o.marksT = omap(d.marksT, nn);
  o.notes = omap(d.notes, v => str(v, undefined));
  o.edits = omap(d.edits, v => str(v, undefined));
  o.marks = omap(d.marks, v => v ? 1 : undefined);
  const czMap = m => omap(m, v => Array.isArray(v) && nn(v[0]) !== undefined && nn(v[1]) !== undefined ? [v[0], v[1]] : undefined);
  o.czd = omap(d.czd, (m, dev) => /^[A-Za-z0-9]{3,16}$/.test(dev) && isObj(m) ? czMap(m) : undefined);
  if (isObj(d.clz) && !o.czd[DEV]) o.czd[DEV] = czMap(d.clz);       // 예전 형식(기기 구분 없음) → 이 기기 기록으로
  o.exams = Array.isArray(d.exams) ? d.exams.filter(isObj).slice(-200).map(e => ({ t: nn(e.t) || 0, name: str(e.name, '시험'), g: nn(e.g) || 0, m: nn(e.m) || 0, dur: nn(e.dur) || 0,
    ar: omap(e.ar, v => Array.isArray(v) ? [nn(v[0]) || 0, nn(v[1]) || 0] : undefined) })) : [];
  o.today = isObj(d.today) && typeof d.today.d === 'string' && DAY.test(d.today.d) ? { d: d.today.d, ids: strArr(d.today.ids), done: strArr(d.today.done), at: nn(d.today.at) || 0 } : null;
  o.pads = omap(d.pads, (v, pid) => PID_RE.test(pid) && isObj(v) ? { it: pid.startsWith('it-') ? pid.slice(3) : '', t: str(v.t, '').slice(0, 80), x: str(v.x, '').slice(0, 20000),
    c: nn(v.c) || 0, u: nn(v.u) || 0, du: nn(v.du) || 0, d: v.d === true, del: v.del === true } : undefined);
  o.cur = sanitizeCur(d.cur);
  return o;
}
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { return DEF(); }
  if (!raw) return DEF();
  try { return sanitize(JSON.parse(raw)); }
  catch (e) { try { localStorage.setItem(KEY + '.broken', raw); } catch (x) { /* 공간 부족: 무시 */ } return DEF(); }   // 읽을 수 없는 기록은 지우지 않고 따로 보관
}
let S = load(), lastWarn = 0;
function save(noPush) {      // 저장에 성공하면 true. 동기화 중이면 잠시 뒤 온라인 보관함에도 올림
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { if (Date.now() - lastWarn > 30000) { lastWarn = Date.now(); toast('기록을 저장하지 못했어요. 브라우저 저장 공간이나 사생활 보호 모드를 확인하세요.'); } return false; }
  if (SY && !noPush) schedulePush();
  return true;
}
function applyTheme() { if (S.theme) document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme; }

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
function modal(html, onOk, okLabel = '확인', cancelLabel = '취소', onClose) {
  const L = $('#layer');
  L.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div><div class="stack">${html}</div>
    <div class="row" style="margin-top:18px;justify-content:flex-end">${cancelLabel ? `<button class="btn sec" data-m="0">${cancelLabel}</button>` : ''}<button class="btn" data-m="1">${okLabel}</button></div></div></div>`;
  const close = () => { L.innerHTML = ''; L.onclick = null; L._close = null; if (onClose) onClose(); };
  L._close = close;
  L.onclick = e => { const b = e.target.closest('[data-m]'); if (!b && !e.target.classList.contains('modal')) return; close(); if (b && b.dataset.m === '1' && onOk) onOk(); };
}

/* ───────── ② 기록·통계 계산 ───────── */
// 채점 대상 하위 물음: '구 교육과정' 물음은 설정에서 켜야 포함
const subs = it => it.subs.filter(s => S.old || s.cu !== 'old');
const usable = it => it.ready && subs(it).length > 0;
const maxOf = it => subs(it).reduce((a, s) => a + s.p, 0);
const last = id => { const l = S.log[id]; return l && l.length ? l[l.length - 1] : null; };
// 옛 판은 답을 적지 않으면 0점이 자동으로 골라져 저장됐음 → 새 판이 쓴 기록에는 c 끝에 '+'를 붙여 구별
const wroteSome = l => Object.values(l.a || {}).some(v => v && String(v).trim());
const isRead = l => l.c === 'read' || !Object.keys(l.s || {}).length || (!/\+$/.test(l.c || '') && !wroteSome(l) && !Object.values(l.s || {}).some(v => v > 0));   // 읽기만 한 풀이(옛 판의 '답 없이 자동 0점' 포함)
const dayAgo = l => dnum(dstr()) - dnum(dstr(new Date(l.t)));
function trimLog(all) {                          // 최근 6회만 보관. 다만 점수를 매긴 마지막 풀이는 남김(읽기만 여러 번 해도 점수가 사라지지 않게). 답안 글은 최근 2회 + 그 풀이만
  let keep = all.slice(-6);
  if (all.length > 6 && !keep.some(x => !isRead(x))) { const sc = all.slice(0, -6).reverse().find(x => !isRead(x)); if (sc) keep = [sc].concat(keep.slice(1)); }
  const ks = keep.reduce((k, x, i) => (isRead(x) ? k : i), -1);
  keep.forEach((x, i) => { if (i < keep.length - 2 && i !== ks) delete x.a; });
  return keep;
}
const lastS = id => { const l = S.log[id] || []; for (let i = l.length - 1; i >= 0; i--) if (!isRead(l[i])) return l[i]; return null; };   // 점수를 매긴 마지막 풀이
function rateOf(id) {
  const it = BY[id], l = lastS(id); if (!it || !l) return null;
  let g = 0, m = 0; subs(it).forEach(s => { if (l.s[s.k] != null) { g += l.s[s.k]; m += s.p; } });
  return m ? g / m : null;
}
function record(id, scores, answers, mode, read) {      // read: 점수 없이 '읽고 익힘'
  const it = BY[id]; if (!it) return { g: 0, m: 0 };
  const L = S.log[id] = S.log[id] || [];
  if (read) scores = {};
  const prev = lastS(id), pr = prev ? (() => { let g = 0, m = 0; subs(it).forEach(s => { if (prev.s[s.k] != null) { g += prev.s[s.k]; m += s.p; } }); return m ? g / m : 1; })() : 1;
  L.push({ t: Date.now(), s: scores, a: answers || {}, c: read ? 'read' : (mode || '') + '+' });
  S.log[id] = trimLog(L);
  let g = 0, m = 0; subs(it).forEach(s => { if (scores[s.k] != null) { g += scores[s.k]; m += s.p; } });
  // 간격 반복: 잘 맞히면 멀리, 못 맞히면 이틀 뒤부터(다시 못 맞히면 3→5→7일로 조금씩 늘림). 매일 같은 문항이 되풀이되지 않게
  const r = m ? g / m : 0, td = dnum(dstr()), o = S.sr[id] || { ivl: 0 }, p0 = o.ivl || 0;
  const ivl = read ? Math.max(4, Math.round(Math.max(p0, 1.6) * 2.5)) : r >= .8 ? Math.max(4, Math.round(Math.max(p0, 1.6) * 2.5)) : r >= .5 ? Math.max(3, Math.round(p0 * 2)) : pr < .5 ? Math.max(3, Math.min(7, Math.round(p0 * 1.5))) : 2;   // 처음 못 맞히면 이틀 뒤, 계속 못 맞히면 3→5→7일
  S.sr[id] = { ivl: Math.min(ivl, 60), due: td + Math.min(ivl, 60) };
  const mine = S.dd[DEV] = S.dd[DEV] || {}, d = mine[dstr()] = mine[dstr()] || { n: 0, g: 0, m: 0 }; d.n++; d.g += g; d.m += m;
  save(); return { g, m };
}
function clzStat(id) { let ok = 0, n = 0; for (const dev in S.czd) { const x = S.czd[dev][id]; if (x) { ok += x[0]; n += x[1]; } } return [ok, n]; }
function dayStat(ds) { let n = 0, g = 0, m = 0; for (const dev in S.dd) { const x = S.dd[dev][ds]; if (x) { n += x.n; g += x.g; m += x.m; } } return { n, g, m }; }
function streak() {
  let n = 0; const d = new Date();
  if (!dayStat(dstr(d)).n) d.setDate(d.getDate() - 1);
  while (dayStat(dstr(d)).n > 0) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function stats() {
  const ar = {}, tp = {};
  for (const id in S.log) {
    const it = BY[id], l = lastS(id); if (!it || !l) continue;
    subs(it).forEach(s => {
      const v = l.s[s.k]; if (v == null || s.k === '체계') return;
      const a = ar[s.ar] = ar[s.ar] || { g: 0, m: 0, n: 0 }; a.g += v; a.m += s.p; a.n++;
      if (s.tp) { const k = s.ar + '|' + s.tp; const t = tp[k] = tp[k] || { g: 0, m: 0, n: 0, ar: s.ar, tp: s.tp, ids: [] }; t.g += v; t.m += s.p; t.n++; if (!t.ids.includes(id)) t.ids.push(id); }
    });
  }
  return { ar, tp };
}
// 기출에서 영역별로 몇 점이 나왔는지 (minYear 이후)
function weights(minYear) {
  const w = {}; let tot = 0;
  ITEMS.forEach(it => { if (it.src !== '기출' || it.year < minYear) return; it.subs.forEach(s => { if (s.k === '체계') return; w[s.ar] = (w[s.ar] || 0) + s.p; tot += s.p; }); });
  return { w, tot };
}
const fresh = it => it.src !== '모의' || !!S.log[it.id];   // 창작 모의 문항은 한 번 풀기 전까지 아껴 둠
function dueOf(id) {                              // 복습할 날(날짜 번호). 저장된 일정 + 같은 문항은 최소 이틀 간격 + 답 없이 0점인 풀이(=읽기만 함)는 3일 뒤
  const sr = S.sr[id]; if (!sr) return null;
  const l = last(id); if (!l) return sr.due;
  return Math.max(sr.due, dnum(dstr(new Date(l.t))) + (isRead(l) ? 3 : 2));
}
function dueIds() { const td = dnum(dstr()); return ITEMS.filter(it => usable(it) && S.sr[it.id] && dueOf(it.id) <= td).sort((a, b) => dueOf(a.id) - dueOf(b.id)).map(x => x.id); }
function wrongIds() { return Object.keys(S.log).filter(id => BY[id] && usable(BY[id]) && rateOf(id) != null && rateOf(id) < .6).sort((a, b) => rateOf(a) - rateOf(b)); }

// 오늘의 문제 고르기: 복습 대기 절반 + 새 문항(약한 영역·최근 기출 우선)
function pickDaily(n, exclude = []) {
  const ex = new Set(exclude), st = stats().ar;
  const pool = ITEMS.filter(it => usable(it) && it.paper !== 'E' && !ex.has(it.id) && fresh(it));
  const within = (id, d) => { const l = last(id); return !!(l && dayAgo(l) <= d); };
  const twinWithin = (it, d) => (it.origin && (within(it.origin, d) || ITEMS.some(v => v.origin === it.origin && v.id !== it.id && within(v.id, d)))) || ITEMS.some(v => v.origin === it.id && within(v.id, d));   // 최근에 푼 문항의 변형·원문항(비슷해서 되풀이 느낌)
  const twinRecent = it => twinWithin(it, 14);
  const out = [], seenAr = new Set();
  // 복습은 많아야 절반, 그중 '읽고 넘긴(점수 없는)' 문항의 복습은 4분의 1까지 — 손글씨로 풀고 읽고 넘기는 사람에게 매일 같은 문항이 절반씩 되풀이되지 않게
  const rCap = Math.max(1, Math.round(n / 4)); let nr = 0;
  for (const id of dueIds()) {
    if (out.length >= Math.ceil(n / 2)) break;
    if (ex.has(id) || BY[id].paper === 'E' || seenAr.has(BY[id].area) || twinWithin(BY[id], 3)) continue;
    const lz = last(id), rd = !lz || isRead(lz); if (rd && nr >= rCap) continue;
    out.push(id); seenAr.add(BY[id].area); if (rd) nr++;
  }
  const wt = it => { const a = st[it.area]; const r = a && a.m ? a.g / a.m : .5; let w = 1 + 2 * (1 - r); if (it.src === '기출' && it.year >= 2021) w *= 1.6; if (it.src !== '기출') w *= .9;
    if (out.some(id => BY[id].area === it.area)) w *= .25; if (twinRecent(it)) w *= .1; return w; };
  let cand = pool.filter(it => !S.log[it.id] && !out.includes(it.id));
  while (out.length < n && cand.length) {
    let tot = cand.reduce((a, it) => a + wt(it), 0), r = Math.random() * tot, k = 0;
    for (; k < cand.length - 1; k++) { r -= wt(cand[k]); if (r <= 0) break; }
    const it = cand.splice(k, 1)[0];
    if (it.origin && (out.includes(it.origin) || !S.log[it.origin])) { if (cand.length > n) continue; }   // 변형은 원문항을 푼 뒤에
    out.push(it.id);
  }
  if (out.length < n) {
    // 새 문항이 바닥났을 때: 최근 이틀 안에 본 문항은 빼고, 복습할 날이 가까운 것부터
    const rest = pool.filter(it => !out.includes(it.id) && !within(it.id, 2)).sort((a, b) => (dueOf(a.id) || 0) - (dueOf(b.id) || 0) || ((last(a.id) || {}).t || 0) - ((last(b.id) || {}).t || 0));
    const more = rest.length ? rest : pool.filter(it => !out.includes(it.id)).sort((a, b) => ((last(a.id) || {}).t || 0) - ((last(b.id) || {}).t || 0));
    more.slice(0, n - out.length).forEach(it => out.push(it.id));
  }
  return out;
}
function ensureToday() {
  const d = dstr();
  if (!S.today || S.today.d !== d) { S.today = { d, ids: pickDaily(S.goal), done: [], at: Date.now() }; save(); }
  else if (S.today.ids.length < S.goal) { S.today.ids = S.today.ids.concat(pickDaily(S.goal - S.today.ids.length, S.today.ids)); save(); }
  const t = S.today, before = t.ids.length;
  t.ids = t.ids.filter(id => BY[id] && usable(BY[id]) && (t.done.includes(id) || !(last(id) && dayAgo(last(id)) <= 1)));   // 오늘·어제 이미 본 문항(다른 기기 포함)은 빼고
  if (t.ids.length < Math.max(S.goal, t.done.length)) t.ids = t.ids.concat(pickDaily(Math.max(S.goal, t.done.length) - t.ids.length, t.ids));
  if (t.ids.length !== before) save();
  return t;
}

/* ───────── ③ 문항 그리기 ───────── */
const norm = s => String(s || '').toLowerCase().replace(/[\s.,·ㆍ‧∙•()\[\]「」『』'"‘’“”~\-–—:;!?/]/g, '');
function kwHits(kws, text) { const t = norm(text); return (kws || []).map(k => k.split('|').some(alt => { const a = norm(alt); return a && t.includes(a); })); }
function srcChip(it) { return it.src === '기출' ? '<span class="chip info">기출</span>' : it.src === '변형' ? '<span class="chip acc">변형</span>' : '<span class="chip ok">창작 모의</span>'; }
function rateChip(id) { const r = rateOf(id); if (r == null) return S.log[id] && S.log[id].length ? '<span class="tiny">읽음</span>' : '<span class="tiny">미풀이</span>'; const p = Math.round(r * 100); return `<span class="chip ${p >= 80 ? 'ok' : p >= 60 ? 'warn' : 'bad'} num">${p}%</span>`; }

const PIX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function imgTag(name, wh, alt) {
  if (window.YENC) return `<img src="${PIX}" data-enc="img/${name}.bin" width="${wh[0]}" height="${wh[1]}" alt="${esc(alt)}" data-act="zoom">`;
  return `<img src="img/${name}.webp" width="${wh[0]}" height="${wh[1]}" alt="${esc(alt)}" data-act="zoom">`;
}
const blobs = new Map();                     // 이미 푼 그림은 다시 풀지 않음
function hydrate() {
  if (!window.YENC) return;
  $$('img[data-enc]').forEach(img => {
    const p = img.dataset.enc; img.removeAttribute('data-enc');
    let pr = blobs.get(p);
    if (!pr) {
      pr = window.YENC.dec(p).then(buf => URL.createObjectURL(new Blob([buf], { type: 'image/webp' })));
      blobs.set(p, pr); pr.catch(() => blobs.delete(p));
    }
    pr.then(u => { img.src = u; }, e => { img.alt = '그림을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. (' + (e && e.message) + ')'; });
  });
}
function bodyHTML(it) {
  if (it.img) {
    if (it.img.F) return `<div class="paper">${imgTag(it.id + '_F', it.img.F, it.label + ' 시험지 원본')}</div>`;
    return `<div class="paper two">${imgTag(it.id + '_L', it.img.L, it.label + ' 원본 왼쪽 단(지문)')}${imgTag(it.id + '_R', it.img.R, it.label + ' 원본 오른쪽 단(물음)')}</div><p class="tiny" style="margin-top:6px">그림을 누르면 크게 볼 수 있어요. 출처: 한국교육과정평가원 공개 기출</p>`;
  }
  return `<div class="passage">${it.passage || ''}</div>${it.origin && BY[it.origin] ? `<p class="tiny" style="margin-top:6px">${esc(BY[it.origin].label)} 문항의 개념을 바탕으로 새로 쓴 변형 문항</p>` : ''}`;
}
function headHTML(it, showTitle) {
  return `<div class="q-head">${srcChip(it)}<h2>${esc(it.label)}</h2><span class="chip">${esc(aName(it.area))}</span><span class="chip num">${fmt(maxOf(it))}점</span><span class="sp"></span>
    <button class="star ${S.marks[it.id] ? 'on' : ''}" data-act="mark" data-id="${it.id}" aria-label="북마크" title="북마크">${S.marks[it.id] ? '★' : '☆'}</button></div>
    ${showTitle && it.title ? `<p class="muted small" style="margin:-6px 0 12px">주제: ${esc(it.title)}</p>` : ''}${showTitle ? histHTML(it) : ''}`;
}
// 지난 풀이 이력(채점 화면): 날짜와 득점률을 오래된 것부터
function histHTML(it) {
  const H = (S.log[it.id] || []).map(l => { if (isRead(l)) return `${dstr(new Date(l.t)).slice(5)} 읽음`; let g = 0, m = 0; subs(it).forEach(s => { if (l.s[s.k] != null) { g += l.s[s.k]; m += s.p; } }); return m ? `${dstr(new Date(l.t)).slice(5)} ${pct(g, m)}%` : ''; }).filter(Boolean);
  return H.length ? `<p class="tiny num" style="margin:-6px 0 12px">지난 풀이: ${H.map(esc).join(' → ')}</p>` : '';
}
const isEssay = it => it.paper === 'E';
// 풀이 단계: 답 적는 칸
function solveSubsHTML(it, ans) {
  if (isEssay(it)) {
    const v = ans._ || '';
    return `<div class="sub"><div class="sub-h"><b>답안</b><span class="chip num">20점</span><span class="tiny" id="cnt">${v.length}자</span></div>
      <p class="tiny" style="margin-bottom:8px">실제 시험은 답안지 2매 이내 손글씨입니다. 여기서는 개요와 핵심 문장 위주로 써 보세요.</p>
      <textarea data-k="_" style="min-height:320px" placeholder="서론 – 본론(논점별) – 결론">${esc(v)}</textarea></div>`;
  }
  return it.subs.map(s => {
    const off = s.cu === 'old' && !S.old;
    return `<div class="sub"><div class="sub-h"><b>${esc(s.k)})</b><span class="chip num">${fmt(s.p)}점</span>${s.cu === 'old' ? '<span class="chip warn">구 교육과정</span>' : ''}</div>
      <p class="prompt">${esc(s.q)}</p>
      ${off ? '<p class="tiny">폐지된 이전 교육과정 문구를 묻는 물음이라 채점에서 제외했어요. (설정에서 포함할 수 있어요)</p>' : `<textarea data-k="${esc(s.k)}" placeholder="답안을 적어 보세요">${esc(ans[s.k] || '')}</textarea>`}</div>`;
  }).join('');
}
// 확인 단계: 예시답안·핵심어·자기채점
function checkSubsHTML(it, ans, sc) {
  const essay = isEssay(it), prev = lastS(it.id), pday = prev ? dstr(new Date(prev.t)) : '';
  const prevBox = v => `<div class="ansbox mine" style="margin-top:6px">${esc(v == null ? '(답안 글은 최근 2회분만 보관돼요)' : v.trim() ? v : '(작성하지 않음)')}</div>`;
  const prevSub = s => !prev || prev.s[s.k] == null ? '' : `<details class="more"><summary>지난 풀이 보기 (${pday} · ${fmt(prev.s[s.k])} / ${fmt(s.p)}점)</summary>${essay ? '' : prevBox(prev.a ? prev.a[s.k] || '' : null)}</details>`;
  let h = essay ? `<div class="sub"><div class="lab">내 답안 (${(ans._ || '').length}자)</div><div class="ansbox mine">${esc(ans._ || '(작성하지 않음)')}</div>${prev ? `<details class="more"><summary>지난 답안 보기 (${pday})</summary>${prevBox(prev.a ? prev.a._ || '' : null)}</details>` : ''}</div>` : '';
  h += it.subs.map(s => {
    const off = s.cu === 'old' && !S.old, mine = essay ? (ans._ || '') : (ans[s.k] || '');
    const ek = it.id + '|' + s.k, model = S.edits[ek] != null ? S.edits[ek] : s.a;
    const hits = kwHits(s.kw, mine);
    const kws = s.kw.length ? `<div class="lab">채점 핵심어 ${off ? '' : `<span class="tiny">(내 답안에 있으면 ✓)</span>`}</div><div class="kws">${s.kw.map((k, i) => `<span class="chip ${off ? '' : hits[i] ? 'ok' : 'bad'}">${off ? '' : hits[i] ? '✓ ' : '✗ '}${esc(k.split('|').join(' / '))}</span>`).join('')}</div>` : '';
    const btns = off ? '' : `<div class="lab">내 점수 <span class="tiny">(예시답안과 비교해 직접 매기세요)</span></div><div class="score" data-k="${esc(s.k)}">${Array.from({ length: Math.round(s.p) + 1 }, (_, i) => `<button data-act="score" data-k="${esc(s.k)}" data-v="${i}" class="${sc[s.k] === i ? 'on' : ''}">${i}</button>`).join('')}<span class="tiny">/ ${fmt(s.p)}점</span></div>`;
    return `<div class="sub"><div class="sub-h"><b>${esc(s.k)}${s.k === '체계' ? '' : ')'}</b><span class="chip num">${fmt(s.p)}점</span><span class="chip">${esc(aName(s.ar))}</span>${s.tp ? `<span class="tiny">${esc(s.tp)}</span>` : ''}${s.cu === 'old' ? '<span class="chip warn">구 교육과정</span>' : ''}</div>
      <p class="prompt">${esc(s.q)}</p>
      ${s.cf === 'low' ? '<div class="notice warn" style="margin-bottom:8px"><b>검토 필요</b> — 이 예시답안은 해석이 갈릴 수 있어요. 교재·강의 해설과 꼭 대조하세요.</div>' : ''}
      ${essay || off ? '' : `<div class="lab">내 답안</div><div class="ansbox mine">${esc(mine || '(작성하지 않음)')}</div>`}${off ? '' : prevSub(s)}
      <div class="lab">${s.k === '체계' ? '답안 구성 예시' : '예시답안'} ${S.edits[ek] != null ? '<span class="chip acc">내가 고친 답안</span>' : ''}</div>
      <div class="ansbox model">${esc(model)}</div>
      ${kws}
      ${s.ex ? `<div class="lab">풀이</div><p class="explain">${esc(s.ex)}</p>` : ''}
      ${s.n19 ? `<div class="notice" style="margin-top:8px"><b>2019 개정 누리과정 기준</b> ${esc(s.n19)}</div>` : ''}
      ${s.b ? `<p class="tiny" style="margin-top:6px">근거: ${esc(s.b)}</p>` : ''}
      ${btns}
      <details class="more"><summary>예시답안 고치기</summary><textarea data-edit="${esc(ek)}" style="margin-top:6px">${esc(model)}</textarea>
        <div class="row" style="margin-top:6px"><button class="btn sm sec" data-act="saveEdit" data-ek="${esc(ek)}">고친 답안 저장</button>${S.edits[ek] != null ? `<button class="btn sm sec" data-act="resetEdit" data-ek="${esc(ek)}">원래대로</button>` : ''}</div></details></div>`;
  }).join('');
  const wrote = essay ? !!(ans._ || '').trim() : it.subs.some(s => (ans[s.k] || '').trim());
  if (!wrote) h = `<div class="notice" style="margin-bottom:12px">답을 글로 적지 않았어요. <b>종이나 손글씨로 쓴 답</b>을 예시답안과 비교해 물음마다 점수를 고르거나, 맨 아래 <b>○ / △ / ✕</b>로 한 번에 채점하세요.${ss && ss.exam ? '' : " 아직 공부하는 중이면 아래 <b>'읽고 넘어가기'</b>를 누르세요. (읽고 넘긴 문항은 점수에 들어가지 않고 나흘 뒤 복습에 나와요. 다시 읽을수록 간격이 길어져요)"}</div>` + h;
  if (subs(it).length) h += `<div class="sub quick"><div class="lab">한 번에 채점 <span class="tiny">(손글씨·종이로 쓴 답을 예시답안과 비교해 문항 전체를 한 번에)</span></div>
    <div class="row"><button class="btn sec" data-act="quick" data-v="1" style="flex:1">○ 다 맞았어요</button><button class="btn sec" data-act="quick" data-v="0.5" style="flex:1">△ 반쯤 맞았어요</button><button class="btn sec" data-act="quick" data-v="0" style="flex:1">✕ 몰랐어요</button></div>
    <p class="tiny" style="margin-top:6px">○는 만점, △는 물음마다 절반, ✕는 0점으로 저장하고 다음으로 넘어가요. ○로 맞힌 문항은 나흘 → 열흘 → 25일 뒤처럼 점점 늦게, ✕는 이틀 뒤에 다시 나와요.</p></div>`;
  h += `<div class="sub"><div class="lab">메모 <span class="tiny">(이 문항에서 기억할 것)</span></div><textarea data-note="${it.id}" data-orig="${esc(S.notes[it.id] || '')}" placeholder="헷갈린 개념, 다시 볼 교재 쪽수 등">${esc(S.notes[it.id] || '')}</textarea></div>`;
  return h;
}
function suggest(it, ans) {
  const sc = {}, essay = isEssay(it);
  subs(it).forEach(s => {
    const mine = essay ? (ans._ || '') : (ans[s.k] || '');
    if (!mine.trim()) return;                                // 글로 적지 않음(종이·손글씨로 썼을 수 있음) → 직접 고르게
    if (!s.kw.length) return;                                // 핵심어가 없으면 제안하지 않음(직접 선택)
    const h = kwHits(s.kw, mine); sc[s.k] = Math.round(s.p * h.filter(Boolean).length / h.length);
  });
  return sc;
}

/* ───────── ④ 화면 ───────── */
const TABS = [['home', '오늘'], ['bank', '문제은행'], ['exam', '모의고사'], ['review', '복습'], ['stats', '분석'], ['set', '설정']];
let V = { name: 'home', p: {} }, ss = null, tick = null;
function go(name, p) { V = { name, p: p || {} }; render(); window.scrollTo(0, 0); }
function render() {
  flushPadText();
  if (tick) { clearInterval(tick); tick = null; }
  const main = { solve: ss && ss.exam ? 'exam' : 'home', done: V.p && V.p.exam ? 'exam' : 'home', paper: 'bank', area: 'bank', cloze: 'home', pads: 'none', padEdit: 'none' }[V.name] || V.name;
  $('#tabs').innerHTML = TABS.map(([k, t]) => `<button class="tab ${main === k ? 'on' : ''}" data-go="${k}">${t}</button>`).join('');
  const fn = { home: vHome, bank: vBank, paper: vPaper, area: vArea, exam: vExam, review: vReview, stats: vStats, set: vSet, solve: vSolve, done: vDone, cloze: vCloze, pads: PAD_ON ? vPads : vHome, padEdit: PAD_ON ? vPadEdit : vHome }[V.name] || vHome;
  const el = $('#view'); el.className = 'wrap';
  try { el.innerHTML = fn(); }
  catch (e) { console.error(e); el.innerHTML = `<div class="card empty"><b>화면을 그리는 중 문제가 생겼어요.</b><p class="small" style="margin-top:6px">${esc(e && e.message)}</p><button class="btn sm" data-go="home" style="margin-top:12px">처음으로</button></div>`; return; }
  if (V.name === 'solve') afterSolve();
  hydrate(); refreshSyncBadge(); mountPads();
}
const readyCount = () => ITEMS.filter(i => i.ready).length;

function vHome() {
  const t = ensureToday(), done = t.done.filter(id => t.ids.includes(id)).length, n = t.ids.length;
  const dd = dnum(S.examDate) - dnum(dstr()), due = dueIds().length, st = stats();
  const week = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); week.push({ l: '일월화수목금토'[d.getDay()], n: dayStat(dstr(d)).n }); }
  const wmax = Math.max(1, ...week.map(w => w.n));
  const W = weights(2021), weak = Object.keys(AR).filter(c => st.ar[c] && st.ar[c].m >= 5).map(c => ({ c, r: st.ar[c].g / st.ar[c].m })).sort((a, b) => a.r - b.r).slice(0, 3);
  const src = { 기출: 0, 변형: 0, 모의: 0 }; ITEMS.forEach(i => { if (i.ready) src[i.src]++; });
  const resume = S.cur ? `<div class="card" style="border-color:var(--acc)"><div class="row"><div><div class="eyebrow">진행 중</div><b>${esc(S.cur.title)}</b> <span class="muted small">${S.cur.i + 1}/${S.cur.ids.length}</span></div><span class="sp"></span><button class="btn sm sec" data-act="dropCur">버리기</button><button class="btn sm" data-act="resume">이어서 하기</button></div></div>` : '';
  if (!readyCount()) return `<div class="card empty"><b>문제 DB를 준비하는 중입니다.</b><p>기출 문항 분석이 끝나면 여기에 오늘의 문제가 나타납니다.</p></div>`;
  return `<div class="stack">${resume}${offHintHTML()}
  <div class="hero">
    <div class="card">
      <div class="eyebrow">오늘의 문제 · ${esc(dstr())}</div>
      <div class="row" style="margin:6px 0 12px"><div class="big num">${done}<span class="muted" style="font-size:20px"> / ${n} 문항</span></div><span class="sp"></span><span class="chip acc">연속 ${streak()}일</span></div>
      <div class="bar"><i style="width:${pct(done, n)}%"></i></div>
      <p class="muted small" style="margin:10px 0 14px">${done >= n && n ? '오늘 목표를 채웠어요. 더 풀고 싶으면 추가 학습을 눌러 주세요.' : `복습할 문항과 새 문항을 섞어 ${n}문항(${n * 5}점 분량)을 골랐어요.`}</p>
      <button class="btn wide" data-act="daily">${done >= n && n ? '추가 학습 (' + S.goal + '문항 더)' : done ? '이어서 풀기' : '학습 시작'}</button>
    </div>
    <div class="card">
      <div class="eyebrow">시험까지</div>
      <div class="big dday num" style="margin:6px 0">${dd >= 0 ? 'D-' + dd : 'D+' + (-dd)}</div>
      <p class="muted small">${esc(S.examDate)} 기준 <button class="link" data-go="set">날짜 바꾸기</button></p>
      <div class="week" style="margin-top:14px" role="img" aria-label="최근 7일 푼 문항 수">${week.map(w => `<div><i class="${w.n ? '' : 'z'}" style="height:${Math.max(6, w.n / wmax * 100)}%"></i><span>${w.l}</span></div>`).join('')}</div>
    </div>
  </div>
  <div class="grid ${PAD_ON ? 'g4' : 'g3'}">
    <div class="card"><div class="eyebrow">복습 대기</div><div class="big num" style="font-size:28px;margin:4px 0">${due}<span class="muted" style="font-size:15px"> 문항</span></div><button class="btn sm sec" data-go="review">복습하러 가기</button></div>
    <div class="card"><div class="eyebrow">약한 영역</div>${weak.length ? weak.map(w => `<div class="row" style="margin-top:6px"><span class="small">${esc(aName(w.c))}</span><span class="sp"></span><span class="chip ${w.r < .6 ? 'bad' : 'warn'} num">${Math.round(w.r * 100)}%</span></div>`).join('') : '<p class="muted small" style="margin-top:6px">영역마다 1문항 이상 풀면 여기에 약점이 나타나요.</p>'}<button class="btn sm sec" data-go="stats" style="margin-top:10px">분석 보기</button></div>
    ${PAD_ON ? `<div class="card"><div class="eyebrow">연습장</div><div class="big num" style="font-size:28px;margin:4px 0">${padEntries().length}<span class="muted" style="font-size:15px"> 장</span></div><p class="tiny">손글씨로 답 써 보기·개념 정리</p><button class="btn sm sec" data-go="pads" style="margin-top:8px">연습장 열기</button></div>` : ''}
    <div class="card"><div class="eyebrow">문제 DB</div><p class="small" style="margin-top:6px">기출 <b class="num">${src.기출}</b> · 변형 <b class="num">${src.변형}</b> · 창작 모의 <b class="num">${src.모의}</b></p><p class="tiny">2018~2027학년도 (10개년 + 2019 추가임용)</p><button class="btn sm sec" data-go="bank" style="margin-top:10px">문제은행 열기</button></div>
  </div>
  ${DB.cloze && DB.cloze.length ? `<div class="card"><div class="row"><div><div class="eyebrow">고시문 암기</div><b>2019 개정 누리과정 빈칸 채우기</b><p class="muted small">목표·내용 ${DB.cloze.length}개 문장의 핵심 낱말을 가리고 맞혀 봅니다. 1차 시험은 고시문 문구를 그대로 써야 하는 물음이 매년 나옵니다.</p></div><span class="sp"></span><button class="btn sec" data-act="cloze">10문장 연습</button></div></div>` : ''}
  </div>`;
}

function vBank() {
  const tab = V.p.tab || 'year';
  let body = '';
  if (tab === 'year') {
    const papers = {}; ITEMS.filter(i => i.src === '기출').forEach(i => { const k = i.year + (i.x ? 'x' : ''); (papers[k] = papers[k] || { A: [], B: [], E: [] })[i.paper].push(i); });
    const keys = Object.keys(papers).sort((a, b) => parseInt(b) - parseInt(a) || (a.length - b.length));
    const cell = (k, p, name) => { const L = papers[k][p]; if (!L.length) return '<span></span>'; const tried = L.filter(i => lastS(i.id)), readN = L.filter(i => S.log[i.id] && !lastS(i.id)).length; let g = 0, m = 0; tried.forEach(i => { const l = lastS(i.id) || { s: {} }; subs(i).forEach(s => { if (l.s[s.k] != null) { g += l.s[s.k]; m += s.p; } }); });
      return `<button class="pcell" data-go="paper" data-paper="${k}${p}"><strong>${name}</strong><span class="num">${L.every(i => i.ready) ? (tried.length ? `${tried.length}/${L.length} 풀이 · ${pct(g, m)}%${readN ? ` · 읽음 ${readN}` : ''}` : readN ? `${L.length}문항 · 읽음 ${readN}` : `${L.length}문항`) : '분석 준비 중'}</span></button>`; };
    body = `<div class="years">${keys.map(k => `<div class="yrow"><b class="num">${parseInt(k)}${k.endsWith('x') ? '<span class="tiny" style="margin-left:4px">추가</span>' : ''}</b>${cell(k, 'A', '교육과정 A')}${cell(k, 'B', '교육과정 B')}${cell(k, 'E', '교직논술')}</div>`).join('')}</div>
      <p class="tiny" style="margin-top:12px">2021학년도부터 2019 개정 누리과정이 적용되었습니다. 2018~2020학년도의 '구 교육과정' 물음은 기본적으로 채점에서 빠집니다.</p>`;
  } else if (tab === 'area') {
    const st = stats().ar;
    body = `<div class="card">${Object.keys(AR).map(c => { const L = ITEMS.filter(i => usable(i) && i.subs.some(s => s.ar === c)); const a = st[c];
      return `<button class="qrow" data-go="area" data-area="${c}"><span class="qt">${esc(AR[c].s)}<span class="tiny" style="display:block;font-weight:400">${esc(AR[c].n.replace(/^[^(]*/, '').replace(/[()]/g, ''))}</span></span><span class="tiny num">${L.length}문항</span><span class="qs">${a && a.m ? `<span class="chip ${a.g / a.m >= .8 ? 'ok' : a.g / a.m >= .6 ? 'warn' : 'bad'} num">${pct(a.g, a.m)}%</span>` : ''}</span></button>`; }).join('')}</div>`;
  } else if (tab === 'new') {
    // 창작 모의고사(회차별 묶음) + 변형 문항(원문항 학년도별 접기)
    const VL = ITEMS.filter(i => i.src === '변형' && usable(i)), ML = ITEMS.filter(i => i.src === '모의' && usable(i)), EL = ML.filter(i => i.paper === 'E');
    const yrs = [...new Set(VL.map(i => i.year))].sort((a, b) => b - a);
    const mockCards = (DB.mocks || []).map(m => {
      const L = (m.A || []).concat(m.B || []).map(id => BY[id]).filter(i => i && usable(i)); if (!L.length) return '';
      return `<div class="card"><div class="row" style="margin-bottom:6px"><b>${esc(m.name)}</b><span class="tiny num">${L.length}문항</span><span class="sp"></span><button class="btn sm sec" data-act="startList" data-ids="${L.map(i => i.id).join(',')}" data-title="${esc(m.name)}">한 문항씩 풀기</button><button class="btn sm" data-go="exam">시간 재고 풀기</button></div>${L.map(qrow).join('')}</div>`;
    }).join('');
    body = (VL.length || ML.length) ? `<div class="notice">기출 문항의 개념을 바탕으로 상황과 묻는 방향을 바꿔 새로 쓴 <b>변형 문항</b>과, 최근 출제 경향을 반영해 새로 쓴 <b>창작 모의고사</b>입니다. 모두 AI가 쓴 문항이므로 예시답안을 교재와 대조하며 활용하세요.</div>
      ${mockCards}
      ${EL.length ? `<div class="card"><div class="row" style="margin-bottom:6px"><b>교직논술 연습</b><span class="tiny num">${EL.length}문항</span><span class="sp"></span><button class="btn sm" data-go="exam">시간 재고 풀기</button></div>${EL.map(qrow).join('')}</div>` : ''}
      ${VL.length ? `<div class="card"><div class="row" style="margin-bottom:6px"><b>변형 문항</b><span class="tiny num">${VL.length}문항</span><span class="sp"></span><button class="btn sm" data-act="startList" data-ids="${shuffle(VL.map(i => i.id)).slice(0, 5).join(',')}" data-title="변형 문항 무작위 5">무작위 5문항</button></div>
        ${yrs.map((y, k) => { const L = VL.filter(i => i.year === y); return `<details class="more" ${k === 0 ? 'open' : ''}><summary>${y}학년도 기출 변형 (${L.length}문항)</summary>${L.map(qrow).join('')}</details>`; }).join('')}</div>` : ''}`
      : '<div class="card empty">변형·창작 문항을 준비하는 중입니다.</div>';
  } else {
    body = `<input type="search" id="q" placeholder="주제·이론가·낱말로 찾기 (예: 비고츠키, 관찰기록, 근접발달영역)" value="${esc(V.p.q || '')}" autocomplete="off">
      <div class="card" style="margin-top:12px" id="qres">${searchHTML(V.p.q)}</div>`;
  }
  return `<div class="stack"><div class="row"><h1 style="font-size:22px">문제은행</h1><span class="sp"></span><div class="seg">${[['year', '회차별'], ['area', '영역별'], ['new', '변형·창작'], ['find', '검색']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-go="bank" data-tab="${k}">${t}</button>`).join('')}</div></div>${body}</div>`;
}
function searchHTML(q) {
  const nq = norm(q); if (!nq) return '<div class="empty">찾을 낱말을 입력하세요.</div>';
  if (nq === '검토필요') { const R = ITEMS.filter(i => i.ready && i.subs.some(s => s.cf === 'low')); return `<p class="muted small" style="margin-bottom:8px">예시답안에 <b>검토 필요</b> 표시가 붙은 물음이 들어 있는 문항 ${R.length}개입니다. 해석이 갈릴 수 있으니 교재·강의 해설과 대조하고, 다르면 '예시답안 고치기'로 바로잡아 두세요.</p>` + R.map(qrow).join(''); }
  const L = ITEMS.filter(i => i.ready && norm([i.label, i.title, i.ctx, aName(i.area)].concat(i.subs.map(s => s.tp + ' ' + s.q + ' ' + s.kw.join(' '))).join(' ')).includes(nq)).slice(0, 60);
  return L.length ? L.map(qrow).join('') : '<div class="empty">찾는 문항이 없어요.</div>';
}
// 목록에 보이는 짧은 문항 번호: 기출 '27-A1', 변형 '변형 27-A1', 창작 모의 '모의1-A3'
function qcode(i) {
  if (i.src === '기출') return i.id.replace(/(\d{4})(x?)([ABE])(\d?)/, (m, y, x, p, n) => `${y.slice(2)}${x ? '추' : ''}-${p}${n}`);
  if (i.src === '변형') return '변형' + ({ b: '②', c: '③' }[i.id.slice(-1)] || '') + ' ' + String(i.origin || '').replace(/^\d\d(\d\d)x?([AB])(\d)$/, '$1-$2$3');
  if (/^ME\d+$/.test(i.id)) return '논술연습 ' + i.id.slice(2);
  return i.id.replace(/^M(\d+)([AB])(\d+)$/, '모의$1-$2$3');
}
function qrow(i) { return `<button class="qrow" data-act="open" data-id="${i.id}"><span class="qn">${esc(qcode(i))}</span><span class="qt">${esc(S.hideT && !S.log[i.id] ? i.label + ' (풀기 전 주제 가림)' : (i.title || i.label))}${hasPad(i.id) ? ' <span class="tiny" title="연습장·메모 있음">✎</span>' : ''}</span>${S.hideT && !S.log[i.id] ? '' : `<span class="chip">${esc(aName(i.area))}</span>`}<span class="qs">${rateChip(i.id)}</span></button>`; }

function vPaper() {
  const k = V.p.paper, L = ITEMS.filter(i => i.src === '기출' && (i.year + (i.x ? 'x' : '') + i.paper) === k);
  if (!L.length) return '<div class="card empty">시험지를 찾을 수 없어요.</div>';
  const name = L[0].label.replace(/ \d+번$/, ''), ok = L.filter(usable), essay = L[0].paper === 'E';
  return `<div class="stack"><div class="row"><button class="btn sm sec" data-go="bank">← 회차 목록</button><h1 style="font-size:22px">${esc(name)}</h1></div>
    <div class="card"><div class="row"><span class="muted small">${essay ? '1문항 · 20점 · 60분' : '8문항 · 40점 · 70분'}</span><span class="sp"></span>
      <button class="btn sec" data-act="startList" data-ids="${ok.map(i => i.id).join(',')}" data-title="${esc(name)}" ${ok.length ? '' : 'disabled'}>한 문항씩 풀고 바로 확인</button>
      <button class="btn" data-act="examPaper" data-paper="${esc(k)}" ${ok.length ? '' : 'disabled'}>실전처럼 (${essay ? 60 : 70}분)</button></div></div>
    <div class="card">${L.map(i => i.ready ? qrow(i) : `<div class="qrow"><span class="qn">${i.no}번</span><span class="qt muted">분석 준비 중</span></div>`).join('')}</div></div>`;
}
function vArea() {
  const c = V.p.area, L = ITEMS.filter(i => usable(i) && i.subs.some(s => s.ar === c)).sort((a, b) => (b.year || 0) - (a.year || 0));
  const weakFirst = L.slice().sort((a, b) => (rateOf(a.id) == null ? .5 : rateOf(a.id)) - (rateOf(b.id) == null ? .5 : rateOf(b.id)));
  return `<div class="stack"><div class="row"><button class="btn sm sec" data-go="bank" data-tab="area">← 영역 목록</button><h1 style="font-size:22px">${esc(aName(c))}</h1></div>
    <div class="card"><div class="row"><span class="muted small">${esc(AR[c] ? AR[c].n : '')} · ${L.length}문항</span><span class="sp"></span><button class="btn" data-act="startList" data-ids="${weakFirst.slice(0, 5).map(i => i.id).join(',')}" data-title="${esc(aName(c))} 집중 학습" ${L.length ? '' : 'disabled'}>약한 것부터 5문항</button></div></div>
    <div class="card">${L.length ? L.map(qrow).join('') : '<div class="empty">이 영역 문항이 아직 없어요.</div>'}</div></div>`;
}

function vExam() {
  const years = [...new Set(ITEMS.filter(i => i.src === '기출' && usable(i)).map(i => i.year + (i.x ? 'x' : '')))].sort((a, b) => parseInt(b) - parseInt(a));
  const pool = ITEMS.filter(i => usable(i) && i.paper !== 'E' && fresh(i)).length;
  const hist = S.exams.slice().reverse();
  return `<div class="stack"><h1 style="font-size:22px">모의고사</h1>
    <div class="notice">실제 1차 시험: 1교시 교직논술(20점·60분) → 2교시 교육과정 A(40점·70분) → 3교시 교육과정 B(40점·70분). 여기서는 교시 하나씩 시간을 재고 풀어 본 뒤, 예시답안과 비교해 스스로 채점합니다.</div>
    <div class="grid g2">
      <div class="card"><div class="eyebrow">기출 회차 그대로</div><p class="muted small" style="margin:6px 0 10px">해당 연도 시험지를 실제 시간으로 풉니다.</p>
        ${years.length ? `<select id="exYear">${years.map(y => `<option value="${y}">${parseInt(y)}학년도${y.endsWith('x') ? ' 추가임용' : ''}</option>`).join('')}</select>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-act="examYear" data-p="A">교육과정 A</button><button class="btn sm" data-act="examYear" data-p="B">교육과정 B</button><button class="btn sm sec" data-act="examYear" data-p="E">교직논술</button></div>` : '<p class="tiny">분석 준비 중</p>'}</div>
      <div class="card"><div class="eyebrow">무작위 조합</div><p class="muted small" style="margin:6px 0 10px">기출·변형·창작 문항에서 영역이 겹치지 않게 뽑습니다. (최근 본 문항은 피함)</p>
        <div class="row"><button class="btn sm" data-act="examRandom" data-n="8" ${pool >= 8 ? '' : 'disabled'}>8문항 · 40점 · 70분</button><button class="btn sm sec" data-act="examRandom" data-n="4" ${pool >= 4 ? '' : 'disabled'}>미니 4문항 · 35분</button></div></div>
    </div>
    <div class="card"><div class="eyebrow">창작 모의고사</div>${DB.mocks && DB.mocks.length ? `<p class="muted small" style="margin-top:6px">최근 출제 경향을 반영해 새로 쓴 실전형 세트입니다. 처음 볼 때 실전처럼 풀 수 있도록, 응시하기 전에는 '오늘의 문제'와 무작위 조합에 나오지 않아요.</p>` + DB.mocks.map(m => { const btn = p => { if (!(m[p] || []).length) return ''; const e = lastExam(`${m.name} · 교육과정 ${p}`); return `<button class="btn sm ${e ? 'sec' : ''}" data-act="examMock" data-id="${esc(m.id)}" data-p="${p}">${p} (70분)${e ? ` · 지난 점수 ${fmt(e.g)}/${fmt(e.m)}` : ''}</button>`; };
      return `<div class="row" style="margin-top:10px"><b>${esc(m.name)}</b><span class="sp"></span>${btn('A')}${btn('B')}</div>`; }).join('') : '<p class="muted small" style="margin-top:6px">새로 쓴 실전형 모의고사 세트를 준비하는 중입니다.</p>'}</div>
    ${(() => { const E = ITEMS.filter(i => i.src === '모의' && i.paper === 'E' && usable(i)); if (!E.length) return '';
      return `<div class="card"><div class="eyebrow">교직논술 연습</div><p class="muted small" style="margin-top:6px">기출 논술과 다른 주제로 새로 쓴 교직논술 연습입니다(20점 · 60분). 답안 구성 예시와 논제별 예시답안으로 스스로 채점합니다.</p>${E.map(i => { const e = lastExam(i.label); return `<div class="row" style="margin-top:10px"><span class="small"><b>${esc(qcode(i))}</b> ${esc(i.title)}</span><span class="sp"></span><button class="btn sm ${e ? 'sec' : ''}" data-act="examEssay" data-id="${i.id}">60분${e ? ` · 지난 점수 ${fmt(e.g)}/${fmt(e.m)}` : ''}</button></div>`; }).join('')}</div>`; })()}
    <div class="card"><div class="eyebrow">응시 기록</div>${hist.length ? `<div class="scroll-x"><table class="t"><tr><th>날짜</th><th>시험</th><th class="r">점수</th><th class="r">득점률</th><th class="r">걸린 시간</th></tr>${hist.map(e => `<tr><td class="num">${esc(dstr(new Date(e.t)))}</td><td>${esc(e.name)}</td><td class="r num"><b>${fmt(e.g)}</b> / ${fmt(e.m)}</td><td class="r num">${pct(e.g, e.m)}%</td><td class="r num">${Math.round((e.dur || 0) / 60)}분</td></tr>`).join('')}</table></div>` : '<p class="muted small" style="margin-top:6px">아직 응시 기록이 없어요.</p>'}</div></div>`;
}

function lastExam(name) { for (let i = S.exams.length - 1; i >= 0; i--) if (S.exams[i].name === name) return S.exams[i]; return null; }
function vReview() {
  const due = dueIds(), wrong = wrongIds(), marks = Object.keys(S.marks).filter(id => BY[id]);
  const recent = Object.keys(S.log).filter(id => BY[id]).sort((a, b) => last(b).t - last(a).t).slice(0, 10);
  const sec = (title, desc, ids, btn) => `<div class="card"><div class="row"><div><div class="eyebrow">${title}</div><p class="muted small">${desc}</p></div><span class="sp"></span>${ids.length ? `<button class="btn sm" data-act="startList" data-ids="${ids.slice(0, 8).join(',')}" data-title="${title}" data-mode="review">${btn} (${Math.min(8, ids.length)})</button>` : ''}</div>
    ${ids.length ? `<div style="margin-top:8px">${ids.slice(0, 30).map(id => qrow(BY[id])).join('')}</div>${ids.length > 30 ? `<p class="tiny">외 ${ids.length - 30}문항</p>` : ''}` : '<div class="empty" style="padding:16px">해당 문항이 없어요.</div>'}</div>`;
  return `<div class="stack"><h1 style="font-size:22px">복습</h1>
    ${sec('복습 대기', '잘 맞힌 문항은 며칠 뒤에, 못 맞힌 문항은 이틀 뒤에(계속 못 맞히면 3·5·7일 간격으로), 읽고 넘긴 문항은 나흘 뒤 → 열흘 뒤 → 25일 뒤처럼 점점 길게 다시 나옵니다.', due, '복습 시작')}
    ${sec('오답 노트', '마지막 풀이의 득점률이 60% 미만인 문항입니다.', wrong, '다시 풀기')}
    ${sec('북마크', '★ 표시한 문항입니다.', marks, '풀기')}
    ${sec('최근 푼 문항', '방금 푼 문항의 예시답안을 다시 확인할 수 있어요.', recent, '다시 풀기')}</div>`;
}

function vStats() {
  const st = stats(), W = weights(2021), Wall = weights(0);
  const tried = Object.keys(S.log).filter(id => BY[id]).length, total = ITEMS.filter(usable).length;
  let G = 0, M = 0; Object.values(st.ar).forEach(a => { G += a.g; M += a.m; });
  const rows = Object.keys(AR).map(c => { const a = st.ar[c], share = W.tot ? (W.w[c] || 0) / W.tot : 0, r = a && a.m ? a.g / a.m : null; return { c, share, r, m: a ? a.m : 0, pri: share * (1 - (r == null ? .5 : r)) }; }).sort((a, b) => b.pri - a.pri);
  const smax = Math.max(.01, ...rows.map(r => r.share));
  const topics = Object.values(st.tp).filter(t => t.m >= 2).map(t => Object.assign({ r: t.g / t.m }, t)).sort((a, b) => a.r - b.r || b.m - a.m).slice(0, 12);
  const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push({ l: d.getDate(), n: dayStat(dstr(d)).n }); }
  const dmax = Math.max(1, ...days.map(d => d.n));
  const lastEx = S.exams[S.exams.length - 1];
  return `<div class="stack"><h1 style="font-size:22px">분석</h1>
    <div class="grid g3">
      <div class="card"><div class="eyebrow">푼 문항</div><div class="big num" style="font-size:28px">${tried}<span class="muted" style="font-size:15px"> / ${total}</span></div><div class="bar" style="margin-top:8px"><i style="width:${pct(tried, total)}%"></i></div></div>
      <div class="card"><div class="eyebrow">현재 득점률</div><div class="big num" style="font-size:28px">${M ? pct(G, M) + '%' : '–'}</div><p class="tiny">문항별 마지막 풀이 기준 · ${fmt(G)} / ${fmt(M)}점</p></div>
      <div class="card"><div class="eyebrow">모의고사</div><div class="big num" style="font-size:28px">${lastEx ? fmt(lastEx.g) + '<span class="muted" style="font-size:15px"> / ' + fmt(lastEx.m) + '점</span>' : '–'}</div><p class="tiny">${S.exams.length}회 응시${lastEx ? ' · 최근 ' + esc(lastEx.name) : ''}</p></div>
    </div>
    <div class="card"><div class="row"><div><div class="eyebrow">영역별 약점</div><p class="muted small">우선순위 = 최근 기출(2021학년도~) 출제 비중 × 내가 놓친 비율. 위에 있을수록 먼저 공부하면 점수가 많이 오릅니다.</p></div></div>
      ${W.tot ? `<div class="scroll-x" style="margin-top:10px"><table class="t"><tr><th>영역</th><th style="min-width:120px">출제 비중</th><th style="min-width:120px">내 득점률</th><th class="r">푼 배점</th><th></th></tr>
      ${rows.map((r, i) => `<tr><td class="nw"><b>${esc(aName(r.c))}</b>${i < 3 && r.share > 0 ? ' <span class="chip acc">집중</span>' : ''}</td>
        <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar info" style="flex:1"><i style="width:${r.share / smax * 100}%"></i></div><span class="tiny num" style="min-width:34px;text-align:right">${(r.share * 100).toFixed(1)}%</span></div></td>
        <td>${r.r == null ? '<span class="tiny">미학습</span>' : `<div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar ${r.r >= .8 ? 'ok' : ''}" style="flex:1"><i style="width:${r.r * 100}%"></i></div><span class="tiny num" style="min-width:34px;text-align:right">${Math.round(r.r * 100)}%</span></div>`}</td>
        <td class="r num tiny">${fmt(r.m)}점</td><td class="r"><button class="btn sm sec" data-go="area" data-area="${r.c}">풀기</button></td></tr>`).join('')}</table></div>` : '<div class="empty">문항 분석이 끝나면 출제 비중이 표시됩니다.</div>'}</div>
    <div class="card"><div class="eyebrow">세부 주제 약점</div><p class="muted small">득점률이 낮은 주제부터 보여 줍니다.</p>
      ${topics.length ? `<div class="scroll-x" style="margin-top:8px"><table class="t"><tr><th>주제</th><th>영역</th><th class="r">득점</th><th></th></tr>${topics.map(t => `<tr><td>${esc(t.tp)}</td><td><span class="chip">${esc(aName(t.ar))}</span></td><td class="r num"><span class="chip ${t.r >= .8 ? 'ok' : t.r >= .6 ? 'warn' : 'bad'}">${fmt(t.g)} / ${fmt(t.m)}</span></td><td class="r"><button class="btn sm sec" data-act="startList" data-ids="${t.ids.join(',')}" data-title="${esc(t.tp)}" data-mode="review">다시 풀기</button></td></tr>`).join('')}</table></div>` : '<div class="empty" style="padding:16px">문항을 풀면 주제별 득점이 쌓입니다.</div>'}</div>
    <div class="card"><div class="eyebrow">최근 14일 학습량</div><div class="week" style="height:90px;margin-top:10px" role="img" aria-label="최근 14일 푼 문항 수">${days.map(d => `<div><span class="num">${d.n || ''}</span><i class="${d.n ? '' : 'z'}" style="height:${Math.max(4, d.n / dmax * 100)}%"></i><span class="num">${d.l}</span></div>`).join('')}</div></div>
    <div class="card"><div class="eyebrow">기출 10개년 영역별 배점 (참고)</div><div class="scroll-x" style="margin-top:8px"><table class="t"><tr><th>영역</th><th class="r">전체(2018~)</th><th class="r">최근(2021~)</th></tr>${Object.keys(AR).sort((a, b) => (W.w[b] || 0) - (W.w[a] || 0)).map(c => `<tr><td>${esc(aName(c))}</td><td class="r num">${fmt(Wall.w[c] || 0)}점</td><td class="r num">${fmt(W.w[c] || 0)}점</td></tr>`).join('')}</table></div><p class="tiny" style="margin-top:6px">영역 분류는 하위 물음 단위로 이 앱이 자체 분류한 것입니다.</p></div></div>`;
}

function vSet() {
  return `<div class="stack"><h1 style="font-size:22px">설정</h1>
    ${syncCardHTML()}
    ${offCardHTML()}
    <div class="card"><div class="eyebrow">하루 목표</div><div class="seg" style="margin-top:8px">${[2, 4, 6, 8].map(n => `<button class="${S.goal === n ? 'on' : ''}" data-act="goal" data-n="${n}">${n}문항 (${n * 5}점)</button>`).join('')}</div><p class="tiny" style="margin-top:6px">문항 하나에 10~15분쯤 걸립니다.</p></div>
    <div class="card"><div class="eyebrow">시험일</div><input type="date" id="exDate" value="${esc(S.examDate)}" style="max-width:220px;margin-top:8px"><p class="tiny" style="margin-top:6px">2028학년도 1차 시험일은 아직 공고 전입니다. 최근 시험이 11월 첫째 토요일 무렵이라 임시로 넣어 둔 날짜이니, 시·도교육청 공고가 나오면 고쳐 주세요.</p></div>
    <div class="card"><div class="row"><div><div class="eyebrow">구 교육과정 물음</div><p class="muted small">2018~2020학년도 기출 가운데 폐지된 이전 누리과정 문구를 묻는 물음을 채점에 포함합니다.</p></div><span class="sp"></span><div class="seg"><button class="${!S.old ? 'on' : ''}" data-act="old" data-v="0">제외</button><button class="${S.old ? 'on' : ''}" data-act="old" data-v="1">포함</button></div></div></div>
    <div class="card"><div class="row"><div><div class="eyebrow">문항 주제 가리기</div><p class="muted small">아직 풀지 않은 문항의 주제·영역을 목록에서 숨겨, 무엇을 묻는지 모르는 채로 풀 수 있게 합니다.</p></div><span class="sp"></span><div class="seg"><button class="${!S.hideT ? 'on' : ''}" data-act="hideT" data-v="0">보이기</button><button class="${S.hideT ? 'on' : ''}" data-act="hideT" data-v="1">가리기</button></div></div></div>
    <div class="card"><div class="row"><div class="eyebrow">화면</div><span class="sp"></span><div class="seg">${[['', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']].map(([k, t]) => `<button class="${S.theme === k ? 'on' : ''}" data-act="theme" data-v="${k}">${t}</button>`).join('')}</div></div></div>
    <div class="card"><div class="eyebrow">학습 기록 백업</div><p class="muted small" style="margin:6px 0 10px">${SY ? '기록은 온라인 보관함에 자동으로 보관됩니다. 그래도 만일을 대비해 가끔 파일로 내보내 두세요.' : '기록은 이 기기의 이 브라우저에만 저장됩니다. 다른 기기로 옮기거나 만일을 대비하려면 파일로 내보내 두세요.'}</p>
      <div class="row"><button class="btn sm sec" data-act="export">파일로 내보내기</button><label class="btn sm sec" style="cursor:pointer">파일에서 가져오기<input type="file" id="imp" accept="application/json,.json" hidden></label><span class="sp"></span><button class="btn sm sec" data-act="reset" style="color:var(--bad)">기록 초기화</button></div></div>
    <div class="card"><div class="eyebrow">자료 안내</div><p class="small" style="margin-top:6px">· 기출 문제지: 한국교육과정평가원이 공개한 2018~2027학년도 공립 유치원 교사 임용시험 1차 문제지(개인 학습용). 원문의 저작권은 평가원에 있습니다. 인터넷 배포판은 열쇠로 잠가 두었으니 <b>연결 링크(열쇠)를 남에게 주지 마세요.</b><br>· <b>예시답안은 공식 정답이 아닙니다.</b> 평가원은 이 시험의 정답을 공개하지 않습니다. 2019 개정 누리과정 고시문·해설서 등을 근거로 작성한 참고용 답안이며, '검토 필요' 표시가 붙은 것은 반드시 교재·강의와 대조하세요. 틀린 곳을 발견하면 '예시답안 고치기'로 바로잡을 수 있습니다. <button class="link" data-go="bank" data-tab="find" data-q="검토 필요">검토 필요 문항 모아 보기</button><br>· DB 생성일: ${esc(DB.built)} · 문항 ${ITEMS.length}개</p></div></div>`;
}

/* ───────── ⑤ 풀이·채점 흐름 ───────── */
const hasProgress = c => !!(c && (c.exam || (c.res && c.res.length) || Object.values(c.ans || {}).some(a => Object.values(a || {}).some(v => v && String(v).trim()))));
function startSession(mode, ids, title, extra) {
  ids = ids.filter(id => BY[id] && usable(BY[id]));
  if (!ids.length) { toast('풀 수 있는 문항이 없어요.'); return; }
  const begin = () => { clearTimeout(deb); ss = Object.assign({ mode, ids, title, i: 0, phase: 'solve', ans: {}, sc: {}, res: [], t0: Date.now(), day: dstr(), v2: true }, extra || {}); persist(); go('solve'); };
  if (hasProgress(S.cur)) modal(`<h3>진행 중인 학습이 있어요</h3><p class="muted">'${esc(S.cur.title)}'을(를) 하던 중입니다. 새로 시작하면 아직 채점하지 않은 답안은 사라집니다. (이미 저장한 점수는 그대로 남아요)</p>`, begin, '새로 시작');
  else begin();
}
function upgradeSS(x) {                         // 옛 판에서 시작한 진행 중 학습: 글로 쓴 답이 없는 문항의 미리 골라진 0점을 지움
  if (!x || x.v2) return x;
  for (const id of Object.keys(x.sc || {})) if (!Object.values((x.ans || {})[id] || {}).some(v => v && String(v).trim())) delete x.sc[id];
  x.v2 = true; return x;
}
function persist() { S.cur = ss ? JSON.parse(JSON.stringify(ss)) : null; save(); }
function startExam(name, ids, minutes) {
  modal(`<h3>${esc(name)}</h3><p class="muted">${ids.length}문항 · ${minutes}분. 시작하면 시간이 흐르고, 제출 전에는 예시답안을 볼 수 없습니다. 종이에 손으로 쓰고 채점 단계에서 비교해도 좋아요.</p>`,
    () => startSession('exam', ids, name, { exam: { name, dur: minutes * 60, end: Date.now() + minutes * 60000 } }), '시작');
}
function vSolve() {
  if (!ss) return '<div class="card empty">진행 중인 학습이 없어요. <button class="link" data-go="home">처음으로</button></div>';
  const it = BY[ss.ids[ss.i]]; if (!it) return '<div class="card empty">문항을 찾을 수 없어요.</div>';
  const exam = !!ss.exam, running = exam && ss.phase === 'solve', N = ss.ids.length;
  const ans = ss.ans[it.id] = ss.ans[it.id] || {};
  let sc = ss.sc[it.id];
  if (ss.phase === 'check' && !sc) sc = ss.sc[it.id] = suggest(it, ans);
  const filled = id => Object.values(ss.ans[id] || {}).some(v => v && v.trim());
  const top = `<div class="row" style="margin-bottom:10px"><button class="btn sm sec" data-act="quit">${running ? '그만두기' : '← 나가기'}</button><b>${esc(ss.title)}</b><span class="muted small num">${ss.i + 1} / ${N}</span><span class="sp"></span>
    ${running ? `<span class="timer num" id="timer" aria-live="off">--:--</span><button class="btn sm" data-act="submitExam">제출하고 채점</button>` : exam ? '<span class="chip acc">채점 중</span>' : ''}</div>
    ${running ? `<div class="qnav" style="margin-bottom:12px">${ss.ids.map((id, j) => `<button data-act="jump" data-i="${j}" class="${filled(id) ? 'f' : ''} ${j === ss.i ? 'cur' : ''}" aria-label="${j + 1}번 문항">${j + 1}</button>`).join('')}</div>` : `<div class="prog">${ss.ids.map((id, j) => `<i class="${j < ss.i ? 'd' : j === ss.i ? 'c' : ''}"></i>`).join('')}</div>`}`;
  const body = `<div class="card">${headHTML(it, ss.phase === 'check')}${bodyHTML(it)}${ss.phase === 'solve' ? solveSubsHTML(it, ans) : checkSubsHTML(it, ans, sc)}${padBoxHTML(it)}</div>`;
  let foot;
  if (running) foot = `<button class="btn sec" data-act="prev" style="flex:1" ${ss.i ? '' : 'disabled'}>이전</button><button class="btn ${ss.i === N - 1 ? '' : ''}" data-act="${ss.i === N - 1 ? 'submitExam' : 'next'}" style="flex:2">${ss.i === N - 1 ? '제출하고 채점' : '다음 문항'}</button>`;
  else if (ss.phase === 'solve') foot = `<button class="btn sec" data-act="skip" style="flex:1">건너뛰기</button><button class="btn" data-act="check" style="flex:2">답안 확인</button>`;
  else foot = `${exam ? '' : `<button class="btn sec" data-act="readNext" style="flex:1" title="점수 없이 예시답안만 읽고 넘어가요. 나흘 뒤 복습에 다시 나오고, 다시 읽을수록 간격이 길어져요.">읽고 넘어가기</button>`}<button class="btn" data-act="saveNext" style="flex:${exam ? 1 : 2}">${ss.i === N - 1 ? '점수 저장하고 결과 보기' : '점수 저장하고 다음'}</button>`;
  return top + body + `<div class="foot">${foot}</div>`;
}
function afterSolve() {
  if (ss && ss.exam && ss.phase === 'solve') {
    const upd = () => {
      const el = $('#timer'); if (!el || !ss) return;
      const left = Math.max(0, Math.round((ss.exam.end - Date.now()) / 1000));
      el.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`; el.classList.toggle('low', left < 300);
      if (left <= 0) { clearInterval(tick); tick = null; toast('시간이 끝났어요. 채점 단계로 넘어갑니다.'); submitExam(); }
    };
    upd(); tick = setInterval(upd, 1000);
  }
}
function collect() {
  if (!ss) return; const it = BY[ss.ids[ss.i]]; if (!it) return;
  const a = ss.ans[it.id] = ss.ans[it.id] || {};
  $$('#view textarea[data-k]').forEach(t => { a[t.dataset.k] = t.value; });
  $$('#view textarea[data-note]').forEach(t => {        // 다른 기기에서 바뀐 메모를 화면의 옛 값으로 덮어쓰지 않도록, 직접 고친 경우만 저장
    const id = t.dataset.note; if (t.value === (t.dataset.orig || '')) return;
    if (t.value.trim()) S.notes[id] = t.value; else delete S.notes[id];
    S.notesT[id] = tnow(S.notesT[id]); t.dataset.orig = t.value;
  });
}
function submitExam() { collect(); ss.phase = 'check'; ss.i = 0; ss.exam.used = Math.min(ss.exam.dur, Math.round((Date.now() - (ss.exam.end - ss.exam.dur * 1000)) / 1000)); persist(); go('solve'); }
function finishItem(skip, read) {
  const it = BY[ss.ids[ss.i]];
  if (read) {
    record(it.id, {}, ss.ans[it.id], ss.mode, true); ss.res.push({ id: it.id, g: 0, m: 0, read: true });
    if (ss.mode === 'daily' && S.today && S.today.d === dstr() && S.today.ids.includes(it.id) && !S.today.done.includes(it.id)) S.today.done.push(it.id);
  } else if (!skip) {
    const sc = ss.sc[it.id] || {}, need = subs(it).filter(s => sc[s.k] == null);
    if (need.length) { toast(`${need.map(s => s.k + (s.k === '체계' ? '' : ')')).join(', ')} 점수를 골라 주세요.`); const el = $(`.score[data-k="${need[0].k}"]`); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const r = record(it.id, sc, ss.ans[it.id], ss.mode); ss.res.push({ id: it.id, g: r.g, m: r.m });
    if (ss.mode === 'daily' && S.today && S.today.d === dstr() && S.today.ids.includes(it.id) && !S.today.done.includes(it.id)) S.today.done.push(it.id);
  }
  if (ss.i < ss.ids.length - 1) { ss.i++; if (!ss.exam) ss.phase = 'solve'; persist(); go('solve'); }
  else finishSession();
}
function finishSession() {
  const res = ss.res; let g = 0, m = 0; const ar = {};
  res.forEach(r => { g += r.g; m += r.m; if (r.read) return; const it = BY[r.id], sc = ss.sc[r.id] || {}; subs(it).forEach(s => { if (sc[s.k] == null) return; const a = ar[s.ar] = ar[s.ar] || [0, 0]; a[0] += sc[s.k]; a[1] += s.p; }); });
  const sum = { title: ss.title, mode: ss.mode, g, m, ar, n: res.filter(r => !r.read).length, rd: res.filter(r => r.read).length, total: ss.ids.length, ids: res.map(r => r.id), exam: !!ss.exam };
  if (ss.exam && res.length) { S.exams.push({ t: Date.now(), name: ss.exam.name, g, m, dur: ss.exam.used || 0, ar }); if (S.exams.length > 200) S.exams.shift(); }
  ss = null; S.cur = null; save(); go('done', sum);
}
function vDone() {
  const p = V.p; if (!p || p.m == null) return vHome();
  const t = p.mode === 'daily' ? ensureToday() : null, left = t ? t.ids.filter(id => !t.done.includes(id)).length : 0;
  return `<div class="stack" style="max-width:720px;margin:0 auto"><div class="card" style="text-align:center"><div class="eyebrow">${esc(p.title)} · 결과</div>
    ${p.m ? `<div class="big num" style="margin:10px 0">${fmt(p.g)}<span class="muted" style="font-size:20px"> / ${fmt(p.m)}점</span></div>
    <span class="chip ${pct(p.g, p.m) >= 80 ? 'ok' : pct(p.g, p.m) >= 60 ? 'warn' : 'bad'} num">${pct(p.g, p.m)}%</span>` : `<div class="big num" style="margin:10px 0">${p.rd || 0}<span class="muted" style="font-size:20px"> 문항 읽음</span></div>`}
    <p class="muted small" style="margin-top:10px">${p.n}문항 채점${p.rd ? ` · ${p.rd}문항 읽고 넘김` : ''}${p.total > p.n + (p.rd || 0) ? ` (${p.total - p.n - (p.rd || 0)}문항 건너뜀)` : ''}${p.mode === 'daily' ? (left > 0 ? ` · 오늘 목표까지 ${left}문항 남았어요` : ' · 오늘 목표 달성! 연속 ' + streak() + '일') : ''}</p></div>
    ${Object.keys(p.ar).length ? `<div class="card"><div class="eyebrow">영역별</div>${Object.keys(p.ar).sort((a, b) => p.ar[a][0] / p.ar[a][1] - p.ar[b][0] / p.ar[b][1]).map(c => `<div class="row" style="margin-top:8px"><span class="small" style="min-width:120px">${esc(aName(c))}</span><div class="bar ${p.ar[c][0] / p.ar[c][1] >= .8 ? 'ok' : ''}" style="flex:1"><i style="width:${pct(p.ar[c][0], p.ar[c][1])}%"></i></div><span class="tiny num" style="min-width:64px;text-align:right">${fmt(p.ar[c][0])} / ${fmt(p.ar[c][1])}</span></div>`).join('')}</div>` : ''}
    <div class="card">${p.ids.map(id => qrow(BY[id])).join('') || '<div class="empty">채점한 문항이 없어요.</div>'}</div>
    <div class="row"><button class="btn sec" data-go="stats" style="flex:1">분석 보기</button><button class="btn" data-go="home" style="flex:1">처음으로</button></div></div>`;
}

/* 고시문 빈칸 채우기 */
let cz = null;
function startCloze() {
  const C = DB.cloze || []; if (!C.length) return;
  const sc = c => { const r = clzStat(c.id); return r[1] ? r[0] / r[1] + r[1] * .05 : -1; };     // 안 본 것 → 많이 틀린 것 순
  const L = shuffle(C).sort((a, b) => sc(a) - sc(b)).slice(0, 10);
  cz = { L, i: 0, ok: 0, shown: false, blanks: null }; go('cloze');
}
function vCloze() {
  if (!cz) return vHome();
  if (cz.i >= cz.L.length) { const r = `<div class="card" style="text-align:center;max-width:560px;margin:0 auto"><div class="eyebrow">고시문 암기 결과</div><div class="big num" style="margin:10px 0">${cz.ok} / ${cz.L.length}</div><div class="row" style="justify-content:center;margin-top:10px"><button class="btn sec" data-go="home">처음으로</button><button class="btn" data-act="cloze">10문장 더</button></div></div>`; return r; }
  const c = cz.L[cz.i];
  if (!cz.blanks) { const n = Math.min(c.blanks.length, c.blanks.length >= 3 ? 2 : 1); cz.blanks = shuffle(c.blanks).slice(0, n).sort((a, b) => c.text.indexOf(a) - c.text.indexOf(b)); cz.shown = false; cz.vals = []; }
  let html = c.text; cz.blanks.forEach((b, j) => { html = html.replace(b, '\u0001' + j + '\u0001'); });
  html = esc(html).replace(/\u0001(\d+)\u0001/g, (m, j) => `<input type="text" data-cz="${j}" autocomplete="off" autocapitalize="off" spellcheck="false" style="display:inline-block;width:${Math.max(4, cz.blanks[j].length + 2)}em;padding:4px 8px;margin:2px" aria-label="빈칸 ${+j + 1}" value="${esc(cz.vals[j] || '')}" ${cz.shown ? 'disabled' : ''}>`);
  const res = cz.shown ? cz.blanks.map((b, j) => norm(cz.vals[j]) === norm(b)) : [];
  return `<div class="stack" style="max-width:680px;margin:0 auto"><div class="row"><button class="btn sm sec" data-go="home">← 나가기</button><b>누리과정 고시문 암기</b><span class="muted small num">${cz.i + 1} / ${cz.L.length}</span></div>
    <div class="card"><div class="row" style="margin-bottom:10px"><span class="chip info">${esc(c.kind)}</span><span class="chip">${esc(c.area)}</span>${c.cat ? `<span class="chip">${esc(c.cat)}</span>` : ''}</div>
      <p style="font-size:18px;line-height:2.2">${html}</p>
      ${cz.shown ? `<div class="notice ${res.every(Boolean) ? '' : 'bad'}" style="margin-top:12px">${res.every(Boolean) ? '정확해요!' : '정답: ' + cz.blanks.map(esc).join(' / ')}<br><span class="small">${esc(c.text)}</span></div>` : ''}</div>
    <div class="row"><button class="btn wide" data-act="${cz.shown ? 'czNext' : 'czCheck'}">${cz.shown ? '다음' : '확인'}</button></div></div>`;
}

/* ───────── ⑥ 기기 간 동기화 ─────────
   - 기록을 온라인 보관함(Supabase yuim_sync)에 통째로 올리고 내려받습니다. 진행 중인 학습(cur)과 화면 밝기(theme)는 기기마다 따로.
   - 서버 버전(v)이 내가 아는 것과 다르면 저장이 거절되고 서버 내용이 돌아옵니다 → 합친 뒤 다시 올림(덮어쓰기 방지).
   - 합치는 규칙: 풀이 기록은 모두 모음 / 메모·고친 답안·북마크·설정은 더 나중에 바꾼 쪽 / 학습량은 기기별로 / 초기화(ep)가 더 최근이면 그 기록을 따름 */
const shared = st => { const o = {}; for (const k in st) if (k !== 'cur' && k !== 'theme') o[k] = st[k]; return o; };
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
const clone = o => JSON.parse(JSON.stringify(o));
const lastT = (st, id) => { const l = st.log[id]; return l && l.length ? l[l.length - 1].t : 0; };
function mergeState(L, R) {
  if ((R.ep || 0) > (L.ep || 0)) { const M = clone(R); M.cur = L.cur; M.theme = L.theme; return M; }   // 다른 기기에서 더 최근에 초기화/가져오기
  if ((L.ep || 0) > (R.ep || 0)) return L;
  const M = clone(L);
  for (const id of Object.keys(R.log)) {                                  // 풀이 기록: 시도를 모두 모아 최근 6개
    const seen = new Set((M.log[id] || []).map(x => x.t));
    const all = (M.log[id] || []).concat(R.log[id].filter(x => !seen.has(x.t)).map(clone)).sort((a, b) => a.t - b.t);
    M.log[id] = trimLog(all);
  }
  for (const id of Object.keys(R.sr)) {                                  // 복습 일정: 더 최근에 푼 쪽(같으면 복습일이 늦은 쪽)
    const a = lastT(L, id), b = lastT(R, id);
    if (!M.sr[id] || b > a || (b === a && R.sr[id].due > M.sr[id].due)) M.sr[id] = clone(R.sr[id]);
  }
  for (const dev of Object.keys(R.dd)) {                                  // 학습량: 기기별, 같은 기기·날짜면 큰 값
    const md = M.dd[dev] = M.dd[dev] || {};
    for (const ds of Object.keys(R.dd[dev])) { const a = md[ds], b = R.dd[dev][ds]; if (!a || b.n > a.n) md[ds] = clone(b); }
  }
  const lww = (vk, tk) => {                                               // 키마다 더 나중에 바뀐 쪽(지운 것도 시각으로 기억)
    const keys = new Set([...Object.keys(L[vk]), ...Object.keys(R[vk]), ...Object.keys(L[tk]), ...Object.keys(R[tk])]);
    for (const k of keys) {
      const tl = L[tk][k] || 0, tr = R[tk][k] || 0;
      const a = L[vk][k], b = R[vk][k];
      if (tr > tl || (tr === tl && a !== b && (a == null || (b != null && String(b) > String(a))))) {   // 같은 시각이면 값이 있는 쪽·큰 값 → 어느 기기에서나 같은 결과
        if (b != null) M[vk][k] = b; else delete M[vk][k];
        if (tr) M[tk][k] = tr;
      }
    }
  };
  lww('notes', 'notesT'); lww('edits', 'editsT'); lww('marks', 'marksT');
  const ek = e => e.t + '|' + e.name, have = new Set(M.exams.map(ek));    // 모의고사 응시 기록: 합집합
  R.exams.forEach(e => { if (!have.has(ek(e))) M.exams.push(clone(e)); });
  M.exams.sort((a, b) => a.t - b.t); if (M.exams.length > 200) M.exams = M.exams.slice(-200);
  for (const dev of Object.keys(R.czd)) {                                 // 고시문 암기: 기기별, 같은 기기면 더 많이 푼 쪽
    const mc = M.czd[dev] = M.czd[dev] || {};
    for (const id of Object.keys(R.czd[dev])) { const a = mc[id], b = R.czd[dev][id]; if (!a || b[1] > a[1] || (b[1] === a[1] && b[0] > a[0])) mc[id] = b.slice(); }
  }
  for (const k in SETD) {                                                 // 설정: 항목마다 나중에 바꾼 쪽(같은 시각이면 기본값이 아닌 쪽·큰 값)
    const tl = L.setT[k] || 0, tr = R.setT[k] || 0, a = L[k], b = R[k];
    if (tr > tl || (tr === tl && a !== b && (a === SETD[k] || (b !== SETD[k] && String(b) > String(a))))) { M[k] = b; if (tr) M.setT[k] = tr; }
  }
  if (R.today && (!M.today || R.today.d > M.today.d)) M.today = clone(R.today);   // 오늘의 문제: 최근 날짜 → 같은 날이면 더 많이 푼 쪽(같으면 먼저 만든 쪽)
  else if (R.today && M.today && R.today.d === M.today.d) {
    const doneIn = t => t.done.filter(id => t.ids.includes(id)).length;
    let P = L.today, O = R.today;
    const db = doneIn(O), da = doneIn(P);
    if (db > da || (db === da && O.at && (!P.at || O.at < P.at)) || (db === da && (O.at || 0) === (P.at || 0) && O.ids.join() < P.ids.join())) { P = R.today; O = L.today; }
    const done = new Set(P.done); O.done.forEach(id => { if (P.ids.includes(id)) done.add(id); });
    M.today = { d: P.d, ids: P.ids.slice(), done: [...done], at: P.at || 0 };
  }
  for (const pid of Object.keys(R.pads)) {                               // 연습장 목록: 글·제목·삭제는 나중에 바꾼 쪽(u), 손글씨 버전은 큰 쪽(du) — 서로 덮어쓰지 않게. 지운 뒤에 쓴 손글씨가 있으면 되살림
    const a = M.pads[pid], b = R.pads[pid];
    if (!a) { M.pads[pid] = clone(b); continue; }
    const tk = p => stable([p.t, p.x, p.del]), tw = b.u > a.u || (b.u === a.u && tk(b) > tk(a)) ? b : a, dw = b.du > a.du || (b.du === a.du && !!b.d > !!a.d) ? b : a;
    M.pads[pid] = { it: a.it || b.it, t: tw.t, x: tw.x, c: Math.min(a.c || b.c || 0, b.c || a.c || 0), u: Math.max(a.u, b.u), du: dw.du, d: dw.d, del: tw.del && !(dw.du > tw.u) };
  }
  M.cur = L.cur; M.theme = L.theme;
  return M;
}
let SM = {};                                 // 이 기기의 동기화 상태 { v: 서버 버전, at: 마지막 성공 시각, h: 마지막으로 맞춘 내용의 지문 }
try { const x = JSON.parse(localStorage.getItem('yuim.sync') || '{}'); if (isObj(x)) SM = x; } catch (e) { SM = {}; }
const saveSM = () => { try { localStorage.setItem('yuim.sync', JSON.stringify(SM)); } catch (e) { /* 무시 */ } };
const syncState = { busy: false, again: false, err: '', timer: null, dirty: false };
async function rpc(name, body, keepalive) {
  const b = JSON.stringify(body);
  const r = await fetch(SY.url + name, { method: 'POST', keepalive: !!keepalive && b.length < 60000, headers: { 'Content-Type': 'application/json', apikey: SY.apikey, Authorization: 'Bearer ' + SY.apikey }, body: b });
  if (!r.ok) { let m = '서버 응답 ' + r.status; try { const j = await r.json(); if (j && j.message) m = j.message; } catch (e) { /* 무시 */ } const er = new Error(m); er.server = true; throw er; }
  return r.json();
}
const syncErr = e => e && e.server ? '온라인 보관함이 거절했어요 (' + e.message + ')' : '인터넷에 연결되지 않았거나 서버에 닿지 않아요';
function adoptRemote(r) {                    // 서버 내용과 합침 → { changed: 이 기기 기록이 바뀜, same: 합친 결과가 서버와 같음 }
  const R = sanitize(r.data), epUp = (R.ep || 0) > (S.ep || 0), M = mergeState(S, R), sm = stable(shared(M));
  const changed = sm !== stable(shared(S)), same = sm === stable(shared(R));
  if (changed) {
    const old = S.pads; S = M; save(true); syncState.dirty = true;
    if (epUp) clearLocalPads();
    else for (const pid of Object.keys(S.pads)) if (S.pads[pid].del && old[pid] && !old[pid].del && !padQ.includes(pid)) { padCache.delete(pid); IDB.del(pid); }   // 다른 곳에서 지운 연습장 → 이 기기 사본도 정리
    refreshPadEditors(); refreshPadText();
  }
  SM.v = nn(r.v) || 0; SM.h = fnv(stable(shared(R))); SM.ep = R.ep || 0;       // 서버 내용의 지문(이 기기가 서버와 같아졌는지 판단용)
  return { changed, same };
}
async function pull() {
  if (!SY) return false;
  let changed = false, needPush = true;
  try {
    const r = await rpc('yuim_pull', { p_code: SY.code });
    if (r && isObj(r.data)) { const a = adoptRemote(r); changed = a.changed; needPush = !a.same; }
    else { SM.v = 0; SM.h = ''; SM.ep = 0; }  // 서버에 아직 없음 → 처음 올림
    SM.at = Date.now(); syncState.err = ''; saveSM(); padUp.ok = (S.ep || 0) >= (padUp.needEp || 0); if (SM.v) schedulePadUpload(800);
  } catch (e) { syncState.err = syncErr(e); needPush = false; }
  if (needPush) schedulePush(400);
  refreshSyncBadge();
  return changed;
}
function schedulePush(ms) {
  if (!SY) return;
  clearTimeout(syncState.timer);
  syncState.timer = setTimeout(() => { syncState.timer = null; push(); }, ms == null ? 2500 : ms);
}
async function push(keepalive) {
  if (!SY) return;
  clearTimeout(syncState.timer); syncState.timer = null;
  if (syncState.busy) { syncState.again = true; return; }
  syncState.busy = true; refreshSyncBadge();
  try {
    for (let i = 0; i < 4; i++) {
      const body = shared(S), h = fnv(stable(body));
      if (h === SM.h && SM.v) break;         // 서버와 이미 같음
      const r = await rpc('yuim_push', { p_code: SY.code, p_data: body, p_base: SM.v || 0, p_device: DEV }, keepalive);
      if (r && r.ok) { SM.v = r.v; SM.h = h; SM.ep = body.ep || 0; SM.at = Date.now(); syncState.err = ''; saveSM(); schedulePadUpload(500); break; }
      if (r && isObj(r.data)) { const a = adoptRemote(r); saveSM(); if (a.same) break; continue; }   // 다른 기기가 먼저 저장함 → 합쳐서 다시
      break;
    }
  } catch (e) { syncState.err = syncErr(e); }
  finally {
    syncState.busy = false;
    if (syncState.again) { syncState.again = false; if (document.visibilityState === 'hidden') push(true); else schedulePush(800); }
    if (syncState.dirty && !quietView()) { syncState.dirty = false; render(); } else refreshSyncBadge();
  }
}
const quietView = () => V.name === 'solve' || V.name === 'padEdit';
function timeStr(ms) { const d = new Date(ms); return (dstr(d) === dstr() ? '' : dstr(d) + ' ') + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function refreshSyncBadge() {
  const b = $('#sync'); if (!b) return;
  if (!SY) { b.hidden = true; return; }
  b.hidden = false;
  const pend = syncState.busy || syncState.timer || padUp.busy || padQ.length;
  b.className = 'sync ' + (syncState.err ? 'err' : pend ? 'busy' : 'ok');
  b.textContent = syncState.err ? '⚠ 오프라인' : pend ? '☁ 저장 중' : '☁ 동기화됨';
  b.title = syncState.err || (SM.at ? '마지막 동기화 ' + timeStr(SM.at) : '');
}
function syncCardHTML() {
  if (!SY) return `<div class="card"><div class="eyebrow">기기 연결</div><p class="muted small" style="margin-top:6px">지금 화면은 이 컴퓨터 전용 학습웹이라 다른 기기와 기록이 합쳐지지 않아요. 휴대폰·아이패드와 함께 쓰려면 연결 링크로 연 학습웹을 쓰세요.</p></div>`;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  return `<div class="card"><div class="eyebrow">기기 연결 · 기록 동기화</div>
    <p class="small" style="margin:6px 0 8px">${syncState.err ? `<span class="chip bad">연결 안 됨</span> ${esc(syncState.err)}` : `<span class="chip ok">켜짐</span> 마지막 동기화 ${SM.at ? esc(timeStr(SM.at)) : '준비 중'}`}</p>
    <p class="muted small">휴대폰·아이패드·컴퓨터 등 연결 링크로 연 기기들의 기록이 자동으로 합쳐집니다. 아직 채점하지 않은 진행 중인 학습과 화면 밝기 설정은 기기마다 따로예요.</p>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="syncNow">지금 동기화</button><button class="btn sm sec" data-act="copyLink">연결 링크 복사</button>${ios && !standalone ? '<button class="btn sm sec" data-act="prepHome">홈 화면에 추가 준비</button>' : ''}</div>
    <details class="more"><summary>이 기기 연결 끊기</summary><p class="tiny" style="margin:6px 0">이 기기에서 열쇠를 지웁니다. 온라인 기록은 그대로 남고, 연결 링크를 다시 열면 이어서 쓸 수 있어요.</p><button class="btn sm sec" data-act="forget">열쇠 지우기</button></details></div>`;
}

/* ───────── ⑦ 연습장(손글씨·글 메모) — 아이패드에서만 보임 ─────────
   - 문항 연습장(it-문항번호): 문제를 풀 때 펼쳐서 손글씨로 답을 써 봄. 글 메모는 기존 메모(S.notes)를 같이 씀.
   - 자유 연습장(pg-…): 제목·글·손글씨로 개념 정리 등.
   - 목록 정보(S.pads: u=글·제목·삭제의 버전, du=손글씨 버전)는 학습 기록과 함께 동기화. 손글씨 획은 용량이 커서 이 기기 브라우저 DB(IndexedDB)와
     온라인 보관함(yuim_pad)에 따로 저장하고, 다른 곳(예: 사파리 ↔ 홈 화면 앱)에서 열 때 필요한 것만 받아 옴.
   - 손글씨 한 장마다 판 번호(u)와 '어느 서버 판을 바탕으로 고쳤는지(b)'를 기억. 서버 함수(yuim_pad_save)는 바탕 판이 지금 서버 판과 같을 때만 저장 →
     다른 곳에서 고친 최신본을 모르고 덮어쓰지 않음. 거절되면 서버 것을 받아 이 기기에서만 쓴 획을 덧붙여(합집합) 다시 올림 → 쓴 획은 잃지 않음.
   - 저장본에 ep(초기화·백업 가져오기 시각)를 함께 적어, 초기화 전 손글씨가 서버에 남아 있어도 새 기록과 섞지 않음.
   - 좌표는 가로 1000칸 기준이라 화면 크기가 달라도 같은 모양으로 다시 그려짐.
     점은 '앞 점과의 차이'를 짧은 글자로 바꿔 저장(숫자 목록으로 저장할 때보다 약 1/9 크기 → 연습장 한 장에 손글씨 몇천 자). */
const PADW = 1000, PADH0 = 1400, PADHMAX = 5600, STROKE_MAX = 4000, PAD_BYTES = 600000, PAD_UPMAX = 780000;   // 서버 한도 800,000바이트
const PEN = ['#1d1b18', '#c0392b', '#1f5fa8'], PEN_NAME = ['검정', '빨강', '파랑'];
const IDB = (() => {
  let dbp = null; const mem = new Map(), api = { ok: true };   // IndexedDB를 못 쓰면 이번 실행 동안만 메모리에(ok=false로 알림)
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('yuim', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('pads')) r.result.createObjectStore('pads', { keyPath: 'pid' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    } catch (e) { rej(e); }
  }));
  // 같은 저장소를 쓰는 작업은 부른 순서대로 처리됨(IndexedDB 규칙) → '모두 지우기' 뒤에 넣은 것은 지워지지 않음
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('pads', mode), q = fn(t.objectStore('pads')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = t.onabort = () => rej(t.error); }));
  api.get = pid => run('readonly', s => s.get(pid)).then(r => r || mem.get(pid), () => { api.ok = false; return mem.get(pid); });
  api.put = rec => run('readwrite', s => s.put(rec)).then(() => { mem.delete(rec.pid); }, () => { api.ok = false; mem.set(rec.pid, rec); });
  api.del = pid => { mem.delete(pid); return run('readwrite', s => s.delete(pid)).catch(() => { api.ok = false; }); };
  api.clear = () => { mem.clear(); return run('readwrite', s => s.clear()).catch(() => { api.ok = false; }); };
  return api;
})();
const padCache = new Map();                      // pid → { pid, u: 판 번호, b: 바탕 서버 판, rep: 서버 것과 섞지 말고 덮어쓸 것(백업 가져오기), data }
let padQ = (() => { try { const a = JSON.parse(localStorage.getItem('yuim.padq') || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string' && PID_RE.test(x)) : []; } catch (e) { return []; } })();
const savePadQ = () => { try { localStorage.setItem('yuim.padq', JSON.stringify(padQ)); } catch (e) { /* 무시 */ } };
let padOpen = (() => { try { return localStorage.getItem('yuim.padopen') === '1'; } catch (e) { return false; } })();
const emptyPad = () => ({ v: 2, h: PADH0, s: [] });
const Z64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', Z64I = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) Z64I[Z64.charCodeAt(i)] = i;
function encNums(a) {                            // 정수 목록 → 짧은 글자열: 부호를 접고(0,-1,1,-2…→0,1,2,3…) 5비트씩 한 글자, 6번째 비트는 '다음 글자에 이어짐'
  let s = '';
  for (const v of a) { let z = v < 0 ? -2 * v - 1 : 2 * v; while (z >= 32) { s += Z64[32 + (z % 32)]; z = Math.floor(z / 32); } s += Z64[z]; }
  return s;
}
function decNums(s) {                            // 위의 반대. 모양이 틀리면 null
  const out = []; let z = 0, m = 1;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), x = c < 128 ? Z64I[c] : -1; if (x < 0) return null;
    z += (x % 32) * m;
    if (x >= 32) { m *= 32; if (m > 1e9) return null; } else { out.push(z % 2 ? -(z + 1) / 2 : z / 2); z = 0; m = 1; }
  }
  return m === 1 ? out : null;
}
const zlen = v => { const z = v < 0 ? -2 * v - 1 : 2 * v; return z < 32 ? 1 : z < 1024 ? 2 : z < 32768 ? 3 : z < 1048576 ? 4 : 5; };
const padBytes = d => d.s.reduce((a, st) => { const p = st.p; let n = 64 + zlen(p[0]) + zlen(p[1]); for (let i = 2; i + 1 < p.length; i += 2) n += zlen(p[i] - p[i - 2]) + zlen(p[i + 1] - p[i - 1]); return a + n; }, 64);   // 서버가 재는 크기 어림(약간 크게)
const packedBytes = d => (isObj(d) && Array.isArray(d.s) ? d.s : []).reduce((a, st) => a + 64 + (isObj(st) && typeof st.p === 'string' ? st.p.length : isObj(st) && Array.isArray(st.p) ? st.p.length * 12 : 0), 64);
function packPad(d) {                            // 저장용(지금의 ep를 함께 적음)
  return { v: 2, e: S.ep || 0, h: d.h, s: d.s.map(st => { const p = st.p, q = [p[0], p[1]]; for (let i = 2; i + 1 < p.length; i += 2) q.push(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return { k: st.k, w: st.w, p: encNums(q) }; }) };
}
function unpackPad(d) {                          // 저장본(또는 다른 곳·서버에서 온 것)을 검사하며 풀기. 예전 형식(숫자 목록)도 읽고, 너무 긴 획은 버리지 않고 잘라서 씀
  const out = emptyPad(); if (!isObj(d)) return out;
  out.h = Math.min(PADHMAX, Math.max(PADH0, Math.round(nn(d.h) || PADH0)));
  for (const st of Array.isArray(d.s) ? d.s : []) {
    if (!isObj(st)) continue;
    const q = typeof st.p === 'string' ? decNums(st.p) : Array.isArray(st.p) && st.p.every(n => typeof n === 'number' && isFinite(n)) ? st.p.map(n => Math.round(n)) : null;
    if (!q || q.length < 2 || q.length % 2) continue;
    const p = [q[0], q[1]]; for (let i = 2; i < q.length; i += 2) p.push(p[i - 2] + q[i], p[i - 1] + q[i + 1]);
    const k = [0, 1, 2].includes(st.k) ? st.k : 0, w = [3, 5, 9].includes(st.w) ? st.w : 5;
    for (let i = 0; ; i += (STROKE_MAX - 1) * 2) { out.s.push({ k, w, p: p.slice(i, i + STROKE_MAX * 2) }); if (i + STROKE_MAX * 2 >= p.length) break; }
  }
  return out;
}
const strokeKey = st => st.k + '|' + st.w + '|' + st.p.join(',');
const latestU = pid => Math.max((S.pads[pid] || {}).du || 0, (padCache.get(pid) || {}).u || 0);   // 이 기기가 아는 가장 새 손글씨 판
const newPid = () => 'pg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hasPad = id => { const m = S.pads[itemPid(id)]; return !!((PAD_ON && m && m.d && !m.del) || S.notes[id]); };
function padEntries() {                          // 연습장 목록: 자유 연습장 + 손글씨나 메모가 있는 문항
  const out = [];
  for (const pid of Object.keys(S.pads)) {
    const m = S.pads[pid]; if (m.del) continue;
    const mu = Math.max(m.u, m.du || 0);
    if (m.it) { if (!BY[m.it] || (!m.d && !S.notes[m.it])) continue; out.push({ pid, it: m.it, t: BY[m.it].label, u: Math.max(mu, S.notesT[m.it] || 0), d: m.d, x: S.notes[m.it] || '' }); }
    else out.push({ pid, it: '', t: m.t || '제목 없는 연습장', u: mu, d: m.d, x: m.x || '' });
  }
  for (const id of Object.keys(S.notes)) {
    const m = S.pads[itemPid(id)]; if (!S.notes[id] || !BY[id] || (m && !m.del)) continue;
    out.push({ pid: itemPid(id), it: id, t: BY[id].label, u: S.notesT[id] || 0, d: false, x: S.notes[id] });
  }
  return out.sort((a, b) => b.u - a.u);
}
function splitPad(pid, strokes, h) {             // 합치면 한 장에 다 안 들어갈 때: 이 기기에서 쓴 획을 새 자유 연습장으로 따로 보관(잃지 않게)
  if (!strokes.length) return;
  const it = pid.startsWith('it-') ? BY[pid.slice(3)] : null, m = S.pads[pid], np = newPid();
  S.pads[np] = { it: '', t: ('(따로 보관) ' + (it ? it.label : (m && m.t) || '연습장')).slice(0, 80), x: '', c: Date.now(), u: tnow(0), du: 0, d: false, del: false };
  storePad(np, { v: 2, h, s: strokes });
  padNotice('split', '손글씨가 한 장에 다 들어가지 않아서, 이 기기에서 쓴 부분을 새 연습장 "(따로 보관)"에 옮겨 두었어요.');
}
async function fetchPad(pid) {                   // 온라인 보관함의 최신본 받기 → 이 기기 사본 갱신. 서버 최신본을 모르고 이 기기에서 고친 획이 있으면 합쳐서 새 판으로
  const ep = S.ep || 0;
  const r = await rpc('yuim_pad_get', { p_code: SY.code, p_pid: pid });
  let local = padCache.get(pid) || await IDB.get(pid) || null; if (local && !isObj(local.data)) local = null;
  if ((S.ep || 0) !== ep) return null;                                             // 그사이 초기화·가져오기 → 이 결과는 버림
  const m = S.pads[pid], inQ = padQ.includes(pid);
  if (!r || !isObj(r.data)) return local;                                          // 서버에 아직 없음
  const ru = nn(r.u) || 0, se = nn(r.data.e) || 0;
  if (se > ep) { padUp.ok = false; padUp.needEp = Math.max(padUp.needEp || 0, se); setTimeout(pull, 0); return null; }   // 다른 곳에서 초기화·가져오기를 함 → 기록부터 받아 옴
  if (se < ep) {                                                                    // 서버 것은 초기화·가져오기 전의 옛 손글씨 → 쓰지 않고 이 기기 것으로 덮어씀
    if (local && inQ && !local.rep) { local.rep = true; padCache.set(pid, local); IDB.put(local); }
    return local;
  }
  if (local) {
    if (!inQ && local.u >= ru) return local;                                        // 이미 서버와 같음
    if (inQ && local.rep) return local;                                             // 가져온 백업: 섞지 않고 올릴 때 덮어씀
    if (inQ && (local.b || 0) === ru) { if (local.u <= ru) { padQ = padQ.filter(x => x !== pid); savePadQ(); } return local; }   // 서버 최신본을 바탕으로 고친 것 → 그대로 올리면 됨
  }
  let rec = { pid, u: ru, b: ru, data: r.data };
  if (local && inQ) {                                                               // 서버 최신본을 모르고 고친 것 → 합침(한쪽에서 지운 획이 되살아날 수는 있음)
    const srv = unpackPad(r.data), mine = unpackPad(local.data), seen = new Set(srv.s.map(strokeKey));
    const extra = mine.s.filter(x => !seen.has(strokeKey(x)));
    let data = r.data;
    if (extra.length || mine.h > srv.h) {
      const all = packPad({ h: Math.max(srv.h, mine.h), s: srv.s.concat(extra) });
      if (packedBytes(all) <= PAD_UPMAX) data = all; else splitPad(pid, extra, mine.h);   // 한 장에 다 안 들어가면 이 기기에서 쓴 부분은 새 연습장으로
    }
    const claim = Math.max(local.u, m ? m.du || 0 : 0);                              // 이 기기가 이미 알린 판 번호
    if (data !== r.data || claim > ru) rec = { pid, u: tnow(Math.max(ru, claim)), b: ru, data };   // 합친 결과를 그보다 큰 새 판으로 올려서 모든 곳이 같은 판을 보게
    else { padQ = padQ.filter(x => x !== pid); savePadQ(); }                        // 서버 것을 그대로 씀
  }
  padCache.set(pid, rec); await IDB.put(rec);
  if ((S.ep || 0) !== ep) return null;
  const m2 = S.pads[pid];
  if (m2 && !m2.del && rec.u > (m2.du || 0)) { m2.du = rec.u; m2.d = Array.isArray(rec.data.s) && rec.data.s.length > 0; save(); }
  return rec;
}
async function loadPad(pid, localOnly) {          // → { rec, stale: 다른 곳의 최신본을 아직 못 받음 }
  const ep = S.ep || 0;
  let rec = padCache.get(pid) || await IDB.get(pid) || null;
  const meta = S.pads[pid];
  if (rec && !isObj(rec.data)) rec = null;
  if (rec && (!meta || meta.del)) { padCache.delete(pid); IDB.del(pid); rec = null; }     // 목록 정보가 없으면(초기화·삭제됨) 옛 손글씨는 버림
  const want = meta && !meta.del ? meta.du || 0 : 0;
  if (!localOnly && SY && want && (!rec || rec.u < want)) { const r = await fetchPad(pid).catch(() => null); if (r) rec = r; }
  if ((S.ep || 0) !== ep) return loadPad(pid, localOnly);                          // 그사이 초기화·가져오기 → 새 기록 기준으로 다시
  if (rec && rec.u) padCache.set(pid, rec);
  return { rec: rec || { pid, u: 0, b: 0, data: packPad(emptyPad()) }, stale: !!(want && (!rec || rec.u < want)) };
}
function storePad(pid, d) {                      // 손글씨 저장(이 기기 DB + 목록 정보 + 올릴 목록) → 새 판 번호 반환
  const meta = S.pads[pid] || null, prev = padCache.get(pid);
  const u = tnow(Math.max(prev ? prev.u : 0, meta ? Math.max(meta.du || 0, meta.u || 0) : 0));
  const rec = { pid, u, b: prev ? prev.b || 0 : 0, data: packPad(d) };
  if (prev && prev.rep) rec.rep = true;
  padCache.set(pid, rec); IDB.put(rec);
  S.pads[pid] = { it: pid.startsWith('it-') ? pid.slice(3) : '', t: meta ? meta.t : '', x: meta ? meta.x : '', c: meta && meta.c ? meta.c : Date.now(), u: meta ? meta.u : 0, du: u, d: d.s.length > 0, del: false };
  save();
  if (!padQ.includes(pid)) { padQ.push(pid); savePadQ(); }
  schedulePadUpload(IDB.ok ? 900 : 300);
  return u;
}
function clearLocalPads() { padCache.clear(); padQ = []; savePadQ(); IDB.clear(); }
function refreshPadEditors() {                   // 화면에 열린 연습장: 더 새 판이 생겼으면 다시 불러오고, 다른 곳에서 초기화·삭제됐으면 비움
  padEditors.forEach((ed, pid) => {
    if (!document.body.contains(ed.host)) return;
    const m = S.pads[pid];
    if (!m || m.del) { if (ed.st.baseU || ed.st.d.s.length) ed.reload(true); }
    else if (latestU(pid) > ed.st.baseU) ed.reload();
  });
}
let padTypedAt = 0;                              // 연습장 글을 마지막으로 입력한 시각(입력하는 중에는 칸을 바꾸지 않게)
function refreshPadText() {                      // 연습장 편집 화면의 글: 다른 곳에서 바뀌었으면(그 칸에 입력 중이 아니면) 새 내용으로
  if (V.name !== 'padEdit') return;
  const pid = V.p.pid || '', m = S.pads[pid];
  if (pid.startsWith('pg-') && (!m || m.del)) { render(); return; }                // 다른 곳에서 지움·초기화 → '없는 연습장' 안내
  const pend = padTextPending && padTextPending.pid === pid ? padTextPending : null, tx = $('#padText'), ti = $('#padTitle');
  const put = (el, v) => {
    if (!el || v == null || el.value === v) return;
    const focused = el === document.activeElement; if (focused && Date.now() - padTypedAt < 3000) return;
    const a = el.selectionStart, b = el.selectionEnd; el.value = v;
    if (focused) try { el.setSelectionRange(Math.min(a, v.length), Math.min(b, v.length)); } catch (e) { /* 무시 */ }
  };
  if (!(pend && pend.x != null)) put(tx, pid.startsWith('it-') ? S.notes[pid.slice(3)] || '' : m ? m.x : null);
  if (!(pend && pend.t != null) && m) put(ti, m.t);
}
const padUp = { busy: false, timer: null, ok: false, needEp: 0 }, padWarned = {};   // ok: 이번에 기록을 받아 온 뒤에만 올림(다른 곳의 초기화를 모른 채 올리지 않게)
function padNotice(kind, msg) { if (padWarned[kind]) return; padWarned[kind] = 1; toast(msg); }
function schedulePadUpload(ms) { if (!SY) return; clearTimeout(padUp.timer); padUp.timer = setTimeout(uploadPads, ms == null ? 900 : ms); refreshSyncBadge(); }
async function uploadPads() {
  clearTimeout(padUp.timer); padUp.timer = null;
  if (!SY || !padUp.ok || padUp.busy || !padQ.length) return;
  if ((SM.ep || 0) !== (S.ep || 0)) return;                                       // 초기화·가져오기한 기록이 아직 서버에 없음 → 기록이 올라간 뒤에(그때 다시 부름)
  padUp.busy = true; refreshSyncBadge();
  const ep = S.ep || 0;
  let again = false, changed = false;
  const done = pid => { padQ = padQ.filter(x => x !== pid); };
  const tooBig = pid => { done(pid); padNotice('big', '연습장 하나가 너무 커서 온라인에 올리지 못했어요. 이 기기에는 남아 있어요. 새 연습장에 나눠 써 주세요.'); };
  try {
    for (const pid of padQ.slice()) {
      if ((S.ep || 0) !== ep) { again = true; break; }                              // 그사이 초기화·가져오기 → 처음부터 다시
      if (!padQ.includes(pid)) continue;
      let rec = padCache.get(pid) || await IDB.get(pid) || null;
      if ((S.ep || 0) !== ep) { again = true; break; }
      const meta = S.pads[pid], del = !!(meta && meta.del);
      if (rec && !isObj(rec.data)) rec = null;
      if (del) {                                                                    // 지운 연습장 → 서버 것도 비움(그사이 다른 곳에서 고쳤으면 그냥 둠)
        if (!rec || !(rec.b || meta.du)) { done(pid); padCache.delete(pid); IDB.del(pid); continue; }
        rec = { pid, u: meta.u, b: rec.b || 0, data: packPad(emptyPad()) };
      }
      if (!rec) { done(pid); continue; }
      if (!del) padCache.set(pid, rec);
      if (!rec.rep && rec.b === rec.u) { done(pid); continue; }                     // 이미 서버에 있는 판
      if (packedBytes(rec.data) > PAD_UPMAX) { tooBig(pid); continue; }
      const sentU = rec.u;
      let r;
      try { r = await rpc('yuim_pad_save', { p_code: SY.code, p_pid: pid, p_u: sentU, p_data: rec.data, p_base: rec.rep ? null : rec.b || 0 }); }
      catch (e) { if (e && e.server && /invalid data/.test(e.message)) { tooBig(pid); continue; } throw e; }   // 연결 문제 등 → 다음에 다시
      if ((S.ep || 0) !== ep) { again = true; break; }
      if (!r) continue;
      const cm = S.pads[pid], now = padCache.get(pid);                             // 기다리는 사이 바뀌었을 수 있어 다시 읽음
      if (del) {                                                                    // 지운 그대로일 때만 정리(그사이 되살렸으면 그대로 둠)
        if (cm && cm.del && cm.u === sentU) { done(pid); padCache.delete(pid); IDB.del(pid); } else again = true;
        continue;
      }
      if (r.ok) {                                                                   // 올라감 → 이 기기 사본의 바탕 판 = 방금 올린 판
        if (now && now.u >= sentU) { now.b = sentU; delete now.rep; IDB.put(now); }
        if (!now || now.u <= sentU) done(pid); else again = true;                  // 올리는 사이 더 고쳤으면 그것도 다시
      } else if (now && now.rep) {                                                  // 가져온 백업: 서버의 옛것과 섞지 않고 더 큰 번호로 다시
        now.u = tnow(Math.max(nn(r.u) || 0, now.u, cm ? cm.du || 0 : 0)); IDB.put(now);
        if (cm && !cm.del) { cm.du = Math.max(cm.du || 0, now.u); save(); }
        again = true; changed = true;
      } else { await fetchPad(pid); if (padQ.includes(pid)) again = true; changed = true; }   // 다른 곳에서 고친 최신본이 있음 → 받아서 합친 뒤 다시 올림
    }
  } catch (e) { /* 연결이 안 되면 다음에 다시(올릴 목록 유지) */ }
  finally { savePadQ(); padUp.busy = false; refreshSyncBadge(); if (changed) refreshPadEditors(); if (again) schedulePadUpload(400); }
}
function strokePath(g, s, minW) {
  const p = s.p; g.strokeStyle = PEN[s.k] || PEN[0]; g.lineWidth = Math.max(s.w, minW || 0); g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(p[0], p[1]);
  if (p.length === 2) g.lineTo(p[0] + .1, p[1] + .1);
  for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  if (p.length >= 4) g.lineTo(p[p.length - 2], p[p.length - 1]);
  g.stroke();
}
function drawPad(cv, d, cssW, live) {             // 종이 바탕(줄) + 획 전부 다시 그리기 → 그리기 도구(좌표=1000칸 기준) 반환
  const cssH = Math.round(cssW * d.h / PADW);
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cssW * cssH * dpr * dpr > 12e6) dpr = Math.max(0.6, Math.sqrt(12e6 / (cssW * cssH)));   // 아주 긴 종이도 그림판이 너무 커지지 않게(아이패드 한도 안쪽)
  const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.style.height = cssH + 'px';
  const g = cv.getContext('2d'), k = dpr * cssW / PADW;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h);
  g.setTransform(k, 0, 0, k, 0, 0);
  g.strokeStyle = '#ebe4d6'; g.lineWidth = 1.5; g.beginPath(); for (let y = 60; y < d.h; y += 60) { g.moveTo(24, y); g.lineTo(PADW - 24, y); } g.stroke();
  const minW = cssW < 200 ? 1.3 / k : 0;                  // 작은 미리보기에서도 선이 보이도록 최소 굵기
  d.s.forEach(st => strokePath(g, st, minW)); if (live) strokePath(g, live);
  return g;
}
const padEditors = new Map();                    // pid → 화면에 붙은 편집기
function mountPads() {
  if (!PAD_ON) return;
  for (const [pid, ed] of padEditors) if (!document.body.contains(ed.host)) padEditors.delete(pid);
  $$('#view [data-padmount]').forEach(host => {
    if (host.dataset.mounted) return;
    const box = host.closest('details'); if (box && !box.open) return;        // 접혀 있으면 펼칠 때 붙임
    host.dataset.mounted = '1'; padEditor(host, host.dataset.padmount);
  });
  $$('#view canvas[data-thumb]').forEach(cv => {                            // 목록 미리보기(이 기기에 있는 것만)
    if (cv.dataset.done) return; cv.dataset.done = '1';
    loadPad(cv.dataset.thumb, true).then(({ rec, stale }) => { if (stale) { cv.replaceWith(Object.assign(document.createElement('span'), { className: 'padthumb empty', textContent: '☁', title: '다른 곳에서 쓴 손글씨(열면 받아 옴)' })); return; } drawPad(cv, unpackPad(rec.data), 54); });
  });
}
function padEditor(host, pid) {
  host.innerHTML = `<div class="padbar" role="toolbar" aria-label="연습장 도구">
      <button type="button" data-pad="pen" class="on">✏︎ 펜</button><button type="button" data-pad="erase">⌫ 지우개</button><span class="padsep"></span>
      ${PEN.map((c, i) => `<button type="button" data-pad="color" data-v="${i}" class="dot${i ? '' : ' on'}" style="--c:${c}" aria-label="${PEN_NAME[i]}" title="${PEN_NAME[i]}"></button>`).join('')}<span class="padsep"></span>
      ${[[3, '가늘게'], [5, '보통'], [9, '굵게']].map(([w, t]) => `<button type="button" data-pad="width" data-v="${w}"${w === 5 ? ' class="on"' : ''}>${t}</button>`).join('')}
      <span class="sp"></span><button type="button" data-pad="undo">↶ 되돌리기</button><button type="button" data-pad="clear">모두 지우기</button></div>
    <div class="padwrap"><canvas class="padcv" aria-label="손글씨 연습장: 펜이나 손가락으로 쓰세요"></canvas></div>
    <div class="row" style="margin-top:6px"><span class="tiny padinfo">불러오는 중…</span><span class="sp"></span><button type="button" class="btn sm sec" data-pad="extend">아래로 늘리기</button></div>`;
  const cv = host.querySelector('canvas'), info = host.querySelector('.padinfo'), wrap = host.querySelector('.padwrap');
  const st = { tool: 'pen', k: 0, w: 5, d: emptyPad(), undo: [], cur: null, ptr: null, pen: false, ready: false, busy: false, loading: false, stale: false, baseU: 0 };
  const ed = { host, st }; padEditors.set(pid, ed);
  const redraw = () => { ed.g = drawPad(cv, st.d, Math.max(200, wrap.clientWidth), st.cur && !st.cur.erase ? st.cur : null); };
  let raf = 0; const redrawSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; redraw(); }); };
  ed.redraw = redraw;
  const say = () => {
    if (st.stale) { info.innerHTML = '다른 곳에서 고친 최신본을 아직 받지 못했어요(인터넷 연결을 확인해 주세요). 지금 쓰는 것도 저장되고, 나중에 자동으로 합쳐져요. <button type="button" class="link" data-pad="retry">다시 불러오기</button>'; return; }
    const m = S.pads[pid]; info.textContent = (st.d.s.length ? '자동 저장됨' + (m && m.du ? ' · ' + timeStr(Math.min(m.du, Date.now())) : '') : '아직 쓴 내용이 없어요. 펜이나 손가락으로 써 보세요.') + (IDB.ok ? '' : ' · 이 브라우저는 기기에 저장하지 못해요(인터넷이 연결돼 있어야 온라인에 보관돼요)');
  };
  const load = () => { st.loading = true; st.ready = false; return loadPad(pid).then(({ rec, stale }) => {
    st.loading = false;
    if (!document.body.contains(host)) return;
    st.d = unpackPad(rec.data); st.baseU = rec.u; st.undo = []; st.stale = stale;
    redraw(); st.ready = true; say();
    if (!stale && latestU(pid) > st.baseU) setTimeout(() => ed.reload(), 0);       // 불러오는 사이 더 새 판이 생김
  }, () => { st.loading = false; st.ready = true; say(); }); };
  ed.reload = force => { if (st.busy || st.loading) return; if (st.cur) { if (!force) return; st.cur = null; st.ptr = null; } load(); };
  // 저장: 그사이 이 기기 사본(합치기 등)이나 다른 곳에 더 새 판이 생겼으면, 그것을 바탕으로 방금 쓴 획만 덧붙임(덮어쓰기 방지)
  const commit = async added => {
    const m = S.pads[pid], c = padCache.get(pid);
    if (m && !m.del && ((c && c.u !== st.baseU) || (!st.stale && (m.du || 0) > st.baseU))) {
      st.busy = true; st.ready = false; if (added) st.d.s.pop();
      info.textContent = '최신 내용을 확인하는 중…';
      const { rec, stale } = await loadPad(pid);
      st.busy = false; st.ready = true;
      const m2 = S.pads[pid];
      if (!m2 || m2.del) { st.d = emptyPad(); st.baseU = 0; st.undo = []; st.stale = false; redraw(); say(); return; }     // 그사이 초기화·삭제됨
      st.stale = stale;                                                            // 다른 곳의 최신본을 못 받았으면 지금 것에 이어서 저장(올릴 때 서버에서 합쳐짐)
      if (rec.u !== st.baseU) {                                                    // 더 새 내용으로 바꿈
        st.d = unpackPad(rec.data); st.baseU = rec.u; st.undo = [];
        toast('다른 곳에서 고친 연습장을 불러왔어요.' + (added ? ' 방금 쓴 획은 그 위에 덧붙였어요.' : ' 방금 한 작업은 다시 해 주세요.'));
        if (!added) { redraw(); say(); return; }
      }
      if (added) { st.d.s.push(added); st.undo.push({ add: 1 }); }
      st.baseU = storePad(pid, st.d); redraw(); say(); return;
    }
    st.baseU = storePad(pid, st.d);
    if (!added) redraw();                        // 새 획은 이미 화면에 그려져 있음(큰 연습장도 끊김 없게 전체를 다시 그리지 않음)
    say();
  };
  const unit = e => { const r = cv.getBoundingClientRect(), k = PADW / r.width; return [Math.min(PADW, Math.max(0, Math.round((e.clientX - r.left) * k))), Math.min(st.d.h, Math.max(0, Math.round((e.clientY - r.top) * k)))]; };
  const eraseAt = (x, y) => { let n = 0; for (let i = st.d.s.length - 1; i >= 0; i--) { const p = st.d.s[i].p; for (let j = 0; j + 1 < p.length; j += 2) { const dx = p[j] - x, dy = p[j + 1] - y; if (dx * dx + dy * dy <= 324) { st.cur.removed.push({ i, s: st.d.s[i] }); st.d.s.splice(i, 1); n++; break; } } } return n; };
  const end = e => {
    if (!st.cur || (e && e.pointerId !== st.ptr)) return;                         // 쓰고 있는 펜(손가락)의 신호만
    const c = st.cur; st.cur = null; st.ptr = null;
    if (c.erase) { if (c.removed.length) { st.undo.push({ erase: c.removed }); commit(null); } }
    else { st.d.s.push(c); st.undo.push({ add: 1 }); commit(c); }
    if (st.undo.length > 100) st.undo.shift();
  };
  cv.addEventListener('pointerdown', e => {
    if (!st.ready || st.busy || st.cur || e.button > 0) return;                 // 이미 쓰는 중이면 다른 손가락·펜은 무시
    if (e.pointerType === 'pen' && !st.pen) { st.pen = true; cv.style.touchAction = 'pan-y'; }      // 펜을 쓰기 시작하면
    if (e.pointerType === 'touch' && st.pen) return;                                               //   손가락은 화면 넘기기용
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
    const [x, y] = unit(e);
    if (st.tool === 'erase') { st.ptr = e.pointerId; st.cur = { erase: true, removed: [] }; if (eraseAt(x, y)) redrawSoon(); return; }
    if (padBytes(st.d) > PAD_BYTES) { toast('이 연습장이 가득 찼어요. 새 연습장을 써 주세요.'); return; }
    st.ptr = e.pointerId; st.cur = { k: st.k, w: st.w, p: [x, y] };
    if (ed.g) strokePath(ed.g, st.cur);                                       // 펜을 대기만 해도 점이 보이게
  });
  cv.addEventListener('pointermove', e => {
    if (!st.cur || e.pointerId !== st.ptr) return; e.preventDefault();
    const [x, y] = unit(e);
    if (st.cur.erase) { if (eraseAt(x, y)) redrawSoon(); return; }
    const p = st.cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) < 3) return;
    p.push(x, y);
    const g = ed.g; if (g) { g.strokeStyle = PEN[st.cur.k]; g.lineWidth = st.cur.w; g.lineCap = 'round'; g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); }
    if (p.length >= STROKE_MAX * 2) end(e);                                       // 한 획이 너무 길면 끊어서 저장
  });
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-pad]'); if (!b) return;
    const a = b.dataset.pad;
    if (a === 'retry') { if (!st.busy && !st.loading) load(); return; }
    if (!st.ready || st.busy) return;
    const on = (sel, x) => $$(sel, host).forEach(y => y.classList.toggle('on', y === x));
    if (a === 'pen' || a === 'erase') { st.tool = a; on('[data-pad=pen],[data-pad=erase]', b); }
    else if (a === 'color') { st.k = +b.dataset.v; st.tool = 'pen'; on('[data-pad=color]', b); on('[data-pad=pen],[data-pad=erase]', $('[data-pad=pen]', host)); }
    else if (a === 'width') { st.w = +b.dataset.v; on('[data-pad=width]', b); }
    else if (a === 'undo') { const u = st.undo.pop(); if (!u) return; if (u.add) st.d.s.pop(); else u.erase.slice().reverse().forEach(r => st.d.s.splice(Math.min(r.i, st.d.s.length), 0, r.s)); commit(null); }
    else if (a === 'clear') { if (!st.d.s.length) return; modal('<h3>손글씨를 모두 지울까요?</h3><p class="muted">이 화면을 벗어나기 전까지는 "되돌리기"로 한 번에 되살릴 수 있어요.</p>', () => { st.undo.push({ erase: st.d.s.map((x, i) => ({ i, s: x })).reverse() }); st.d.s = []; commit(null); }, '모두 지우기'); }
    else if (a === 'extend') { if (st.d.h >= PADHMAX) { toast('더 늘릴 수 없어요. 새 연습장을 써 주세요.'); return; } st.d.h = Math.min(PADHMAX, st.d.h + 700); commit(null); }
  });
  load();
}
function padBoxHTML(it) {
  if (!PAD_ON) return '';
  return `<details class="padbox"${padOpen ? ' open' : ''}><summary>✏︎ 손글씨 연습장 <span class="tiny">펜·손가락으로 답을 써 보기 · 자동 저장${SY ? ' · 온라인에도 보관' : ''}</span></summary><div data-padmount="${itemPid(it.id)}"></div></details>`;
}
let padTextPending = null;                       // 입력 중인 연습장 글(고친 칸만): 화면이 바뀌거나 앱을 닫기 전에 꼭 저장
function queuePadText(el) {
  const pid = V.p.pid; if (!pid || !PID_RE.test(pid)) return;
  padTypedAt = Date.now();
  if (padTextPending && (padTextPending.pid !== pid || padTextPending.ep !== (S.ep || 0))) flushPadText();
  if (!padTextPending) padTextPending = { pid, x: null, t: null, ep: S.ep || 0 };
  if (el.id === 'padTitle') padTextPending.t = el.value; else padTextPending.x = el.value;
  clearTimeout(padTextT); padTextT = setTimeout(flushPadText, 600);
}
function flushPadText() {
  clearTimeout(padTextT); padTextT = null;
  const p = padTextPending; padTextPending = null;
  if (!p || p.ep !== (S.ep || 0)) return;                                          // 그사이 초기화·가져오기 → 그 전에 입력하던 글은 새 기록에 넣지 않음
  if (p.pid.startsWith('it-')) {
    if (p.x == null) return;
    const id = p.pid.slice(3), v = p.x;
    if ((S.notes[id] || '') !== (v.trim() ? v : '')) { if (v.trim()) S.notes[id] = v; else delete S.notes[id]; S.notesT[id] = tnow(S.notesT[id]); save(); }
  } else {
    const m = S.pads[p.pid]; if (!m || m.del) return;
    const x = p.x == null ? m.x : p.x.slice(0, 20000), t = p.t == null ? m.t : p.t.slice(0, 80);
    if (x !== m.x || t !== m.t) { m.x = x; m.t = t; m.u = tnow(m.u); save(); }
  }
}
function vPads() {
  const f = V.p.f || 'all', L = padEntries().filter(e => f === 'all' || (f === 'it' ? e.it : !e.it));
  return `<div class="stack"><div class="row"><h1 style="font-size:22px">연습장</h1><span class="sp"></span><button class="btn sm" data-act="newPad">＋ 새 연습장</button></div>
    <p class="muted small">손글씨로 답을 써 보거나 개념을 정리해 두는 곳이에요. 문항을 풀 때 쓴 손글씨와 메모도 여기에 모입니다.${SY ? ' 온라인에도 보관돼요.' : ''}</p>
    <div class="seg">${[['all', '전체'], ['it', '문항 연습장'], ['pg', '자유 연습장']].map(([k, t]) => `<button class="${f === k ? 'on' : ''}" data-go="pads" data-f="${k}">${t}</button>`).join('')}</div>
    <div class="card">${L.length ? L.map(e => `<button class="qrow padrow" data-go="padEdit" data-pid="${e.pid}">${e.d ? `<canvas class="padthumb" data-thumb="${e.pid}" width="54" height="76" aria-hidden="true"></canvas>` : '<span class="padthumb empty" aria-hidden="true">✎</span>'}<span class="qt">${esc(e.t)}<span class="tiny" style="display:block;font-weight:400">${e.it ? '<span class="chip" style="margin-right:4px">문항</span>' : ''}${esc(e.x.slice(0, 70))}${e.x.length > 70 ? '…' : ''}</span></span><span class="tiny num">${e.u ? esc(timeStr(Math.min(e.u, Date.now()))) : ''}</span></button>`).join('')
      : '<div class="empty">아직 연습장이 없어요. ＋ 새 연습장을 누르거나, 문항을 풀 때 화면 아래 ✏︎ 손글씨 연습장을 펼쳐 써 보세요.</div>'}</div></div>`;
}
function vPadEdit() {
  const pid = V.p.pid; if (!pid || !PID_RE.test(pid)) return vPads();
  const m = S.pads[pid], it = pid.startsWith('it-') ? BY[pid.slice(3)] : null;
  if (pid.startsWith('it-') && !it) return '<div class="card empty">문항을 찾을 수 없어요. <button class="link" data-go="pads">연습장 목록</button></div>';
  if (pid.startsWith('pg-') && (!m || m.del)) return '<div class="card empty">지워졌거나 없는 연습장이에요. <button class="link" data-go="pads">연습장 목록</button></div>';
  const head = it ? `<div class="row"><button class="btn sm sec" data-go="pads">← 연습장</button><b>${esc(it.label)}</b><span class="sp"></span><button class="btn sm sec" data-act="open" data-id="${it.id}">문항 다시 풀기</button></div>`
    : `<div class="row"><button class="btn sm sec" data-go="pads">← 연습장</button><input type="text" id="padTitle" value="${esc(m.t || '')}" placeholder="제목 (예: 비고츠키 정리)" maxlength="80" style="flex:1;min-width:150px"><button class="btn sm sec" data-act="padDelete" data-pid="${pid}" style="color:var(--bad)">삭제</button></div>`;
  return `<div class="stack">${head}
    <div class="card"><div class="lab">글 메모${it ? ' <span class="tiny">(문항 채점 화면의 메모와 같아요)</span>' : ' <span class="tiny">(최대 2만 자)</span>'}</div><textarea id="padText" placeholder="${it ? '이 문항에서 기억할 것' : '자유롭게 적어 두세요'}"${it ? '' : ' maxlength="20000"'} style="min-height:110px">${esc(it ? (S.notes[it.id] || '') : (m.x || ''))}</textarea></div>
    <div class="card"><div class="lab">손글씨</div><div data-padmount="${pid}"></div></div></div>`;
}

/* ───────── ⑧ 인터넷 없이 쓰기(인터넷판 전용) ─────────
   - 오프라인 도우미(sw.js)가 기기에 둔 사본을 꺼내 줌. 사본을 '언제 어떤 판으로 둘지'는 여기서 정함.
   - 화면 파일: 지금 판의 파일이 모두 기기에 있을 때만 첫 화면 사본을 이 판으로 바꿈(offCommit) → 사본끼리 판이 섞이지 않음.
   - 잠긴 문제 그림 전체: 사용자가 버튼을 눌렀을 때만 내려받음(용량이 커서). 한 번 켜 두면 문항이 바뀔 때 바뀐 파일만 저절로 받음.
     받은 내용의 지문(SHA-256)이 파일 목록과 같을 때만 사본으로 남김. 사본은 인터넷에 올라가 있는 것과 같은 '잠긴 파일'. */
const YOFF = window.YOFF || null;
const OFF_CORE = 'yuim-core-v1', OFF_DATA = 'yuim-data-v1';
const OFF_VER = ((document.querySelector('script[data-ver]') || {}).dataset || {}).ver || '';
const OFF_HASH = /^[0-9a-f]{16,64}$/;
const offGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const offSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
const off = { sup: !!(YOFF && OFF_VER && window.caches && navigator.serviceWorker && window.crypto && crypto.subtle) && !(SY && SY.memOnly), on: offGet('yuim.off') === '1', busy: false, n: 0, N: 0, err: '', ready: false, latest: false };
const offBase = new URL('./', document.baseURI).href;
const offSha = async buf => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map(b => b.toString(16).padStart(2, '0')).join('');
const offCoreUrls = () => ['boot.js', 'style.css', 'app.js', 'offline.json'].map(f => offBase + f + '?v=' + OFF_VER).concat(offBase + 'icon-180.png');
function offWant() {                              // 이 기기에 있어야 할 잠긴 파일(그림 전부 + 문제 데이터): [주소, 지문]
  const f = YOFF.files, L = Object.keys(f).filter(p => p.startsWith('img/'));
  L.push(typeof DecompressionStream === 'function' ? 'data/questions.gz.bin' : 'data/questions.bin');
  return L.filter(p => OFF_HASH.test(f[p])).map(p => [offBase + p + '?h=' + f[p], f[p]]);
}
const offMB = () => YOFF && YOFF.total ? Math.max(1, Math.round(YOFF.total / 1048576)) : 26;
const offVerOf = html => (String(html).match(/data-ver="(\d+)"/) || [])[1] || '';
function offPaint() { const el = $('#offBox'); if (el) el.innerHTML = offBoxHTML(); }
const offLock = fn => (navigator.locks && navigator.locks.request ? navigator.locks.request('yuim-off', fn) : fn());   // 여러 화면이 동시에 사본을 바꾸지 않게 줄 세움
const OFF_TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', json: 'application/json; charset=utf-8' };
const OFF_DATA_FILES = ['data/questions.gz.bin', 'data/questions.bin'];
// 기기에 둔 화면 파일이 '지금 판'의 것인지 내용 지문으로 확인. fill=true면 빠지거나 다른 것은 새로 받아 채움
async function offCoreVerify(core, fill) {
  const mu = offBase + 'offline.json?v=' + OFF_VER;
  let mr = await core.match(mu), mtxt = mr ? await mr.text() : null;
  if (mtxt == null) { if (!fill) return false; const f = await fetch(mu, { cache: 'no-cache' }); if (!f.ok) return false; mtxt = await f.text(); }
  let m = null; try { m = JSON.parse(mtxt); } catch (e) { m = null; }
  if (!m || m.ver !== OFF_VER || !isObj(m.files)) { if (mr) await core.delete(mu); return false; }       // 다른 판의 목록이 이 주소에 들어가 있음 → 버림
  if (OFF_DATA_FILES.some(p => m.files[p] !== YOFF.files[p])) return false;                               // 지금 화면이 쓰는 목록과 다른 판
  if (!mr) await core.put(mu, new Response(mtxt, { headers: { 'Content-Type': OFF_TYPES.json } }));
  for (const f of ['boot.js', 'style.css', 'app.js', 'icon-180.png']) {
    const u = offBase + f + (f === 'icon-180.png' ? '' : '?v=' + OFF_VER), h = m.files[f];
    if (!OFF_HASH.test(h || '')) return false;
    const hit = await core.match(u);
    if (hit && (await offSha(await hit.arrayBuffer())).slice(0, h.length) === h) continue;
    if (hit) await core.delete(u);                                                                       // 다른 판의 내용 → 버림
    if (!fill) return false;
    const x = await fetch(u + (u.includes('?') ? '&' : '?') + 'nosw=' + Date.now(), { cache: 'no-store' }); if (!x.ok) return false;
    const buf = await x.arrayBuffer();
    if ((await offSha(buf)).slice(0, h.length) !== h) return false;                                      // 서버에 이미 더 새 판이 올라옴
    await core.put(u, new Response(buf, { headers: { 'Content-Type': OFF_TYPES[f.split('.').pop()] } }));
  }
  return true;
}
async function offCoreOK() {                      // 기기에 둔 첫 화면 사본이 지금 판이고, 그 판의 화면 파일이 모두(내용까지) 맞는지
  const core = await caches.open(OFF_CORE), idx = await core.match(offBase);
  if (!idx || offVerOf(await idx.text()) !== OFF_VER) return false;
  return offCoreVerify(core, false);
}
async function offCommit() {                      // 지금 판의 화면 파일을 모두 기기에 둔 뒤에, 첫 화면 사본을 이 판으로 바꿈(+ 지난 판 정리)
  if (!off.sup || navigator.onLine === false) return;
  try {
    await offLock(async () => {
      const r = await fetch(offBase + '?nosw=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const html = await r.text();
      off.latest = offVerOf(html) === OFF_VER && YOFF.ver === OFF_VER;
      if (!off.latest) return;                    // 더 새 판이 올라와 있음(이 화면은 옛 판) → 사본을 건드리지 않음. 새로 고치면 새 판이 정리함
      const core = await caches.open(OFF_CORE);
      if (!(await offCoreVerify(core, true))) return;
      await core.put(offBase, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      const keep = new Set(offCoreUrls().concat(offBase));
      for (const k of await core.keys()) if (!keep.has(k.url)) await core.delete(k);                     // 지난 판의 화면 파일 정리
      if (off.on) {                               // 그림을 다 받아 둔 상태면 지난 판의 낡은 그림도 정리
        const data = await caches.open(OFF_DATA), want = new Set(offWant().map(w => w[0])), keys = await data.keys(), have = new Set(keys.map(k => k.url));
        if ([...want].every(u => have.has(u))) for (const k of keys) if (!want.has(k.url)) await data.delete(k);
      }
    });
  } catch (e) { /* 다음에 다시 */ }
}
async function offCheck() {                       // 지금 이 기기에 얼마나 받아져 있는지(내려받지는 않음)
  if (!off.sup) return;
  try {
    const cache = await caches.open(OFF_DATA), want = offWant().map(w => w[0]), have = new Set((await cache.keys()).map(r => r.url));
    off.N = want.length; off.n = want.filter(u => have.has(u)).length;
    off.ready = off.n === off.N && off.N > 0 && await offCoreOK();
  } catch (e) { off.ready = false; off.err = '이 브라우저에서는 저장 공간을 쓸 수 없어요.'; }
  offPaint();
}
async function offSync() {                        // 빠진 파일 내려받기
  if (!off.sup || off.busy) return;
  off.busy = true; off.err = ''; offPaint();
  try {
    const ready = await Promise.race([navigator.serviceWorker.ready, new Promise(res => setTimeout(() => res(null), 15000))]);
    if (!ready) throw new Error('오프라인 도우미를 켜지 못했어요. 화면을 새로 고친 뒤 다시 눌러 주세요.');
    await offCommit();
    const cache = await caches.open(OFF_DATA), want = offWant(), have = new Set((await cache.keys()).map(r => r.url));
    const miss = want.filter(w => !have.has(w[0]));
    off.N = want.length; off.n = want.length - miss.length; offPaint();
    let i = 0, fail = 0, stale = 0, full = false;
    const worker = async () => {
      while (i < miss.length && !full && off.on) {
        const [u, h] = miss[i++];
        try {
          const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status);
          const buf = await r.arrayBuffer();
          if ((await offSha(buf)).slice(0, h.length) !== h) { stale++; continue; }      // 목록과 다른 내용(그사이 새 판이 올라옴) → 사본으로 두지 않음
          await cache.put(u, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } })); off.n++;
        } catch (e) { fail++; if (e && e.name === 'QuotaExceededError') full = true; }
        if (off.n % 8 === 0) offPaint();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (full) off.err = '이 기기의 저장 공간이 부족해서 다 받지 못했어요.';
    else if (stale) off.err = '새 버전이 올라와 있어요. 화면을 새로 고치면 이어서 받습니다.';
    else if (fail) off.err = `${fail}개 파일을 받지 못했어요. 인터넷 연결을 확인한 뒤 '이어서 받기'를 눌러 주세요.`;
    if (!off.err) await offCommit();              // 다 받았으면 화면 파일 사본을 확정하고 지난 판을 정리
    if (!off.err && !(await offCoreOK())) off.err = off.latest ? '화면 파일을 기기에 저장하지 못했어요. 인터넷 연결을 확인한 뒤 \'이어서 받기\'를 눌러 주세요.' : '새 버전이 올라와 있어요. 화면을 새로 고치면 마무리됩니다.';
  } catch (e) { off.err = (e && e.message) || '내려받는 중 문제가 생겼어요.'; }
  off.busy = false;
  await offCheck();
  if (off.ready && !off.err) toast('준비됐어요. 이제 인터넷이 없어도 열려요.');
}
function offBoxHTML() {
  if (!off.sup) return `<p class="muted small" style="margin-top:6px">${window.YENC ? (SY && SY.memOnly ? '이 브라우저가 저장을 막고 있어서(사생활 보호 모드 등) 인터넷 없이 쓰기를 준비할 수 없어요. 열쇠를 기억하지 못하기 때문이에요.' : '지금은 이 기기에 저장해 두고 쓰는 기능을 쓸 수 없어요. (브라우저가 지원하지 않거나 기능이 꺼져 있어요)') : '이 컴퓨터 전용판은 원래 인터넷 없이 동작합니다.'}</p>`;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || IS_IPAD, standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const tip = ios && !standalone ? '<p class="tiny" style="margin-top:8px">사파리는 일주일쯤 열지 않은 사이트의 저장분을 지울 수 있어요. <b>홈 화면에 추가한 아이콘</b>으로 쓰면 지워지지 않습니다.</p>' : '';
  const bar = off.N ? `<div class="bar ${off.ready ? 'ok' : ''}" style="margin:8px 0"><i style="width:${pct(off.n, off.N)}%"></i></div>` : '';
  const err = off.err ? `<div class="notice bad" style="margin-top:8px">${esc(off.err)}</div>` : '';
  if (off.busy) return `<p class="small" style="margin-top:6px"><span class="chip acc">내려받는 중</span> <span class="num">${off.n} / ${off.N}</span> — 이 화면을 벗어나도 계속 받아요. 앱을 닫으면 멈추고, 다음에 이어서 받습니다.</p>${bar}`;
  if (off.on && off.ready) return `<p class="small" style="margin-top:6px"><span class="chip ok">준비됨</span> 인터넷이 없어도 이 기기에서 열립니다. <span class="tiny num">(파일 ${off.N}개)</span></p><p class="muted small" style="margin-top:4px">인터넷 없이 푼 기록과 손글씨는 이 기기에 먼저 저장되고, 다시 연결되면 자동으로 합쳐집니다. 문항이 바뀌면 바뀐 파일만 저절로 받아요.</p>${err}${tip}<div class="row" style="margin-top:10px"><button class="btn sm sec" data-act="offClear">저장분 지우기</button></div>`;
  if (off.on) return `<p class="small" style="margin-top:6px"><span class="chip warn">아직 다 받지 못함</span> <span class="num">${off.n} / ${off.N}</span></p>${bar}${err}${tip}<div class="row" style="margin-top:10px"><button class="btn sm" data-act="offStart">이어서 받기</button><button class="btn sm sec" data-act="offClear">저장분 지우기</button></div>`;
  return `<p class="muted small" style="margin-top:6px">문제 그림을 이 기기에 내려받아 두면 인터넷이 없는 곳에서도 열립니다. <b>약 ${offMB()}MB</b>라서 와이파이에서 받는 것을 권해요. 기기마다(아이패드는 사파리와 홈 화면 아이콘도 각각) 한 번씩 받아야 합니다.</p>${err}${tip}<div class="row" style="margin-top:10px"><button class="btn sm" data-act="offStart">내려받기 (약 ${offMB()}MB)</button></div>`;
}
function offCardHTML() { return `<div class="card"><div class="eyebrow">인터넷 없이 쓰기</div><div id="offBox">${offBoxHTML()}</div></div>`; }
function offHintHTML() {                          // 처음 화면의 안내(한 번 닫으면 다시 안 나옴)
  if (!off.sup || off.on || offGet('yuim.offhint') === '0') return '';
  return `<div class="card"><div class="row"><div><div class="eyebrow">인터넷 없이 쓰기</div><p class="muted small">문제 그림을 이 기기에 내려받아 두면 인터넷이 없는 곳에서도 열려요. (약 ${offMB()}MB · 와이파이 권장)</p></div><span class="sp"></span><button class="btn sm sec" data-act="offLater">나중에</button><button class="btn sm" data-act="offStart">내려받기</button></div></div>`;
}

/* ───────── 이벤트 ───────── */
const ACT = {
  offStart() { off.on = true; offSet('yuim.off', '1'); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); if (V.name !== 'set') go('set'); else render(); offSync(); },
  offLater() { offSet('yuim.offhint', '0'); render(); toast('설정 → 인터넷 없이 쓰기에서 언제든 받을 수 있어요.'); },
  offClear() { modal('<h3>내려받은 문제 그림을 지울까요?</h3><p class="muted">이 기기의 저장 공간이 비워지고, 인터넷이 있을 때만 그림이 보입니다. 학습 기록은 그대로예요.</p>', () => { off.on = false; off.ready = false; off.n = 0; offSet('yuim.off', null); caches.delete(OFF_DATA).catch(() => {}).then(() => { render(); offCheck(); toast('저장분을 지웠어요.'); }); }, '지우기'); },
  daily() {
    if (S.cur && S.cur.mode === 'daily' && S.cur.day === dstr()) { ss = upgradeSS(S.cur); go('solve'); return; }
    const t = ensureToday(); let ids = t.ids.filter(id => !t.done.includes(id)); if (!ids.length) { const more = pickDaily(S.goal, t.ids); t.ids = t.ids.concat(more); save(); ids = more; } startSession('daily', ids, '오늘의 문제'); },
  resume() { ss = upgradeSS(S.cur); if (ss) go('solve'); },
  dropCur() { modal('<h3>진행 중인 학습을 버릴까요?</h3><p class="muted">적어 둔 답안은 사라집니다. 이미 저장한 점수는 남습니다.</p>', () => { S.cur = null; ss = null; save(); render(); }, '버리기'); },
  open(el) { startSession('practice', [el.dataset.id], BY[el.dataset.id].label); },
  startList(el) { startSession(el.dataset.mode || 'practice', el.dataset.ids.split(',').filter(Boolean), el.dataset.title || '연습'); },
  examPaper(el) { const k = el.dataset.paper, L = ITEMS.filter(i => i.src === '기출' && (i.year + (i.x ? 'x' : '') + i.paper) === k && usable(i)); if (!L.length) return toast('아직 준비되지 않은 시험지예요.'); startExam(L[0].label.replace(/ \d+번$/, ''), L.map(i => i.id), L[0].paper === 'E' ? 60 : 70); },
  examYear(el) { ACT.examPaper({ dataset: { paper: $('#exYear').value + el.dataset.p } }); },
  examRandom(el) {
    const n = +el.dataset.n, now = Date.now(), cnt = {}, out = [];
    const pool = shuffle(ITEMS.filter(i => usable(i) && i.paper !== 'E' && fresh(i))).sort((a, b) => (((last(a.id) || {}).t || 0) > now - 7 * 864e5) - (((last(b.id) || {}).t || 0) > now - 7 * 864e5));
    for (const it of pool) { if (out.length >= n) break; if ((cnt[it.area] || 0) >= (n >= 8 ? 2 : 1)) continue; if (it.origin && out.includes(it.origin)) continue; if (out.some(id => BY[id].origin === it.id)) continue; cnt[it.area] = (cnt[it.area] || 0) + 1; out.push(it.id); }
    for (const it of pool) { if (out.length >= n) break; if (!out.includes(it.id)) out.push(it.id); }
    startExam(`무작위 조합 ${n}문항`, out, n >= 8 ? 70 : 35);
  },
  examEssay(el) { const it = BY[el.dataset.id]; if (it) startExam(it.label, [it.id], 60); },
  examMock(el) { const m = (DB.mocks || []).find(x => x.id === el.dataset.id); if (!m) return; startExam(`${m.name} · 교육과정 ${el.dataset.p}`, m[el.dataset.p] || [], 70); },
  zoom(el) { const L = $('#layer'); L.innerHTML = `<div class="zoom"><img src="${el.getAttribute('src')}" alt="${esc(el.alt)}"></div>`; L.onclick = () => { L.innerHTML = ''; L.onclick = null; }; },
  mark(el) { const id = el.dataset.id; if (S.marks[id]) delete S.marks[id]; else S.marks[id] = 1; S.marksT[id] = tnow(S.marksT[id]); save(); el.classList.toggle('on', !!S.marks[id]); el.textContent = S.marks[id] ? '★' : '☆'; },
  check() { collect(); ss.phase = 'check'; persist(); go('solve'); },
  skip() { collect(); finishItem(true); },
  saveNext() { collect(); save(); finishItem(false); },
  quick(el) {                                     // ○/△/✕ 한 번에 채점: 물음마다 만점·절반·0점
    const it = BY[ss.ids[ss.i]], v = +el.dataset.v; if (!it || !(v >= 0 && v <= 1)) return;
    const sc = ss.sc[it.id] = {}; subs(it).forEach(s => { sc[s.k] = v === 1 ? s.p : v === 0 ? 0 : s.p / 2; });
    collect(); save(); finishItem(false);
  },
  readNext() { collect(); save(); finishItem(false, true); },
  score(el) { const it = BY[ss.ids[ss.i]]; (ss.sc[it.id] = ss.sc[it.id] || {})[el.dataset.k] = +el.dataset.v; $$('button', el.parentNode).forEach(b => b.classList.toggle('on', b === el)); },
  saveEdit(el) { const ek = el.dataset.ek, t = $(`textarea[data-edit="${CSS.escape(ek)}"]`); if (!t) return; S.edits[ek] = t.value; S.editsT[ek] = tnow(S.editsT[ek]); save(); collect(); render(); toast('고친 답안을 저장했어요.'); },
  resetEdit(el) { delete S.edits[el.dataset.ek]; S.editsT[el.dataset.ek] = tnow(S.editsT[el.dataset.ek]); save(); collect(); render(); },
  prev() { collect(); if (ss.i > 0) ss.i--; persist(); go('solve'); },
  next() { collect(); if (ss.i < ss.ids.length - 1) ss.i++; persist(); go('solve'); },
  jump(el) { collect(); ss.i = +el.dataset.i; persist(); go('solve'); },
  submitExam() { collect(); const empty = ss.ids.filter(id => !Object.values(ss.ans[id] || {}).some(v => v && v.trim())).length; modal(`<h3>제출할까요?</h3><p class="muted">${empty ? `아직 답을 적지 않은 문항이 ${empty}개 있어요. ` : ''}제출하면 예시답안을 보며 한 문항씩 채점합니다.</p>`, submitExam, '제출'); },
  quit() {
    collect(); if (!ss) { go('home'); return; }
    persist();
    if (ss.exam) modal(ss.phase === 'solve' ? '<h3>시험을 멈출까요?</h3><p class="muted">지금까지 적은 답안은 보관되고, 처음 화면에서 이어서 할 수 있어요. (시간은 계속 흐릅니다)</p>'
      : '<h3>채점을 멈출까요?</h3><p class="muted">지금까지 매긴 점수와 답안은 보관되고, 처음 화면에서 이어서 채점할 수 있어요. 모든 문항을 채점해야 응시 기록에 남습니다.</p>', () => go('home'), '나가기');
    else if (ss.res.length) modal(`<h3>여기서 마칠까요?</h3><p class="muted">채점한 ${ss.res.length}문항의 결과를 보여 드려요. 남은 문항은 나중에 다시 풀 수 있어요.</p>`, finishSession, '마치기');
    else go('home');
  },
  goal(el) {
    S.goal = +el.dataset.n; S.setT.goal = tnow(S.setT.goal); const t = S.today;
    if (t && t.d === dstr()) { const done = t.ids.filter(id => t.done.includes(id)), rest = t.ids.filter(id => !t.done.includes(id)); t.ids = done.concat(rest).slice(0, Math.max(S.goal, done.length)); }
    save(); render();
  },
  old(el) { S.old = el.dataset.v === '1'; S.setT.old = tnow(S.setT.old); S.today = null; save(); render(); },
  hideT(el) { S.hideT = el.dataset.v === '1'; S.setT.hideT = tnow(S.setT.hideT); save(); render(); },
  theme(el) { S.theme = el.dataset.v; save(); applyTheme(); render(); },
  async export() {
    flushPadText();
    const padData = {}; let missing = 0;
    for (const pid of Object.keys(S.pads)) {
      const m = S.pads[pid]; if (m.del || !m.d) continue;
      let rec = padCache.get(pid) || await IDB.get(pid);
      if ((!rec || rec.u < (m.du || 0)) && SY) rec = (await fetchPad(pid).catch(() => null)) || rec;
      if (rec && rec.u >= (m.du || 0)) padData[pid] = { u: rec.u, data: rec.data }; else missing++;
    }
    const b = new Blob([JSON.stringify(Object.assign({}, S, { padData }))], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = `유아임용_학습기록_${dstr()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (missing) toast(`손글씨 ${missing}개는 받지 못해 백업에 빠졌어요. 인터넷에 연결한 뒤 다시 내보내 주세요.`);
  },
  reset() { modal(`<h3>학습 기록을 모두 지울까요?</h3><p class="muted">풀이 점수, 메모, 고친 답안, 모의고사 기록이 전부 사라지고 되돌릴 수 없습니다.${SY ? ' <b>연결된 다른 기기의 기록도 함께 지워집니다.</b>' : ''} 먼저 "파일로 내보내기"를 해 두길 권합니다.</p>`, () => { clearTimeout(deb); ss = null; cz = null; const th = S.theme, ep0 = S.ep; S = DEF(); S.theme = th; S.ep = tnow(ep0); clearLocalPads(); const ok = save(); applyTheme(); go('home'); toast(ok ? '기록을 초기화했어요.' : '초기화한 내용을 저장하지 못했어요.'); }, '모두 지우기'); },
  cloze() { startCloze(); },
  newPad() { const pid = 'pg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); S.pads[pid] = { it: '', t: '', x: '', c: Date.now(), u: tnow(0), du: 0, d: false, del: false }; save(); go('padEdit', { pid }); },
  padDelete(el) {
    const pid = el.dataset.pid, m = S.pads[pid]; if (!m) return;
    modal('<h3>이 연습장을 지울까요?</h3><p class="muted">글과 손글씨가 모두 지워지고 되돌릴 수 없어요.' + (SY ? ' 연결된 다른 기기에서도 지워집니다.' : '') + '</p>', () => {
      const prev = padCache.get(pid), tomb = { pid, u: prev ? prev.u : 0, b: prev ? prev.b || 0 : 0, data: packPad(emptyPad()) };
      S.pads[pid] = { it: '', t: '', x: '', c: m.c, u: tnow(Math.max(m.u, m.du || 0)), du: m.du, d: false, del: true }; padCache.set(pid, tomb); IDB.put(tomb);
      if (!padQ.includes(pid)) { padQ.push(pid); savePadQ(); } save(); schedulePadUpload(800); go('pads'); toast('연습장을 지웠어요.');
    }, '지우기');
  },
  syncNow() { if (!SY) return; toast('동기화하는 중…'); pull().then(() => push()).then(() => { render(); toast(syncState.err ? '동기화하지 못했어요: ' + syncState.err : '동기화했어요.'); }); },
  copyLink() {
    if (!SY) return;
    const show = () => modal(`<h3>연결 링크</h3><p class="muted small">아래 글자를 길게 눌러 복사하세요. 이 링크가 있으면 누구나 이 학습웹과 기록을 열 수 있으니 남에게 보내지 마세요.</p><textarea readonly rows="3" onclick="this.select()">${esc(SY.link)}</textarea>`, null, '닫기', '');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SY.link).then(() => toast('연결 링크를 복사했어요. 내 다른 기기에서 열어 주세요. (남에게 보내지 마세요)'), show); else show();
  },
  prepHome() {
    if (!SY) return;
    const strip = () => { if (/#k=/.test(location.hash)) history.replaceState(null, '', location.pathname); };
    history.replaceState(null, '', location.pathname + '#k=' + SY.key); setTimeout(strip, 3 * 60 * 1000);
    modal('<h3>홈 화면에 추가하기</h3><p class="muted">주소에 연결 정보를 잠깐 넣어 두었어요. 이제 사파리의 <b>공유 버튼(네모에 위쪽 화살표) → 홈 화면에 추가</b>를 누르세요. 홈 화면 아이콘으로 열면 자동으로 연결됩니다.</p><p class="tiny">다 했으면 확인을 누르세요. 주소에서 연결 정보를 다시 지웁니다(3분이 지나도 저절로 지워져요).</p>', strip, '확인', '', strip);
  },
  forget() { modal('<h3>이 기기에서 열쇠를 지울까요?</h3><p class="muted">온라인 기록은 그대로 남아요. 연결 링크를 다시 열면 이어서 쓸 수 있습니다.</p>', () => { try { localStorage.removeItem('yuim.k'); localStorage.removeItem('yuim.s'); } catch (e) { /* 무시 */ } location.reload(); }, '지우기'); },
  czCheck() { cz.vals = []; $$('input[data-cz]').forEach(i => { cz.vals[+i.dataset.cz] = i.value; }); cz.shown = true; const c = cz.L[cz.i], ok = cz.blanks.every((b, j) => norm(cz.vals[j]) === norm(b)); const mine = S.czd[DEV] = S.czd[DEV] || {}, r = mine[c.id] = mine[c.id] || [0, 0]; r[1]++; if (ok) { r[0]++; cz.ok++; } save(); render(); },
  czNext() { cz.i++; cz.blanks = null; render(); const f = $('input[data-cz]'); if (f) f.focus(); },
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { if (ss && V.name === 'solve') { collect(); persist(); } const p = Object.assign({}, g.dataset); delete p.go; go(g.dataset.go, p); return; }
  const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a, e); }
});
let deb = null, padTextT = null;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { V.p.q = t.value; clearTimeout(deb); deb = setTimeout(() => { const r = $('#qres'); if (r) r.innerHTML = searchHTML(V.p.q); }, 200); return; }
  if (t.id === 'padText' || t.id === 'padTitle') { queuePadText(t); return; }
  if (t.matches && t.matches('textarea[data-k]')) { const c = $('#cnt'); if (c) c.textContent = t.value.length + '자'; clearTimeout(deb); deb = setTimeout(() => { if (ss && V.name === 'solve') { collect(); persist(); } }, 900); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'exDate' && t.value && DAY.test(t.value)) { S.examDate = t.value; S.setT.examDate = tnow(S.setT.examDate); save(); toast('시험일을 저장했어요.'); }
  if (t.id === 'imp' && t.files[0]) {
    const f = new FileReader();
    f.onload = () => {
      let d = null; try { d = JSON.parse(f.result); } catch (x) { d = null; }
      if (!isObj(d) || d.v !== 1 || !isObj(d.log)) { toast('이 앱의 백업 파일이 아니에요.'); return; }
      const apply = () => {
        const next = sanitize(d); next.ep = tnow(S.ep);          // 가져온 기록이 모든 기기의 기준이 됨
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (x) { toast('저장 공간이 부족하거나 저장이 막혀 있어 가져오지 못했어요. 기존 기록은 그대로입니다.'); return; }
        clearTimeout(deb); ss = null; cz = null; S = next;
        clearLocalPads();
        if (isObj(d.padData)) { let t0 = S.ep; for (const pid of Object.keys(d.padData)) { const r = d.padData[pid], m = S.pads[pid]; if (!PID_RE.test(pid) || !isObj(r) || !isObj(r.data) || !m || m.del) continue; const u = t0 = tnow(t0), pd = unpackPad(r.data), rec = { pid, u, b: 0, rep: true, data: packPad(pd) }; padCache.set(pid, rec); IDB.put(rec); m.du = u; m.d = pd.s.length > 0; if (!padQ.includes(pid)) padQ.push(pid); } savePadQ(); save(true); }
        applyTheme(); go('home'); toast('기록을 가져왔어요.'); if (SY) { schedulePush(300); schedulePadUpload(1500); }
      };
      if (SY) modal('<h3>이 파일의 기록으로 바꿀까요?</h3><p class="muted">지금 기록 대신 파일의 기록을 쓰고, <b>연결된 다른 기기도 같은 기록으로 바뀝니다.</b></p>', apply, '바꾸기');
      else apply();
    };
    f.readAsText(t.files[0]); t.value = '';
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#layer').innerHTML) { const L = $('#layer'); if (L._close) L._close(); else { L.innerHTML = ''; L.onclick = null; } } if (e.key === 'Enter' && !e.isComposing && cz && e.target.matches && e.target.matches('input[data-cz]')) { e.preventDefault(); (cz.shown ? ACT.czNext : ACT.czCheck)(); } });
window.addEventListener('beforeunload', () => { flushPadText(); if (ss && V.name === 'solve') { collect(); persist(); } });
// 연습장 접기/펼치기 상태는 이 기기에만 기억, 펼칠 때 편집기를 붙임
document.addEventListener('toggle', e => { const d = e.target; if (!d || !d.classList || !d.classList.contains('padbox')) return; padOpen = d.open; try { localStorage.setItem('yuim.padopen', d.open ? '1' : '0'); } catch (x) { /* 무시 */ } if (d.open) mountPads(); }, true);
let rzT = null; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => padEditors.forEach(ed => { if (document.body.contains(ed.host)) ed.redraw(); }), 200); });

$$('.padbtn').forEach(b => { b.hidden = !PAD_ON; });
applyTheme(); render();
if (off.sup) {                                   // 오프라인 저장: 상태 확인, 켜 두었으면 빠진 파일(바뀐 문항)만 조용히 받기
  const top = () => offCommit().then(offCheck).then(() => { if (off.on && navigator.onLine !== false && !off.ready) offSync(); });
  setTimeout(top, 2500);
  window.addEventListener('online', top);
}
if (SY) {
  const syncView = () => pull().then(ch => { if (ch && !quietView()) render(); });
  if (SY.memOnly) setTimeout(() => toast('이 브라우저가 저장을 막고 있어요. 사생활 보호 모드를 끄지 않으면 열쇠와 기록을 기억하지 못합니다.'), 400);
  else if (SY.just) setTimeout(() => toast('이 기기가 연결됐어요. 기록이 자동으로 합쳐집니다.'), 400);
  syncView();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncView(); else { flushPadText(); uploadPads(); padUp.ok = false; if (syncState.timer) push(true); } });
  window.addEventListener('pagehide', () => { flushPadText(); uploadPads(); padUp.ok = false; if (syncState.timer) push(true); });
  setInterval(() => { if (document.visibilityState === 'visible' && !syncState.busy) syncView(); }, 5 * 60 * 1000);
  window.addEventListener('online', () => { if (!syncState.busy) syncView(); });      // 인터넷이 다시 연결되면 바로 기록을 합침
}
window.__yuim = { merge: mergeState, shared, sanitize, stable, fnv, state: () => S, dev: DEV, sim: { today: ensureToday, record, due: dueIds, rate: rateOf }, pad: { cache: pid => padCache.get(pid), q: () => padQ.slice() } };   // 점검용(동작에는 영향 없음)
})();
