// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Two roles only: the SUPER ADMIN (the emails in ADMIN_EMAILS) and agents.
import { config } from './config.js';
import { hashPassword } from './auth.js';
import { all, getDb, run } from './db.js';

export const isSuperAdminEmail = (email) => config.adminEmails.includes(String(email || '').toLowerCase());

// Run on every start. ADMIN_EMAILS is the single source of truth: those
// accounts are super admin, approved and unlimited; every other account is a
// normal agent. (With ADMIN_EMAILS empty, e.g. local development, nothing is
// changed and the first account to register is the admin.)
export function syncRoles() {
  if (!config.adminEmails.length) return { promoted: 0, demoted: 0 };
  const marks = config.adminEmails.map(() => '?').join(',');
  const d = getDb();
  const promoted = d.prepare(`UPDATE agents SET is_admin = 1, approved = 1, unlimited = 1
      WHERE lower(email) IN (${marks}) AND (is_admin = 0 OR approved = 0 OR unlimited = 0)`)
    .run(...config.adminEmails).changes;
  const demoted = d.prepare(`UPDATE agents SET is_admin = 0 WHERE is_admin = 1 AND lower(email) NOT IN (${marks})`)
    .run(...config.adminEmails).changes;
  if (promoted) console.log(`[roles] ${promoted} super admin account(s) set from ADMIN_EMAILS`);
  if (demoted) console.log(`[roles] ${demoted} other admin account(s) changed to agent`);
  return { promoted, demoted };
}

// Emergency access for the owner: set ADMIN_RESET_PASSWORD on the host,
// restart, log in with it, then DELETE the variable.
export function applyAdminPasswordReset() {
  const pw = process.env.ADMIN_RESET_PASSWORD;
  if (!pw || !config.adminEmails.length) return 0;
  if (pw.length < 8) { console.warn('[roles] ADMIN_RESET_PASSWORD ignored: needs 8+ characters'); return 0; }
  let n = 0;
  for (const a of all('SELECT id, email FROM agents WHERE is_admin = 1')) {
    if (!isSuperAdminEmail(a.email)) continue;
    run('UPDATE agents SET password_hash = ? WHERE id = ?', hashPassword(pw), a.id);
    run('DELETE FROM sessions WHERE agent_id = ?', a.id);
    n++;
  }
  if (n) console.warn('[roles] super admin password was reset from ADMIN_RESET_PASSWORD. ' +
    'Log in, then DELETE that variable on the host.');
  return n;
}
