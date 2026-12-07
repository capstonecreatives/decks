// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Logs what is using the data volume (database, each WhatsApp session folder).
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function walk(dir) {
  let bytes = 0, files = 0;
  const kinds = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = walk(p); bytes += r.bytes; files += r.files; continue; }
    const size = fs.statSync(p).size;
    bytes += size; files++;
    const k = e.name.replace(/[-_].*$/, '');
    kinds[k] = (kinds[k] || 0) + size;
  }
  return { bytes, files, kinds };
}
const mb = (b) => (b / 1048576).toFixed(1) + 'MB';

export function logDiskUsage() {
  try {
    const top = walk(config.dataDir);
    console.log(`[disk] total ${mb(top.bytes)} in ${top.files} files`);
    for (const e of fs.readdirSync(config.dataDir, { withFileTypes: true })) {
      const p = path.join(config.dataDir, e.name);
      if (!e.isDirectory()) { console.log(`[disk] ${e.name} ${mb(fs.statSync(p).size)}`); continue; }
      const subs = e.name === 'wa-sessions' ? fs.readdirSync(p).map((s) => path.join(p, s)) : [p];
      for (const s of subs) {
        if (!fs.statSync(s).isDirectory()) continue;
        const r = walk(s);
        const big = Object.entries(r.kinds).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}=${mb(v)}`).join(' ');
        console.log(`[disk] ${path.relative(config.dataDir, s)} ${mb(r.bytes)} in ${r.files} files (${big})`);
      }
    }
  } catch (e) { console.log('[disk] could not measure:', e.message); }
}
