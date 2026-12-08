import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pflo-'));
process.env.DEV_TOOLS = '1';
process.env.OPEN_MODE = 'http';
process.env.OPEN_TIMEOUT_MS = '8000';

const { openDb, one, run, all } = await import('../src/db.js');
const { extractLeads, ingestMessage, leadKey, releaseWaitingLeads } = await import('../src/leads.js');
const credits = await import('../src/credits.js');
const worker = await import('../src/worker.js');
const opener = await import('../src/opener.js');
const { buildApp } = await import('../src/app.js');
const { hashPassword } = await import('../src/auth.js');

before(() => openDb(':memory:'));

function makeAgent(email = `a${Math.random()}@x.com`, credits0 = 0) {
  const r = run('INSERT INTO agents (name,email,phone,password_hash,email_verified,approved,credits) VALUES (?,?,?,?,1,1,?)',
    'Test', email, '+974', hashPassword('password1'), credits0);
  return Number(r.lastInsertRowid);
}

// ---------------- lead extraction ----------------
test('extracts lead link, reference and title from a plain text message', () => {
  const msg = 'You have a new lead!\nReference number: QA-12345\nTitle: 2 Bedroom in The Pearl\n' +
    'Respond: https://www.propertyfinder.qa/leads/abc123?utm=wa.';
  const [l] = extractLeads(msg);
  assert.equal(l.url, 'https://www.propertyfinder.qa/leads/abc123?utm=wa');
  assert.equal(l.key, 'https://www.propertyfinder.qa/leads/abc123');
  assert.equal(l.ref, 'QA-12345');
  assert.equal(l.title, '2 Bedroom in The Pearl');
});

test('finds links hidden in template / button messages', () => {
  const msg = { templateMessage: { hydratedTemplate: {
    hydratedContentText: '*Reference number:* R-9 \nTitle: Villa',
    hydratedButtons: [{ urlButton: { displayText: 'Respond', url: 'https://propertyfinder.qa/en/leads/XYZ/' } }],
  } } };
  const leads = extractLeads(msg);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].key, 'https://propertyfinder.qa/en/leads/xyz');
  assert.equal(leads[0].ref, 'R-9');
});

test('ignores messages without PF lead links', () => {
  assert.deepEqual(extractLeads('hi, is the flat available? https://www.propertyfinder.qa/en/plp/buy/x.html'), []);
  assert.deepEqual(extractLeads('https://evil.com/propertyfinder.qa/leads/1'), []);
});

test('leadKey matches the userscript rule', () => {
  assert.equal(leadKey('https://www.propertyfinder.qa/leads/A1/?x=1#y'), 'https://www.propertyfinder.qa/leads/a1');
});

test('ingest dedupes and ignores leads older than 48h', () => {
  const id = makeAgent();
  const text = 'Reference number: D1 https://www.propertyfinder.qa/leads/dup1';
  assert.equal(ingestMessage(id, { message: text, timestampMs: Date.now() }).length, 1);
  assert.equal(ingestMessage(id, { message: text, timestampMs: Date.now() }).length, 0);
  assert.equal(ingestMessage(id, { message: 'https://www.propertyfinder.qa/leads/old1', timestampMs: Date.now() - 49 * 3600e3 }).length, 0);
});

// ---------------- credits ----------------
test('signup bonus is given exactly once and recorded in the ledger', () => {
  const id = makeAgent();
  assert.equal(credits.grantSignupBonus(id), true);
  assert.equal(credits.grantSignupBonus(id), false);
  assert.equal(credits.getBalance(id), 100);
  const l = all('SELECT * FROM credit_ledger WHERE agent_id = ?', id);
  assert.equal(l.length, 1);
  assert.equal(l[0].reason, 'signup_bonus');
});

test('admin deduction never takes the balance below zero', () => {
  const id = makeAgent(undefined, 3);
  const r = credits.adjustCredits(id, -10);
  assert.equal(r.balance, 0);
  assert.equal(r.delta, -3);
  assert.throws(() => credits.adjustCredits(id, 0));
});

// ---------------- worker ----------------
function leadRow(agentId, key) {
  return one('SELECT * FROM leads WHERE agent_id = ? AND lead_key = ?', agentId, key);
}

test('successful open charges exactly 1 credit', async () => {
  const id = makeAgent(undefined, 5);
  ingestMessage(id, { message: 'Reference number: W1 https://www.propertyfinder.qa/leads/w1', timestampMs: Date.now() });
  worker.setOpener(async () => ({ ok: true, finalUrl: 'https://wa.me/97400000000', method: 'http' }));
  await worker.processLead(leadRow(id, 'https://www.propertyfinder.qa/leads/w1'));
  const l = leadRow(id, 'https://www.propertyfinder.qa/leads/w1');
  assert.equal(l.status, 'opened');
  assert.equal(l.charged, 1);
  assert.equal(credits.getBalance(id), 4);
});

test('failed opens are retried and never charged', async () => {
  const id = makeAgent(undefined, 5);
  ingestMessage(id, { message: 'https://www.propertyfinder.qa/leads/f1', timestampMs: Date.now() });
  worker.setOpener(async () => ({ ok: false, error: 'HTTP 502' }));
  const key = 'https://www.propertyfinder.qa/leads/f1';
  assert.equal(await worker.processLead(leadRow(id, key)), 'retry');
  assert.ok(leadRow(id, key).next_attempt_at > Date.now());
  run(`UPDATE leads SET next_attempt_at = 0 WHERE lead_key = ?`, key);
  assert.equal(await worker.processLead(leadRow(id, key)), 'retry');
  assert.equal(await worker.processLead(leadRow(id, key)), 'failed');
  assert.equal(credits.getBalance(id), 5);
  assert.ok(one(`SELECT 1 FROM notifications WHERE agent_id = ? AND kind = 'lead_failed'`, id));
});

test('no credits: lead waits, then is released by a top-up', async () => {
  const id = makeAgent(undefined, 0);
  const key = 'https://www.propertyfinder.qa/leads/nc1';
  ingestMessage(id, { message: key, timestampMs: Date.now() });
  worker.setOpener(async () => ({ ok: true, method: 'http' }));
  assert.equal(await worker.processLead(leadRow(id, key)), 'waiting_credits');
  assert.ok(one(`SELECT 1 FROM notifications WHERE agent_id = ? AND kind = 'no_credits'`, id));
  credits.adjustCredits(id, 10);
  assert.deepEqual(releaseWaitingLeads(id), { released: 1, expired: 0 });
  assert.equal(await worker.processLead(leadRow(id, key)), 'opened');
  assert.equal(credits.getBalance(id), 9);
});

test('worker opens only one lead at a time per agent and stops at 0 credits', async () => {
  const id = makeAgent(undefined, 2);
  for (let i = 0; i < 4; i++) ingestMessage(id, { message: `https://www.propertyfinder.qa/leads/many${i}`, timestampMs: Date.now() - i * 1000 });
  worker.setOpener(async () => ({ ok: true, method: 'http' }));
  for (let i = 0; i < 6; i++) await worker.tick();
  const st = all(`SELECT status, COUNT(*) n FROM leads WHERE agent_id = ? GROUP BY status`, id);
  assert.deepEqual(Object.fromEntries(st.map((r) => [r.status, r.n])), { opened: 2, waiting_credits: 2 });
  assert.equal(credits.getBalance(id), 0);
});

// ---------------- opener against a fake Property Finder ----------------
let waHits = 0;
const fakePF = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/leads/redirect') { res.writeHead(302, { Location: 'https://wa.me/97455555555?text=hi' }); return res.end(); }
  if (u.pathname === '/leads/chain') { res.writeHead(302, { Location: '/leads/chain2', 'Set-Cookie': 's=1; Path=/' }); return res.end(); }
  if (u.pathname === '/leads/chain2') {
    if (!/s=1/.test(req.headers.cookie || '')) { res.writeHead(400); return res.end('no cookie'); }
    res.writeHead(301, { Location: 'https://api.whatsapp.com/send?phone=974' }); return res.end();
  }
  if (u.pathname === '/leads/meta') { res.end('<html><head><meta http-equiv="refresh" content="0;url=https://wa.me/974"></head></html>'); return; }
  if (u.pathname === '/leads/js') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<html><body>Loading<script>setTimeout(function(){location.href="https://"+"wa.me/97411111111"},300)</script></body></html>');
    return;
  }
  if (u.pathname === '/leads/nowa') { res.end('<html>Login required</html>'); return; }
  res.writeHead(404); res.end('nope');
});
await new Promise((r) => fakePF.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${fakePF.address().port}`;
test.after(() => { fakePF.close(); return opener.closeBrowser(); });

test('opener: stops at the redirect to WhatsApp without requesting it', async () => {
  const r = await opener.openViaHttp(base + '/leads/redirect');
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'redirect');
  assert.match(r.finalUrl, /^https:\/\/wa\.me\//);
});

test('opener: follows a multi-hop chain and keeps cookies', async () => {
  const r = await opener.openViaHttp(base + '/leads/chain');
  assert.equal(r.ok, true, r.error);
  assert.match(r.finalUrl, /api\.whatsapp\.com/);
});

test('opener: meta refresh page counts, 404 and pages without WhatsApp fail', async () => {
  assert.equal((await opener.openViaHttp(base + '/leads/meta')).kind, 'html_link');
  const nf = await opener.openViaHttp(base + '/leads/missing');
  assert.equal(nf.ok, false); assert.equal(nf.status, 404);
  assert.equal((await opener.openViaHttp(base + '/leads/nowa')).ok, false);
});

test('opener (browser): JavaScript redirect is caught and WhatsApp is blocked', { timeout: 60000 }, async (t) => {
  if (!(await opener.browserAvailable())) return t.skip('playwright not installed');
  const r = await opener.openViaBrowser(base + '/leads/js');
  assert.equal(r.ok, true, r.error);
  assert.match(r.finalUrl, /wa\.me\/97411111111/);
  // auto mode: http sees no WhatsApp link (it is built in JS), browser finds it
  const auto = await opener.openLead(base + '/leads/js', 'auto');
  assert.equal(auto.ok, true); assert.equal(auto.method, 'browser');
});

// ---------------- HTTP routes ----------------
test('register → 100 credits → dashboard API → admin top-up', async () => {
  const fakeWa = { getState: () => ({ status: undefined, qr: null }), connect: async () => 'connecting', disconnect: async () => {} };
  run('DELETE FROM agents');
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const reg = await fetch(url + '/register', { method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ name: 'Admin', email: 'boss@x.com', phone: '+97455', password: 'longpassword', accept: '1' }) });
    assert.equal(reg.status, 302);
    const cookie = reg.headers.get('set-cookie').split(';')[0];
    const me = await (await fetch(url + '/api/me', { headers: { cookie } })).json();
    assert.equal(me.agent.credits, 100);
    assert.equal(me.agent.is_admin, true, 'first account becomes admin');
    assert.equal(me.wa.status, 'not_linked');

    // second agent is not admin
    const reg2 = await fetch(url + '/register', { method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ name: 'Agent', email: 'agent@x.com', phone: '+97466', password: 'longpassword', accept: '1' }) });
    const cookie2 = reg2.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(url + '/api/admin/agents', { headers: { cookie: cookie2 } })).status, 403);

    // ...and is pending: no credits, cannot link WhatsApp, admin is notified
    const pending = await (await fetch(url + '/api/me', { headers: { cookie: cookie2 } })).json();
    assert.equal(pending.agent.approved, false);
    assert.equal(pending.agent.credits, 0);
    const blocked = await fetch(url + '/api/whatsapp/connect', { method: 'POST', headers: { cookie: cookie2, 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(blocked.status, 403);
    assert.ok(one(`SELECT 1 FROM notifications n JOIN agents a ON a.id = n.agent_id WHERE a.email = 'boss@x.com' AND n.kind = 'new_signup'`));
    const pendingId = one('SELECT id FROM agents WHERE email = ?', 'agent@x.com').id;
    assert.deepEqual(ingestMessage(pendingId, { message: 'https://www.propertyfinder.qa/leads/pend1', timestampMs: Date.now() }), []);

    // admin approves → welcome credits, once
    const ap = await (await fetch(url + `/api/admin/agents/${pendingId}/approve`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' })).json();
    assert.equal(ap.credited, true);
    await fetch(url + `/api/admin/agents/${pendingId}/approve`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(credits.getBalance(pendingId), 100);
    // agents cannot approve anyone
    assert.equal((await fetch(url + `/api/admin/agents/${pendingId}/approve`, { method: 'POST', headers: { cookie: cookie2, 'Content-Type': 'application/json' }, body: '{}' })).status, 403);

    // CSRF guard: a form POST to the API is refused
    const csrf = await fetch(url + '/api/leads/start-fresh', { method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: '' });
    assert.equal(csrf.status, 415);

    // wrong password
    const bad = await fetch(url + '/login', { method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=agent@x.com&password=nope' });
    assert.equal(bad.status, 401);

    // dev simulate creates a lead
    const sim = await (await fetch(url + '/api/dev/simulate', { method: 'POST', headers: { cookie: cookie2, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Reference number: S1 Title: Flat https://www.propertyfinder.qa/leads/sim1' }) })).json();
    assert.equal(sim.created.length, 1);

    const agentId = one('SELECT id FROM agents WHERE email = ?', 'agent@x.com').id;
    const top = await (await fetch(url + `/api/admin/agents/${agentId}/credits`, { method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: 50, note: 'paid cash' }) })).json();
    assert.equal(top.balance, 150);

    const csv = await (await fetch(url + '/leads.csv', { headers: { cookie: cookie2 } })).text();
    assert.match(csv, /S1/);

    // suspend: queued leads skipped, WhatsApp unlinked, admin cannot suspend self
    ingestMessage(agentId, { message: 'https://www.propertyfinder.qa/leads/susp1', timestampMs: Date.now() });
    const sus = await fetch(url + `/api/admin/agents/${agentId}/suspend`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(sus.status, 200);
    assert.equal(one(`SELECT status FROM leads WHERE lead_key = 'https://www.propertyfinder.qa/leads/susp1'`).status, 'skipped');
    const adminId = one('SELECT id FROM agents WHERE email = ?', 'boss@x.com').id;
    assert.equal((await fetch(url + `/api/admin/agents/${adminId}/suspend`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' })).status, 400);
  } finally { srv.close(); }
});

test('forgot password: emailed link sets a new password once, logs out, no account leak', async () => {
  const { config } = await import('../src/config.js');
  const { setMailTransport } = await import('../src/notify.js');
  const sent = [];
  setMailTransport(async (m) => { sent.push(m); });
  config.resendApiKey = 'test';           // pretend email is configured
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (path, body, cookie) => fetch(url + path, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) },
    body: new URLSearchParams(body) });
  try {
    const id = makeAgent('reset@x.com');
    const login = await form('/login', { email: 'reset@x.com', password: 'password1' });
    const oldCookie = login.headers.get('set-cookie').split(';')[0];

    // unknown email: same message, no mail sent
    const unknown = await (await form('/forgot', { email: 'nobody@x.com' })).text();
    assert.match(unknown, /If that email has an account/);
    assert.equal(sent.length, 0);

    const known = await (await form('/forgot', { email: 'RESET@x.com' })).text();
    assert.match(known, /If that email has an account/);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'reset@x.com');
    const token = sent[0].text.match(/token=([a-f0-9]+)/)[1];
    // only the hash is stored
    assert.ok(!one('SELECT 1 FROM password_resets WHERE token_hash = ?', token));

    assert.equal((await fetch(url + '/reset?token=' + token)).status, 200);
    assert.equal((await fetch(url + '/reset?token=bogus')).status, 400);
    const mismatch = await form('/reset', { token, password: 'newpassword1', password2: 'different1' });
    assert.equal(mismatch.status, 400);

    const ok = await form('/reset', { token, password: 'newpassword1', password2: 'newpassword1' });
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.get('location'), '/login?reset=1');

    // link is single-use; old session is logged out; old password fails, new works
    assert.equal((await form('/reset', { token, password: 'another12', password2: 'another12' })).status, 400);
    assert.equal((await fetch(url + '/api/me', { headers: { cookie: oldCookie } })).status, 401);
    assert.equal((await form('/login', { email: 'reset@x.com', password: 'password1' })).status, 401);
    assert.equal((await form('/login', { email: 'reset@x.com', password: 'newpassword1' })).status, 302);

    // expired links do not work
    const { createPasswordReset } = await import('../src/auth.js');
    const t2 = createPasswordReset(id);
    run('UPDATE password_resets SET expires_at = 1');
    assert.equal((await fetch(url + '/reset?token=' + t2)).status, 400);
  } finally {
    srv.close();
    config.resendApiKey = '';
    setMailTransport(null);
  }
});

test('unlimited account: lead opens with 0 credits and nothing is charged', async () => {
  const id = makeAgent(undefined, 0);
  run('UPDATE agents SET unlimited = 1 WHERE id = ?', id);
  const key = 'https://www.propertyfinder.qa/leads/unl1';
  ingestMessage(id, { message: key, timestampMs: Date.now() });
  worker.setOpener(async () => ({ ok: true, method: 'http' }));
  assert.equal(await worker.processLead(leadRow(id, key)), 'opened');
  assert.equal(leadRow(id, key).charged, 0);
  assert.equal(credits.getBalance(id), 0);
  assert.equal(one('SELECT COUNT(*) n FROM credit_ledger WHERE agent_id = ?', id).n, 0);
});

test('roles: only ADMIN_EMAILS is super admin; others demoted; emergency password reset', async () => {
  const { config } = await import('../src/config.js');
  const { syncRoles, applyAdminPasswordReset } = await import('../src/roles.js');
  const { verifyPassword } = await import('../src/auth.js');
  const boss = makeAgent('owner@x.com');
  const other = makeAgent('other-admin@x.com');
  run('UPDATE agents SET is_admin = 1 WHERE id = ?', other);
  config.adminEmails = ['owner@x.com'];
  try {
    syncRoles();
    const b = one('SELECT is_admin, approved, unlimited FROM agents WHERE id = ?', boss);
    assert.deepEqual({ ...b }, { is_admin: 1, approved: 1, unlimited: 1 });
    assert.equal(one('SELECT is_admin FROM agents WHERE id = ?', other).is_admin, 0);
    assert.equal(one(`SELECT COUNT(*) n FROM agents WHERE is_admin = 1`).n, 1);

    process.env.ADMIN_RESET_PASSWORD = 'emergency-pass-1';
    assert.equal(applyAdminPasswordReset(), 1);
    assert.ok(verifyPassword('emergency-pass-1', one('SELECT password_hash FROM agents WHERE id = ?', boss).password_hash));
    // other accounts untouched
    assert.ok(verifyPassword('password1', one('SELECT password_hash FROM agents WHERE id = ?', other).password_hash));
  } finally {
    delete process.env.ADMIN_RESET_PASSWORD;
    config.adminEmails = [];
  }
});

test('super admin: manual password reset and unlimited toggle via the API', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (path, body) => fetch(url + path, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const api = (path, cookie, body = {}) => fetch(url + path, { method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const admin = makeAgent('sa@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const agent = makeAgent('ag@x.com', 0);
    const adminCookie = (await form('/login', { email: 'sa@x.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const agentCookie = (await form('/login', { email: 'ag@x.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];

    // agent cannot use admin actions
    assert.equal((await api(`/api/admin/agents/${agent}/reset-password`, agentCookie)).status, 403);
    assert.equal((await api(`/api/admin/agents/${agent}/unlimited`, agentCookie, { on: true })).status, 403);

    // waiting lead is released when unlimited is turned on
    const key = 'https://www.propertyfinder.qa/leads/rel1';
    ingestMessage(agent, { message: key, timestampMs: Date.now() });
    run(`UPDATE leads SET status = 'waiting_credits' WHERE lead_key = ?`, key);
    const u = await (await api(`/api/admin/agents/${agent}/unlimited`, adminCookie, { on: true })).json();
    assert.equal(u.released, 1);
    const me = await (await fetch(url + '/api/me', { headers: { cookie: agentCookie } })).json();
    assert.equal(me.agent.unlimited, true);

    const r = await (await api(`/api/admin/agents/${agent}/reset-password`, adminCookie)).json();
    assert.match(r.password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal((await fetch(url + '/api/me', { headers: { cookie: agentCookie } })).status, 401, 'agent logged out');
    assert.equal((await form('/login', { email: 'ag@x.com', password: 'password1' })).status, 401);
    assert.equal((await form('/login', { email: 'ag@x.com', password: r.password })).status, 302);
    assert.equal((await api(`/api/admin/agents/${admin}/reset-password`, adminCookie)).status, 400, 'not on yourself');
  } finally { srv.close(); }
});

test('super admin can log in as an agent and come back; agents cannot', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (path, body, cookie) => fetch(url + path, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) }, body: new URLSearchParams(body || {}) });
  const cookies = (r) => Object.fromEntries(r.headers.getSetCookie().map((c) => c.split(';')[0].split('=')));
  try {
    const admin = makeAgent('imp-admin@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const agent = makeAgent('imp-agent@x.com', 7);
    const other = makeAgent('imp-other@x.com');
    const adminSid = cookies(await form('/login', { email: 'imp-admin@x.com', password: 'password1' })).sid;
    const otherSid = cookies(await form('/login', { email: 'imp-other@x.com', password: 'password1' })).sid;

    assert.equal((await form(`/admin/agents/${agent}/login-as`, {}, `sid=${otherSid}`)).status, 403);

    const r = await form(`/admin/agents/${agent}/login-as`, {}, `sid=${adminSid}`);
    assert.equal(r.status, 302);
    const c = cookies(r);
    assert.ok(c.sid && c.sid !== adminSid);
    assert.equal(c.sid_admin, adminSid);
    const me = await (await fetch(url + '/api/me', { headers: { cookie: `sid=${c.sid}` } })).json();
    assert.equal(me.agent.email, 'imp-agent@x.com');
    const dash = await (await fetch(url + '/dashboard', { headers: { cookie: `sid=${c.sid}` } })).text();
    assert.match(dash, /You are logged in as/);
    // while "logged in as", the admin pages are closed
    assert.equal((await fetch(url + '/api/admin/overview', { headers: { cookie: `sid=${c.sid}` } })).status, 403);

    const back = await form('/admin/return', {}, `sid=${c.sid}; sid_admin=${adminSid}`);
    assert.equal(back.headers.get('location'), `/admin/agents/${agent}`);
    assert.equal(cookies(back).sid, adminSid);
    assert.equal((await fetch(url + '/api/me', { headers: { cookie: `sid=${c.sid}` } })).status, 401, 'impersonation session ended');
    assert.equal((await fetch(url + '/api/admin/overview', { headers: { cookie: `sid=${adminSid}` } })).status, 200);

    // a forged sid_admin pointing at a non-admin session does not grant anything
    const forged = await form('/admin/return', {}, `sid_admin=${otherSid}`);
    assert.equal(forged.headers.get('location'), '/login');
  } finally { srv.close(); }
});

test('analytics: overview and agent detail numbers', async () => {
  const { overview, agentDetail } = await import('../src/analytics.js');
  const id = makeAgent('stats@x.com', 10);
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    run(`INSERT INTO leads (agent_id, lead_key, url, msg_ts, received_at, status, opened_at) VALUES (?,?,?,?,?,'opened',?)`,
      id, 'st' + i, 'u', now - 60e3, now - 60e3, now - 30e3);
  }
  run(`INSERT INTO leads (agent_id, lead_key, url, msg_ts, received_at, status) VALUES (?,?,?,?,?,'failed')`, id, 'stf', 'u', now, now);
  const d = agentDetail(id);
  assert.equal(d.leads.opened_24h, 3);
  assert.equal(d.leads.success_rate_30d, 75);
  assert.equal(d.leads.median_open_seconds_30d, 30);
  assert.equal(d.daily.length, 30);
  assert.equal(d.daily.at(-1).opened, 3);
  const o = overview();
  assert.ok(o.leads.opened_all >= 3);
  assert.ok(o.top.some((a) => a.id === id && a.opened_30d === 3));
});

test('auto-open switch: off records leads without opening or charging; on resumes; retry still works', async () => {
  const { setOpener, retryLead } = await import('../src/leads.js');
  const id = makeAgent(undefined, 5);
  worker.setOpener(async () => ({ ok: true, method: 'http' }));
  const q = 'https://www.propertyfinder.qa/leads/sw-queued';
  ingestMessage(id, { message: q, timestampMs: Date.now() });

  assert.deepEqual(setOpener(id, false), { on: false, skipped: 1 });
  assert.equal(leadRow(id, q).status, 'skipped');

  const off = 'https://www.propertyfinder.qa/leads/sw-off';
  const created = ingestMessage(id, { message: off, timestampMs: Date.now() });
  assert.equal(created[0].status, 'skipped');
  assert.equal(leadRow(id, off).last_error, 'Opener was off');
  await worker.tick();
  assert.equal(leadRow(id, off).status, 'skipped');
  assert.equal(credits.getBalance(id), 5);

  // a deliberate retry opens it even while off
  assert.equal(retryLead(id, leadRow(id, off).id), true);
  assert.equal(await worker.processLead(leadRow(id, off)), 'opened');
  assert.equal(credits.getBalance(id), 4);

  setOpener(id, true);
  const on = 'https://www.propertyfinder.qa/leads/sw-on';
  ingestMessage(id, { message: on, timestampMs: Date.now() });
  assert.equal(await worker.processLead(leadRow(id, on)), 'opened');
  assert.equal(credits.getBalance(id), 3);
});

test('auto-open switch API: agent toggles own account only', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const id = makeAgent('switch@x.com');
    const sid = (await fetch(url + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'email=switch@x.com&password=password1' })).headers.get('set-cookie').split(';')[0];
    const post = (body) => fetch(url + '/api/opener', { method: 'POST', headers: { cookie: sid, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await post({ on: 'yes' })).status, 400);
    assert.equal((await post({ on: false })).status, 200);
    assert.equal(one('SELECT opener_on FROM agents WHERE id = ?', id).opener_on, 0);
    const me = await (await fetch(url + '/api/me', { headers: { cookie: sid } })).json();
    assert.equal(me.agent.opener_on, false);
    await post({ on: true });
    assert.equal(one('SELECT opener_on FROM agents WHERE id = ?', id).opener_on, 1);
    assert.equal((await fetch(url + '/api/opener', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"on":false}' })).status, 401);
  } finally { srv.close(); }
});

test('WhatsApp numbers: agents link 1, super admin several; owners only; one lead across numbers', async () => {
  const live = new Map();
  const fakeWa = { getState: (id) => live.get(id) || {}, connect: async (id) => { live.set(id, { status: 'waiting_qr', qr: 'data:x' }); return 'waiting_qr'; },
    disconnect: async (id) => { live.delete(id); } };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (p, body) => fetch(url + p, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const api = (p, cookie, body = {}) => fetch(url + p, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const me = async (cookie) => (await (await fetch(url + '/api/me', { headers: { cookie } })).json());
  try {
    const admin = makeAgent('wa-admin@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const agent = makeAgent('wa-agent@x.com');
    const login = async (email) => (await form('/login', { email, password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const ac = await login('wa-admin@x.com'), gc = await login('wa-agent@x.com');

    // agent: one number only
    const g1 = await (await api('/api/whatsapp/accounts', gc)).json();
    assert.equal(g1.status, 'waiting_qr');
    assert.equal((await api('/api/whatsapp/accounts', gc)).status, 400);
    assert.equal((await me(gc)).wa.max, 1);
    assert.equal((await me(gc)).wa.accounts[0].qr, 'data:x');

    // super admin: several, with names
    const a1 = await (await api('/api/whatsapp/accounts', ac, { label: 'Office line' })).json();
    const a2 = await (await api('/api/whatsapp/accounts', ac, { label: 'Personal' })).json();
    const m = await me(ac);
    assert.equal(m.wa.max, 10);
    assert.deepEqual(m.wa.accounts.map((a) => a.label), ['Office line', 'Personal']);

    // nobody can touch someone else's number
    assert.equal((await api(`/api/whatsapp/accounts/${a1.id}/remove`, gc)).status, 404);
    assert.equal((await api(`/api/whatsapp/accounts/${g1.id}/disconnect`, ac)).status, 404);

    // the summary row: connected if any number is connected
    const { setAccountStatus } = await import('../src/wa-accounts.js');
    setAccountStatus(a1.id, 'connected', { phone: '97411111111' });
    setAccountStatus(a2.id, 'connected', { phone: '97422222222' });
    const row = one('SELECT wa_status, wa_phone FROM agents WHERE id = ?', admin);
    assert.equal(row.wa_status, 'connected');
    assert.equal(row.wa_phone, '97411111111, +97422222222');

    // the same lead on both numbers: one lead, remembered on the first number
    const link = 'https://www.propertyfinder.qa/leads/twonumbers';
    assert.equal(ingestMessage(admin, { message: link, accountId: a1.id }).length, 1);
    assert.equal(ingestMessage(admin, { message: link, accountId: a2.id }).length, 0);
    assert.equal(one('SELECT wa_account_id FROM leads WHERE agent_id = ? AND lead_key = ?', admin, leadKey(link)).wa_account_id, a1.id);

    // remove one; the other keeps the summary connected
    assert.equal((await api(`/api/whatsapp/accounts/${a2.id}/remove`, ac)).status, 200);
    assert.equal((await me(ac)).wa.accounts.length, 1);
    assert.equal(one('SELECT wa_phone FROM agents WHERE id = ?', admin).wa_phone, '97411111111');
  } finally { srv.close(); }
});

test('upgrade: an existing WhatsApp link becomes the first number, without re-scanning', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-mig-'));
  const db = path.resolve('src/db.js');
  const env = { ...process.env, DATA_DIR: dir };
  // An "old" database: agent linked, session folder named after the agent.
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `
    const { openDb, run } = await import(${JSON.stringify('file://' + db)});
    openDb();
    run("INSERT INTO agents (id,name,email,password_hash,wa_status,wa_phone) VALUES (7,'Old','old@x.com','x','connected','97470000000')");
    run('INSERT INTO leads (agent_id,lead_key,url,msg_ts,received_at,status) VALUES (7,?,?,1,1,?)', 'k', 'u', 'opened');
    run('PRAGMA user_version = 0');`], { env });
  fs.mkdirSync(path.join(dir, 'wa-sessions', '7'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'wa-sessions', '7', 'creds.json'), '{}');
  const out = execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `
    const { openDb, all } = await import(${JSON.stringify('file://' + db)});
    openDb();
    console.log(JSON.stringify({ acc: all('SELECT * FROM wa_accounts'), leads: all('SELECT wa_account_id FROM leads') }));`], { env }).toString();
  const r = JSON.parse(out);
  assert.equal(r.acc.length, 1);
  assert.equal(r.acc[0].agent_id, 7);
  assert.equal(r.acc[0].status, 'connected');
  assert.equal(r.acc[0].phone, '97470000000');
  assert.equal(r.leads[0].wa_account_id, r.acc[0].id);
  assert.ok(fs.existsSync(path.join(dir, 'wa-sessions', 'acc-' + r.acc[0].id, 'creds.json')), 'login folder moved');
  assert.ok(!fs.existsSync(path.join(dir, 'wa-sessions', '7')));
});

test('companies: the super admin sets seats; sign-up link, approval and moving agents all respect them', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (p, body) => fetch(url + p, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const api = (p, cookie, body = {}) => fetch(url + p, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const signup = (email, code) => form('/register', { name: 'N', email, phone: '+974', password: 'longpassword', accept: '1', company: code });
  try {
    const admin = makeAgent('co-admin@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const agentOnly = makeAgent('co-agent@x.com');
    const login = async (email) => (await form('/login', { email, password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const ac = await login('co-admin@x.com'), gc = await login('co-agent@x.com');

    // only the super admin manages companies
    assert.equal((await api('/api/admin/companies', gc, { name: 'X', max_agents: 2 })).status, 403);
    assert.equal((await api('/api/admin/companies', ac, { name: 'Bad', max_agents: 0 })).status, 400);
    const co = await (await api('/api/admin/companies', ac, { name: 'Acme Realty', max_agents: 2 })).json();
    assert.equal(co.max_agents, 2);
    assert.match(co.invite_url, /\/register\?c=/);
    assert.equal((await api('/api/admin/companies', ac, { name: 'acme realty', max_agents: 2 })).status, 400, 'duplicate name');

    // sign-ups through the link join the company (pending approval)
    assert.equal((await signup('s1@x.com', co.invite_code)).status, 302);
    assert.equal((await signup('s2@x.com', co.invite_code)).status, 302);
    assert.equal((await signup('s3@x.com', co.invite_code)).status, 302);
    const ids = ['s1@x.com', 's2@x.com', 's3@x.com'].map((e) => one('SELECT id, company_id FROM agents WHERE email = ?', e));
    assert.ok(ids.every((r) => r.company_id === co.id));

    // two seats: the third approval is refused
    assert.equal((await api(`/api/admin/agents/${ids[0].id}/approve`, ac)).status, 200);
    assert.equal((await api(`/api/admin/agents/${ids[1].id}/approve`, ac)).status, 200);
    const r3 = await api(`/api/admin/agents/${ids[2].id}/approve`, ac);
    assert.equal(r3.status, 400);
    assert.match((await r3.json()).error, /Acme Realty has used all 2 agent seats/);

    // full: the link refuses new sign-ups, and approved agents can't be moved in
    const full = await signup('s4@x.com', co.invite_code);
    assert.equal(full.status, 400);
    assert.match(await full.text(), /no free agent seats/);
    assert.equal((await api(`/api/admin/agents/${agentOnly}/company`, ac, { company_id: co.id })).status, 400);

    // raise the limit: approval and moving work again
    assert.equal((await api(`/api/admin/companies/${co.id}`, ac, { max_agents: 4 })).status, 200);
    assert.equal((await api(`/api/admin/agents/${ids[2].id}/approve`, ac)).status, 200);
    assert.equal((await api(`/api/admin/agents/${agentOnly}/company`, ac, { company_id: co.id })).status, 200);
    const list = await (await fetch(url + '/api/admin/companies', { headers: { cookie: ac } })).json();
    assert.equal(list.find((c) => c.id === co.id).used, 4);

    // lowering below the current count blocks new agents but suspends nobody
    assert.equal((await api(`/api/admin/companies/${co.id}`, ac, { max_agents: 1 })).status, 200);
    assert.equal(one('SELECT COUNT(*) n FROM agents WHERE company_id = ? AND approved = 1', co.id).n, 4);

    // a new link replaces the old one
    const fresh = await (await api(`/api/admin/companies/${co.id}/new-link`, ac)).json();
    assert.notEqual(fresh.invite_code, co.invite_code);
    assert.match(await (await fetch(url + '/register?c=' + co.invite_code)).text(), /no longer valid/);

    // deleting keeps the agents, without a company
    assert.equal((await api(`/api/admin/companies/${co.id}/delete`, ac)).status, 200);
    assert.equal(one('SELECT company_id FROM agents WHERE id = ?', ids[0].id).company_id, null);
  } finally { srv.close(); }
});

test('main contact links several numbers; super admin moves a linked number to them without a re-scan', async () => {
  const restarted = [];
  const fakeWa = { getState: () => ({}), connect: async () => 'connecting', disconnect: async () => {}, restart: async (id) => { restarted.push(id); } };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (p, body) => fetch(url + p, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const api = (p, cookie, body = {}) => fetch(url + p, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const admin = makeAgent('mv-admin@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const mkt = makeAgent('marketing@cap.com');
    const ac = (await form('/login', { email: 'mv-admin@x.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const mc = (await form('/login', { email: 'marketing@cap.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const { createAccount, setAccountStatus } = await import('../src/wa-accounts.js');
    const n1 = createAccount(admin, 'Call Center'); setAccountStatus(n1, 'connected', { phone: '97477100174' });
    const n2 = createAccount(admin, 'Samer Okla'); setAccountStatus(n2, 'connected', { phone: '97430010401' });

    // a plain agent can hold only one number
    assert.equal((await api(`/api/admin/wa-accounts/${n1}/move`, ac, { email: 'marketing@cap.com' })).status, 200);
    const r2 = await api(`/api/admin/wa-accounts/${n2}/move`, ac, { email: 'marketing@cap.com' });
    assert.equal(r2.status, 400);
    assert.match((await r2.json()).error, /main contact/);

    // make them the company's main contact: several numbers allowed, and they join the company
    const co = await (await api('/api/admin/companies', ac, { name: 'Capstone Test', max_agents: 5 })).json();
    assert.equal((await api(`/api/admin/companies/${co.id}/contact`, ac, { email: 'nobody@x.com' })).status, 400);
    assert.equal((await api(`/api/admin/companies/${co.id}/contact`, ac, { email: 'Marketing@cap.com' })).status, 200);
    assert.equal(one('SELECT company_id FROM agents WHERE id = ?', mkt).company_id, co.id);
    assert.equal((await api(`/api/admin/wa-accounts/${n2}/move`, ac, { email: 'marketing@cap.com' })).status, 200);
    assert.deepEqual(restarted, [n1, n2], 'reconnected with the saved login');

    const me = await (await fetch(url + '/api/me', { headers: { cookie: mc } })).json();
    assert.equal(me.wa.max, one('SELECT max_agents FROM companies WHERE id = ?', co.id).max_agents, 'main contact: up to the company seats');
    assert.deepEqual(me.wa.accounts.map((a) => a.label), ['Call Center', 'Samer Okla']);
    assert.equal(me.wa.can_move, false);
    assert.equal(one('SELECT wa_status FROM agents WHERE id = ?', admin).wa_status, 'not_linked');
    assert.equal(one('SELECT wa_status FROM agents WHERE id = ?', mkt).wa_status, 'connected');

    // only the super admin moves numbers
    assert.equal((await api(`/api/admin/wa-accounts/${n1}/move`, mc, { email: 'mv-admin@x.com' })).status, 403);
  } finally { srv.close(); }
});

test('one-off setup: company main contact and moving numbers, safe to run twice', async () => {
  const { runSetupTasks } = await import('../src/setup-tasks.js');
  const { createAccount, setAccountStatus } = await import('../src/wa-accounts.js');
  const owner = makeAgent('setup-owner@x.com');
  run('UPDATE agents SET is_admin = 1 WHERE id = ?', owner);
  const mkt = makeAgent('setup-mkt@x.com');
  const n1 = createAccount(owner, 'Call Center'); setAccountStatus(n1, 'connected', { phone: '97400000001' });
  const n2 = createAccount(owner, 'Samer'); setAccountStatus(n2, 'connected', { phone: '97400000002' });
  const env = { AURA_SETUP_CONTACT: 'Setup Co|setup-mkt@x.com', AURA_SETUP_MOVE: '+974 0000 0001, 97400000002>setup-mkt@x.com' };
  runSetupTasks(env);
  runSetupTasks(env);
  const co = one("SELECT * FROM companies WHERE name = 'Setup Co'");
  assert.equal(co.contact_agent_id, mkt);
  assert.equal(one('SELECT company_id FROM agents WHERE id = ?', mkt).company_id, co.id);
  assert.deepEqual(all('SELECT agent_id FROM wa_accounts WHERE id IN (?,?)', n1, n2).map((r) => r.agent_id), [mkt, mkt]);
});

test('each WhatsApp number is one agent seat', async () => {
  const live = new Map();
  const fakeWa = { getState: (id) => live.get(id) || {}, connect: async () => 'waiting_qr', disconnect: async () => {}, restart: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const form = (p, body) => fetch(url + p, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const api = (p, cookie, body = {}) => fetch(url + p, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const { getCompany } = await import('../src/companies.js');
  const { createAccount } = await import('../src/wa-accounts.js');
  try {
    const admin = makeAgent('seat-admin@x.com');
    run('UPDATE agents SET is_admin = 1 WHERE id = ?', admin);
    const boss = makeAgent('seat-main@x.com');
    const other = makeAgent('seat-other@x.com');
    const ac = (await form('/login', { email: 'seat-admin@x.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const bc = (await form('/login', { email: 'seat-main@x.com', password: 'password1' })).headers.get('set-cookie').split(';')[0];
    const co = await (await api('/api/admin/companies', ac, { name: 'Seat Co', max_agents: 3 })).json();
    assert.equal((await api(`/api/admin/companies/${co.id}/contact`, ac, { email: 'seat-main@x.com' })).status, 200);
    assert.equal(getCompany(co.id).used, 1, 'no number yet: one seat');

    // the main contact links numbers: 1st uses their seat, 2nd and 3rd need free seats, 4th is refused
    for (let i = 0; i < 3; i++) assert.equal((await api('/api/whatsapp/accounts', bc, { label: 'n' + i })).status, 200);
    assert.equal(getCompany(co.id).used, 3);
    const r = await api('/api/whatsapp/accounts', bc, { label: 'n3' });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /each WhatsApp number is one agent/);

    // no room for another agent either
    assert.equal((await api(`/api/admin/agents/${other}/company`, ac, { company_id: co.id })).status, 400);

    // a number moved in from the super admin also needs a seat
    const n = createAccount(admin, 'spare');
    assert.equal((await api(`/api/admin/wa-accounts/${n}/move`, ac, { email: 'seat-main@x.com' })).status, 400);
    assert.equal((await api(`/api/admin/companies/${co.id}`, ac, { max_agents: 4 })).status, 200);
    assert.equal((await api(`/api/admin/wa-accounts/${n}/move`, ac, { email: 'seat-main@x.com' })).status, 200);
    assert.equal(getCompany(co.id).used, 4);
  } finally { srv.close(); }
});

test('records filtered by agent (WhatsApp number), dates in Qatar time, status; CSV follows the filters', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  const { dayStart } = await import('../src/analytics.js');
  const { createAccount } = await import('../src/wa-accounts.js');
  try {
    // Qatar is UTC+3: 1 Dec starts at 30 Nov 21:00 UTC
    assert.equal(new Date(dayStart('2026-12-01')).toISOString(), '2026-11-30T21:00:00.000Z');
    assert.equal(dayStart('nonsense'), null);

    const me = makeAgent('flt@x.com');
    const other = makeAgent('flt-other@x.com');
    const n1 = createAccount(me, 'Call Center');
    const n2 = createAccount(me, 'Samer');
    const add = (agent, acc, iso, status, i) => run(`INSERT INTO leads (agent_id, lead_key, url, ref, msg_ts, received_at, status, wa_account_id, charged)
      VALUES (?,?,?,?,?,?,?,?,?)`, agent, 'flt' + i, 'https://www.propertyfinder.qa/leads/flt' + i, 'R' + i, Date.parse(iso), Date.parse(iso), status, acc, status === 'opened' ? 1 : 0);
    add(me, n1, '2026-11-30T20:59:00Z', 'opened', 1);   // 30 Nov, 23:59 Doha
    add(me, n1, '2026-11-30T21:01:00Z', 'opened', 2);   // 1 Dec, 00:01 Doha
    add(me, n2, '2026-12-01T20:00:00Z', 'failed', 3);   // 1 Dec, 23:00 Doha
    add(me, n2, '2026-12-02T09:00:00Z', 'opened', 4);   // 2 Dec
    add(other, null, '2026-12-01T10:00:00Z', 'opened', 5);

    const login = await fetch(url + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'flt@x.com', password: 'password1' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const get = async (q) => (await fetch(url + '/api/leads?' + q, { headers: { cookie } })).json();

    const day = await get('from=2026-12-01&to=2026-12-01');
    assert.deepEqual(day.rows.map((l) => l.ref).sort(), ['R2', 'R3'], 'one Doha day, own leads only');
    assert.equal(day.summary.total, 2);
    assert.equal(day.summary.opened, 1);
    assert.equal(day.summary.failed, 1);
    assert.deepEqual((await get(`number=${n1}`)).rows.map((l) => l.ref).sort(), ['R1', 'R2']);
    assert.deepEqual((await get(`number=${n2}&status=opened`)).rows.map((l) => l.ref), ['R4']);
    assert.equal((await get('from=2026-12-02')).summary.total, 1);
    assert.equal((await get('')).summary.total, 4);

    const csv = await (await fetch(url + `/leads.csv?number=${n2}&from=2026-12-01&to=2026-12-31`, { headers: { cookie } })).text();
    const lines = csv.trim().split('\n');
    assert.equal(lines.length, 3);
    assert.match(lines[0], /^whatsapp_number,/);
    assert.ok(lines.slice(1).every((l) => l.startsWith('"Samer"')));
  } finally { srv.close(); }
});

test('20 per page for leads and credits; report for chosen days', async () => {
  const fakeWa = { getState: () => ({}), connect: async () => '', disconnect: async () => {} };
  const app = buildApp({ wa: fakeWa });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const me = makeAgent('page@x.com', 100);
    const t0 = Date.parse('2026-11-10T09:00:00Z');
    for (let i = 0; i < 45; i++) {
      const ts = t0 + i * 3600e3;
      run(`INSERT INTO leads (agent_id, lead_key, url, ref, msg_ts, received_at, status, opened_at, charged) VALUES (?,?,?,?,?,?,?,?,1)`,
        me, 'pg' + i, 'https://www.propertyfinder.qa/leads/pg' + i, 'P' + i, ts, ts, 'opened', ts + 20e3);
      run(`INSERT INTO credit_ledger (agent_id, delta, balance_after, reason, created_at) VALUES (?, -1, ?, 'lead_opened', ?)`, me, 99 - i, ts);
    }
    const login = await fetch(url + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'page@x.com', password: 'password1' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const get = async (p) => (await fetch(url + p, { headers: { cookie } })).json();

    const p1 = await get('/api/leads?page=1');
    const p3 = await get('/api/leads?page=3');
    assert.equal(p1.rows.length, 20);
    assert.equal(p1.pages, 3);
    assert.equal(p3.rows.length, 5);
    assert.equal(p1.summary.total, 45);
    assert.equal(p1.rows[0].ref, 'P44', 'newest first');
    assert.equal((await get('/api/leads?page=99')).page, 3, 'clamped to the last page');

    const c = await get('/api/ledger?page=2');
    assert.equal(c.rows.length, 20);
    assert.equal(c.summary.used, 45);
    const c2 = await get('/api/ledger?from=2026-11-10&to=2026-11-10');   // 09:00Z..20:00Z on 10 Nov in Doha = 12:00..23:59
    assert.equal(c2.summary.used, 12);

    const r = await get('/api/stats?from=2026-11-10&to=2026-11-11');
    assert.equal(r.from, '2026-11-10');
    assert.equal(r.daily.length, 2);
    assert.equal(r.summary.total, r.daily.reduce((n, d) => n + d.received, 0));
    assert.equal(r.summary.median_open_seconds, 20);
    const def = await get('/api/stats');
    assert.equal(def.daily.length, 30, 'default: last 30 days');

    for (const page of ['/dashboard', '/agents', '/leads', '/credits']) {
      const html = await (await fetch(url + page, { headers: { cookie } })).text();
      assert.match(html, /Leads history/);
      assert.match(html, new RegExp(`data-page="${page.slice(1)}"`));
    }
  } finally { srv.close(); }
});

test('WhatsApp login: old key files move into the database and read back the same', async () => {
  const { useMultiFileAuthState } = await import('baileys');
  const auth = await import('../src/wa-auth.js');
  const agent = makeAgent();
  const acc = Number(run('INSERT INTO wa_accounts (agent_id, status) VALUES (?, ?)', agent, 'connected').lastInsertRowid);
  const dir = auth.legacyDir(acc);
  const old = await useMultiFileAuthState(dir);
  await old.saveCreds();
  await old.state.keys.set({ session: { '974555:1@s.whatsapp.net': { k: Buffer.from('secret') } }, 'pre-key': { 5: { pub: Buffer.from([1, 2, 3]) } } });
  assert.ok(fs.readdirSync(dir).length >= 3);

  auth.importAllLegacy();
  assert.ok(!fs.existsSync(dir), 'folder removed after import');
  assert.ok(auth.hasSession(acc));
  const st = auth.useDbAuthState(acc);
  assert.deepEqual(st.state.creds.noiseKey, old.state.creds.noiseKey);
  const got = await st.state.keys.get('session', ['974555:1@s.whatsapp.net']);
  assert.equal(Buffer.from(got['974555:1@s.whatsapp.net'].k).toString(), 'secret');
  assert.deepEqual([...(await st.state.keys.get('pre-key', ['5']))['5'].pub], [1, 2, 3]);

  await st.state.keys.set({ 'pre-key': { 5: null, 6: { pub: Buffer.from([9]) } } });
  assert.equal((await st.state.keys.get('pre-key', ['5']))['5'], null);
  assert.deepEqual([...(await st.state.keys.get('pre-key', ['6']))['6'].pub], [9]);

  await st.state.keys.set({ 'sender-key': { 'g@g.us::x': { k: Buffer.from('g') } } });
  assert.equal(one("SELECT COUNT(*) n FROM wa_auth WHERE acc_id = ? AND k LIKE 'sender-key%'", acc).n, 0, 'group keys are not stored');

  auth.clearSession(acc);
  assert.ok(!auth.hasSession(acc));
});

test('only Property Finder lead messages are stored; other chat messages leave nothing behind', () => {
  const agent = makeAgent();
  const before = one('SELECT COUNT(*) n FROM leads').n;
  ingestMessage(agent, { message: { conversation: 'Hi, how are you? see https://example.com/x' }, timestampMs: Date.now(), sender: 'friend' });
  ingestMessage(agent, { message: { extendedTextMessage: { text: 'call me later' } }, timestampMs: Date.now(), sender: 'friend' });
  assert.equal(one('SELECT COUNT(*) n FROM leads').n, before);
});

test('main contact can link as many numbers as the company has seats (not capped at 10)', async () => {
  const { maxAccounts } = await import('../src/wa-accounts.js');
  const { createCompany, setMainContact } = await import('../src/companies.js');
  const email = `big${Date.now()}@x.com`;
  const id = makeAgent(email);
  const co = createCompany('Big Co ' + Date.now(), 50);
  setMainContact(co.id ?? co, email);
  assert.equal(maxAccounts(one('SELECT * FROM agents WHERE id = ?', id)), 50);
  assert.equal(maxAccounts(one('SELECT * FROM agents WHERE id = ?', makeAgent())), 1);
});

test('setup: move numbers by person name to the company account', async () => {
  const { runSetupTasks } = await import('../src/setup-tasks.js');
  const { createCompany, setMainContact } = await import('../src/companies.js');
  const target = `mk${Date.now()}@x.com`;
  makeAgent(target);
  const co = createCompany('Move Co ' + Date.now(), 20);
  setMainContact(co.id ?? co, target);
  const oum = makeAgent(`oumaima${Date.now()}@x.com`);
  const a1 = Number(run('INSERT INTO wa_accounts (agent_id, status, phone) VALUES (?,?,?)', oum, 'connected', '97411100001').lastInsertRowid);
  const other = makeAgent();
  const a2 = Number(run('INSERT INTO wa_accounts (agent_id, status, phone, label) VALUES (?,?,?,?)', other, 'connected', '97411100002', 'Hadeel Line').lastInsertRowid);
  runSetupTasks({ AURA_SETUP_MOVE_WHO: `oumaima${''},hadeel>${target}` });
  const tid = one('SELECT id FROM agents WHERE email = ?', target).id;
  assert.equal(one('SELECT agent_id FROM wa_accounts WHERE id = ?', a1).agent_id, tid);
  assert.equal(one('SELECT agent_id FROM wa_accounts WHERE id = ?', a2).agent_id, tid);
});

test('setup: name a linked number', async () => {
  const { runSetupTasks } = await import('../src/setup-tasks.js');
  const a = Number(run('INSERT INTO wa_accounts (agent_id, status, phone) VALUES (?,?,?)', makeAgent(), 'connected', '97411199999').lastInsertRowid);
  runSetupTasks({ AURA_SETUP_LABEL: '97411199999=Oumaima' });
  assert.equal(one('SELECT label FROM wa_accounts WHERE id = ?', a).label, 'Oumaima');
});

test('tracker: load a list, status follows the picked WhatsApp number, edits and removal', async () => {
  const T = await import('../src/tracker.js');
  const { createCompany } = await import('../src/companies.js');
  const name = 'Track Co ' + Date.now();
  createCompany(name, 50);
  const owner = makeAgent();
  run('INSERT INTO wa_accounts (agent_id, status, phone, label) VALUES (?,?,?,?)', owner, 'connected', '97477700001', 'Call Center');
  const agents = [['Mirela M', 1, 1, 22, 'not_started', '+974 7770 0001', 'Mirela 1'], ['Mirela M', 1, 1, 123, 'duplicate', null, ''], ['Amira Aissa,', 1, 1, 38, 'not_started', null, '']];
  assert.equal(T.seedTracker({ company: name, agents }), 3);
  assert.equal(T.seedTracker({ company: name, agents }), 0, 'safe to run twice');
  const cid = one('SELECT id FROM companies WHERE name = ?', name).id;
  let rows = T.listTracker(cid);
  assert.equal(rows.find((r) => r.listings === 22).state, 'linked');
  assert.equal(rows.find((r) => r.listings === 123).state, 'duplicate');
  assert.equal(rows.find((r) => r.listings === 38).name, 'Amira Aissa');
  run("UPDATE wa_accounts SET status = 'logged_out' WHERE phone = '97477700001'");
  assert.equal(T.listTracker(cid).find((r) => r.listings === 22).state, 'needs_rescan');
  const amira = rows.find((r) => r.listings === 38).id;
  T.updateTracked(amira, { status: 'invited', notes: 'sent link' });
  assert.equal(T.listTracker(cid).find((r) => r.id === amira).state, 'invited');
  assert.throws(() => T.updateTracked(amira, { status: 'linked' }), /Unknown status/);
  assert.deepEqual(T.trackerSummary(cid), { total: 3, linked: 0, needs_rescan: 1, invited: 1, duplicate: 1, to_do: 1 });
  T.removeTracked(amira);
  assert.equal(T.listTracker(cid).length, 2);
});

test('tracker: numbers are matched to agents by the name saved on the number', async () => {
  const T = await import('../src/tracker.js');
  run('DELETE FROM tracker_agents');
  const o = makeAgent();
  const a = Number(run('INSERT INTO wa_accounts (agent_id, status, phone, label) VALUES (?,?,?,?)', o, 'connected', '97455500001', 'Ziad').lastInsertRowid);
  const b = Number(run('INSERT INTO wa_accounts (agent_id, status, phone, label) VALUES (?,?,?,?)', o, 'connected', '97455500002', 'Oumaima').lastInsertRowid);
  T.addTracked({ name: 'Ziad Hellis' }); T.addTracked({ name: 'Oumaima Archich' }); T.addTracked({ name: 'Oumaima Ben Meddeb' });
  const r = T.matchByLabel();
  assert.equal(one("SELECT wa_account_id FROM tracker_agents WHERE name = 'Ziad Hellis'").wa_account_id, a);
  assert.ok(r.left.some((l) => l.includes('Oumaima Archich / Oumaima Ben Meddeb')), 'two Oumaimas: left for the super admin');
  assert.equal(one('SELECT COUNT(*) n FROM tracker_agents WHERE wa_account_id = ?', b).n, 0);
});

test('tracker: link numbers by phone, add an agent missing from the list, set statuses', async () => {
  const T = await import('../src/tracker.js');
  run('DELETE FROM tracker_agents');
  const o = makeAgent();
  const a = Number(run('INSERT INTO wa_accounts (agent_id, status, phone) VALUES (?,?,?)', o, 'connected', '97455500011').lastInsertRowid);
  const b = Number(run('INSERT INTO wa_accounts (agent_id, status, phone) VALUES (?,?,?)', o, 'connected', '97455500012').lastInsertRowid);
  T.addTracked({ name: 'Oumaima Archich', status: 'check' }); T.addTracked({ name: 'Oumaima Ben Meddeb', status: 'check' });
  T.linkByPhone('97455500011=Oumaima Archich; 97455500012=Youssef Jebari');
  assert.equal(one("SELECT wa_account_id FROM tracker_agents WHERE name = 'Oumaima Archich'").wa_account_id, a);
  assert.equal(one("SELECT wa_account_id FROM tracker_agents WHERE name = 'Youssef Jebari'").wa_account_id, b);
  T.setStatuses('Oumaima Ben Meddeb=not_started=');
  assert.equal(one("SELECT status FROM tracker_agents WHERE name = 'Oumaima Ben Meddeb'").status, 'not_started');
});
