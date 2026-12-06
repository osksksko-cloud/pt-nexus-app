/* 유아임용 만점 합격LAB — 오프라인 도우미(서비스 워커)
   브라우저가 뒤에서 돌리는 작은 프로그램입니다. 인터넷판에서만 쓰이고(이 컴퓨터 전용판은 쓰지 않음), 사본을 꺼내 주는 일을 합니다.
   1) 첫 화면(index.html): 인터넷이 되면 항상 새것. 안 되면(또는 4초 넘게 답이 없으면) 기기에 둔 사본.
      첫 화면 사본은 이 파일이 만들지 않고, 앱이 '그 판의 화면 파일이 모두 기기에 있음'을 확인한 뒤에만 바꿉니다(app.js의 offCommit) → 사본끼리 판이 섞이지 않음.
   2) 화면 파일(boot.js·app.js·style.css·offline.json): 주소에 판 번호(?v=…)가 붙어 있어, 같은 판은 사본을 그대로 씀.
   3) 잠긴 문제 데이터·기출 그림(data/, img/): 주소에 내용 지문(?h=…)이 붙어 있음. 받은 내용의 지문이 주소와 같을 때만 사본으로 남김.
   - 파일은 끝까지 다 받은 뒤에 넘겨줍니다(받다가 끊긴 파일로 화면이 깨지지 않게).
   - 사본은 인터넷에 올라가 있는 것과 같은 '잠긴 파일'입니다. 열쇠 없이는 내용을 볼 수 없습니다.
   - 같은 주소(github.io)를 쓰는 다른 앱의 사본은 건드리지 않습니다(이 앱 이름이 붙은 보관함만 사용). */
'use strict';
const CORE = 'yuim-core-v1', DATA = 'yuim-data-v1';
const SCOPE = new URL('./', self.location).href;             // 이 파일이 놓인 폴더(= 학습웹 주소)
const BASE_PATH = new URL(SCOPE).pathname;
const CORE_FILES = ['boot.js', 'style.css', 'app.js', 'icon-180.png', 'offline.json'];
const HASH_RE = /^[0-9a-f]{16,64}$/;
const wait = ms => new Promise(res => setTimeout(res, ms));
const sha = async buf => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map(b => b.toString(16).padStart(2, '0')).join('');

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

// 인터넷에서 끝까지 받아 옴 → { r: 원래 응답, buf: 내용(성공했을 때만), res(): 넘겨줄 새 응답 }
async function full(url, opts) {
  const r = await fetch(url, opts || {});
  if (!r.ok) return { r };
  const buf = await r.arrayBuffer(), type = r.headers.get('Content-Type') || 'application/octet-stream';
  return { r, buf, res: () => new Response(buf.slice(0), { status: 200, headers: { 'Content-Type': type } }) };
}
async function indexFirst() {                                  // 첫 화면: 인터넷 먼저, 안 되거나 느리면 사본
  const cache = await caches.open(CORE), cached = await cache.match(SCOPE);
  const net = full(SCOPE, { cache: 'no-cache' }).then(x => (x.buf ? x.res() : cached || x.r), err => { if (cached) return cached; throw err; });
  if (!cached) return net;
  return Promise.race([net, wait(4000).then(() => cached)]);
}
async function coreFile(e, url, rel) {
  const cache = await caches.open(CORE);
  if (url.searchParams.has('v')) {                             // 판 번호가 붙은 주소: 사본이 있으면 그대로(같은 판은 내용이 같음)
    const hit = await cache.match(url.href); if (hit) return hit;
    const x = await full(url.href); if (!x.buf) return x.r;
    e.waitUntil(cache.put(url.href, x.res()).catch(() => null));
    return x.res();
  }
  const icon = rel === 'icon-180.png' && !url.search;          // 판 번호가 없는 주소: 인터넷에서 받음. 아이콘만 사본을 두고, 안 될 때 사본을 씀
  try {
    const x = await full(url.href); if (!x.buf) return x.r;
    if (icon) e.waitUntil(cache.put(SCOPE + rel, x.res()).catch(() => null));
    return x.res();
  } catch (err) { const any = icon ? await cache.match(SCOPE + rel) : null; if (any) return any; throw err; }
}
async function dataFile(e, url) {
  const cache = await caches.open(DATA), h = url.searchParams.get('h') || '';
  if (HASH_RE.test(h)) { const hit = await cache.match(url.href); if (hit) return hit; }
  const x = await full(url.href); if (!x.buf) return x.r;
  if (HASH_RE.test(h)) e.waitUntil(sha(x.buf).then(s => (s.slice(0, h.length) === h ? cache.put(url.href, x.res()) : null)).catch(() => null));   // 주소의 지문과 내용이 같을 때만 사본으로
  return x.res();
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;   // 다른 앱·다른 서버(기록 보관함 등)는 손대지 않음
  if (url.searchParams.has('nosw')) return;                    // 앱이 '서버의 지금 상태'를 직접 확인할 때는 끼어들지 않음
  const rel = url.pathname.slice(BASE_PATH.length);
  if (/^(img|data)\//.test(rel)) { e.respondWith(dataFile(e, url)); return; }
  if (rel === '' || rel === 'index.html') { e.respondWith(indexFirst()); return; }
  if (CORE_FILES.includes(rel)) e.respondWith(coreFile(e, url, rel));
});
