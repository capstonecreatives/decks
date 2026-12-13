// Render every .html in a folder (or the names given) to PNG at 1080 x <height>.
// Usage: node shoot.js <folder> <height> [name ...]
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const dir = path.resolve(process.argv[2]), h = parseInt(process.argv[3] || '1350', 10);
  let names = process.argv.slice(4);
  if (!names.length) names = fs.readdirSync(dir).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5));
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 1080, height: h}, deviceScaleFactor: 1});
  for (const n of names) {
    await p.goto('file://' + path.join(dir, n + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    await p.screenshot({path: path.join(dir, n + '.png')});
  }
  await b.close();
})();
