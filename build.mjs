// Wave 2 watchlist builder. Rule-based, no AI. Run: node build.mjs  -> site/index.html
import { writeFileSync, mkdirSync } from 'node:fs';

const P = { zzStock: 0.10, zzGauge: 0.05, majorLowBars: 120, minW1: 0.20, minW1Bars: 15, rMin: 0.382, rMax: 0.786, rsiN: 14, emaN: 34 };

// [yahoo, tradingview, name, group, isGauge]
const T = [
  ['^GSPC','SP:SPX','S&P 500','เข็มวัด',1],['^IXIC','NASDAQ:IXIC','Nasdaq','เข็มวัด',1],['^TYX','TVC:US30Y','ดอกเบี้ย 30 ปี','เข็มวัด',1],
  ['DX-Y.NYB','TVC:DXY','ดัชนีดอลลาร์','เข็มวัด',1],['GC=F','TVC:GOLD','ทองคำ','เข็มวัด',1],['SI=F','TVC:SILVER','แร่เงิน','เข็มวัด',1],
  ['BZ=F','TVC:UKOIL','น้ำมัน Brent','เข็มวัด',1],['KRE','AMEX:KRE','แบงก์ภูมิภาคสหรัฐฯ','เข็มวัด',1],['^TWII','TWSE:TAIEX','ดัชนีไต้หวัน','เข็มวัด',1],
  ['^SET.BK','SET:SET','ดัชนี SET','เข็มวัด',1],
  ...['BDMS','BH','KBANK','SCB','BBL','KTB','TTB','TISCO','KKP','PTT','PTTEP','TOP','BCP','ADVANC','TRUE'].map(s=>[s+'.BK','SET:'+s,s,'ไทย',0]),
  ...[['NVDA','NASDAQ'],['TSLA','NASDAQ'],['MSFT','NASDAQ'],['GOOGL','NASDAQ'],['META','NASDAQ'],['AMZN','NASDAQ'],['ORCL','NYSE'],['CRWV','NASDAQ'],
      ['IONQ','NYSE'],['QBTS','NYSE'],['VRT','NYSE'],['GEV','NYSE'],['ETN','NYSE'],['BX','NYSE'],['NOW','NYSE'],['TSM','NYSE']].map(([s,x])=>[s,x+':'+s,s,s==='TSM'?'จีน/ไต้หวัน':'สหรัฐฯ',0]),
  ['0700.HK','HKEX:700','Tencent','จีน/ไต้หวัน',0],['0981.HK','HKEX:981','SMIC','จีน/ไต้หวัน',0],['6082.HK','HKEX:6082','Biren','จีน/ไต้หวัน',0],
  ['2513.HK','HKEX:2513','Z.ai','จีน/ไต้หวัน',0],['6869.HK','HKEX:6869','YOFC','จีน/ไต้หวัน',0],['1211.HK','HKEX:1211','BYD','จีน/ไต้หวัน',0],
  ['0020.HK','HKEX:20','SenseTime','จีน/ไต้หวัน',0],['300308.SZ','SZSE:300308','Innolight','จีน/ไต้หวัน',0],['2317.TW','TWSE:2317','Hon Hai','จีน/ไต้หวัน',0],
];

const sma = (a, n, i) => { if (i + 1 < n) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += a[k]; return s / n; };
const emaS = (a, n) => { const k = 2 / (n + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * k + o[i - 1] * (1 - k)); return o; };
function rsiS(c, n) { const o = Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += u; l += dn; if (i < n) continue; g /= n; l /= n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
    o[i] = 100 - 100 / (1 + (l === 0 ? 1e9 : g / l)); } return o; }
function zigzag(h, l, th) { const p = []; let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < h.length; i++) { if (dir >= 0 && h[i] > h[hi]) hi = i; if (dir <= 0 && l[i] < l[lo]) lo = i;
    if (dir <= 0 && h[i] >= l[lo] * (1 + th)) { p.push({ i: lo, v: l[lo], t: 'L' }); dir = 1; hi = i; }
    else if (dir >= 0 && l[i] <= h[hi] * (1 - th)) { p.push({ i: hi, v: h[hi], t: 'H' }); dir = -1; lo = i; } }
  p.push(dir === 1 ? { i: hi, v: h[hi], t: 'H', open: 1 } : { i: lo, v: l[lo], t: 'L', open: 1 }); return p; }

function analyze({ d, h, l, c, v }, gauge) {
  const n = c.length, last = n - 1, rsi = rsiS(c, P.rsiN), ema = emaS(c, P.emaN), s50 = sma(c, 50, last), s200 = sma(c, 200, last);
  let hi52 = -Infinity; for (let i = Math.max(0, n - 252); i < n; i++) hi52 = Math.max(hi52, h[i]);
  const o = { date: d[last], close: c[last], off: c[last] / hi52 - 1, cross: s200 == null ? '-' : s50 > s200 ? 'ขาขึ้น (50>200)' : 'Death Cross (50<200)', rsi: rsi[last], st: 0, why: '', flags: [] };
  if (n < 210) { o.why = 'ข้อมูลไม่พอ'; return o; }
  const Z = zigzag(h, l, gauge ? P.zzGauge : P.zzStock); let k = -1;
  for (let i = Z.length - 1; i >= 0; i--) if (Z[i].t === 'H') { k = i; break; }
  if (k >= 2 && Z[k].open && Z[k].v < Z[k - 2].v) k -= 2;
  if (k < 1) { o.why = 'ไม่พบโครงต่ำ→สูง'; return o; }
  const H1 = Z[k], L0 = Z[k - 1]; if (H1.i >= last) { o.why = 'กำลังขึ้น ยังไม่ย่อ'; return o; }
  let i2 = H1.i + 1; for (let i = i2; i < n; i++) if (l[i] < l[i2]) i2 = i;
  const L2v = l[i2], w1 = H1.v / L0.v - 1, r = (H1.v - L2v) / (H1.v - L0.v);
  let lowK = Infinity; for (let i = Math.max(0, H1.i - P.majorLowBars); i <= H1.i; i++) lowK = Math.min(lowK, l[i]);
  let hiA = -Infinity; for (let i = i2; i < n; i++) hiA = Math.max(hiA, h[i]);
  Object.assign(o, { L0: [d[L0.i], L0.v], H1: [d[H1.i], H1.v], L2: [d[i2], L2v], w1, r, w1Bars: H1.i - L0.i });
  const f = [];
  if (L0.v > lowK * 1.0001) f.push('จุดเริ่มไม่ใช่จุดต่ำสุดสำคัญ'); if (w1 < P.minW1) f.push('ขาขึ้นแรกเล็กเกิน');
  if (H1.i - L0.i < P.minW1Bars) f.push('ขาขึ้นแรกสั้นเกิน'); if (L2v <= L0.v) f.push('หลุดจุดเริ่ม Wave 1');
  else if (r > P.rMax) f.push('ย่อลึกเกิน 78.6%'); if (r < P.rMin) f.push('ย่อยังไม่ถึง 38.2%');
  if (hiA > H1.v) { o.st = 1; o.why = 'ทะลุยอด Wave 1 แล้ว'; return o; }
  if (f.length) { o.why = f.join(' · '); return o; }
  o.st = 2; o.stopL2 = c[last] / L2v - 1; o.stopL0 = c[last] / L0.v - 1;
  if (rsi[i2] != null && rsi[L0.i] != null && rsi[i2] < rsi[L0.i]) o.flags.push('RSI ขัดแย้ง');
  let below = 0; for (let i = i2; i <= last; i++) if (c[i] < ema[i]) below = 1; if (below && c[last] > ema[last]) o.flags.push('ปิดเหนือ EMA34');
  const av = (a, b) => { let s = 0, m = 0; for (let i = a; i <= b; i++) { s += v[i] || 0; m++; } return m ? s / m : 0; };
  if (av(H1.i + 1, last) / (av(L0.i, H1.i) || 1) < 0.8) o.flags.push('ปริมาณแห้ง');
  return o;
}

async function load(sym) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=2y&interval=1d`;
  for (let a = 0; a < 3; a++) { try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const x = (await r.json()).chart.result[0], q = x.indicators.quote[0], B = { d: [], h: [], l: [], c: [], v: [] };
    x.timestamp.forEach((t, i) => { if (q.close[i] != null && q.high[i] != null && q.low[i] != null) {
      B.d.push(new Date((t + x.meta.gmtoffset) * 1000).toISOString().slice(0, 10)); B.h.push(q.high[i]); B.l.push(q.low[i]); B.c.push(q.close[i]); B.v.push(q.volume[i] || 0); } });
    return B; } catch (e) { if (a === 2) throw e; await new Promise(r => setTimeout(r, 2000 * (a + 1))); } }
}

const rows = [];
for (const [y, tv, name, group, g] of T) {
  try { rows.push({ y, tv, name, group, g, ...analyze(await load(y), g) }); }
  catch (e) { rows.push({ y, tv, name, group, g, err: String(e.message || e) }); }
  await new Promise(r => setTimeout(r, 300));
}
const ok = rows.filter(r => !r.err).length; console.log(`loaded ${ok}/${rows.length}`);
if (ok < rows.length / 2) { console.error('too many failures'); process.exit(1); }

const today = new Date().toISOString().slice(0, 10), stale = d => (Date.parse(today) - Date.parse(d)) / 864e5 > 5;
const n2 = x => x == null ? '' : x >= 1000 ? x.toLocaleString('en', { maximumFractionDigits: 0 }) : x.toFixed(2), pc = x => x == null ? '' : (x * 100).toFixed(0) + '%';
rows.sort((a, b) => (b.g - a.g) || ((b.st || 0) - (a.st || 0)));
const tr = r => r.err ? `<tr class="err"><td>${r.name}</td><td colspan="8">ดึงข้อมูลไม่ได้: ${r.err}</td></tr>` :
  `<tr data-tv="${r.tv}" class="s${r.st}"><td><b>${r.name}</b><small>${r.group}</small></td><td>${n2(r.close)}<small class="${stale(r.date) ? 'old' : ''}">${r.date}</small></td>` +
  `<td>${r.st === 2 ? '<span class="tag">เข้าข่าย Wave 2</span>' : r.why}</td><td>${r.st === 2 ? pc(r.r) : ''}</td><td>${r.flags.join(' · ')}</td>` +
  `<td>${r.st === 2 ? `${r.L0[0]} @${n2(r.L0[1])}<br>${r.H1[0]} @${n2(r.H1[1])}<br>${r.L2[0]} @${n2(r.L2[1])}` : ''}</td>` +
  `<td>${r.st === 2 ? pc(-r.stopL2) + ' / ' + pc(-r.stopL0) : ''}</td><td>${n2(r.rsi)}</td><td>${r.cross}<small>${pc(r.off)} จากจุดสูงสุดปี</small></td></tr>`;
const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>สมุดเฝ้าหุ้น Wave 2</title>
<style>body{font-family:system-ui,'Noto Sans Thai',sans-serif;margin:0;background:#f6f4ee;color:#243040}main{max-width:1200px;margin:auto;padding:16px}h1{font-size:22px;margin:0 0 4px}p{margin:4px 0;color:#566}
.wrap{overflow-x:auto;background:#fff;border-radius:10px;border:1px solid #ddd}table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:8px 10px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}
th{background:#eef1f4;position:sticky;top:0}tr[data-tv]{cursor:pointer}tr.s2{background:#e9f6ef}tr.sel{outline:2px solid #2e7d6f}small{display:block;color:#789;font-size:12px}small.old{color:#b33;font-weight:700}
.tag{background:#2e7d6f;color:#fff;border-radius:6px;padding:2px 8px;white-space:nowrap}#chart{height:520px;margin:12px 0;background:#fff;border:1px solid #ddd;border-radius:10px}h2{font-size:16px;margin:18px 0 6px}
@media (prefers-color-scheme:dark){body{background:#15191e;color:#dfe6ee}.wrap,#chart{background:#1d232a;border-color:#333}th{background:#263039}td{border-color:#2a323a}tr.s2{background:#173328}p{color:#9ab}}</style></head><body><main>
<h1>สมุดเฝ้าหุ้น Wave 2</h1><p>อัปเดต ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ราคาปิดรายวันจาก Yahoo Finance · วันที่สีแดง = ข้อมูลเก่าเกิน 5 วัน</p>
<p>ป้าย "เข้าข่าย Wave 2" มาจากกฎตายตัว ไม่ใช่การนับคลื่นจริง ต้องเปิดกราฟตัดสินเอง · เพื่อการศึกษา ไม่ใช่คำแนะนำการลงทุน</p>
<div id="chart"></div>
<h2>เข็มวัดตลาด</h2><div class="wrap"><table><tr><th>ตัว</th><th>ราคาปิด</th><th>สถานะ</th><th>ย่อ</th><th>ธง</th><th>จุดเริ่ม / ยอด W1 / ต่ำสุด W2</th><th>ห่างจุดต่ำ W2 / จุดเริ่ม W1</th><th>RSI</th><th>เส้น 50/200 วัน</th></tr>${rows.filter(r => r.g).map(tr).join('')}</table></div>
<h2>หุ้น (ตัวที่เข้าข่ายอยู่บนสุด)</h2><div class="wrap"><table><tr><th>ตัว</th><th>ราคาปิด</th><th>สถานะ</th><th>ย่อ</th><th>ธง</th><th>จุดเริ่ม / ยอด W1 / ต่ำสุด W2</th><th>ห่างจุดต่ำ W2 / จุดเริ่ม W1</th><th>RSI</th><th>เส้น 50/200 วัน</th></tr>${rows.filter(r => !r.g).map(tr).join('')}</table></div>
<p>กฎ: จุดกลับตัว ${P.zzStock * 100}% · จุดเริ่มเป็นจุดต่ำสุดใน ${P.majorLowBars} วัน · Wave 1 ขึ้น ≥ ${P.minW1 * 100}% และยาว ≥ ${P.minW1Bars} วัน · Wave 2 ย่อ 38.2–78.6% ไม่หลุดจุดเริ่ม</p>
</main><script>
function show(tv){document.getElementById('chart').innerHTML='<iframe style="width:100%;height:100%;border:0" src="https://s.tradingview.com/widgetembed/?symbol='+encodeURIComponent(tv)+'&interval=D&theme='+(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')+'&style=1&locale=th&studies=RSI%40tv-basicstudies&hide_side_toolbar=0"></iframe>';}
document.querySelectorAll('tr[data-tv]').forEach(function(r){r.onclick=function(){document.querySelectorAll('tr.sel').forEach(function(x){x.classList.remove('sel')});r.classList.add('sel');show(r.dataset.tv);scrollTo({top:0,behavior:'smooth'});};});
var f=document.querySelector('tr.s2[data-tv]')||document.querySelector('tr[data-tv]');if(f)f.click();
</script></body></html>`;
mkdirSync('site', { recursive: true }); writeFileSync('site/index.html', html); console.log('wrote site/index.html', html.length);
