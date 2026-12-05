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

export function createSession(agentId) {
  const token = randomToken();
  run('INSERT INTO sessions (token, agent_id, expires_at) VALUES (?,?,?)',
    token, agentId, Date.now() + SESSION_DAYS * 864e5);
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
    const row = one(`SELECT a.* FROM sessions s JOIN agents a ON a.id = s.agent_id
                     WHERE s.token = ? AND s.expires_at > ?`, token, Date.now());
    if (row) req.agent = row;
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
