// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Turning an incoming WhatsApp message into lead records.
import { config } from './config.js';
import { all, one, run, tx } from './db.js';

// Any Property Finder lead link: propertyfinder.qa/leads/..., www., other TLDs.
const LEAD_URL_RE = /https?:\/\/(?:[a-z0-9-]+\.)*propertyfinder\.[a-z.]{2,10}\/(?:[a-z]{2}\/)?leads\/[^\s"'<>\\)\]]+/gi;

// Same identity rule as the userscript: origin + path, no query/hash, no
// trailing slash. Two messages with the same lead never count twice.
export function leadKey(href) {
  try {
    const u = new URL(href);
    return (u.origin + u.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch {
    return String(href || '').split('?')[0].split('#')[0].toLowerCase();
  }
}

// Collect every string in the message, however deeply nested. Business
// messages put links in text, template buttons, interactive buttons, link
// previews... scanning everything means we don't depend on the layout.
function collectStrings(obj, out = [], depth = 0) {
  if (obj == null || depth > 12) return out;
  if (typeof obj === 'string') { out.push(obj); return out; }
  if (typeof obj !== 'object') return out;
  if (obj instanceof Uint8Array || Buffer.isBuffer(obj)) return out;
  for (const v of Array.isArray(obj) ? obj : Object.values(obj)) collectStrings(v, out, depth + 1);
  return out;
}

export function extractLeads(message) {
  const strings = typeof message === 'string' ? [message] : collectStrings(message);
  const text = strings.join('\n');
  const urls = new Map();
  for (const m of text.matchAll(LEAD_URL_RE)) {
    const url = m[0].replace(/[.,;:!?*_~]+$/, '');
    const key = leadKey(url);
    if (!urls.has(key)) urls.set(key, url);
  }
  if (!urls.size) return [];
  // WhatsApp formatting (*bold*, _italic_, ~strike~) would break the labels.
  const plain = text.replace(/[*~]|(?<!\w)_|_(?!\w)/g, '');
  const ref = (plain.match(/reference\s*(?:number|no\.?)?\s*[:#]\s*([^\s\n*]+)/i) || [])[1] || '';
  const title = ((plain.match(/title\s*:\s*([^\n]+)/i) || [])[1] || '')
    .split(/\s+https?:\/\/|\s+(?:reference|respond|reply|price|location)\b/i)[0].trim();
  return [...urls].map(([key, url]) => ({ key, url, ref: ref.trim(), title: title.slice(0, 300) }));
}

// Called for every incoming message. Returns the leads that were created.
export function ingestMessage(agentId, { message, timestampMs, sender = '', accountId = null }) {
  const found = extractLeads(message);
  if (!found.length) return [];
  const agent = one('SELECT approved, opener_on FROM agents WHERE id = ?', agentId);
  if (!agent?.approved) return [];
  // Auto-open switched off by the agent: keep a record, but don't open or charge.
  const status = agent.opener_on ? 'queued' : 'skipped';
  const note = agent.opener_on ? null : 'Opener was off';
  const now = Date.now();
  const ts = timestampMs || now;
  const maxAge = config.maxLeadAgeHours * 3600e3;
  if (now - ts > maxAge) {
    console.log(`[leads] agent=${agentId} ignoring ${found.length} lead(s) older than ${config.maxLeadAgeHours}h`);
    return [];
  }
  // The same lead reaching two of the super admin's numbers is still one lead
  // (UNIQUE agent_id + lead_key): opened once, charged once.
  const created = [];
  tx(() => {
    for (const l of found) {
      const r = run(`INSERT OR IGNORE INTO leads
          (agent_id, lead_key, url, ref, title, sender, msg_ts, received_at, status, next_attempt_at, last_error, wa_account_id)
          VALUES (?,?,?,?,?,?,?,?,?, 0, ?, ?)`,
        agentId, l.key, l.url, l.ref, l.title, sender, ts, now, status, note, accountId);
      if (r.changes === 1) created.push({ ...l, id: Number(r.lastInsertRowid), status });
    }
  });
  for (const l of created) console.log(`[leads] agent=${agentId} new lead ${l.ref || l.key}${status === 'skipped' ? ' (opener off: not opened)' : ''}`);
  return created;
}

// The agent's own on/off switch. Turning it off skips anything still queued
// or waiting (nothing is charged); a lead already being opened finishes.
export function setOpener(agentId, on) {
  return tx(() => {
    run('UPDATE agents SET opener_on = ? WHERE id = ?', on ? 1 : 0, agentId);
    const skipped = on ? 0 : run(`UPDATE leads SET status = 'skipped', last_error = 'Opener was off'
      WHERE agent_id = ? AND status IN ('queued','waiting_credits')`, agentId).changes;
    return { on: !!on, skipped };
  });
}

// After a top-up: give held leads another go (if still inside the window).
export function releaseWaitingLeads(agentId) {
  const cutoff = Date.now() - config.maxLeadAgeHours * 3600e3;
  return tx(() => {
    const expired = run(`UPDATE leads SET status = 'expired'
      WHERE agent_id = ? AND status = 'waiting_credits' AND msg_ts < ?`, agentId, cutoff).changes;
    const released = run(`UPDATE leads SET status = 'queued', next_attempt_at = 0
      WHERE agent_id = ? AND status = 'waiting_credits'`, agentId).changes;
    return { released, expired };
  });
}

// Retry is a deliberate "open this one", so it works even with the opener off.
export function retryLead(agentId, leadId) {
  return run(`UPDATE leads SET status = 'queued', attempts = 0, next_attempt_at = 0, last_error = NULL
    WHERE id = ? AND agent_id = ? AND status IN ('failed','expired','skipped','waiting_credits')`,
    leadId, agentId).changes === 1;
}

// "Start fresh from now": everything not yet opened is dropped (not charged).
export function startFresh(agentId) {
  return run(`UPDATE leads SET status = 'skipped'
    WHERE agent_id = ? AND status IN ('queued','waiting_credits','failed')`, agentId).changes;
}

export function listLeads(agentId, { limit = 200, q = '' } = {}) {
  if (q) {
    const like = `%${q}%`;
    return all(`SELECT * FROM leads WHERE agent_id = ? AND (ref LIKE ? OR title LIKE ? OR url LIKE ?)
      ORDER BY received_at DESC LIMIT ?`, agentId, like, like, like, limit);
  }
  return all('SELECT * FROM leads WHERE agent_id = ? ORDER BY received_at DESC LIMIT ?', agentId, limit);
}

export function leadStats(agentId) {
  const rows = all('SELECT status, COUNT(*) n FROM leads WHERE agent_id = ? GROUP BY status', agentId);
  const s = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  const today = one(`SELECT COUNT(*) n FROM leads WHERE agent_id = ? AND status = 'opened' AND opened_at > ?`,
    agentId, Date.now() - 864e5).n;
  return { ...s, opened_last_24h: today };
}
