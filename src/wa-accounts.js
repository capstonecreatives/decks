// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// The WhatsApp numbers linked to an account. Agents link one; the super admin
// can link several (WA_MAX_ADMIN); a main contact up to their company's seats.
// whatsapp.js; this file is only the stored records.
//
// agents.wa_status / wa_phone stay as a summary of all of an agent's numbers,
// so the admin lists and analytics read one row per agent.
import { config } from './config.js';
import { all, one, run } from './db.js';
import { contactSeats } from './companies.js';

// Super admin: WA_MAX_ADMIN numbers. A company's main contact: up to the
// company's seats (each number is one seat; seats used by the company's other
// agents are checked separately). Agents: one.
export function maxAccounts(agent) {
  if (agent?.is_admin) return config.waMaxAdmin;
  const seats = agent?.id ? contactSeats(agent.id) : 0;
  return seats ? Math.max(1, seats) : 1;
}
export const accountsOf = (agentId) => all('SELECT * FROM wa_accounts WHERE agent_id = ? ORDER BY id', agentId);
export const getAccount = (id) => one('SELECT * FROM wa_accounts WHERE id = ?', id);

export function createAccount(agentId, label = '') {
  const id = Number(run('INSERT INTO wa_accounts (agent_id, label) VALUES (?, ?)',
    agentId, String(label || '').trim().slice(0, 40)).lastInsertRowid);
  syncAgent(agentId);
  return id;
}

// Hand a linked number to another account. The link itself is kept.
export function moveAccount(id, toAgentId) {
  const a = getAccount(id);
  if (!a) return;
  run('UPDATE wa_accounts SET agent_id = ? WHERE id = ?', toAgentId, id);
  syncAgent(a.agent_id);
  syncAgent(toAgentId);
}

export function renameAccount(id, label) {
  run('UPDATE wa_accounts SET label = ? WHERE id = ?', String(label || '').trim().slice(0, 40), id);
}

export function deleteAccount(id) {
  const a = getAccount(id);
  if (!a) return;
  run('DELETE FROM wa_accounts WHERE id = ?', id);
  run('DELETE FROM wa_auth WHERE acc_id = ?', id);
  syncAgent(a.agent_id);
}

export function setAccountStatus(id, status, { phone } = {}) {
  run('UPDATE wa_accounts SET status = ? WHERE id = ?', status, id);
  if (phone !== undefined) run('UPDATE wa_accounts SET phone = ?, connected_at = ? WHERE id = ?', phone, new Date().toISOString(), id);
  const a = getAccount(id);
  if (a) syncAgent(a.agent_id);
}

// Best status wins: one connected number means leads are being opened.
const RANK = ['connected', 'reconnecting', 'connecting', 'waiting_qr', 'logged_out', 'replaced', 'not_linked'];
export function syncAgent(agentId) {
  const rows = accountsOf(agentId);
  const status = rows.map((r) => r.status).sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y))[0] || 'not_linked';
  const linked = rows.filter((r) => r.status === 'connected' && r.phone);
  // Shown as "+" + wa_phone, so several numbers are joined with ", +".
  const phone = linked.map((r) => r.phone).join(', +') || rows.find((r) => r.phone)?.phone || null;
  const at = linked.map((r) => r.connected_at).sort().pop() || null;
  run('UPDATE agents SET wa_status = ?, wa_phone = ?, wa_connected_at = ? WHERE id = ?', status, phone, at, agentId);
}

export function accountName(a, i = 0) {
  return a.label || (a.phone ? '+' + a.phone : `WhatsApp ${i + 1}`);
}
