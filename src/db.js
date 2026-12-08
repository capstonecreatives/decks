// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

let db;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS agents (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  phone           TEXT,
  password_hash   TEXT NOT NULL,
  is_admin        INTEGER NOT NULL DEFAULT 0,
  email_verified  INTEGER NOT NULL DEFAULT 0,
  approved        INTEGER NOT NULL DEFAULT 0,
  unlimited       INTEGER NOT NULL DEFAULT 0,   -- never charged, never waits for credits
  opener_on       INTEGER NOT NULL DEFAULT 1,   -- the agent's own Auto-open switch
  verify_token    TEXT,
  signup_bonus_given INTEGER NOT NULL DEFAULT 0,
  credits         INTEGER NOT NULL DEFAULT 0,
  low_credit_warned INTEGER NOT NULL DEFAULT 0,
  wa_status       TEXT NOT NULL DEFAULT 'not_linked',
  wa_phone        TEXT,
  wa_connected_at TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  agent_id   INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id        INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  lead_key        TEXT NOT NULL,
  url             TEXT NOT NULL,
  ref             TEXT,
  title           TEXT,
  sender          TEXT,
  msg_ts          INTEGER NOT NULL,          -- when PF sent it (ms)
  received_at     INTEGER NOT NULL,          -- when we saw it (ms)
  status          TEXT NOT NULL,             -- queued | opening | opened | waiting_credits | failed | skipped | expired
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT,
  opened_at       INTEGER,
  final_url       TEXT,
  method          TEXT,
  charged         INTEGER NOT NULL DEFAULT 0,
  UNIQUE (agent_id, lead_key)
);
CREATE INDEX IF NOT EXISTS leads_queue ON leads (status, next_attempt_at);
CREATE TABLE IF NOT EXISTS companies (       -- brokerages; max_agents = seats the super admin sold them
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  max_agents  INTEGER NOT NULL DEFAULT 5,
  invite_code TEXT NOT NULL UNIQUE,            -- sign-up link: /register?c=<code>
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wa_accounts (     -- linked WhatsApp numbers (agents: 1, super admin: several)
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id     INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  label        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'not_linked',
  phone        TEXT,
  connected_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS tracker_agents (  -- super admin's onboarding list: a company's agents and whether they are set up
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id    INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  name          TEXT NOT NULL,
  superagent    INTEGER NOT NULL DEFAULT 0,
  verified      INTEGER NOT NULL DEFAULT 0,
  listings      INTEGER,
  status        TEXT NOT NULL DEFAULT 'not_started',  -- not_started | invited | check | duplicate (linked / needs re-scan come from the number)
  wa_account_id INTEGER REFERENCES wa_accounts(id) ON DELETE SET NULL,
  notes         TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wa_auth (         -- WhatsApp login keys (one row per key, not one file each)
  acc_id INTEGER NOT NULL,
  k      TEXT NOT NULL,
  v      TEXT NOT NULL,
  PRIMARY KEY (acc_id, k)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS credit_ledger (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id      INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  delta         INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason        TEXT NOT NULL,               -- signup_bonus | lead_opened | admin_topup | admin_deduct
  lead_id       INTEGER,
  note          TEXT,
  created_by    INTEGER,
  created_at    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,               -- sha256 of the emailed token
  agent_id   INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);
CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id   INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  message    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at    INTEGER
);
`;

export function openDb(file) {
  const target = file || path.join(config.dataDir, 'app.db');
  if (target !== ':memory:') fs.mkdirSync(path.dirname(target), { recursive: true });
  db = new DatabaseSync(target);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  migrate();
  return db;
}

// Columns added after the first release. Existing accounts are approved, so
// nobody who was already using the app gets locked out.
function migrate() {
  const cols = db.prepare('PRAGMA table_info(agents)').all().map((c) => c.name);
  if (!cols.includes('approved')) {
    db.exec('ALTER TABLE agents ADD COLUMN approved INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE agents SET approved = 1');
  }
  if (!cols.includes('unlimited')) db.exec('ALTER TABLE agents ADD COLUMN unlimited INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('company_id')) db.exec('ALTER TABLE agents ADD COLUMN company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL');
  if (!cols.includes('opener_on')) db.exec('ALTER TABLE agents ADD COLUMN opener_on INTEGER NOT NULL DEFAULT 1');
  const scols = db.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name);
  if (!scols.includes('impersonator_id')) db.exec('ALTER TABLE sessions ADD COLUMN impersonator_id INTEGER');
  const ccols = db.prepare('PRAGMA table_info(companies)').all().map((c) => c.name);
  if (!ccols.includes('contact_agent_id')) db.exec('ALTER TABLE companies ADD COLUMN contact_agent_id INTEGER');
  const lcols = db.prepare('PRAGMA table_info(leads)').all().map((c) => c.name);
  if (!lcols.includes('wa_account_id')) db.exec('ALTER TABLE leads ADD COLUMN wa_account_id INTEGER');

  // v1: WhatsApp moved from "one per agent" to the wa_accounts table. Each
  // agent's existing link becomes their first account, and its saved login
  // folder is renamed, so nobody has to scan the QR again.
  if (db.prepare('PRAGMA user_version').get().user_version < 1) {
    const base = path.join(config.dataDir, 'wa-sessions');
    const agents = db.prepare('SELECT id, wa_status, wa_phone, wa_connected_at FROM agents').all();
    for (const a of agents) {
      const oldDir = path.join(base, String(a.id));
      const hasCreds = fs.existsSync(path.join(oldDir, 'creds.json'));
      if (a.wa_status === 'not_linked' && !hasCreds) continue;
      const accId = Number(db.prepare(`INSERT INTO wa_accounts (agent_id, status, phone, connected_at) VALUES (?,?,?,?)`)
        .run(a.id, hasCreds ? a.wa_status : 'not_linked', a.wa_phone, a.wa_connected_at).lastInsertRowid);
      if (fs.existsSync(oldDir)) fs.renameSync(oldDir, path.join(base, 'acc-' + accId));
      db.prepare('UPDATE leads SET wa_account_id = ? WHERE agent_id = ?').run(accId, a.id);
    }
    db.exec('PRAGMA user_version = 1');
  }
}

export function getDb() {
  if (!db) openDb();
  return db;
}

export const one = (sql, ...p) => getDb().prepare(sql).get(...p);
export const all = (sql, ...p) => getDb().prepare(sql).all(...p);
export const run = (sql, ...p) => getDb().prepare(sql).run(...p);

// Everything inside fn runs in one write transaction. node:sqlite is
// synchronous, so nothing else can interleave inside fn.
export function tx(fn) {
  const d = getDb();
  d.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    d.exec('COMMIT');
    return r;
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}
