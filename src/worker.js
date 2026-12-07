// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Background queue: opens queued leads, charges credits, retries failures.
import { config } from './config.js';
import { all, one, run } from './db.js';
import { chargeForLead, getBalance, isUnlimited } from './credits.js';
import { notify } from './notify.js';
import { openLead } from './opener.js';

const inFlight = new Set();          // agent ids with a lead being opened now
const lastNoCreditNotice = new Map();
let timer = null;
let opener = openLead;               // replaceable in tests

export function setOpener(fn) { opener = fn; }

export function recoverOnBoot() {
  // A crash mid-open leaves 'opening' rows behind; put them back in the queue.
  const n = run(`UPDATE leads SET status = 'queued' WHERE status = 'opening'`).changes;
  if (n) console.log(`[worker] re-queued ${n} lead(s) interrupted by a restart`);
}

function expireOld() {
  const cutoff = Date.now() - config.maxLeadAgeHours * 3600e3;
  run(`UPDATE leads SET status = 'expired', last_error = 'Older than ${config.maxLeadAgeHours}h before it could be opened'
       WHERE status IN ('queued','waiting_credits') AND msg_ts < ?`, cutoff);
}

export async function processLead(lead) {
  if (!one('SELECT approved FROM agents WHERE id = ?', lead.agent_id)?.approved) {
    run(`UPDATE leads SET status = 'skipped', last_error = 'Account suspended' WHERE id = ?`, lead.id);
    return 'skipped';
  }
  // Opener switched off: only leads the agent retried by hand (attempts reset
  // to 0 and no error) would still be queued here, and those should open.
  // Anything that arrived while off was already stored as skipped.
  if (!isUnlimited(lead.agent_id) && getBalance(lead.agent_id) < config.creditsPerLead) {
    run(`UPDATE leads SET status = 'waiting_credits' WHERE id = ?`, lead.id);
    const last = lastNoCreditNotice.get(lead.agent_id) || 0;
    if (Date.now() - last > 6 * 3600e3) {
      lastNoCreditNotice.set(lead.agent_id, Date.now());
      notify(lead.agent_id, 'no_credits',
        `A new lead${lead.ref ? ' (' + lead.ref + ')' : ''} is waiting: you have 0 credits. ` +
        'Top up and it will be opened automatically.');
    }
    return 'waiting_credits';
  }

  const claimed = run(`UPDATE leads SET status = 'opening', attempts = attempts + 1
                       WHERE id = ? AND status = 'queued'`, lead.id).changes;
  if (!claimed) return 'skipped';
  const attempt = lead.attempts + 1;

  let result;
  try { result = await opener(lead.url); } catch (e) { result = { ok: false, error: e.message }; }

  if (result.ok) {
    run(`UPDATE leads SET status = 'opened', opened_at = ?, final_url = ?, method = ?, last_error = NULL
         WHERE id = ?`, Date.now(), result.finalUrl || null, result.method || result.kind || null, lead.id);
    const charged = chargeForLead(lead.agent_id, lead.id);
    console.log(`[worker] agent=${lead.agent_id} opened ${lead.ref || lead.lead_key} via ${result.method}` +
      (charged ? ' (−1 credit)' : ' (not charged: balance was 0)'));
    return 'opened';
  }

  const error = (result.error || result.kind || 'unknown error').slice(0, 500);
  if (attempt >= config.maxAttempts) {
    run(`UPDATE leads SET status = 'failed', last_error = ? WHERE id = ?`, error, lead.id);
    notify(lead.agent_id, 'lead_failed',
      `Lead ${lead.ref || lead.url} could not be opened after ${attempt} tries (${error}). No credit was charged. ` +
      'You can retry it from the dashboard.');
    return 'failed';
  }
  const delayMin = config.retryDelaysMin[attempt - 1] ?? config.retryDelaysMin.at(-1);
  run(`UPDATE leads SET status = 'queued', last_error = ?, next_attempt_at = ? WHERE id = ?`,
    error, Date.now() + delayMin * 60e3, lead.id);
  console.log(`[worker] agent=${lead.agent_id} attempt ${attempt} failed (${error}); retrying in ${delayMin} min`);
  return 'retry';
}

export async function tick() {
  expireOld();
  const free = config.workerConcurrency - inFlight.size;
  if (free <= 0) return;
  // Oldest due lead per agent; one lead per agent at a time keeps credit
  // accounting simple and spreads work fairly between agents.
  const due = all(`SELECT * FROM leads WHERE status = 'queued' AND next_attempt_at <= ?
                   ORDER BY msg_ts ASC LIMIT 200`, Date.now());
  const picked = [];
  const agents = new Set();
  for (const l of due) {
    if (picked.length >= free) break;
    if (inFlight.has(l.agent_id) || agents.has(l.agent_id)) continue;
    agents.add(l.agent_id);
    picked.push(l);
  }
  await Promise.all(picked.map(async (l) => {
    inFlight.add(l.agent_id);
    try { await processLead(l); } catch (e) { console.error('[worker] error', e); }
    finally { inFlight.delete(l.agent_id); }
  }));
}

// Only one pass runs at a time, whether started by the timer or a kick.
let running = false;
let again = false;
async function loop() {
  if (running) { again = true; return; }
  running = true;
  try {
    do { again = false; await tick(); } while (again);
  } catch (e) { console.error('[worker] tick failed', e); }
  finally { running = false; }
}

export function startWorker() {
  recoverOnBoot();
  timer = setInterval(loop, config.workerIntervalMs);
  loop();
}

// Called when a new lead arrives or credits are added, so nobody waits for
// the next timer pass.
export function kickWorker() { loop(); }
export function stopWorker() { if (timer) clearInterval(timer); timer = null; }
