// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
import { config } from './config.js';
import { openDb } from './db.js';
import { applyAdminPasswordReset, syncRoles } from './roles.js';
import { runSetupTasks } from './setup-tasks.js';
import { logDiskUsage } from './disk-usage.js';
import { buildApp } from './app.js';
import * as wa from './whatsapp.js';
import { kickWorker, startWorker, stopWorker } from './worker.js';
import { closeBrowser } from './opener.js';

openDb();
syncRoles();
applyAdminPasswordReset();
logDiskUsage();
runSetupTasks();   // before WhatsApp reconnects, so moved numbers connect under their new owner
wa.onLeads(() => kickWorker());
const app = buildApp({ wa, kickWorker });
const server = app.listen(config.port, () => {
  console.log(`Aura listening on ${config.baseUrl} (open mode: ${config.openMode})`);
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
