// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Credits. The agents.credits column is the balance; credit_ledger records
// every change so the balance can always be explained line by line.
import { config } from './config.js';
import { one, run, tx } from './db.js';
import { notify } from './notify.js';

function writeLedger(agentId, delta, balanceAfter, reason, { leadId = null, note = null, by = null } = {}) {
  run(`INSERT INTO credit_ledger (agent_id, delta, balance_after, reason, lead_id, note, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?)`, agentId, delta, balanceAfter, reason, leadId, note, by, Date.now());
}

export function isUnlimited(agentId) {
  return !!one('SELECT unlimited FROM agents WHERE id = ?', agentId)?.unlimited;
}

export function getBalance(agentId) {
  return one('SELECT credits FROM agents WHERE id = ?', agentId)?.credits ?? 0;
}

// Signup bonus: given at most once per agent.
export function grantSignupBonus(agentId) {
  return tx(() => {
    const a = one('SELECT credits, signup_bonus_given FROM agents WHERE id = ?', agentId);
    if (!a || a.signup_bonus_given) return false;
    const bal = a.credits + config.signupCredits;
    run('UPDATE agents SET credits = ?, signup_bonus_given = 1, low_credit_warned = 0 WHERE id = ?', bal, agentId);
    writeLedger(agentId, config.signupCredits, bal, 'signup_bonus');
    return true;
  });
}

// The welcome credits are given once the account is both email-verified and
// approved by an admin (whichever happens last).
export function activateIfReady(agentId) {
  const a = one('SELECT approved, email_verified FROM agents WHERE id = ?', agentId);
  if (!a || !a.approved || !a.email_verified) return false;
  return grantSignupBonus(agentId);
}

// Admin adjustment. Positive = top-up, negative = deduction (never below 0).
export function adjustCredits(agentId, amount, { note = null, by = null } = {}) {
  amount = Math.trunc(Number(amount));
  if (!Number.isFinite(amount) || amount === 0) throw new Error('Amount must be a non-zero whole number');
  const result = tx(() => {
    const a = one('SELECT credits FROM agents WHERE id = ?', agentId);
    if (!a) throw new Error('Agent not found');
    const delta = amount < 0 ? -Math.min(a.credits, -amount) : amount;
    const bal = a.credits + delta;
    run('UPDATE agents SET credits = ? WHERE id = ?', bal, agentId);
    if (bal > config.lowCreditThreshold) run('UPDATE agents SET low_credit_warned = 0 WHERE id = ?', agentId);
    writeLedger(agentId, delta, bal, delta >= 0 ? 'admin_topup' : 'admin_deduct', { note, by });
    return { delta, balance: bal };
  });
  return result;
}

// Charge for one opened lead. Called only after the lead was opened
// successfully, so a failed open never costs anything. Returns false if the
// balance was already 0 (e.g. an admin removed credits mid-open).
export function chargeForLead(agentId, leadId) {
  if (isUnlimited(agentId)) return true;   // unlimited accounts are never charged
  const charged = tx(() => {
    const r = run('UPDATE agents SET credits = credits - ? WHERE id = ? AND credits >= ?',
      config.creditsPerLead, agentId, config.creditsPerLead);
    if (r.changes !== 1) return false;
    const bal = getBalance(agentId);
    writeLedger(agentId, -config.creditsPerLead, bal, 'lead_opened', { leadId });
    run('UPDATE leads SET charged = ? WHERE id = ?', config.creditsPerLead, leadId);
    return true;
  });
  if (charged) checkLowBalance(agentId);
  return charged;
}

function checkLowBalance(agentId) {
  const a = one('SELECT credits, low_credit_warned FROM agents WHERE id = ?', agentId);
  if (!a) return;
  if (a.credits === 0) {
    notify(agentId, 'no_credits',
      'You have 0 credits. New leads will be held (for up to ' + config.maxLeadAgeHours +
      'h) and opened automatically once you top up.');
    run('UPDATE agents SET low_credit_warned = 1 WHERE id = ?', agentId);
  } else if (a.credits <= config.lowCreditThreshold && !a.low_credit_warned) {
    notify(agentId, 'low_credits', `Only ${a.credits} credits left. Top up to keep leads opening.`);
    run('UPDATE agents SET low_credit_warned = 1 WHERE id = ?', agentId);
  }
}
