// Reads the quarterly figures shown on the public Aqarat homepage ("Indicators and Figures"):
// rental transactions (count + value, source: Ministry of Municipality), building permits, and the sales figures.
// It loads the page in a normal browser, exactly as a visitor sees it, and reads the displayed text only.
// The homepage shows just the latest period, so each run adds it to tools/market/aqarat_quarterly.json (history).
// Usage: node tools/market/aqarat_home.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'aqarat_quarterly.json');
const QWORD = { first: 1, second: 2, third: 3, fourth: 4 };

function num(s) {            // "35,699" -> 35699 ; "275,2" (decimal comma) handled by the caller
  return Number(String(s).replace(/,/g, ''));
}
function money(s, unit) {    // "275,2 Million" / "6.03 Billion"
  const v = parseFloat(String(s).replace(/,(\d{1,2})$/, '.$1').replace(/,/g, ''));
  return Math.round(v * (/billion/i.test(unit) ? 1e9 : 1e6));
}
function period(text) {      // "For the third quarter of 2026" / "For the first half of 2025" / "Third quater year 2026"
  let m = text.match(/(first|second|third|fourth)\s+quat?r?ter\D*(\d{4})/i);
  if (m) return { year: +m[2], quarter: QWORD[m[1].toLowerCase()], label: `Q${QWORD[m[1].toLowerCase()]} ${m[2]}` };
  m = text.match(/(first|second)\s+half\D*(\d{4})/i);
  if (m) return { year: +m[2], half: m[1].toLowerCase() === 'first' ? 1 : 2, label: `H${m[1].toLowerCase() === 'first' ? 1 : 2} ${m[2]}` };
  m = text.match(/entire\s+year\D*(\d{4})/i);
  if (m) return { year: +m[1], quarter: 4, whole_year: true, label: `Year ${m[1]}` };
  return null;
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: 'CapstoneMarketReport/1.0 (Capstone Property marketing)' });
  await p.goto('https://www.aqarat.gov.qa/en/', { waitUntil: 'networkidle', timeout: 90000 });
  for (let y = 0; y < 8000; y += 600) { await p.mouse.wheel(0, 600); await p.waitForTimeout(300); }
  await p.waitForTimeout(3000);
  const t = await p.evaluate(() => document.body.innerText);
  await b.close();

  const i = t.search(/Indicators and Figures/);
  if (i < 0) { console.log('aqarat home: indicators section not found; nothing changed'); return; }
  const sec = t.slice(i, i + 3000);
  const block = (title) => { const j = sec.indexOf(title); return j < 0 ? '' : sec.slice(j, j + 220); };

  const rc = block('Total Number of Rental Transactions'), rv = block('Total Value of Rental Transactions');
  const sc = block('Total Number of Sales Transactions'), sv = block('Total Value of Sales Transactions');
  const bp = sec.slice(sec.indexOf('Construction'), sec.indexOf('Construction') + 300);
  const rec = { fetched: new Date().toISOString().slice(0, 10), source_url: 'https://www.aqarat.gov.qa/en/' };

  const rp = period(rc), rcN = rc.match(/\n\s*([\d,]+)\s*\n/), rvM = rv.match(/([\d.,]+)\s*(Million|Billion)\s*QAR/i);
  if (rp && rcN && rvM) rec.rent = { ...rp, contracts: num(rcN[1]), value_qar: money(rvM[1], rvM[2]), source: 'Ministry of Municipality (via Aqarat)' };
  const sp = period(sc), scN = sc.match(/\n\s*([\d,]+)\s*\n/), svM = sv.match(/([\d.,]+)\s*(Million|Billion)\s*QAR/i);
  if (sp && scN && svM) rec.sales = { ...sp, transactions: num(scN[1]), value_qar: money(svM[1], svM[2]), source: 'Ministry of Justice (via Aqarat)' };
  const bpP = period(bp), perm = bp.match(/Building Permits\s*\n\s*([\d,]+)/), comp = bp.match(/Completion Certificates\s*\n\s*([\d,]+)/);
  if (bpP && perm) rec.construction = { ...bpP, building_permits: num(perm[1]), completion_certificates: comp ? num(comp[1]) : null };

  if (!rec.rent) { console.log('aqarat home: rental figures not found (page layout may have changed); nothing changed'); return; }
  const hist = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
  const key = r => r.rent ? r.rent.label : '';
  const merged = hist.filter(h => key(h) !== key(rec)).concat([rec]).sort((a, b) => (a.rent.year - b.rent.year) || ((a.rent.quarter || 0) - (b.rent.quarter || 0)));
  fs.writeFileSync(OUT, JSON.stringify(merged, null, 1));
  console.log(`aqarat home: ${rec.rent.label} rentals ${rec.rent.contracts} contracts, QAR ${rec.rent.value_qar}`);
})().catch(e => { console.log('aqarat home failed:', e.message); process.exit(0); });
