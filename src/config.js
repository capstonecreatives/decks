// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// All settings come from environment variables (see .env.example).
import path from 'node:path';

const env = process.env;
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(env.PORT, 3000),
  baseUrl: (env.BASE_URL || `http://localhost:${num(env.PORT, 3000)}`).replace(/\/+$/, ''),
  dataDir: path.resolve(env.DATA_DIR || './data'),

  // Credits
  signupCredits: num(env.SIGNUP_CREDITS, 100),
  lowCreditThreshold: num(env.LOW_CREDIT_THRESHOLD, 10),
  creditsPerLead: 1,

  // Leads
  maxLeadAgeHours: num(env.MAX_LEAD_AGE_HOURS, 48),
  maxAttempts: num(env.MAX_ATTEMPTS, 3),
  retryDelaysMin: [1, 5, 15],

  // How a lead link is opened: "http" (plain request), "browser" (headless
  // Chromium via Playwright) or "auto" (http first, browser if http could not
  // confirm the redirect to WhatsApp).
  openMode: env.OPEN_MODE || 'auto',
  openTimeoutMs: num(env.OPEN_TIMEOUT_MS, 20000),
  workerConcurrency: num(env.WORKER_CONCURRENCY, 3),
  workerIntervalMs: num(env.WORKER_INTERVAL_MS, 3000),

  // Email (optional). Without SMTP_URL, notifications are shown in the
  // dashboard only and email verification is skipped.
  // Email. Use ONE of: BREVO_API_KEY, RESEND_API_KEY (HTTP APIs, work on
  // Railway, which blocks SMTP on its cheaper plans) or SMTP_URL.
  brevoApiKey: env.BREVO_API_KEY || '',
  resendApiKey: env.RESEND_API_KEY || '',
  smtpUrl: env.SMTP_URL || '',
  // "Name <address>" or just an address. With Brevo it must be a sender you
  // verified in Brevo (Senders & IP); with Resend, an address on your domain.
  mailFrom: env.MAIL_FROM || 'Aura by Capstone Property <no-reply@localhost>',

  // New accounts need an admin's approval before they get credits or can link
  // WhatsApp. Set REQUIRE_APPROVAL=0 to let anyone start straight away.
  waMaxAdmin: Math.max(1, Number(env.WA_MAX_ADMIN || 10)),   // WhatsApp numbers the super admin may link
  requireApproval: env.REQUIRE_APPROVAL !== '0',

  // Days in charts and reports are counted in this time zone.
  timeZone: env.TIMEZONE || 'Asia/Qatar',

  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  cookieSecure: env.COOKIE_SECURE === '1',
  devTools: env.DEV_TOOLS === '1',
};
