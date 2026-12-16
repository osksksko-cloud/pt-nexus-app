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
     적용은 시작 화면·부모님 화면을 열 때만 하고, 적용했으면 화면을 한 번 다시 불러온다(다른 화면 안에서는 올리기만).
   - 🎙️ 음성 설명(2026-12-09): 미션 돌아보기에서 오늘 틀린 문제 하나를 말로 설명한 녹음을 비공개 보관함(hajun-voice)의
     <기기코드>/<파일명> 자리에 올린다(SYNC.voiceUpload). 기기코드를 아는 쪽만 올리고 들을 수 있다. 부모님 화면은 SYNC.voiceFetch 로 내려받아 듣는다.
     아빠 컴퓨터에서 받아쓴 결과(remote.voice: {파일경로: {text, note}})는 S.voiceNotes 에 합쳐 부모님 화면에 보인다.
   - 2026-12-15 고침: 브라우저는 keepalive 요청 본문이 64KiB를 넘으면 보내지 않고 바로 실패시킨다(Fetch 규칙). 기록이 64KB를 넘은 12/11부터
     올리기가 조용히 실패했다. 큰 본문은 keepalive 없이 보내고, 저장했는데 아직 못 올린 표시(hajun_sync_dirty)를 남겨 다음 화면을 열 때 바로 올린다. */
(function () {
  const STORE = 'hajun_math_mission_v1', DKEY = 'hajun_sync_device', LKEY = 'hajun_sync_last', SEENKEY = 'hajun_sync_seen', DIRTY = 'hajun_sync_dirty';
  const API = 'https://mkhmpqubpityqflzlarf.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_kGIX88F_ZVymVjc0d18yHw_oIeJF1pe';
  const VOICE = 'https://mkhmpqubpityqflzlarf.supabase.co/storage/v1/object/hajun-voice/';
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
    const s = JSON.stringify(body), small = new Blob([s]).size < 60000;   // keepalive 는 64KiB 넘는 본문을 거부한다 → 큰 기록은 보통 방식으로
    return fetch(API + name, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: s, keepalive: small })
      .then(r => r.ok ? r.json() : null).catch(() => null);
  }
  const status = { pending: false, lastErr: null, last: () => get(LKEY), dirty: () => !!get(DIRTY) };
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
    const R = r.remote;
    // 🧳 기기 옮기기(2026-12-16): remote.restore 에 전체 기록이 있고 이 기기에 아직 푼 문제가 없으면 통째로 들여온다 (기록이 있는 기기는 무시)
    if (R.restore && typeof R.restore === 'object' && !(S && Array.isArray(S.attempts) && S.attempts.length)) { S = Object.assign({}, R.restore); delete S.remoteNote; }
    if (!S) return false;
    const done = (S.sync && S.sync.v) || 0, needMerge = !!(R.merge && ((S.sync && S.sync.mergedV) || 0) < r.v);   // 합치기는 예전 sync.js 가 버전만 올렸어도 따로 챙긴다
    if (r.v <= done && !needMerge) return false;
    S.settings = S.settings || {};
    if (needMerge) { mergeRecords(S, R.merge); S.sync = Object.assign(S.sync || {}, { mergedV: r.v }); }   // 다른 저장소(사파리↔홈 화면)에 남아 있던 기록 합치기 (2026-11-30)
    if (r.v <= done) { put(STORE, JSON.stringify(S)); return true; }
    if (R.settings) merge(S.settings, R.settings);
    if (R.unitId && !S.active) S.unitId = R.unitId;
    if (R.grade) S.grade = R.grade;
    const d = r.at ? new Date(r.at) : new Date(), local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;   // 이 기기 시간으로
    if (R.note) S.remoteNote = { text: String(R.note), from: R.from || '아빠', v: r.v, date: local };
    if (R.voice && typeof R.voice === 'object') S.voiceNotes = Object.assign(S.voiceNotes || {}, R.voice);   // 🎙️ 받아쓴 글·메모 (파일경로별)
    if (R.explain && typeof R.explain === 'object') { S.explain = S.explain || {}; Object.keys(R.explain).forEach(f => { S.explain[f] = Object.assign({}, S.explain[f] || {}, R.explain[f]); }); }   // 🗣️ 설명 확인 필요 유형 (유형id별 {gate, done})
    S.sync = Object.assign(S.sync || {}, { v: r.v, at: r.at, appliedAt: new Date().toISOString() });
    put(STORE, JSON.stringify(S));
    return true;
  }
  let timer = null;
  function push(now) {
    const d = device(); if (!d) return Promise.resolve(false);
    clearTimeout(timer);
    const run = () => { status.pending = false; let S; try { S = JSON.parse(get(STORE) || 'null'); } catch (e) { S = null; } if (!S) return Promise.resolve(false);
      const d0 = get(DIRTY);   // 보내는 동안 또 저장되면(표시가 바뀌면) 표시를 지우지 않는다
      return rpc('hajun_push', { p_device: d, p_data: S }).then(r => { if (!r) { status.lastErr = new Date().toISOString(); return false; } put(LKEY, new Date().toISOString()); status.lastErr = null;
        if (get(DIRTY) === d0) { try { ls.removeItem(DIRTY); } catch (e) {} }
        if (applyPage && applyRemote(r)) location.reload(); return true; }); };
    if (now) return run();
    status.pending = true; timer = setTimeout(run, 4000); return Promise.resolve(true);
  }
  // 저장될 때마다 올리기 (notify.js 와 같은 방식으로 setItem 을 감싼다)
  Storage.prototype.setItem = function (k, v) { rawSet.apply(this, arguments); if (this === ls && k === STORE) { put(DIRTY, String(Date.now())); push(false); } };
  window.addEventListener('pagehide', () => { if (status.pending) push(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && status.pending) push(true); });
  // 지난번에 저장만 되고 못 올라간 기록이 있으면(화면을 닫아서 끊김·실패), 또는 하루 넘게 못 올렸으면 화면을 열자마자 올린다
  if (device() && (get(DIRTY) || Date.now() - new Date(get(LKEY) || 0).getTime() > 20 * 3600e3)) push(true);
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
    connect: code => { code = String(code || '').trim(); if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return Promise.resolve(false); put(DKEY, code);
      let S; try { S = JSON.parse(get(STORE) || 'null'); } catch (e) { S = null; }
      if (!(S && Array.isArray(S.attempts) && S.attempts.length))   // 새 기기(푼 문제 없음): 올리지 말고 먼저 내려받는다 (restore 가 있으면 기록이 들어옴)
        return rpc('hajun_pull', { p_device: code }).then(r => { if (!r) { try { ls.removeItem(DKEY); } catch (e) {} return false; } if (applyRemote(r)) location.reload(); return true; });
      return push(true).then(ok => { if (!ok) { try { ls.removeItem(DKEY); } catch (e) {} } return ok; }); },
    disconnect: () => { try { ls.removeItem(DKEY); } catch (e) {} },
    push: () => push(true), status,
    note: () => { try { return (JSON.parse(get(STORE) || 'null') || {}).remoteNote || null; } catch (e) { return null; } },
    seenNote: () => { const n = window.SYNC.note(); if (n) put(SEENKEY, String(n.v)); const el = document.getElementById('syncNote'); if (el) el.remove(); },
    version: () => { try { return ((JSON.parse(get(STORE) || 'null') || {}).sync || {}).v || 0; } catch (e) { return 0; } },
    // 🎙️ 녹음 올리기: 성공하면 보관함 안 경로("<기기코드>/<파일명>")를, 실패하면 null
    voiceUpload: (blob, name) => { const d = device(); if (!d || !blob || !/^[A-Za-z0-9_.-]{1,120}$/.test(name)) return Promise.resolve(null); const path = d + '/' + name;
      return fetch(VOICE + path, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': blob.type || 'audio/mp4', 'x-upsert': 'false' }, body: blob })
        .then(r => r.ok ? path : null).catch(() => null); },
    // 🎙️ 녹음 내려받기(부모님 화면에서 듣기): 재생용 임시 주소, 실패하면 null
    voiceFetch: path => { if (!/^[A-Za-z0-9_-]{16,64}\/[A-Za-z0-9_.-]{1,120}$/.test(String(path))) return Promise.resolve(null);
      return fetch(VOICE + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } }).then(r => r.ok ? r.blob() : null).then(b => b ? URL.createObjectURL(b) : null).catch(() => null); },
  };
})();
