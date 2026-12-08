// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// HTTP routes. Separate from server.js so tests can build the app without
// starting WhatsApp or the worker.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { all, one, run } from './db.js';
import {
  completePasswordReset, createPasswordReset, createSession, destroySession, findPasswordReset, hashPassword,
  loadAgent, loginRateLimited, randomToken, readablePassword,
  requireAdmin, requireAgent, sessionCookie, verifyPassword,
} from './auth.js';
import { activateIfReady, adjustCredits } from './credits.js';
import { isSuperAdminEmail } from './roles.js';
import { agentDetail, dayStart, overview, rangeOf, report, searchLeads } from './analytics.js';
import { ingestMessage, leadStats, listLeads, releaseWaitingLeads, retryLead, setOpener, startFresh } from './leads.js';
import { emailEnabled, notify, sendEmail } from './notify.js';
import { companyByInvite, createCompany, deleteCompany, extraNumberError, getCompany, listCompanies, newInviteLink, seatError, setAgentCompany, setMainContact, updateCompany } from './companies.js';
import { accountsOf, createAccount, deleteAccount, getAccount, maxAccounts, moveAccount, renameAccount } from './wa-accounts.js';
import { addTracked, listTracker, removeTracked, trackerSummary, updateTracked, MANUAL } from './tracker.js';
import { adminAccountsPage, adminAgentPage, adminCompaniesPage, adminTrackerPage, adminLeadsPage, adminPage, agentsPage, creditsPage, leadsPage, dashboardPage, forgotPage, loginPage, registerPage, resetPage } from './views.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

// whatsapp + worker are injected so tests can use fakes.
export function buildApp({ wa, kickWorker = () => {} }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);   // behind Railway/Render/nginx: real client IP for the login limiter
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.use(express.static(publicDir, { maxAge: '1h' }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use(loadAgent);

  // API writes must be JSON: a cross-site HTML form cannot send that, which
  // (with SameSite=Lax cookies) protects against CSRF.
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send JSON' });
    }
    next();
  });

  const publicAgent = (a) => ({
    id: a.id, name: a.name, email: a.email, phone: a.phone, credits: a.credits,
    is_admin: !!a.is_admin, email_verified: !!a.email_verified, approved: !!a.approved, unlimited: !!a.unlimited,
    opener_on: !!a.opener_on,
    wa_status: a.wa_status, wa_phone: a.wa_phone, wa_connected_at: a.wa_connected_at,
  });

  // An account's WhatsApp numbers, with the live state (QR code, last error).
  const waAccounts = (agentId) => accountsOf(agentId).map((a) => {
    const live = wa.getState(a.id) || {};
    return { id: a.id, label: a.label, phone: a.phone, connected_at: a.connected_at,
      status: live.status || a.status, qr: live.qr || null, lastError: live.lastError || null };
  });
  const disconnectAll = async (agentId) => { for (const a of accountsOf(agentId)) await wa.disconnect(a.id); };

  // ---------- pages ----------
  app.get('/', (req, res) => res.redirect(req.agent ? '/dashboard' : '/login'));
  app.get('/login', (req, res) => (req.agent ? res.redirect('/dashboard') :
    res.send(loginPage({ notice: req.query.registered ? 'Account created. Log in to continue.' :
      req.query.verified ? 'Email verified — your free credits are in your account.' :
        req.query.reset ? 'Password changed. Log in with your new password.' : '' }))));

  // ---------- forgot / reset password ----------
  app.get('/forgot', (req, res) => res.send(forgotPage({ enabled: emailEnabled() })));

  app.post('/forgot', async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!emailEnabled()) return res.status(503).send(forgotPage({ enabled: false }));
    if (loginRateLimited(`forgot|${req.ip}|${email}`)) {
      return res.status(429).send(forgotPage({ error: 'Too many requests. Try again in 15 minutes.', email }));
    }
    // Same answer whether or not the account exists, so this page can't be
    // used to find out who is registered.
    const done = forgotPage({ notice: 'If that email has an account, a reset link is on its way. ' +
      'It works for 1 hour. Check your spam folder too.' });
    const a = one('SELECT id, name FROM agents WHERE email = ?', email);
    if (a) {
      const token = createPasswordReset(a.id);
      await sendEmail(email, 'Reset your Aura password',
        `Hi ${a.name},\n\nSomeone (hopefully you) asked to reset your Aura password.\n` +
        `Set a new one here (link works for 1 hour, once):\n${config.baseUrl}/reset?token=${token}\n\n` +
        "If you didn't ask for this, ignore this email; your password stays the same.\n");
      console.log(`[auth] password reset requested for agent=${a.id}`);
    }
    res.send(done);
  });

  app.get('/reset', (req, res) => {
    const token = String(req.query.token || '');
    if (!findPasswordReset(token)) {
      return res.status(400).send(forgotPage({ enabled: emailEnabled(),
        error: 'That reset link is invalid, already used or expired. Ask for a new one below.' }));
    }
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.send(resetPage({ token }));
  });

  app.post('/reset', (req, res) => {
    const token = String(req.body.token || '');
    const pw = String(req.body.password || '');
    if (pw.length < 8) return res.status(400).send(resetPage({ token, error: 'Password must be at least 8 characters.' }));
    if (pw !== String(req.body.password2 || '')) return res.status(400).send(resetPage({ token, error: 'The two passwords do not match.' }));
    const agentId = completePasswordReset(token, pw);
    if (!agentId) {
      return res.status(400).send(forgotPage({ enabled: emailEnabled(),
        error: 'That reset link is invalid, already used or expired. Ask for a new one below.' }));
    }
    console.log(`[auth] password reset completed for agent=${agentId}`);
    res.setHeader('Set-Cookie', sessionCookie('', 0));
    res.redirect('/login?reset=1');
  });
  // ?c=<code>: a company's sign-up link. The agent joins that company.
  app.get('/register', (req, res) => {
    const code = String(req.query.c || '');
    const company = companyByInvite(code);
    const error = code && !company ? 'This sign-up link is no longer valid. Ask your manager for the current link.'
      : company && company.used >= company.max_agents ? `${company.name} has no free agent seats right now. Ask your manager.` : undefined;
    res.send(registerPage({ bonus: config.signupCredits, company, error }));
  });

  app.post('/register', async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    const values = { name, email, phone };
    const code = String(req.body.company || '');
    const company = companyByInvite(code);
    const fail = (error) => res.status(400).send(registerPage({ error, values, bonus: config.signupCredits, company }));
    if (code && !company) return fail('This sign-up link is no longer valid. Ask your manager for the current link.');
    if (!name || !email || !phone) return fail('Please fill in every field.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('That email address does not look right.');
    if (password.length < 8) return fail('Password must be at least 8 characters.');
    if (!req.body.accept) return fail('Please tick the box to confirm you understand how WhatsApp is linked.');
    if (one('SELECT id FROM agents WHERE email = ?', email)) return fail('An account with that email already exists.');
    if (company && seatError(company.id)) return fail(`${company.name} has no free agent seats right now. Ask your manager.`);

    // Super admin = an email in ADMIN_EMAILS. Only when that is not set (local
    // development) does the first account to register become the admin.
    const isAdmin = config.adminEmails.length ? isSuperAdminEmail(email) : !one('SELECT id FROM agents LIMIT 1');
    const needsVerify = emailEnabled();
    const token = needsVerify ? randomToken(24) : null;
    const approved = isAdmin || !config.requireApproval;
    const r = run(`INSERT INTO agents (name, email, phone, password_hash, is_admin, email_verified, verify_token, approved, unlimited, company_id)
                   VALUES (?,?,?,?,?,?,?,?,?,?)`, name, email, phone, hashPassword(password), isAdmin ? 1 : 0,
    needsVerify && !isAdmin ? 0 : 1, token, approved ? 1 : 0, isAdmin ? 1 : 0, company && !isAdmin ? company.id : null);
    const id = Number(r.lastInsertRowid);
    if (!approved) {
      for (const admin of all('SELECT id FROM agents WHERE is_admin = 1')) {
        notify(admin.id, 'new_signup', `New sign-up waiting for approval: ${name} (${email}, ${phone})${company ? ` for ${company.name}` : ''}. ` +
          'Approve or ignore it on the Admin page.');
      }
    }
    if (needsVerify) {
      await sendEmail(email, 'Verify your Aura account',
        `Hi ${name},\n\nConfirm your email to receive your ${config.signupCredits} free credits:\n` +
        `${config.baseUrl}/verify?token=${token}\n`);
    } else {
      activateIfReady(id);
    }
    res.setHeader('Set-Cookie', sessionCookie(createSession(id)));
    res.redirect('/dashboard');
  });

  app.get('/verify', (req, res) => {
    const a = one('SELECT id FROM agents WHERE verify_token = ?', String(req.query.token || ''));
    if (!a) return res.status(400).send(loginPage({ error: 'That verification link is invalid or was already used.' }));
    run('UPDATE agents SET email_verified = 1, verify_token = NULL WHERE id = ?', a.id);
    activateIfReady(a.id);
    res.redirect('/login?verified=1');
  });

  app.post('/login', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (loginRateLimited(`${req.ip}|${email}`)) {
      return res.status(429).send(loginPage({ error: 'Too many attempts. Try again in 15 minutes.', email }));
    }
    const a = one('SELECT * FROM agents WHERE email = ?', email);
    if (!a || !verifyPassword(String(req.body.password || ''), a.password_hash)) {
      return res.status(401).send(loginPage({ error: 'Wrong email or password.', email }));
    }
    res.setHeader('Set-Cookie', sessionCookie(createSession(a.id)));
    res.redirect('/dashboard');
  });

  app.post('/logout', (req, res) => {
    destroySession(req.sessionToken);
    res.setHeader('Set-Cookie', sessionCookie('', 0));
    res.redirect('/login');
  });

  // _multi: may hold several WhatsApp numbers (super admin, company main contact) — the menu says "Agents".
  const pageFor = (view) => (req, res) => res.send(view({ ...req.agent, _multi: maxAccounts(req.agent) > 1, __dev: config.devTools }));
  app.get('/dashboard', requireAgent, pageFor(dashboardPage));
  app.get('/agents', requireAgent, pageFor(agentsPage));
  app.get('/leads', requireAgent, pageFor(leadsPage));
  app.get('/credits', requireAgent, pageFor(creditsPage));
  app.get('/admin', requireAgent, requireAdmin, pageFor(adminPage));
  app.get('/admin/accounts', requireAgent, requireAdmin, pageFor(adminAccountsPage));
  app.get('/admin/leads', requireAgent, requireAdmin, pageFor(adminLeadsPage));
  app.get('/admin/companies', requireAgent, requireAdmin, pageFor(adminCompaniesPage));
  app.get('/admin/tracker', requireAgent, requireAdmin, pageFor(adminTrackerPage));
  app.get('/admin/agents/:id', requireAgent, requireAdmin, (req, res) => {
    const a = one('SELECT id, name FROM agents WHERE id = ?', Number(req.params.id));
    if (!a) return res.status(404).send('No such agent');
    res.send(adminAgentPage(req.agent, a.id, a.name));
  });

  // CSV of leads. Agents get their own; the super admin can export any agent
  // (?agent=ID) or everyone (/admin/leads.csv).
  function sendLeadsCsv(res, rows, filename, withAgent) {
    const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
    const iso = (ms) => (ms ? new Date(ms).toISOString() : '');
    const head = (withAgent ? 'agent,agent_email,' : '') +
      'whatsapp_number,received_at,message_sent_at,opened_at,reference,title,status,credits_charged,lead_link,error';
    const csv = [head].concat(rows.map((l) => [...(withAgent ? [l.agent_name, l.agent_email] : []),
      [l.wa_label, l.wa_phone ? '+' + l.wa_phone : ''].filter(Boolean).join(' '),
      iso(l.received_at), iso(l.msg_ts), iso(l.opened_at), l.ref, l.title, l.status,
      l.charged, l.url, l.last_error].map(cell).join(','))).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }
  // 20 rows per page for every list.
  const PER_PAGE = 20;
  const paging = (page, total) => {
    const pages = Math.max(1, Math.ceil(total / PER_PAGE));
    const p = Math.min(pages, Math.max(1, Number.parseInt(page, 10) || 1));
    return { page: p, offset: (p - 1) * PER_PAGE };
  };
  const pagedLeads = (filters, page) => {
    const total = searchLeads(filters, 0).summary.total;
    const pg = paging(page, total);
    const r = searchLeads(filters, PER_PAGE, pg.offset);
    return { ...r, page: pg.page, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
  };

  // Filters shared by the lists and the CSV downloads: ?number=&status=&from=&to=&q=
  const filtersOf = (query) => ({ number: String(query.number || ''), status: String(query.status || ''),
    from: String(query.from || ''), to: String(query.to || ''), q: String(query.q || '') });
  const csvName = (base, f) => `${base}${f.from ? '-from-' + f.from : ''}${f.to ? '-to-' + f.to : ''}.csv`.replace(/[^\w.-]/g, '');
  app.get('/leads.csv', requireAgent, (req, res) => {
    const f = filtersOf(req.query);
    sendLeadsCsv(res, searchLeads({ ...f, agentId: req.agent.id }, 100000).rows, csvName('aura-leads', f), false);
  });
  app.get('/admin/leads.csv', requireAgent, requireAdmin, (req, res) => {
    const f = filtersOf(req.query);
    const agentId = req.query.agent ? Number(req.query.agent) : null;
    sendLeadsCsv(res, searchLeads({ ...f, agentId }, 100000).rows, csvName(agentId ? `aura-leads-agent-${agentId}` : 'aura-leads-all', f), true);
  });

  // ---------- agent API ----------
  app.get('/api/me', requireAgent, (req, res) => {
    const unread = one('SELECT COUNT(*) n FROM notifications WHERE agent_id = ? AND read_at IS NULL', req.agent.id).n;
    const accounts = waAccounts(req.agent.id);
    res.json({ agent: publicAgent(req.agent), stats: leadStats(req.agent.id), unread,
      wa: { status: req.agent.wa_status, accounts, max: maxAccounts(req.agent), can_move: !!req.agent.is_admin } });
  });

  // Lead statistics for the chosen days (default: last 30), with leads per WhatsApp number.
  app.get('/api/stats', requireAgent, (req, res) => res.json(report({ agentId: req.agent.id,
    from: String(req.query.from || ''), to: String(req.query.to || ''), withNumbers: true })));

  app.get('/api/leads', requireAgent, (req, res) => {
    res.json(pagedLeads({ ...filtersOf(req.query), agentId: req.agent.id }, req.query.page));
  });

  // Credit history, 20 per page, optional from/to days.
  app.get('/api/ledger', requireAgent, (req, res) => {
    const w = ['l.agent_id = ?'];
    const p = [req.agent.id];
    const f = dayStart(String(req.query.from || ''));
    const t = dayStart(String(req.query.to || ''));
    if (f != null) { w.push('l.created_at >= ?'); p.push(f); }
    if (t != null) { w.push('l.created_at < ?'); p.push(rangeOf({ from: req.query.to, to: req.query.to }).end); }
    const where = 'WHERE ' + w.join(' AND ');
    const s = one(`SELECT COUNT(*) AS total, -SUM(CASE WHEN delta < 0 THEN delta ELSE 0 END) AS used,
        SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) AS added, SUM(reason = 'lead_opened') AS leads
      FROM credit_ledger l ${where}`, ...p);
    for (const k of Object.keys(s)) s[k] = s[k] || 0;
    const { page, offset } = paging(req.query.page, s.total);
    const rows = all(`SELECT l.*, d.ref AS lead_ref FROM credit_ledger l LEFT JOIN leads d ON d.id = l.lead_id
                  ${where} ORDER BY l.id DESC LIMIT ? OFFSET ?`, ...p, PER_PAGE, offset);
    res.json({ rows, summary: s, page, pages: Math.max(1, Math.ceil(s.total / PER_PAGE)) });
  });

  app.get('/api/notifications', requireAgent, (req, res) => {
    res.json(all('SELECT * FROM notifications WHERE agent_id = ? ORDER BY id DESC LIMIT 30', req.agent.id));
  });
  app.post('/api/notifications/read', requireAgent, (req, res) => {
    run('UPDATE notifications SET read_at = ? WHERE agent_id = ? AND read_at IS NULL', Date.now(), req.agent.id);
    res.json({ ok: true });
  });

  // ---------- WhatsApp numbers ----------
  const canLink = (req, res) => {
    if (!req.agent.email_verified) { res.status(403).json({ error: 'Verify your email first.' }); return false; }
    if (!req.agent.approved) { res.status(403).json({ error: 'Your account is waiting for admin approval.' }); return false; }
    return true;
  };
  const startLink = async (res, accId) => {
    try { res.json({ id: accId, status: await wa.connect(accId) }); }
    catch (e) { console.error(e); res.status(500).json({ error: 'Could not start WhatsApp: ' + e.message }); }
  };
  // Only the owner's own numbers (also when the super admin is logged in as them).
  const ownAccount = (req, res) => {
    const a = getAccount(Number(req.params.acc));
    if (!a || a.agent_id !== req.agent.id) { res.status(404).json({ error: 'WhatsApp number not found' }); return null; }
    return a;
  };

  // Add a number and show its QR code. Agents: 1 number; super admin: several.
  app.post('/api/whatsapp/accounts', requireAgent, async (req, res) => {
    if (!canLink(req, res)) return;
    // Company seats first: that message says how to get more.
    const seat = extraNumberError(req.agent.id);
    if (seat) return res.status(400).json({ error: seat });
    const max = maxAccounts(req.agent);
    if (accountsOf(req.agent.id).length >= max) {
      return res.status(400).json({ error: max === 1 ? 'You already have a WhatsApp number linked.' : `You can link up to ${max} WhatsApp numbers.` });
    }
    const id = createAccount(req.agent.id, req.body.label);
    console.log(`[wa] agent=${req.agent.id} added WhatsApp account=${id}`);
    await startLink(res, id);
  });
  app.post('/api/whatsapp/accounts/:acc/connect', requireAgent, async (req, res) => {
    if (!canLink(req, res)) return;
    const a = ownAccount(req, res); if (!a) return;
    await startLink(res, a.id);
  });
  app.post('/api/whatsapp/accounts/:acc/disconnect', requireAgent, async (req, res) => {
    const a = ownAccount(req, res); if (!a) return;
    await wa.disconnect(a.id);
    res.json({ ok: true });
  });
  app.post('/api/whatsapp/accounts/:acc/remove', requireAgent, async (req, res) => {
    const a = ownAccount(req, res); if (!a) return;
    await wa.disconnect(a.id);
    deleteAccount(a.id);
    console.log(`[wa] agent=${req.agent.id} removed WhatsApp account=${a.id}`);
    res.json({ ok: true });
  });
  app.post('/api/whatsapp/accounts/:acc/label', requireAgent, (req, res) => {
    const a = ownAccount(req, res); if (!a) return;
    renameAccount(a.id, req.body.label);
    res.json({ ok: true });
  });

  // Older one-number endpoints, kept so an open old page still works.
  app.post('/api/whatsapp/connect', requireAgent, async (req, res) => {
    if (!canLink(req, res)) return;
    const first = accountsOf(req.agent.id)[0];
    await startLink(res, first ? first.id : createAccount(req.agent.id));
  });
  app.post('/api/whatsapp/disconnect', requireAgent, async (req, res) => {
    await disconnectAll(req.agent.id);
    res.json({ ok: true });
  });

  app.post('/api/leads/:id/retry', requireAgent, (req, res) => {
    const ok = retryLead(req.agent.id, Number(req.params.id));
    if (ok) kickWorker();
    res.status(ok ? 200 : 404).json({ ok });
  });
  app.post('/api/opener', requireAgent, (req, res) => {
    if (typeof req.body.on !== 'boolean') return res.status(400).json({ error: 'Send {"on": true|false}' });
    const r = setOpener(req.agent.id, req.body.on);
    console.log(`[opener] agent=${req.agent.id} turned auto-open ${r.on ? 'ON' : 'OFF'}` +
      (req.impersonator ? ` (by super admin ${req.impersonator.id})` : ''));
    if (r.on) kickWorker();
    res.json(r);
  });

  app.post('/api/leads/start-fresh', requireAgent, (req, res) => {
    res.json({ skipped: startFresh(req.agent.id) });
  });

  // ---------- admin API ----------
  // ---------- companies (seats) ----------
  const withLink = (c) => c && { ...c, invite_url: `${config.baseUrl}/register?c=${c.invite_code}` };
  const companyCall = (fn) => (req, res) => {
    try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); }
  };
  // Onboarding tracker.
  app.get('/api/admin/tracker', requireAgent, requireAdmin, (req, res) => {
    const company = req.query.company ? Number(req.query.company) : null;
    res.json({
      rows: listTracker(company),
      summary: trackerSummary(company),
      statuses: MANUAL,
      companies: all('SELECT id, name FROM companies ORDER BY name'),
      numbers: all(`SELECT w.id, w.label, w.phone, w.status, a.email AS owner FROM wa_accounts w JOIN agents a ON a.id = w.agent_id ORDER BY a.email, w.id`),
    });
  });
  app.post('/api/admin/tracker', requireAgent, requireAdmin, companyCall((req) => ({ id: addTracked(req.body) })));
  app.post('/api/admin/tracker/:id', requireAgent, requireAdmin, companyCall((req) => updateTracked(Number(req.params.id), req.body)));
  app.post('/api/admin/tracker/:id/delete', requireAgent, requireAdmin, companyCall((req) => { removeTracked(Number(req.params.id)); return { ok: true }; }));
  app.get('/api/admin/companies', requireAgent, requireAdmin, (req, res) => res.json(listCompanies().map(withLink)));
  app.post('/api/admin/companies', requireAgent, requireAdmin, companyCall((req) => {
    const id = createCompany(req.body.name, req.body.max_agents);
    console.log(`[audit] super admin ${req.agent.id} created company ${id} (${req.body.max_agents} seats)`);
    return withLink(getCompany(id));
  }));
  app.post('/api/admin/companies/:id', requireAgent, requireAdmin, companyCall((req) => {
    const c = updateCompany(Number(req.params.id), { name: req.body.name, max_agents: req.body.max_agents });
    console.log(`[audit] super admin ${req.agent.id} updated company ${c.id}: ${c.max_agents} seats`);
    return withLink(c);
  }));
  app.post('/api/admin/companies/:id/new-link', requireAgent, requireAdmin, companyCall((req) => withLink(newInviteLink(Number(req.params.id)))));
  app.post('/api/admin/companies/:id/delete', requireAgent, requireAdmin, companyCall((req) => {
    deleteCompany(Number(req.params.id));
    return { ok: true };
  }));
  app.post('/api/admin/companies/:id/contact', requireAgent, requireAdmin, companyCall((req) => {
    const id = setMainContact(Number(req.params.id), req.body.email);
    console.log(`[audit] super admin ${req.agent.id} set main contact of company ${req.params.id} to agent ${id}`);
    return { ok: true, agent_id: id };
  }));

  // Hand a linked WhatsApp number to another account (no new QR scan). New
  // leads from it go to that account; leads already received stay where they are.
  app.post('/api/admin/wa-accounts/:acc/move', requireAgent, requireAdmin, async (req, res) => {
    const acc = getAccount(Number(req.params.acc));
    if (!acc) return res.status(404).json({ error: 'WhatsApp number not found' });
    const email = String(req.body.email || '').trim().toLowerCase();
    const to = one('SELECT * FROM agents WHERE email = ?', email);
    if (!to) return res.status(400).json({ error: `No account with ${email || 'that email'}. They need to register first.` });
    if (to.id === acc.agent_id) return res.status(400).json({ error: 'That number already belongs to this account.' });
    if (!to.approved) return res.status(400).json({ error: `${to.name}'s account is not approved yet.` });
    const max = maxAccounts(to);
    if (accountsOf(to.id).length >= max) {
      return res.status(400).json({ error: max === 1
        ? `${to.name} can only have 1 WhatsApp number. Make them a company's main contact (Companies page) to allow several.`
        : `${to.name} already has ${max} WhatsApp numbers.` });
    }
    const seat = extraNumberError(to.id);
    if (seat) return res.status(400).json({ error: seat });
    moveAccount(acc.id, to.id);
    try { await wa.restart?.(acc.id); } catch (e) { console.error('[wa] restart after move failed', e); }
    console.log(`[audit] super admin ${req.agent.id} moved WhatsApp account=${acc.id} from agent ${acc.agent_id} to agent ${to.id}`);
    res.json({ ok: true, to: { id: to.id, name: to.name, email: to.email } });
  });

  app.post('/api/admin/agents/:id/company', requireAgent, requireAdmin, companyCall((req) => {
    setAgentCompany(Number(req.params.id), req.body.company_id ? Number(req.body.company_id) : null);
    return { ok: true };
  }));

  app.get('/api/admin/agents', requireAgent, requireAdmin, (req, res) => {
    res.json(all(`SELECT a.id, a.name, a.email, a.phone, a.credits, a.is_admin, a.email_verified, a.approved, a.unlimited, a.opener_on,
        a.wa_status, a.wa_phone, a.created_at, a.company_id, c.name AS company_name,
        SUM(l.status = 'opened') AS opened, SUM(l.status = 'waiting_credits') AS waiting,
        SUM(l.status = 'failed') AS failed
      FROM agents a LEFT JOIN leads l ON l.agent_id = a.id LEFT JOIN companies c ON c.id = a.company_id
      GROUP BY a.id ORDER BY a.approved ASC, a.id DESC`));
  });

  // Approve: the agent gets the welcome credits (once) and can link WhatsApp.
  app.post('/api/admin/agents/:id/approve', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const a = one('SELECT id, company_id FROM agents WHERE id = ?', id);
    if (!a) return res.status(404).json({ error: 'Agent not found' });
    const full = a.company_id ? seatError(a.company_id, id) : null;
    if (full) return res.status(400).json({ error: `${full} Raise the company's limit or move the agent first.` });
    run('UPDATE agents SET approved = 1 WHERE id = ?', id);
    const credited = activateIfReady(id);
    notify(id, 'approved', 'Your account has been approved' +
      (credited ? ` and ${config.signupCredits} credits were added` : '') + '. You can now connect WhatsApp.');
    res.json({ ok: true, credited });
  });

  // Suspend: unlinks WhatsApp and stops lead opening. Credits are kept.
  app.post('/api/admin/agents/:id/suspend', requireAgent, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.agent.id) return res.status(400).json({ error: 'You cannot suspend yourself.' });
    const a = one('SELECT is_admin FROM agents WHERE id = ?', id);
    if (!a) return res.status(404).json({ error: 'Agent not found' });
    if (a.is_admin) return res.status(400).json({ error: 'The super admin cannot be suspended.' });
    run('UPDATE agents SET approved = 0 WHERE id = ?', id);
    run(`UPDATE leads SET status = 'skipped', last_error = 'Account suspended'
         WHERE agent_id = ? AND status IN ('queued','waiting_credits')`, id);
    await disconnectAll(id);
    notify(id, 'suspended', 'Your account was suspended by an admin. Leads are no longer being opened.');
    res.json({ ok: true });
  });

  // Unlimited credits on/off. Turning it on releases any leads that were
  // waiting for credits.
  app.post('/api/admin/agents/:id/unlimited', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!one('SELECT id FROM agents WHERE id = ?', id)) return res.status(404).json({ error: 'Agent not found' });
    const on = !!req.body.on;
    run('UPDATE agents SET unlimited = ? WHERE id = ?', on ? 1 : 0, id);
    const released = on ? releaseWaitingLeads(id) : { released: 0, expired: 0 };
    if (released.released) kickWorker();
    notify(id, 'credits', on ? 'You now have unlimited credits: every lead is opened and nothing is charged.'
      : 'Unlimited credits were turned off. Leads now use your credit balance again.', { email: false });
    res.json({ ok: true, unlimited: on, ...released });
  });

  // "Log in as": the super admin opens the agent's own account. The original
  // admin session is kept; "Back to super admin" ends this one.
  app.post('/admin/agents/:id/login-as', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const a = one('SELECT id, name, is_admin FROM agents WHERE id = ?', id);
    if (!a) return res.status(404).send('No such agent');
    if (a.is_admin) return res.status(400).send('That is a super admin account.');
    const token = createSession(id, { impersonatorId: req.agent.id });
    console.log(`[audit] super admin ${req.agent.id} logged in as agent ${id}`);
    res.setHeader('Set-Cookie', [sessionCookie(token, 2 * 3600), `sid_admin=${req.sessionToken}; Path=/admin/return; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}` + (config.cookieSecure ? '; Secure' : '')]);
    res.redirect('/dashboard');
  });

  app.post('/admin/return', (req, res) => {
    const adminToken = (req.headers.cookie || '').match(/(?:^|;\s*)sid_admin=([a-f0-9]+)/)?.[1];
    if (req.impersonator) {
      console.log(`[audit] super admin ${req.impersonator.id} left agent ${req.agent.id}'s account`);
      destroySession(req.sessionToken);
    }
    const admin = adminToken && one(`SELECT a.id FROM sessions s JOIN agents a ON a.id = s.agent_id
      WHERE s.token = ? AND s.expires_at > ? AND a.is_admin = 1 AND s.impersonator_id IS NULL`, adminToken, Date.now());
    res.setHeader('Set-Cookie', [sessionCookie(admin ? adminToken : '', admin ? 30 * 86400 : 0),
      'sid_admin=; Path=/admin/return; HttpOnly; SameSite=Lax; Max-Age=0']);
    res.redirect(admin ? (req.agent ? `/admin/agents/${req.agent.id}` : '/admin') : '/login');
  });

  // Manual password reset by the super admin: returns a temporary password
  // to pass on to the agent, and logs the agent out everywhere.
  app.post('/api/admin/agents/:id/reset-password', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const a = one('SELECT id, name, email FROM agents WHERE id = ?', id);
    if (!a) return res.status(404).json({ error: 'Agent not found' });
    if (id === req.agent.id) return res.status(400).json({ error: 'Change your own password from the login page instead.' });
    const temp = readablePassword();
    run('UPDATE agents SET password_hash = ? WHERE id = ?', hashPassword(temp), id);
    run('DELETE FROM sessions WHERE agent_id = ?', id);
    console.log(`[auth] super admin ${req.agent.id} reset the password of agent ${id}`);
    res.json({ ok: true, email: a.email, password: temp });
  });

  app.get('/api/admin/overview', requireAgent, requireAdmin, (req, res) => res.json({ ...overview(), tracker: trackerSummary(),
    report: report({ from: String(req.query.from || ''), to: String(req.query.to || ''), withTop: true }) }));

  app.get('/api/admin/leads', requireAgent, requireAdmin, (req, res) => {
    res.json(pagedLeads({ ...filtersOf(req.query), agentId: req.query.agent ? Number(req.query.agent) : null }, req.query.page));
  });

  // Everything about one account: profile, stats, leads, credit history, alerts.
  app.get('/api/admin/agents/:id', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const d = agentDetail(id);
    if (!d) return res.status(404).json({ error: 'Agent not found' });
    d.wa_accounts = waAccounts(id).map(({ qr, ...a }) => a);
    d.companies = listCompanies().map(({ id: cid, name, max_agents, used }) => ({ id: cid, name, max_agents, used }));
    d.ledger = all(`SELECT l.*, d.ref AS lead_ref FROM credit_ledger l LEFT JOIN leads d ON d.id = l.lead_id
                    WHERE l.agent_id = ? ORDER BY l.id DESC LIMIT 300`, id);
    d.notifications = all('SELECT * FROM notifications WHERE agent_id = ? ORDER BY id DESC LIMIT 50', id);
    d.recent_leads = listLeads(id, { limit: 300 });
    res.json(d);
  });

  app.post('/api/admin/agents/:id/credits', requireAgent, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    try {
      const r = adjustCredits(id, req.body.amount, { note: String(req.body.note || '').slice(0, 200) || null, by: req.agent.id });
      const released = r.delta > 0 ? releaseWaitingLeads(id) : { released: 0, expired: 0 };
      if (released.released) kickWorker();
      res.json({ ...r, ...released });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });

  // ---------- dev tools (DEV_TOOLS=1 only) ----------
  if (config.devTools) {
    app.post('/api/dev/simulate', requireAgent, (req, res) => {
      const created = ingestMessage(req.agent.id, {
        message: String(req.body.text || ''),
        timestampMs: Date.now() - Number(req.body.minutesAgo || 0) * 60e3,
        sender: 'Property Finder QA (simulated)',
      });
      if (created.length) kickWorker();
      res.json({ created });
    });
  }

  app.use((err, req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });
  return app;
}
