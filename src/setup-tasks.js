// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// One-off changes the super admin asked to have made for them, applied at
// start-up from Railway variables (then the variables are removed). Each step
// is safe to run again: it only changes what isn't already as asked.
//
//   AURA_SETUP_CONTACT = "Company name|contact@email"   main contact of a company
//   AURA_SETUP_MOVE    = "97411111111,97422222222>contact@email"   move linked numbers
//   AURA_SETUP_LABEL   = "97411111111=Name,97422222222=Name"   name linked numbers
//   AURA_SETUP_TRACKER = JSON {company, agents:[[name,superagent,verified,listings,status,phone,notes]]}
//   AURA_SETUP_MOVE_WHO = "oumaima,hadeel>contact@email"   move the numbers of these people:
//                        an account whose name/email matches, or a number whose label matches
import { all, one } from './db.js';
import { createCompany, extraNumberError, setMainContact } from './companies.js';
import { maxAccounts, moveAccount, renameAccount } from './wa-accounts.js';
import { linkByPhone, matchByLabel, seedTracker, setStatuses } from './tracker.js';

function moveTo(acc, to, what) {
  if (acc.agent_id === to.id) { console.log(`[setup] ${what} already belongs to ${to.email}`); return; }
  if (all('SELECT id FROM wa_accounts WHERE agent_id = ?', to.id).length >= maxAccounts(to)) {
    console.error(`[setup] ${to.email} cannot take more numbers; ${what} not moved`); return;
  }
  const seat = extraNumberError(to.id);
  if (seat) { console.error(`[setup] ${what} not moved: ${seat}`); return; }
  moveAccount(acc.id, to.id);
  console.log(`[setup] moved ${what} (account=${acc.id}) from agent ${acc.agent_id} to ${to.email} (agent ${to.id})`);
}

export function runSetupTasks(env = process.env) {
  if (env.AURA_SETUP_REPORT) for (const l of numberReport(env.AURA_SETUP_REPORT)) console.log('[setup] report', l);
  if (env.AURA_SETUP_TRACKER_LINK) for (const l of linkByPhone(env.AURA_SETUP_TRACKER_LINK)) console.log('[setup] tracker', l);
  if (env.AURA_SETUP_TRACKER_STATUS) for (const l of setStatuses(env.AURA_SETUP_TRACKER_STATUS)) console.log('[setup] tracker', l);
  if (env.AURA_SETUP_TRACKER_MATCH) {
    const r = matchByLabel();
    for (const l of r.linked) console.log('[setup] tracker linked', l);
    for (const l of r.left) console.log('[setup] tracker number not matched', l);
  }
  if (env.AURA_SETUP_TRACKER) {
    try { console.log(`[setup] tracker: added ${seedTracker(JSON.parse(env.AURA_SETUP_TRACKER))} agent(s)`); }
    catch (e) { console.error('[setup] tracker not loaded:', e.message); }
  }
  for (const pair of String(env.AURA_SETUP_LABEL || '').split(',').filter(Boolean)) {
    const [phoneRaw, label] = pair.split('=');
    const acc = one('SELECT id FROM wa_accounts WHERE phone = ?', String(phoneRaw).replace(/\D/g, ''));
    if (!acc) { console.error(`[setup] no linked number +${String(phoneRaw).trim()} to name`); continue; }
    renameAccount(acc.id, label);
    console.log(`[setup] named account=${acc.id} "${String(label).trim()}"`);
  }
  if (env.AURA_SETUP_MOVE_WHO) {
    const [names, emailRaw] = env.AURA_SETUP_MOVE_WHO.split('>');
    const to = one('SELECT * FROM agents WHERE email = ?', String(emailRaw || '').trim().toLowerCase());
    if (!to) console.error('[setup] target account not found; nothing moved');
    for (const name of to ? names.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : []) {
      const like = `%${name}%`;
      const people = all('SELECT id, name, email FROM agents WHERE (lower(name) LIKE ? OR lower(email) LIKE ?) AND id <> ?', like, like, to.id);
      const labelled = all('SELECT * FROM wa_accounts WHERE lower(label) LIKE ? AND agent_id <> ?', like, to.id);
      if (people.length > 1) {
        console.error(`[setup] "${name}" matches ${people.length} accounts (${people.map((p) => p.email).join(', ')}); nothing moved for it`); continue;
      }
      const accs = [...(people.length ? all('SELECT * FROM wa_accounts WHERE agent_id = ?', people[0].id) : []), ...labelled]
        .filter((a, i, arr) => arr.findIndex((b) => b.id === a.id) === i);
      if (!accs.length) {
        console.error(`[setup] "${name}": ${people.length ? `${people[0].email} has no linked WhatsApp number` : 'no account or number found'}`); continue;
      }
      for (const a of accs) moveTo(a, to, `"${name}" ${a.phone ? '+' + a.phone : 'number ' + a.id}`);
    }
  }
  if (env.AURA_SETUP_CONTACT) {
    try {
      const [name, email] = env.AURA_SETUP_CONTACT.split('|').map((s) => s.trim());
      let c = one('SELECT id FROM companies WHERE name = ? COLLATE NOCASE', name);
      if (!c) {
        c = { id: createCompany(name, 10) };
        console.log(`[setup] created company "${name}" with 10 agent seats`);
      }
      setMainContact(c.id, email);
      console.log(`[setup] ${email} is now in "${name}" as its main contact`);
    } catch (e) { console.error('[setup] main contact not set:', e.message); }
  }
  if (env.AURA_SETUP_MOVE) {
    const [phones, emailRaw] = env.AURA_SETUP_MOVE.split('>');
    const email = String(emailRaw || '').trim().toLowerCase();
    const to = one('SELECT * FROM agents WHERE email = ?', email);
    if (!to) { console.error(`[setup] no account ${email}; nothing moved`); return; }
    for (const p of phones.split(',').map((s) => s.replace(/\D/g, '')).filter(Boolean)) {
      const acc = one('SELECT * FROM wa_accounts WHERE phone = ?', p);
      if (!acc) { console.error(`[setup] no linked number +${p}`); continue; }
      if (acc.agent_id === to.id) { console.log(`[setup] +${p} already belongs to ${email}`); continue; }
      if (all('SELECT id FROM wa_accounts WHERE agent_id = ?', to.id).length >= maxAccounts(to)) {
        console.error(`[setup] ${email} cannot take more numbers; +${p} not moved`); continue;
      }
      const seat = extraNumberError(to.id);
      if (seat) { console.error(`[setup] +${p} not moved: ${seat}`); continue; }
      moveAccount(acc.id, to.id);
      console.log(`[setup] moved +${p} (account=${acc.id}) from agent ${acc.agent_id} to ${email} (agent ${to.id})`);
    }
  }
}

// Read-only: per-day lead counts for the given numbers, plus any lead that
// is not opened. Changes nothing. "97411111111,97422222222"
export function numberReport(phones) {
  const out = [];
  for (const raw of String(phones).split(',')) {
    const phone = raw.replace(/\D/g, '');
    if (!phone) continue;
    const acc = one('SELECT id, label, status FROM wa_accounts WHERE phone = ?', phone);
    if (!acc) { out.push(`+${phone}: no such number`); continue; }
    const days = all(`SELECT date(received_at / 1000, 'unixepoch', '+3 hours') AS day, COUNT(*) AS n,
        SUM(status = 'opened') AS opened FROM leads WHERE wa_account_id = ? GROUP BY day ORDER BY day`, acc.id);
    const t = days.reduce((a, d) => [a[0] + d.n, a[1] + d.opened], [0, 0]);
    out.push(`+${phone} account=${acc.id} "${acc.label || ''}" ${acc.status}: ${t[0]} leads, ${t[1]} opened`);
    for (const d of days) out.push(`+${phone} ${d.day}: ${d.n} received, ${d.opened} opened`);
    for (const l of all(`SELECT ref, status, last_error FROM leads WHERE wa_account_id = ? AND status != 'opened'`, acc.id))
      out.push(`+${phone} not opened: ${l.ref || '?'} ${l.status} ${l.last_error || ''}`);
  }
  return out;
}
