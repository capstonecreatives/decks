// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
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

// ---------- filtering records: agent, WhatsApp number, status, dates ----------

// Offset of the business time zone at a moment, in ms (e.g. +3h for Qatar).
function tzOffsetMs(ms) {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: config.timeZone, timeZoneName: 'longOffset' })
    .formatToParts(ms).find((x) => x.type === 'timeZoneName')?.value || '';
  const m = part.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) * 60e3 : 0;
}
// "2026-12-01" = the start of that day in the business time zone.
export function dayStart(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return null;
  const [y, m, d] = day.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d);
  return utc - tzOffsetMs(utc);
}

const STATUSES = ['opened', 'queued', 'opening', 'waiting_credits', 'failed', 'skipped', 'expired'];

// from / to are whole days, both included.
export function leadFilter({ agentId = null, number = '', status = '', from = '', to = '', q = '' } = {}) {
  const w = [];
  const p = [];
  if (agentId) { w.push('l.agent_id = ?'); p.push(Number(agentId)); }
  if (number === 'none') w.push('l.wa_account_id IS NULL');
  else if (number) { w.push('l.wa_account_id = ?'); p.push(Number(number)); }
  if (STATUSES.includes(status)) { w.push('l.status = ?'); p.push(status); }
  const f = dayStart(from);
  const t = dayStart(to);
  if (f != null) { w.push('l.received_at >= ?'); p.push(f); }
  if (t != null) { w.push('l.received_at < ?'); p.push(dayStart(new Date(t + 36 * 3600e3).toISOString().slice(0, 10))); }
  if (q) { w.push('(l.ref LIKE ? OR l.title LIKE ? OR l.url LIKE ? OR a.name LIKE ? OR a.email LIKE ?)'); p.push(...Array(5).fill(`%${String(q).slice(0, 100)}%`)); }
  return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', params: p };
}

// The matching leads (newest first, a page of `limit` from `offset`) and totals for all matches.
export function searchLeads(filters, limit = 500, offset = 0) {
  const { where, params } = leadFilter(filters);
  const from = 'FROM leads l JOIN agents a ON a.id = l.agent_id LEFT JOIN wa_accounts w ON w.id = l.wa_account_id';
  const rows = all(`SELECT l.*, a.name AS agent_name, a.email AS agent_email, w.label AS wa_label, w.phone AS wa_phone
    ${from} ${where} ORDER BY l.received_at DESC LIMIT ? OFFSET ?`, ...params, limit, offset);
  const s = one(`SELECT COUNT(*) AS total, SUM(l.status = 'opened') AS opened, SUM(l.status = 'failed') AS failed,
      SUM(l.status = 'waiting_credits') AS waiting, SUM(l.status IN ('queued','opening')) AS queued,
      SUM(l.status IN ('skipped','expired')) AS not_opened, SUM(l.charged) AS credits ${from} ${where}`, ...params);
  for (const k of Object.keys(s)) s[k] = s[k] || 0;
  return { rows, summary: s, limit };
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


// ---------- reports for a date range (whole days, business time zone) ----------
const today = () => dayFmt().format(Date.now());
const addDays = (day, n) => new Date(Date.UTC(...day.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) + n * DAY).toISOString().slice(0, 10);

// Default: the last 30 days up to today. At most ~400 days.
export function rangeOf({ from = '', to = '' } = {}) {
  let t = dayStart(to) != null ? to : today();
  let f = dayStart(from) != null ? from : addDays(t, -29);
  if (f > t) [f, t] = [t, f];
  if (dayStart(t) - dayStart(f) > 400 * DAY) f = addDays(t, -400);
  return { from: f, to: t, start: dayStart(f), end: dayStart(addDays(t, 1)) };
}

export function report({ agentId = null, from = '', to = '', withTop = false, withNumbers = false } = {}) {
  const r = rangeOf({ from, to });
  const { summary } = searchLeads({ agentId, from: r.from, to: r.to }, 0);
  const by = agentId ? 'AND agent_id = ?' : '';
  const ap = agentId ? [agentId] : [];
  const times = all(`SELECT opened_at - msg_ts AS d FROM leads WHERE status = 'opened' AND received_at >= ? AND received_at < ? ${by} ORDER BY d`,
    r.start, r.end, ...ap).map((x) => x.d);
  summary.median_open_seconds = times.length ? Math.round(times[Math.floor(times.length / 2)] / 1000) : null;
  const done = summary.opened + summary.failed;
  summary.success_rate = done ? Math.round((summary.opened / done) * 1000) / 10 : null;

  // per day: leads received and opened
  const fmt = dayFmt();
  const rows = all(`SELECT received_at, status FROM leads WHERE received_at >= ? AND received_at < ? ${by}`, r.start, r.end, ...ap);
  const days = new Map();
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) days.set(d, { day: d, received: 0, opened: 0 });
  for (const x of rows) {
    const k = days.get(fmt.format(x.received_at));
    if (k) { k.received++; if (x.status === 'opened') k.opened++; }
  }

  const credits = one(`SELECT -SUM(CASE WHEN reason = 'lead_opened' THEN delta ELSE 0 END) AS used,
      SUM(CASE WHEN reason = 'admin_topup' THEN delta ELSE 0 END) AS topped_up,
      SUM(CASE WHEN reason = 'signup_bonus' THEN delta ELSE 0 END) AS welcome
    FROM credit_ledger WHERE created_at >= ? AND created_at < ? ${by}`, r.start, r.end, ...ap);
  for (const k of Object.keys(credits)) credits[k] = credits[k] || 0;

  const out = { from: r.from, to: r.to, timeZone: config.timeZone, summary, daily: [...days.values()], credits };
  if (withNumbers && agentId) {
    out.perNumber = all(`SELECT wa_account_id AS id, COUNT(*) AS received, SUM(status = 'opened') AS opened,
        SUM(status = 'failed') AS failed, SUM(status = 'waiting_credits') AS waiting, MAX(received_at) AS last_at
      FROM leads WHERE agent_id = ? AND received_at >= ? AND received_at < ? GROUP BY wa_account_id`, agentId, r.start, r.end);
  }
  if (withTop) {
    out.top = all(`SELECT a.id, a.name, a.email, a.credits, a.unlimited, a.opener_on, a.wa_status, c.name AS company_name,
        COUNT(l.id) AS received, SUM(l.status = 'opened') AS opened, SUM(l.status = 'failed') AS failed, MAX(l.received_at) AS last_lead_at
      FROM agents a JOIN leads l ON l.agent_id = a.id AND l.received_at >= ? AND l.received_at < ?
      LEFT JOIN companies c ON c.id = a.company_id
      GROUP BY a.id ORDER BY received DESC`, r.start, r.end);
  }
  return out;
}
