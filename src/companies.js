// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Companies (brokerages) and their agent seats. The super admin creates a
// company, sets how many agents it may have, and shares its sign-up link.
//
// Each WhatsApp number is one agent: an approved agent takes one seat per
// linked number (at least one, before they link). So a main contact with three
// numbers uses three seats. Nobody can go over the limit: not by signing up
// with the link, not by being approved, not by being moved in, not by
// linking or receiving another number.
// Lowering the limit below the current count blocks new agents but never
// suspends anyone already working.
import crypto from 'node:crypto';
import { all, one, run } from './db.js';

const NUMBERS = (agent) => `(SELECT COUNT(*) FROM wa_accounts w WHERE w.agent_id = ${agent})`;
const SEATS = `(SELECT COALESCE(SUM(MAX(1, ${NUMBERS('a.id')})), 0) FROM agents a WHERE a.company_id = c.id AND a.approved = 1 AND a.is_admin = 0)`;
const seatsOf = (agentId) => Math.max(1, one(`SELECT ${NUMBERS('?')} AS n`, agentId).n);
const PENDING = `(SELECT COUNT(*) FROM agents a WHERE a.company_id = c.id AND a.approved = 0 AND a.is_admin = 0)`;

export const listCompanies = () => all(`SELECT c.*, ${SEATS} AS used, ${PENDING} AS pending, m.email AS contact_email, m.name AS contact_name
  FROM companies c LEFT JOIN agents m ON m.id = c.contact_agent_id ORDER BY c.name COLLATE NOCASE`);

// The company's main contact (e.g. its marketing account) may link several
// WhatsApp numbers, like the super admin.
export const isMainContact = (agentId) => !!one('SELECT 1 FROM companies WHERE contact_agent_id = ?', agentId);
// Seats of the company this agent is main contact of (largest, if several).
export const contactSeats = (agentId) => one('SELECT MAX(max_agents) AS n FROM companies WHERE contact_agent_id = ?', agentId)?.n || 0;

export function setMainContact(companyId, email) {
  if (!getCompany(companyId)) throw new Error('Company not found');
  const e = String(email || '').trim().toLowerCase();
  if (!e) { run('UPDATE companies SET contact_agent_id = NULL WHERE id = ?', companyId); return null; }
  const a = one('SELECT id, is_admin, company_id FROM agents WHERE email = ?', e);
  if (!a) throw new Error(`No account with ${e}. Ask them to register with the company's sign-up link first.`);
  if (a.is_admin) throw new Error('The super admin cannot be a company contact.');
  if (a.company_id !== companyId) setAgentCompany(a.id, companyId);   // seat check inside
  run('UPDATE companies SET contact_agent_id = NULL WHERE contact_agent_id = ?', a.id);
  run('UPDATE companies SET contact_agent_id = ? WHERE id = ?', a.id, companyId);
  return a.id;
}
export const getCompany = (id) => (id ? one(`SELECT c.*, ${SEATS} AS used FROM companies c WHERE c.id = ?`, id) : null);
export const companyByInvite = (code) => (code ? one(`SELECT c.*, ${SEATS} AS used FROM companies c WHERE c.invite_code = ?`, String(code)) : null);

const newCode = () => crypto.randomBytes(6).toString('base64url');
const cleanName = (n) => String(n || '').trim().slice(0, 80);
const cleanMax = (m) => {
  const n = Number(m);
  if (!Number.isInteger(n) || n < 1 || n > 10000) throw new Error('Seats must be a whole number from 1 to 10000.');
  return n;
};

export function createCompany(name, maxAgents) {
  const n = cleanName(name);
  if (!n) throw new Error('Give the company a name.');
  const max = cleanMax(maxAgents);
  if (one('SELECT id FROM companies WHERE name = ? COLLATE NOCASE', n)) throw new Error('A company with that name already exists.');
  return Number(run('INSERT INTO companies (name, max_agents, invite_code) VALUES (?,?,?)', n, max, newCode()).lastInsertRowid);
}

export function updateCompany(id, { name, max_agents: maxAgents }) {
  if (!getCompany(id)) throw new Error('Company not found');
  if (name !== undefined) {
    const n = cleanName(name);
    if (!n) throw new Error('Give the company a name.');
    if (one('SELECT id FROM companies WHERE name = ? COLLATE NOCASE AND id != ?', n, id)) throw new Error('A company with that name already exists.');
    run('UPDATE companies SET name = ? WHERE id = ?', n, id);
  }
  if (maxAgents !== undefined) run('UPDATE companies SET max_agents = ? WHERE id = ?', cleanMax(maxAgents), id);
  return getCompany(id);
}

// A new link; the old one stops working.
export function newInviteLink(id) {
  run('UPDATE companies SET invite_code = ? WHERE id = ?', newCode(), id);
  return getCompany(id);
}

// Agents stay, without a company.
export function deleteCompany(id) {
  run('UPDATE agents SET company_id = NULL WHERE company_id = ?', id);
  run('DELETE FROM companies WHERE id = ?', id);
}

const fullMsg = (c) => `${c.name} has used all ${c.max_agents} agent seat${c.max_agents === 1 ? '' : 's'} (each WhatsApp number is one agent).`;

// Would this agent (or, without one, a new sign-up) fit? Error message, or null.
export function seatError(companyId, agentId = null) {
  const c = getCompany(companyId);
  if (!c) return null;
  const self = agentId ? one('SELECT approved, is_admin, company_id FROM agents WHERE id = ?', agentId) : null;
  if (self?.is_admin) return null;
  // Already counted in this company: nothing changes.
  if (self && self.company_id === c.id && self.approved) return null;
  const need = agentId ? seatsOf(agentId) : 1;
  if (c.used + need > c.max_agents) return fullMsg(c);
  return null;
}

// Before an agent gets one more WhatsApp number (linking or receiving one).
// Their first number takes the seat they already hold; each extra one needs a free seat.
export function extraNumberError(agentId) {
  const a = one('SELECT approved, is_admin, company_id FROM agents WHERE id = ?', agentId);
  if (!a || a.is_admin || !a.company_id || !a.approved) return null;
  const c = getCompany(a.company_id);
  if (!c) return null;
  const has = one(`SELECT ${NUMBERS('?')} AS n`, agentId).n;
  if (has === 0) return null;
  return c.used + 1 > c.max_agents ? fullMsg(c) + ' Raise the limit to link another number.' : null;
}

export function setAgentCompany(agentId, companyId) {
  const a = one('SELECT id, approved, is_admin FROM agents WHERE id = ?', agentId);
  if (!a) throw new Error('Agent not found');
  if (a.is_admin) throw new Error('The super admin is not part of a company.');
  if (companyId) {
    if (!getCompany(companyId)) throw new Error('Company not found');
    const err = a.approved ? seatError(companyId, agentId) : null;
    if (err) throw new Error(err + ' Raise the limit first.');
  }
  run('UPDATE agents SET company_id = ? WHERE id = ?', companyId || null, agentId);
  // Leaving a company also ends being its main contact.
  run('UPDATE companies SET contact_agent_id = NULL WHERE contact_agent_id = ? AND id IS NOT ?', agentId, companyId || null);
}
