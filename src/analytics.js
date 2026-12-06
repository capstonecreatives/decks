// Numbers for the super admin: whole-business overview and per-agent detail.
import { config } from './config.js';
import { all, one } from './db.js';

const DAY = 864e5;
const dayFmt = () => new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

// Leads opened per calendar day (in the business time zone), zero-filled.
export function dailyOpened(days = 30, agentId = null) {
  const fmt = dayFmt();
  const since = Date.now() - days * DAY;
  const rows = agentId
    ? all(`SELECT opened_at FROM leads WHERE status = 'opened' AND opened_at > ? AND agent_id = ?`, since, agentId)
    : all(`SELECT opened_at FROM leads WHERE status = 'opened' AND opened_at > ?`, since);
  const counts = new Map();
  for (const r of rows) { const k = fmt.format(r.opened_at); counts.set(k, (counts.get(k) || 0) + 1); }
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const k = fmt.format(Date.now() - i * DAY);
    if (!out.length || out.at(-1).day !== k) out.push({ day: k, opened: counts.get(k) || 0 });
  }
  return out;
}

function leadCounts(where, ...p) {
  const now = Date.now();
  const r = one(`SELECT
      SUM(status = 'opened' AND opened_at > ?) AS opened_24h,
      SUM(status = 'opened' AND opened_at > ?) AS opened_7d,
      SUM(status = 'opened' AND opened_at > ?) AS opened_30d,
      SUM(status = 'opened') AS opened_all,
      SUM(status = 'failed' AND received_at > ?) AS failed_30d,
      SUM(status = 'waiting_credits') AS waiting_now,
      SUM(status IN ('queued','opening')) AS queued_now,
      SUM(status = 'expired' AND received_at > ?) AS expired_30d,
      COUNT(*) AS received_all,
      SUM(received_at > ?) AS received_30d,
      SUM(received_at > ?) AS received_24h,
      SUM(received_at > ?) AS received_7d
    FROM leads ${where}`, now - DAY, now - 7 * DAY, now - 30 * DAY, now - 30 * DAY, now - 30 * DAY, now - 30 * DAY,
  now - DAY, now - 7 * DAY, ...p);
  for (const k of Object.keys(r)) r[k] = r[k] || 0;
  const done = r.opened_30d + r.failed_30d;
  r.success_rate_30d = done ? Math.round((r.opened_30d / done) * 1000) / 10 : null;
  // Median minutes from Property Finder sending the lead to it being opened.
  const times = all(`SELECT opened_at - msg_ts AS d FROM leads ${where ? where + ' AND' : 'WHERE'}
      status = 'opened' AND opened_at > ? ORDER BY d`, ...p, now - 30 * DAY).map((x) => x.d);
  r.median_open_seconds_30d = times.length ? Math.round(times[Math.floor(times.length / 2)] / 1000) : null;
  return r;
}

export function overview() {
  const now = Date.now();
  const agents = one(`SELECT COUNT(*) AS total,
      SUM(is_admin = 0) AS agents,
      SUM(approved = 0) AS not_approved,
      SUM(wa_status = 'connected') AS wa_connected,
      SUM(wa_status IN ('logged_out','replaced')) AS wa_needs_attention,
      SUM(unlimited = 1) AS unlimited,
      SUM(opener_on = 0 AND approved = 1) AS opener_off,
      SUM(CASE WHEN unlimited = 0 THEN credits ELSE 0 END) AS credits_outstanding
    FROM agents`);
  for (const k of Object.keys(agents)) agents[k] = agents[k] || 0;
  const credits = one(`SELECT
      -SUM(CASE WHEN reason = 'lead_opened' AND created_at > ? THEN delta ELSE 0 END) AS used_30d,
      SUM(CASE WHEN reason = 'admin_topup' AND created_at > ? THEN delta ELSE 0 END) AS topped_up_30d,
      SUM(CASE WHEN reason = 'signup_bonus' AND created_at > ? THEN delta ELSE 0 END) AS welcome_30d
    FROM credit_ledger`, now - 30 * DAY, now - 30 * DAY, now - 30 * DAY);
  for (const k of Object.keys(credits)) credits[k] = credits[k] || 0;
  const top = all(`SELECT a.id, a.name, a.email, a.credits, a.unlimited, a.opener_on, a.wa_status, a.approved,
      SUM(l.status = 'opened' AND l.opened_at > ?) AS opened_30d,
      SUM(l.status = 'failed' AND l.received_at > ?) AS failed_30d,
      SUM(l.status = 'waiting_credits') AS waiting_now,
      MAX(l.received_at) AS last_lead_at
    FROM agents a LEFT JOIN leads l ON l.agent_id = a.id
    GROUP BY a.id ORDER BY opened_30d DESC, a.name LIMIT 10`, now - 30 * DAY, now - 30 * DAY);
  return { agents, leads: leadCounts(''), credits, daily: dailyOpened(30), top, timeZone: config.timeZone };
}

export function agentDetail(agentId) {
  const a = one(`SELECT id, name, email, phone, credits, unlimited, opener_on, is_admin, approved, email_verified,
      wa_status, wa_phone, wa_connected_at, created_at, company_id FROM agents WHERE id = ?`, agentId);
  if (!a) return null;
  const used = one(`SELECT -SUM(delta) AS n FROM credit_ledger WHERE agent_id = ? AND reason = 'lead_opened'`, agentId).n || 0;
  const lastLogin = one('SELECT MAX(expires_at) AS e FROM sessions WHERE agent_id = ?', agentId).e;
  return { agent: a, leads: leadCounts('WHERE agent_id = ?', agentId), credits_used_all: used,
    last_login_at: lastLogin ? lastLogin - 30 * DAY : null, daily: dailyOpened(30, agentId), timeZone: config.timeZone };
}

export function allLeads({ q = '', status = '', agentId = null, limit = 500 } = {}) {
  const where = [];
  const p = [];
  if (q) { where.push('(l.ref LIKE ? OR l.title LIKE ? OR l.url LIKE ? OR a.name LIKE ? OR a.email LIKE ?)'); p.push(...Array(5).fill(`%${q}%`)); }
  if (status) { where.push('l.status = ?'); p.push(status); }
  if (agentId) { where.push('l.agent_id = ?'); p.push(agentId); }
  return all(`SELECT l.*, a.name AS agent_name, a.email AS agent_email FROM leads l JOIN agents a ON a.id = l.agent_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY l.received_at DESC LIMIT ?`, ...p, limit);
}

// The agent's own numbers for their dashboard: totals, per day, per WhatsApp number.
export function agentStats(agentId) {
  const now = Date.now();
  const perNumber = all(`SELECT wa_account_id AS id, COUNT(*) AS received_all,
      SUM(received_at > ?) AS received_24h, SUM(received_at > ?) AS received_7d, SUM(received_at > ?) AS received_30d,
      SUM(status = 'opened') AS opened_all, MAX(received_at) AS last_at
    FROM leads WHERE agent_id = ? GROUP BY wa_account_id`, now - DAY, now - 7 * DAY, now - 30 * DAY, agentId);
  return { totals: leadCounts('WHERE agent_id = ?', agentId), daily: dailyOpened(30, agentId), perNumber, timeZone: config.timeZone };
}
