// Downloads the "Download full report" Excel files from Aqarat's Qatar Real Estate Platform (QREP),
// exactly as a visitor does: open the page, switch to English, press the button, save the file.
//   https://qrep.aqarat.gov.qa/sell-indicators    -> <out>/sell.xlsx   (every 2026 sale, per property)
//   https://qrep.aqarat.gov.qa/rental-indicators  -> <out>/rent.xlsx   (every 2026 lease contract)
// The site is slow (the data can take a minute or more to appear) and sometimes answers 502,
// so each page is tried up to 3 times. On failure it exits 0 and the last good data stays in place.
// Usage: node tools/market/qrep.js <out-dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || path.join(__dirname, 'qrep-download');
const PAGES = [['sell-indicators', 'sell.xlsx'], ['rental-indicators', 'rent.xlsx']];
const BTN = /Download full report|تحميل التقرير الكامل/;

async function one(ctx, page, file) {
  const p = await ctx.newPage();
  try {
    await p.goto('https://qrep.aqarat.gov.qa/' + page, { waitUntil: 'domcontentloaded', timeout: 120000 });
    const ready = async () => BTN.test(await p.evaluate(() => document.body.innerText));
    for (let i = 0; i < 60 && !(await ready()); i++) await p.waitForTimeout(5000);
    if (!(await ready())) throw new Error('page did not finish loading');
    // English, so municipality / district / type names come out in English
    const en = p.getByText('EN', { exact: true });
    if (await en.count()) {
      await en.first().click();
      for (let i = 0; i < 60; i++) { await p.waitForTimeout(3000); if (/Download full report/.test(await p.evaluate(() => document.body.innerText))) break; }
    }
    await p.waitForTimeout(3000);
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 420000 }), p.getByText(BTN).first().click()]);
    const tmp = path.join(OUT, file + '.part');
    await d.saveAs(tmp);
    if (fs.statSync(tmp).size < 10000) throw new Error('file too small');
    fs.renameSync(tmp, path.join(OUT, file));
    console.log(`qrep: ${page} -> ${file} (${(fs.statSync(path.join(OUT, file)).size / 1e6).toFixed(1)} MB)`);
    return true;
  } finally { await p.close(); }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, locale: 'en-US' });
  for (const [page, file] of PAGES) {
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try { ok = await one(ctx, page, file); } catch (e) { console.log(`qrep: ${page} attempt ${attempt} failed: ${e.message.split('\n')[0]}`); }
    }
    if (!ok) console.log(`qrep: ${page} not downloaded; keeping the last good data`);
  }
  await b.close();
})().catch(e => { console.log('qrep failed:', e.message); process.exit(0); });
