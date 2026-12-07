// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
import crypto from 'node:crypto';
import { config } from './config.js';
import { one, run } from './db.js';

const SESSION_DAYS = 30;

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

export const randomToken = (n = 32) => crypto.randomBytes(n).toString('hex');

// Easy to read out or type: no 0/O, 1/l/I. e.g. "kq7m-x4pt-9hdw"
export function readablePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const pick = () => Array.from(crypto.randomBytes(4), (b) => chars[b % chars.length]).join('');
  return `${pick()}-${pick()}-${pick()}`;
}

export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

const RESET_TTL_MS = 60 * 60 * 1000;   // reset links work for 1 hour

// Returns the raw token for the email; only its hash is stored, so a leaked
// database cannot be used to reset anyone's password.
export function createPasswordReset(agentId) {
  const token = randomToken(32);
  run('DELETE FROM password_resets WHERE agent_id = ? OR expires_at < ?', agentId, Date.now());
  run('INSERT INTO password_resets (token_hash, agent_id, expires_at) VALUES (?,?,?)',
    sha256(token), agentId, Date.now() + RESET_TTL_MS);
  return token;
}

export function findPasswordReset(token) {
  if (!token) return null;
  return one('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
    sha256(token), Date.now()) || null;
}

// Sets the new password, burns the link, and logs the account out everywhere.
export function completePasswordReset(token, newPassword) {
  const r = findPasswordReset(token);
  if (!r) return null;
  run('UPDATE agents SET password_hash = ? WHERE id = ?', hashPassword(newPassword), r.agent_id);
  run('UPDATE password_resets SET used_at = ? WHERE token_hash = ?', Date.now(), r.token_hash);
  run('DELETE FROM sessions WHERE agent_id = ?', r.agent_id);
  return r.agent_id;
}

export function createSession(agentId, { impersonatorId = null } = {}) {
  const token = randomToken();
  // A super admin's "log in as" session lasts 2 hours, not 30 days.
  const ttl = impersonatorId ? 2 * 3600e3 : SESSION_DAYS * 864e5;
  run('INSERT INTO sessions (token, agent_id, expires_at, impersonator_id) VALUES (?,?,?,?)',
    token, agentId, Date.now() + ttl, impersonatorId);
  return token;
}

export function destroySession(token) {
  if (token) run('DELETE FROM sessions WHERE token = ?', token);
}

export function sessionCookie(token, maxAgeSec = SESSION_DAYS * 86400) {
  return `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}` +
    (config.cookieSecure ? '; Secure' : '');
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Express middleware: attaches req.agent if the session is valid.
export function loadAgent(req, _res, next) {
  const token = readCookie(req, 'sid');
  req.sessionToken = token;
  if (token) {
    const row = one(`SELECT a.*, s.impersonator_id AS _imp_id, i.name AS _imp_name
                     FROM sessions s JOIN agents a ON a.id = s.agent_id
                     LEFT JOIN agents i ON i.id = s.impersonator_id AND i.is_admin = 1
                     WHERE s.token = ? AND s.expires_at > ?`, token, Date.now());
    if (row && (!row._imp_id || row._imp_name)) {
      req.agent = row;
      if (row._imp_id) req.impersonator = { id: row._imp_id, name: row._imp_name };
    }
  }
  next();
}

export function requireAgent(req, res, next) {
  if (req.agent) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Not logged in' });
  res.redirect('/login');
}

export function requireAdmin(req, res, next) {
  if (req.agent?.is_admin) return next();
  if (req.path.startsWith('/api/')) return res.status(403).json({ error: 'Admins only' });
  res.status(403).send('Admins only');
}

// Basic brute-force guard for login: 10 attempts per IP+email per 15 min.
const attempts = new Map();
export function loginRateLimited(key) {
  const now = Date.now();
  const rec = attempts.get(key) || { n: 0, at: now };
  if (now - rec.at > 15 * 60 * 1000) { rec.n = 0; rec.at = now; }
  rec.n++;
  attempts.set(key, rec);
  return rec.n > 10;
}
