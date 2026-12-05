// In-app notifications, plus email when SMTP_URL is configured.
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { one, run } from './db.js';

let transport = null;
function mailer() {
  if (!config.smtpUrl) return null;
  if (!transport) transport = nodemailer.createTransport(config.smtpUrl);
  return transport;
}

export async function sendEmail(to, subject, text) {
  const t = mailer();
  if (!t) {
    console.log(`[mail disabled] to=${to} subject="${subject}"`);
    return false;
  }
  try {
    await t.sendMail({ from: config.mailFrom, to, subject, text });
    return true;
  } catch (e) {
    console.error('[mail] send failed:', e.message);
    return false;
  }
}

const SUBJECTS = {
  low_credits: 'Your PF Lead Opener credits are running low',
  no_credits: 'PF Lead Opener paused: no credits left',
  wa_logged_out: 'PF Lead Opener: WhatsApp disconnected — scan the QR again',
  lead_failed: 'PF Lead Opener: a lead could not be opened',
};

export function notify(agentId, kind, message, { email = true } = {}) {
  run('INSERT INTO notifications (agent_id, kind, message, created_at) VALUES (?,?,?,?)',
    agentId, kind, message, Date.now());
  console.log(`[notify] agent=${agentId} ${kind}: ${message}`);
  if (email) {
    const agent = one('SELECT email FROM agents WHERE id = ?', agentId);
    if (agent) {
      sendEmail(agent.email, SUBJECTS[kind] || 'PF Lead Opener',
        `${message}\n\nOpen your dashboard: ${config.baseUrl}/dashboard`).catch(() => {});
    }
  }
}
