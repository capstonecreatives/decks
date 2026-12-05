import { config } from './config.js';
import { getDb, openDb } from './db.js';
import { buildApp } from './app.js';
import * as wa from './whatsapp.js';
import { kickWorker, startWorker, stopWorker } from './worker.js';
import { closeBrowser } from './opener.js';

openDb();
// Emails in ADMIN_EMAILS are made admins on every start, so the owner can
// always recover admin access by setting the variable and restarting.
if (config.adminEmails.length) {
  const marks = config.adminEmails.map(() => '?').join(',');
  const n = getDb().prepare(`UPDATE agents SET is_admin = 1, approved = 1 WHERE (is_admin = 0 OR approved = 0) AND lower(email) IN (${marks})`)
    .run(...config.adminEmails).changes;
  if (n) console.log(`[admin] promoted ${n} account(s) from ADMIN_EMAILS`);
}
wa.onLeads(() => kickWorker());
const app = buildApp({ wa, kickWorker });
const server = app.listen(config.port, () => {
  console.log(`PF Lead Opener listening on ${config.baseUrl} (open mode: ${config.openMode})`);
});
startWorker();
wa.restoreAll();

async function shutdown(sig) {
  console.log(`${sig} received, shutting down`);
  stopWorker();
  await wa.shutdownAll();
  await closeBrowser();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
