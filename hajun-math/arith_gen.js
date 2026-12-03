/* ⚡ 연산 문제 만들기 · 답 읽기 (drill.html, daily.html 공용). 정답은 정수·분수로 정확히 계산 */
(function(){
const P = window.PROGRESS;
const skillById = Object.fromEntries(P.DRILL.skills.map(k => [k.id, k]));
/* ---------- 분수 (정확한 계산) ---------- */
function gcd(a,b){ a=Math.abs(a); b=Math.abs(b); while(b){ [a,b]=[b,a%b]; } return a; }
function F(n,d=1){ if (d<0){ n=-n; d=-d; } const g = gcd(n,d) || 1; return {n:n/g, d:d/g}; }
const add = (x,y) => F(x.n*y.d + y.n*x.d, x.d*y.d), sub = (x,y) => F(x.n*y.d - y.n*x.d, x.d*y.d);
const mul = (x,y) => F(x.n*y.n, x.d*y.d), div = (x,y) => F(x.n*y.d, x.d*y.n);
function frHTML(x, w){ // w: 대분수 정수 부분(있으면)
  return `${w?w:''}<span class="fr"><span>${x.n}</span><span>${x.d}</span></span>`;
}
function showFrac(x){ // 답 보여 주기: 정수 / 대분수 / 진분수
  if (x.d === 1) return String(x.n);
  const w = Math.floor(x.n / x.d), r = x.n % x.d;
  return w ? frHTML({n:r, d:x.d}, w) : frHTML(x);
}
function textFrac(x){ if (x.d === 1) return String(x.n); const w = Math.floor(x.n/x.d), r = x.n % x.d; return w ? `${w} ${r}/${x.d}` : `${x.n}/${x.d}`; }
function mixedHTML(w, n, d){ return w ? frHTML({n, d}, w) : frHTML({n, d}); }
function decStr(n, places){ // 정수 n 을 10^places 로 나눈 소수 문자열 (끝의 0 제거)
  const neg = n < 0; n = Math.abs(n); let s = String(n).padStart(places+1, '0');
  let out = places ? s.slice(0, s.length-places) + '.' + s.slice(s.length-places) : s;
  if (places) out = out.replace(/0+$/,'').replace(/\.$/,'');
  return (neg?'-':'') + out;
}

/* ---------- 문제 만들기 (정답은 모두 정수·분수로 정확히 계산) ---------- */
const rnd = (a,b) => a + Math.floor(Math.random()*(b-a+1));
const pick = arr => arr[rnd(0, arr.length-1)];
const comma = n => n.toLocaleString('en-US');
const josa = n => [2,4,5,9].includes(n % 10) ? '와' : '과';   // 12와, 18과 (0으로 끝나면 십·백·천 → 과)
function properFrac(dMin, dMax){ const d = rnd(dMin, dMax); let n = rnd(1, d-1); while (gcd(n,d) !== 1) n = rnd(1, d-1); return {n, d}; }
const GEN = {
  'mul-table'(){ const a = rnd(2,9), b = rnd(2,9); return {html:`${a} × ${b}`, ans:F(a*b), kind:'int'}; },
  'div-table'(){ const b = rnd(2,9), q = rnd(2,9); return {html:`${b*q} ÷ ${b}`, ans:F(q), kind:'int'}; },
  'g4-round'(){ const a = rnd(2,9)*pick([10,100]), b = rnd(2,9)*pick([10,100]); return {html:`${comma(a)} × ${comma(b)}`, ans:F(a*b), kind:'int'}; },
  'g4-addsub'(){ let a = rnd(1000, 59999), b = rnd(1000, 39999);
    if (Math.random() < .5) return {html:`${comma(a)} + ${comma(b)}`, ans:F(a+b), kind:'int'};
    if (a < b) [a,b] = [b,a]; if (a === b) a += rnd(100, 999); return {html:`${comma(a)} − ${comma(b)}`, ans:F(a-b), kind:'int'}; },
  'g4-mul'(){ const a = rnd(101, 989), b = rnd(12, 98); return {html:`${a} × ${b}`, ans:F(a*b), kind:'int'}; },
  'g4-div'(){ const b = rnd(12, 79), q = rnd(Math.max(2, Math.ceil(100/b)), Math.floor(999/b)); return {html:`${b*q} ÷ ${b}`, ans:F(q), kind:'int'}; },
  'g5-mixed'(){ const k = rnd(0,3);
    if (k===0){ const a=rnd(10,50), b=rnd(2,9), c=rnd(2,9), d=rnd(1,Math.min(20, a+b*c-1)); return {html:`${a} + ${b} × ${c} − ${d}`, ans:F(a+b*c-d), kind:'int'}; }
    if (k===1){ const c=rnd(2,9), q=rnd(2,12), b=rnd(1,20), d=rnd(1,20); return {html:`(${c*q+b} − ${b}) ÷ ${c} + ${d}`, ans:F(q+d), kind:'int'}; }
    if (k===2){ const d=rnd(2,9), kk=rnd(2,9), s=rnd(3,15), b=rnd(1,s-1); return {html:`${kk*d} × (${b} + ${s-b}) ÷ ${d}`, ans:F(kk*s), kind:'int'}; }
    const c=rnd(2,9), q=rnd(2,9), d=rnd(2,5), a=q*d+rnd(1,40); return {html:`${a} − ${c*q} ÷ ${c} × ${d}`, ans:F(a-q*d), kind:'int'}; },
  'g5-gcd'(){ const g = rnd(2,12); let m = rnd(2,9), n = rnd(2,9); while (m === n || gcd(m,n) !== 1) { m = rnd(2,9); n = rnd(2,9); }
    const a = g*m, b = g*n, isG = Math.random() < .5;
    return {html:`${a}${josa(a)} ${b}의 ${isG?'최대공약수':'최소공배수'}`, ans:F(isG ? g : g*m*n), kind:'int', small:true}; },
  'g4-frac'(){ const d = rnd(3,12), k = rnd(0,2);   // 같은 분모 덧셈·뺄셈(대분수 포함) · 자연수에서 분수 빼기 (2026-11-28 분수 기초)
    if (k === 2) { const w = rnd(1,5), a = rnd(1,d-1); return {html:`${w} − ${frHTML(F(a,d))}`, ans: sub(F(w), F(a,d)), kind:'frac', parts:{w1:w, a:0, w2:0, b:a, d, plus:false, whole:true}}; }
    let a = rnd(1,d-1), b = rnd(1,d-1), w1 = Math.random()<.6 ? rnd(1,3) : 0, w2 = w1 && Math.random()<.5 ? rnd(0,w1) : 0, plus = k === 0;
    let X = F(w1*d + a, d), Y = F(w2*d + b, d);
    if (!plus && X.n*Y.d <= Y.n*X.d) { [a,b] = [b,a]; [w1,w2] = [w2,w1]; [X,Y] = [Y,X]; }
    if (!plus && X.n*Y.d === Y.n*X.d) plus = true;
    return {html:`${mixedHTML(w1,a,d)} ${plus?'+':'−'} ${mixedHTML(w2,b,d)}`, ans: plus ? add(X,Y) : sub(X,Y), kind:'frac', parts:{w1, a, w2, b, d, plus}}; },
  'g5-fracadd'(){ let x = properFrac(2,10), y = properFrac(2,10); while (x.d === y.d) y = properFrac(2,10);
    let w1 = Math.random()<.4 ? rnd(1,3) : 0, w2 = w1 && Math.random()<.6 ? rnd(0,w1) : 0;
    let X = F(w1*x.d + x.n, x.d), Y = F(w2*y.d + y.n, y.d), plus = Math.random() < .5;
    if (!plus && X.n*Y.d <= Y.n*X.d) { [x,y] = [y,x]; [w1,w2] = [w2,w1]; [X,Y] = [Y,X]; }
    if (!plus && X.n*Y.d === Y.n*X.d) plus = true;
    return {html:`${mixedHTML(w1,x.n,x.d)} ${plus?'+':'−'} ${mixedHTML(w2,y.n,y.d)}`, ans: plus ? add(X,Y) : sub(X,Y), kind:'frac', parts:{w1, a:x.n, da:x.d, w2, b:y.n, db:y.d, plus}}; },
  'g5-fracmul'(){ const k = rnd(0,2), x = properFrac(2,10);
    if (k===0){ const y = properFrac(2,10); return {html:`${frHTML(x)} × ${frHTML(y)}`, ans:mul(x,y), kind:'frac'}; }
    if (k===1){ const w = rnd(2,12); return {html:`${w} × ${frHTML(x)}`, ans:mul(F(w),x), kind:'frac'}; }
    const w = rnd(1,3), y = properFrac(2,9), z = rnd(2,6); return {html:`${mixedHTML(w,y.n,y.d)} × ${z}`, ans:mul(F(w*y.d+y.n,y.d),F(z)), kind:'frac'}; },
  'g5-decmul'(){ const k = rnd(0,3); let A, pa, B, pb;
    if (k===0){ A=rnd(11,99); pa=1; B=rnd(2,9); pb=0; }
    else if (k===1){ A=rnd(11,99); pa=1; B=rnd(2,9); pb=1; }
    else if (k===2){ A=rnd(12,99); pa=0; B=rnd(1,9); pb=1; }
    else { A=rnd(11,99); pa=2; B=rnd(2,9); pb=0; }
    if (A % 10 === 0) A++;
    const p = pa + pb, prod = A*B;
    return {html:`${decStr(A,pa)} × ${decStr(B,pb)}`, ans:F(prod, 10**p), kind:'dec'}; },
  'g6-fracdiv'(){ const k = rnd(0,2), x = properFrac(2,10);
    if (k===0){ const y = properFrac(2,10); return {html:`${frHTML(x)} ÷ ${frHTML(y)}`, ans:div(x,y), kind:'frac'}; }
    if (k===1){ const w = rnd(2,9); return {html:`${w} ÷ ${frHTML(x)}`, ans:div(F(w),x), kind:'frac'}; }
    const w = rnd(2,9); return {html:`${frHTML(x)} ÷ ${w}`, ans:div(x,F(w)), kind:'frac'}; },
  'g6-decdiv'(){ if (Math.random() < .4){ const b = rnd(2,9), q = rnd(11,99); return {html:`${decStr(b*q,1)} ÷ ${b}`, ans:F(q,10), kind:'dec'}; }
    let X = rnd(2,49); if (X % 10 === 0) X++; const Q = Math.random()<.5 ? rnd(2,20)*10 : rnd(11,99);
    return {html:`${decStr(X*Q,2)} ÷ ${decStr(X,1)}`, ans:F(Q,10), kind:'dec'}; },
  'g6-percent'(){ for(;;){ const base = pick([20,40,50,60,80,120,150,200,240,300,400,500]), p = pick([5,10,20,25,30,40,50,60,75]);
      if (base*p % 100) continue; const part = base*p/100;
      if (Math.random() < .6) return {html:`${base}의 ${p}%`, ans:F(part), kind:'int'};
      return {html:`${part}은(는) ${base}의 몇 %?`, ans:F(p), kind:'int', small:true, unit:'%'}; } },
  'g6-ratio'(){ let a = rnd(2,9), b = rnd(2,9); while (a === b || gcd(a,b) !== 1) { a = rnd(2,9); b = rnd(2,9); } const k = rnd(2,9), B = '<span class="box"></span>';
    const pos = rnd(0,3), v = [a, b, a*k, b*k], ans = v[pos]; const t = v.map((x,i) => i === pos ? B : x);
    return {html:`${t[0]} : ${t[1]} = ${t[2]} : ${t[3]}`, ans:F(ans), kind:'int'}; },
};
function makeSet(skillId){
  const sk = skillById[skillId], seen = new Set(), out = [];
  for (let tries = 0; out.length < sk.n && tries < 500; tries++) { const p = GEN[skillId](); if (seen.has(p.html)) continue; seen.add(p.html); out.push(p); }
  return out;
}

/* ---------- 답 읽기 ---------- */
function readAnswer(text, p){
  let s = String(text).trim().replace(/\s+/g, ' ');
  if (p.unit) s = s.replace(/\s*(%|퍼센트)$/, '');
  if (!s) return {err:'답을 입력해 주세요.'};
  if (s.includes(',')) { if (!/^\d{1,3}(,\d{3})+$/.test(s)) return {err:'쉼표는 세 자리마다 찍어요. 쉼표 없이 써도 돼요.'}; s = s.replace(/,/g, ''); }
  let m = s.match(/^(\d+)\s*(?:와|과|\s)\s*(\d+)\s*\/\s*(\d+)$/);
  if (m) { const w=+m[1], n=+m[2], d=+m[3]; if (!d || n >= d) return {err:'대분수는 "1 3/4"처럼 써요.'}; return {v:F(w*d+n, d), frac:true, reduced: gcd(n,d) === 1}; }
  m = s.match(/^(\d+)\s*\/\s*(\d+)$/); if (m) { const n=+m[1], d=+m[2]; if (!d) return {err:'분모는 0이 될 수 없어요.'}; return {v:F(n,d), frac:true, reduced: gcd(n,d) === 1}; }
  if (/^\d+(\.\d+)?$/.test(s)) { const [i, f=''] = s.split('.'); return {v:F(+(i+f), 10**f.length), frac:false, reduced:true}; }
  return {err: p.kind === 'frac' ? '분수는 3/4, 대분수는 1 3/4 처럼 써요.' : '숫자로 써 주세요.'};
}
function judge(r, p){ // {ok, why}
  const same = r.v.n === p.ans.n && r.v.d === p.ans.d;
  if (!same) return {ok:false, why:'계산'};
  if (p.kind === 'frac' && p.ans.d !== 1 && !r.frac) return {ok:false, why:'분수로'};
  if (r.frac && !r.reduced) return {ok:false, why:'약분 안 함'};
  return {ok:true};
}


/* ---------- 풀이 보여 주기 (2026-12-03): 분수 덧셈·뺄셈은 그 문제의 풀이 단계를, 다른 기술은 방법 카드만 ----------
   하준이가 분수 기초에서 연달아 틀리면 짜증이 늘고 문제 탓을 함 → 고치기 전에 방법을 한 번 보여 주고, 고치기에서 또 틀리면 정답 대신 풀이를 보여 준다. */
const lcm = (a,b) => a / gcd(a,b) * b;
const fr = (n, d) => frHTML({n, d});
const eun = n => [2,4,5,9].includes(n % 10) ? '는' : '은', iga = n => [2,4,5,9].includes(n % 10) ? '가' : '이', euro = n => [0,3,6].includes(n % 10) ? '으로' : '로';   // 숫자 뒤 조사
function sameDen(w1, a, w2, b, d, plus){   // 같은 분모(d)의 대분수 w1 a/d ± w2 b/d 풀이 단계
  const st = []; let W, N;
  if (plus) { st.push(`분모 ${d}${eun(d)} 그대로! 분자끼리 더해요: ${a} + ${b} = <b>${a + b}</b>`); N = a + b; W = w1 + w2;
    if (w1 || w2) st.push(`자연수끼리 더해요: ${w1} + ${w2} = <b>${W}</b>`);
    if (N >= d) { st.push(`분자 ${N}${iga(N)} 분모 ${d}보다 크거나 같아요 → 1을 올려요: ${fr(N, d)} = 1 ${fr(N - d, d)}`); W += 1; N -= d; } }
  else if (a >= b) { st.push(`분모 ${d}${eun(d)} 그대로! 분자끼리 빼요: ${a} − ${b} = <b>${a - b}</b>`); N = a - b; W = w1 - w2; if (w1 || w2) st.push(`자연수끼리 빼요: ${w1} − ${w2} = <b>${W}</b>`); }
  else { st.push(`분자 ${a}${iga(a)} ${b}보다 작아서 빼기가 안 돼요 → 자연수 ${w1}에서 1을 빌려요 (1 = ${fr(d, d)}): ${mixedHTML(w1, a, d)} = ${mixedHTML(w1 - 1, a + d, d)}`);
    st.push(`이제 분자끼리 빼요: ${a + d} − ${b} = <b>${a + d - b}</b>`); N = a + d - b; W = w1 - 1 - w2; if (W || w2) st.push(`자연수끼리 빼요: ${w1 - 1} − ${w2} = <b>${W}</b>`); }
  const g = gcd(N, d);
  if (N === 0) st.push(`분자가 0이니까 답은 자연수 <b>${W}</b>`);
  else if (g > 1) st.push(`약분! 분자·분모를 ${g}${euro(g)} 나눠요: ${fr(N, d)} = ${fr(N / g, d / g)}`);
  st.push(`답: <b>${showFrac(F(W * d + N, d))}</b>`);
  return st;
}
function explain(p){   // 그 문제의 풀이 단계(HTML 배열). 모르는 기술이면 null
  const q = p && p.parts; if (!q) return null;
  if (q.whole) { const w = q.w1, a = q.b, d = q.d;
    return [`자연수 ${w}에서 1을 분수로 바꿔요: ${w} = ${w - 1 ? w - 1 + ' + ' : ''}${fr(d, d)}`, ...sameDen(w - 1, d, 0, a, d, false)]; }
  if (q.da) { const L = lcm(q.da, q.db), a = q.a * L / q.da, b = q.b * L / q.db;
    return [`분모가 달라요 → 통분! ${q.da}와 ${q.db}의 최소공배수는 <b>${L}</b>`, `${fr(q.a, q.da)} = ${fr(a, L)} , ${fr(q.b, q.db)} = ${fr(b, L)}`, ...sameDen(q.w1, a, q.w2, b, L, q.plus)]; }
  return sameDen(q.w1, q.a, q.w2, q.b, q.d, q.plus);
}
// 방법 카드: 규칙 한 줄 + 예시 풀이. 연달아 틀렸을 때 고치기 전에 보여 준다
const HOW = {
  'g4-frac':    { rule: `분모가 같으면 <b>분모는 그대로</b> 두고 <b>분자끼리만</b> 계산해요. 자연수는 자연수끼리. 분자가 모자라면 자연수에서 1을 빌려요(1 = ${fr(5,5)}). 끝나면 꼭 약분!`,
                  ex: { html: `${mixedHTML(2,1,6)} − ${fr(5,6)}`, steps: explain({ parts: { w1: 2, a: 1, w2: 0, b: 5, d: 6, plus: false } }) } },
  'g5-fracadd': { rule: `분모가 다르면 먼저 <b>통분</b>(두 분모의 최소공배수로 맞추기)! 그다음은 같은 분모 계산과 똑같아요. 끝나면 꼭 약분!`,
                  ex: { html: `${fr(1,2)} + ${fr(1,3)}`, steps: explain({ parts: { w1: 0, a: 1, da: 2, w2: 0, b: 1, db: 3, plus: true } }) } },
  'g5-gcd':     { rule: `두 수를 <b>같이 나눌 수 있는 수</b>로 계속 나눠요. 나눈 수들을 곱하면 최대공약수, 거기에 남은 두 수까지 곱하면 최소공배수예요.`,
                  ex: { html: `12와 18`, steps: [`둘 다 2로 나눠요: 12 → 6, 18 → 9`, `둘 다 3으로 나눠요: 6 → 2, 9 → 3`, `더는 같이 나눌 수 없어요 (2와 3)`, `최대공약수 = 2 × 3 = <b>6</b>`, `최소공배수 = 2 × 3 × 2 × 3 = <b>36</b>`] } },
  'g5-mixed':   { rule: `순서가 전부예요: <b>( ) 안 → × ÷ → + −</b>. 같은 급은 왼쪽부터. 식을 쓰고 먼저 할 부분에 동그라미!`,
                  ex: { html: `30 + 4 × 6 − 8`, steps: [`곱셈 먼저: 4 × 6 = <b>24</b>`, `이제 왼쪽부터: 30 + 24 = <b>54</b>`, `54 − 8 = <b>46</b>`, `답: <b>46</b>`] } },
};
window.ARITH = { GEN, makeSet, readAnswer, judge, F, showFrac, textFrac, frHTML, explain, HOW };
})();
