// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// In-app notifications, plus email when an email provider is configured.
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { one, run } from './db.js';

export const emailEnabled = () => !!(config.brevoApiKey || config.resendApiKey || config.smtpUrl);

function parseFrom(from) {
  const m = String(from).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, ''), email: m[2] } : { name: '', email: String(from).trim() };
}

async function postJson(url, headers, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

let smtp = null;
let testTransport = null;          // tests capture mail here
export function setMailTransport(fn) { testTransport = fn; }

async function deliver({ to, subject, text }) {
  if (testTransport) return testTransport({ to, subject, text });
  const from = parseFrom(config.mailFrom);
  if (config.brevoApiKey) {
    return postJson('https://api.brevo.com/v3/smtp/email', { 'api-key': config.brevoApiKey }, {
      sender: { email: from.email, ...(from.name ? { name: from.name } : {}) },
      to: [{ email: to }], subject, textContent: text,
    });
  }
  if (config.resendApiKey) {
    return postJson('https://api.resend.com/emails', { Authorization: `Bearer ${config.resendApiKey}` },
      { from: config.mailFrom, to: [to], subject, text });
  }
  if (!smtp) smtp = nodemailer.createTransport(config.smtpUrl);
  return smtp.sendMail({ from: config.mailFrom, to, subject, text });
}

export async function sendEmail(to, subject, text) {
  if (!emailEnabled() && !testTransport) {
    console.log(`[mail disabled] to=${to} subject="${subject}"`);
    return false;
  }
  try {
    await deliver({ to, subject, text: `${text}\n\n— Aura by Capstone Property` });
    return true;
  } catch (e) {
    console.error('[mail] send failed:', e.message);
    return false;
  }
}

const SUBJECTS = {
  low_credits: 'Your Aura credits are running low',
  no_credits: 'Aura paused: no credits left',
  wa_logged_out: 'Aura: WhatsApp disconnected — scan the QR again',
  lead_failed: 'Aura: a lead could not be opened',
  new_signup: 'Aura: new sign-up waiting for approval',
  approved: 'Your Aura account is approved',
  suspended: 'Your Aura account was suspended',
};

export function notify(agentId, kind, message, { email = true } = {}) {
  run('INSERT INTO notifications (agent_id, kind, message, created_at) VALUES (?,?,?,?)',
    agentId, kind, message, Date.now());
  console.log(`[notify] agent=${agentId} ${kind}: ${message}`);
  if (email) {
    const agent = one('SELECT email FROM agents WHERE id = ?', agentId);
    if (agent) {
      sendEmail(agent.email, SUBJECTS[kind] || 'Aura',
        `${message}\n\nOpen your dashboard: ${config.baseUrl}/dashboard`).catch(() => {});
    }
  }
}
