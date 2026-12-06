/* 유아임용 만점 합격LAB — 시작 도우미 (app.js보다 먼저 실행됩니다)
   1) 연결 링크(…/#k=열쇠)로 열면 이 기기에 열쇠를 보관하고, 주소창에서는 열쇠를 지웁니다.
   2) 인터넷 배포판은 문제 데이터·기출 그림이 잠겨 있습니다(저작권 보호). 열쇠로 풀어서 window.YDB 를 만듭니다.
      열쇠가 없거나 틀리면 잠금 화면을 보여 줍니다.
   3) 열쇠가 있으면 기록 동기화 코드(window.YSYNC)를 계산합니다.
      코드는 열쇠에서 한 방향(SHA-256)으로만 계산되므로, 코드를 알아도 열쇠는 알 수 없습니다.
   4) 마지막으로 app.js 를 불러옵니다.
   - 이 컴퓨터 전용판(data/questions.js 가 먼저 실린 경우)은 잠금 없이 열리고, 열쇠가 있을 때만 동기화합니다. */
(function () {
  'use strict';
  const me = document.currentScript, VER = (me && me.dataset.ver) || '';
  const HOME = 'https://osksksko-cloud.github.io/pt-nexus-app/yuim/';       // 인터넷 배포 주소
  const SUPA = { url: 'https://mkhmpqubpityqflzlarf.supabase.co/rest/v1/rpc/', apikey: 'sb_publishable_kGIX88F_ZVymVjc0d18yHw_oIeJF1pe' };  // 공개용 키(비밀 아님)
  const KK = 'yuim.k', SK = 'yuim.s';
  const KEY_RE = /^[A-Za-z0-9_-]{43}$/, CODE_RE = /^yuim-[A-Za-z0-9_-]{20,40}$/;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const del = k => { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } };
  const b64u = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = () => document.getElementById('view');
  const keyFrom = t => { t = String(t || '').trim(); const m = t.match(/[#&]k=([A-Za-z0-9_-]{43})(?=&|$)/); return m ? m[1] : (KEY_RE.test(t) ? t : null); };

  // 1) 주소의 #k=열쇠 (시험용으로 &s=코드 도 받음)
  let just = false, memKey = null, memOnly = false;            // 저장이 막힌 브라우저에서는 이번 실행 동안만 메모리에 들고 감
  const hk = keyFrom(location.hash), hs = (location.hash.match(/[#&]s=(yuim-[A-Za-z0-9_-]{20,40})(?=&|$)/) || [])[1];
  if (hk) {
    just = true;
    if (!set(KK, hk)) { memKey = hk; memOnly = true; }
    if (hs) set(SK, hs); else del(SK);
    history.replaceState(null, '', location.pathname + location.search);
  }

  function lock(msg) {
    const tabs = document.getElementById('tabs'); if (tabs) tabs.innerHTML = '';
    document.querySelectorAll('.padbtn').forEach(b => { b.hidden = true; });       // 잠금 화면에서는 연습장 버튼 숨김
    view().innerHTML = `<div class="card" style="max-width:520px;margin:24px auto">
      <div class="eyebrow">잠긴 학습웹</div><h1 style="font-size:22px;margin:6px 0 10px">유아임용 만점 합격LAB</h1>
      ${msg ? `<div class="notice bad" style="margin-bottom:12px">${esc(msg)}</div>` : ''}
      <p class="small">기출 문제는 저작권 때문에 잠가 두었어요. <b>연결 링크</b>를 이 기기에서 한 번 열면 자동으로 풀리고, 그다음부터는 바로 열립니다.</p>
      <p class="small" style="margin-top:8px">홈 화면 아이콘으로 열었는데 이 화면이 보이면, 연결 링크를 복사해서 아래 칸에 붙여 넣으세요.</p>
      <textarea id="keyIn" rows="3" style="margin-top:12px" placeholder="연결 링크를 붙여 넣기" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
      <p class="tiny" id="keyErr" style="color:var(--bad);margin-top:6px"></p>
      <button class="btn wide" id="keyGo" style="margin-top:6px">열기</button></div>`;
    document.getElementById('keyGo').onclick = () => {
      const k = keyFrom(document.getElementById('keyIn').value);
      if (!k) { document.getElementById('keyErr').textContent = '연결 링크 전체를 붙여 넣었는지 확인해 주세요.'; return; }
      del(SK); just = true;
      if (set(KK, k)) { memKey = null; memOnly = false; } else { memKey = k; memOnly = true; }
      start().catch(e => fail((e && e.message) || String(e)));
    };
  }
  function fail(msg) {
    view().innerHTML = `<div class="card" style="max-width:520px;margin:24px auto"><b>학습웹을 여는 중 문제가 생겼어요.</b>
      <p class="small muted" style="margin-top:6px">${esc(msg)}</p><p class="small" style="margin-top:6px">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
      <button class="btn" style="margin-top:12px" onclick="location.reload()">다시 시도</button></div>`;
  }
  const loadScript = src => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src + (VER ? '?v=' + VER : '');
    s.onload = res; s.onerror = () => rej(new Error(src + ' 파일을 불러오지 못했어요.')); document.body.appendChild(s);
  });

  async function start() {
    const k = memKey || get(KK);
    if (k && !KEY_RE.test(k)) { del(KK); memKey = null; return lock('저장된 열쇠의 형식이 맞지 않아요. 연결 링크를 다시 열어 주세요.'); }
    const hasCrypto = !!(window.crypto && crypto.subtle);
    if (!window.YDB) {                                       // 인터넷 배포판: 잠긴 데이터를 열쇠로 풀기
      if (!k) return lock();
      if (!hasCrypto) return fail('이 브라우저는 잠긴 데이터를 풀 수 없어요. 최신 사파리나 크롬으로 열어 주세요.');
      const key = await crypto.subtle.importKey('raw', unb64u(k), 'AES-GCM', false, ['decrypt']);
      const dec = async p => {
        const r = await fetch(p + (VER ? '?v=' + VER : ''));
        if (!r.ok) throw new Error(p + ' (HTTP ' + r.status + ')');
        const b = new Uint8Array(await r.arrayBuffer());
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12));
      };
      let buf;
      try {
        if (typeof DecompressionStream === 'function') {
          const z = await dec('data/questions.gz.bin');
          buf = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        } else buf = await dec('data/questions.bin');
      } catch (e) {
        if (e && e.name === 'OperationError') { del(KK); del(SK); memKey = null; return lock('열쇠가 맞지 않아요. 연결 링크를 다시 확인해 주세요.'); }
        throw e;
      }
      window.YDB = JSON.parse(new TextDecoder().decode(buf));
      window.YENC = { dec };                                 // app.js가 기출 그림을 풀 때 사용
    }
    if (k && hasCrypto) {                                    // 기록 동기화 준비
      const custom = get(SK);
      const code = custom && CODE_RE.test(custom) ? custom
        : 'yuim-' + b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yuim-sync:' + k))).slice(0, 24);
      window.YSYNC = Object.assign({ code, key: k, link: HOME + '#k=' + k, just, memOnly, custom: !!(custom && CODE_RE.test(custom)) }, SUPA);
    }
    await loadScript('app.js');
  }
  start().catch(e => fail((e && e.message) || String(e)));
})();
