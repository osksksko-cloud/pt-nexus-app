/* ☁️ 기록 동기화 (2026-11-29)
   - 이 기기의 기록(localStorage 'hajun_math_mission_v1')이 저장될 때마다 4초 뒤에 온라인 저장소(Supabase)로 올린다.
     아빠 컴퓨터에서 Claude가 그 기록을 읽어 주간 분석을 하고, 정한 방향(설정·단원·메시지)을 같은 곳에 적어 두면
     시작 화면·부모님 화면을 열 때 내려받아 이 기기에 적용한다.
   - 기기 코드(비밀, 16자 이상)는 이 기기에만 저장한다(코드에 넣지 않는다). 처음 한 번 주소에 ?sync=코드 를 붙여 열거나
     부모님 화면에서 입력한다. ?sync=off 는 끊기.
   - 아래 URL·KEY 는 Supabase의 "공개용(publishable)" 키라 코드에 넣어도 된다. 기록은 기기 코드를 아는 쪽만 읽고 쓸 수 있다
     (표에는 직접 접근 불가, 함수 hajun_push/hajun_pull/hajun_fetch 만 열려 있음).
   - 내려받은 방향(remote)은 S.sync.v 보다 새 버전일 때 한 번만 적용한다:
       settings(깊게 합침: rounds·dose·drillFocus·daily.perRound 등) · unitId(진행 중인 미션이 없을 때만) · grade · note(아빠 메시지, 시작 화면 배너)
     적용은 시작 화면·부모님 화면을 열 때만 하고, 적용했으면 화면을 한 번 다시 불러온다(다른 화면 안에서는 올리기만). */
(function () {
  const STORE = 'hajun_math_mission_v1', DKEY = 'hajun_sync_device', LKEY = 'hajun_sync_last', SEENKEY = 'hajun_sync_seen';
  const API = 'https://mkhmpqubpityqflzlarf.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_kGIX88F_ZVymVjc0d18yHw_oIeJF1pe';
  const ls = window.localStorage, rawSet = Storage.prototype.setItem;
  const get = k => { try { return ls.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { rawSet.call(ls, k, v); } catch (e) {} };
  const device = () => get(DKEY);
  const applyPage = /(^|\/)(start\.html|parent\.html)?$/.test(location.pathname);

  // 처음 설정: ?sync=코드
  const q = new URLSearchParams(location.search), qs = q.get('sync');
  if (qs != null) {
    if (qs === 'off') { try { ls.removeItem(DKEY); } catch (e) {} }
    else if (/^[A-Za-z0-9_-]{16,64}$/.test(qs)) put(DKEY, qs);
    q.delete('sync'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  function rpc(name, body) {
    return fetch(API + name, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: JSON.stringify(body), keepalive: true })
      .then(r => r.ok ? r.json() : null).catch(() => null);
  }
  const status = { pending: false, lastErr: null, last: () => get(LKEY) };
  function merge(a, b) { Object.keys(b || {}).forEach(k => { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; merge(a[k], b[k]); } else a[k] = b[k]; }); return a; }
  // 기록 합치기: 같은 것은 건너뛰고(시도는 시각+문제, 판 기록은 시각, 날짜 기록은 날짜) 없는 것만 더한다
  function mergeRecords(S, M) {
    const addList = (key, list, idOf) => { if (!Array.isArray(list)) return; const cur = S[key] = Array.isArray(S[key]) ? S[key] : []; const seen = new Set(cur.map(idOf)); list.forEach(x => { const id = idOf(x); if (!seen.has(id)) { seen.add(id); cur.push(x); } }); };
    addList('attempts', M.attempts, a => (a.at || a.date) + '|' + a.qid + '|' + a.mode);
    addList('wrong', M.wrong, w => w.qid);
    addList('sheetLog', M.sheetLog, x => x.date + '|' + x.kind + '|' + x.sec);
    S.drill = S.drill || { log: [] }; S.drill.log = S.drill.log || []; const dl = S.drill.log, ds = new Set(dl.map(x => x.at || x.date + x.skill + x.sec)); (M.drillLog || []).forEach(x => { const id = x.at || x.date + x.skill + x.sec; if (!ds.has(id)) { ds.add(id); dl.push(x); } });
    S.daily = S.daily || { log: [] }; S.daily.log = S.daily.log || []; const yl = S.daily.log, ys = new Set(yl.map(x => x.at || x.date + x.round)); (M.dailyLog || []).forEach(x => { const id = x.at || x.date + x.round; if (!ys.has(id)) { ys.add(id); yl.push(x); } });
    S.days = S.days || {}; Object.entries(M.days || {}).forEach(([d, v]) => { if (!S.days[d]) S.days[d] = v; });
    S.xpAwards = S.xpAwards || {}; Object.entries(M.xpAwards || {}).forEach(([k, v]) => { if (!S.xpAwards[k]) S.xpAwards[k] = v; });
    S.seen = S.seen || {}; Object.keys(M.seen || {}).forEach(k => { S.seen[k] = true; });
    S.tests = S.tests || {}; Object.entries(M.tests || {}).forEach(([u, list]) => { const cur = S.tests[u] = S.tests[u] || []; const ts = new Set(cur.map(x => x.at || x.date)); (list || []).forEach(x => { if (!ts.has(x.at || x.date)) cur.push(x); }); });
    if (M.attempts) S.attempts.sort((a, b) => String(a.at || a.date).localeCompare(String(b.at || b.date)));
    dl.sort((a, b) => String(a.at || a.date).localeCompare(String(b.at || b.date))); yl.sort((a, b) => String(a.at || a.date).localeCompare(String(b.at || b.date)));
  }
  // 내려받은 방향 적용 → 적용했으면 true
  function applyRemote(r) {
    if (!r || !r.remote || !r.v) return false;
    let S; try { S = JSON.parse(get(STORE) || 'null'); } catch (e) { S = null; }
    if (!S) return false;
    const R = r.remote, done = (S.sync && S.sync.v) || 0, needMerge = !!(R.merge && ((S.sync && S.sync.mergedV) || 0) < r.v);   // 합치기는 예전 sync.js 가 버전만 올렸어도 따로 챙긴다
    if (r.v <= done && !needMerge) return false;
    S.settings = S.settings || {};
    if (needMerge) { mergeRecords(S, R.merge); S.sync = Object.assign(S.sync || {}, { mergedV: r.v }); }   // 다른 저장소(사파리↔홈 화면)에 남아 있던 기록 합치기 (2026-11-30)
    if (r.v <= done) { put(STORE, JSON.stringify(S)); return true; }
    if (R.settings) merge(S.settings, R.settings);
    if (R.unitId && !S.active) S.unitId = R.unitId;
    if (R.grade) S.grade = R.grade;
    const d = r.at ? new Date(r.at) : new Date(), local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;   // 이 기기 시간으로
    if (R.note) S.remoteNote = { text: String(R.note), from: R.from || '아빠', v: r.v, date: local };
    S.sync = Object.assign(S.sync || {}, { v: r.v, at: r.at, appliedAt: new Date().toISOString() });
    put(STORE, JSON.stringify(S));
    return true;
  }
  let timer = null;
  function push(now) {
    const d = device(); if (!d) return Promise.resolve(false);
    clearTimeout(timer);
    const run = () => { status.pending = false; let S; try { S = JSON.parse(get(STORE) || 'null'); } catch (e) { S = null; } if (!S) return Promise.resolve(false);
      return rpc('hajun_push', { p_device: d, p_data: S }).then(r => { if (!r) { status.lastErr = new Date().toISOString(); return false; } put(LKEY, new Date().toISOString()); status.lastErr = null;
        if (applyPage && applyRemote(r)) location.reload(); return true; }); };
    if (now) return run();
    status.pending = true; timer = setTimeout(run, 4000); return Promise.resolve(true);
  }
  // 저장될 때마다 올리기 (notify.js 와 같은 방식으로 setItem 을 감싼다)
  Storage.prototype.setItem = function (k, v) { rawSet.apply(this, arguments); if (this === ls && k === STORE) push(false); };
  window.addEventListener('pagehide', () => { if (status.pending) push(true); });
  // 시작·부모님 화면을 열면 방향 내려받기 (기록이 바뀐 게 없어도 새 방향은 받는다)
  if (device() && applyPage) rpc('hajun_pull', { p_device: device() }).then(r => { if (applyRemote(r)) location.reload(); });
  // 아빠 메시지 배너 (시작 화면): 아직 안 본 메시지가 있으면 맨 위에
  function noteBanner() {
    let S; try { S = JSON.parse(get(STORE) || 'null'); } catch (e) { S = null; }
    const n = S && S.remoteNote; if (!n || !n.text) return;
    if (Number(get(SEENKEY) || 0) >= n.v) return;
    const host = document.querySelector('main') || document.body, el = document.createElement('div');
    el.id = 'syncNote';
    el.style.cssText = 'margin:0 0 14px;padding:14px 16px;border-radius:16px;background:#fff8e6;border:2px solid #f4dfa4;font-size:17px;line-height:1.6';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    el.innerHTML = `<b>💌 ${esc(n.from)}의 메시지</b> <span style="font-size:13px;color:#6b7280">${esc(n.date)}</span><div style="margin-top:6px;white-space:pre-line">${esc(n.text)}</div>
      <button style="margin-top:10px;border:0;border-radius:12px;padding:9px 14px;font-size:15px;font-weight:700;background:#3b5bdb;color:#fff;font-family:inherit" onclick="SYNC.seenNote()">확인했어요 👍</button>`;
    host.insertBefore(el, host.firstChild);
  }
  if (/(^|\/)(start\.html)?$/.test(location.pathname)) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', noteBanner); else noteBanner(); }
  window.SYNC = {
    on: () => !!device(),
    device: () => { const d = device(); return d ? d.slice(0, 6) + '…' + d.slice(-3) : ''; },
    connect: code => { code = String(code || '').trim(); if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return Promise.resolve(false); put(DKEY, code); return push(true).then(ok => { if (!ok) { try { ls.removeItem(DKEY); } catch (e) {} } return ok; }); },
    disconnect: () => { try { ls.removeItem(DKEY); } catch (e) {} },
    push: () => push(true), status,
    note: () => { try { return (JSON.parse(get(STORE) || 'null') || {}).remoteNote || null; } catch (e) { return null; } },
    seenNote: () => { const n = window.SYNC.note(); if (n) put(SEENKEY, String(n.v)); const el = document.getElementById('syncNote'); if (el) el.remove(); },
    version: () => { try { return ((JSON.parse(get(STORE) || 'null') || {}).sync || {}).v || 0; } catch (e) { return 0; } },
  };
})();
