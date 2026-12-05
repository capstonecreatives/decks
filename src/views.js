// Server-rendered page shells. Data is loaded by the page scripts in /public.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function layout(title, body, { agent = null, script = '' } = {}) {
  const imp = agent && agent._imp_id ? `<div class="imp">You are logged in as <b>${esc(agent.name)}</b> (${esc(agent.email)}) — everything you do here happens on their account.
    <form method="post" action="/admin/return"><button class="btn sm">Back to super admin</button></form></div>` : '';
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · PF Lead Opener</title>
<link rel="stylesheet" href="/style.css">
</head><body>
<header class="top">
  <a class="brand" href="/">PF Lead Opener</a>
  ${agent ? `<nav>
    <a href="/dashboard">Dashboard</a>
    ${agent.is_admin ? '<a href="/admin">Overview</a><a href="/admin/leads">All leads</a>' : ''}
    <form method="post" action="/logout"><button class="link">Log out</button></form>
  </nav>` : ''}
</header>
${imp}<main>${body}</main>
${[].concat(script || []).map((src) => `<script src="${src}" defer></script>`).join('')}
</body></html>`;
}

const authForm = (title, action, fields, submit, foot, error, notice) => layout(title, `
<section class="card narrow">
  <h1>${esc(title)}</h1>
  ${error ? `<p class="alert err">${esc(error)}</p>` : ''}
  ${notice ? `<p class="alert ok">${esc(notice)}</p>` : ''}
  <form method="post" action="${action}" class="stack">
    ${fields}
    <button class="btn">${esc(submit)}</button>
  </form>
  <p class="muted">${foot}</p>
</section>`);

export const loginPage = ({ error, notice, email = '' } = {}) => authForm('Log in', '/login', `
    <label>Email<input type="email" name="email" required value="${esc(email)}" autocomplete="email"></label>
    <label>Password<input type="password" name="password" required autocomplete="current-password"></label>`,
  'Log in', '<a href="/forgot">Forgot password?</a><br>New here? <a href="/register">Create an account</a>.', error, notice);

export const forgotPage = ({ error, notice, email = '', enabled = true } = {}) => authForm('Forgot password', '/forgot',
  enabled ? `<p class="muted" style="margin:0">Enter your account email and we'll send you a link to set a new password.</p>
    <label>Email<input type="email" name="email" required value="${esc(email)}" autocomplete="email"></label>`
    : '<p class="alert warn">Password reset by email is not set up yet. Ask the admin to reset your password.</p>',
  'Send reset link', '<a href="/login">Back to log in</a>', error, notice);

export const resetPage = ({ token, error } = {}) => authForm('Set a new password', '/reset', `
    <input type="hidden" name="token" value="${esc(token)}">
    <label>New password<input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
    <label>Repeat new password<input type="password" name="password2" required minlength="8" autocomplete="new-password"></label>`,
  'Save new password', '<a href="/login">Back to log in</a>', error);

export const registerPage = ({ error, values = {}, bonus } = {}) => authForm('Create your account', '/register', `
    <label>Full name<input name="name" required value="${esc(values.name)}" autocomplete="name"></label>
    <label>Email<input type="email" name="email" required value="${esc(values.email)}" autocomplete="email"></label>
    <label>Mobile (WhatsApp)<input name="phone" required value="${esc(values.phone)}" placeholder="+974 5xxx xxxx" autocomplete="tel"></label>
    <label>Password<input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
    <label class="check"><input type="checkbox" name="accept" value="1" required>
      I understand this links an unofficial client to my WhatsApp as a "linked device". It only reads
      Property Finder lead messages and never sends anything, but WhatsApp may restrict numbers that use
      unofficial clients.</label>`,
  `Create account — get ${bonus} free credits`, 'Already registered? <a href="/login">Log in</a>', error);

export const dashboardPage = (agent) => layout('Dashboard', `
<section class="grid3">
  <div class="card stat"><div class="label">Credits</div><div class="big" id="credits">–</div>
    <div class="muted small">1 credit per lead opened. Failed opens are free.</div></div>
  <div class="card stat"><div class="label">WhatsApp</div><div class="big" id="wa-status">–</div>
    <div class="muted small" id="wa-phone"></div></div>
  <div class="card stat"><div class="label">Opened (24h)</div><div class="big" id="opened24">–</div>
    <div class="muted small" id="stat-line"></div></div>
</section>

<section class="card" id="notices" hidden></section>

<section class="card" id="wa-card">
  <h2>WhatsApp connection</h2>
  <div id="wa-body"></div>
</section>

<section class="card">
  <div class="row between">
    <h2>Leads</h2>
    <div class="row">
      <input id="q" placeholder="Search ref / title" class="small-input">
      <a class="btn ghost" href="/leads.csv">Download CSV</a>
      <button class="btn ghost" id="fresh">Start fresh from now</button>
    </div>
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Reference</th><th>Title</th><th>Status</th><th>Credit</th><th></th></tr></thead>
    <tbody id="leads"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
  </table></div>
</section>

<section class="card">
  <h2>Credit history</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>When</th><th>Change</th><th>Balance</th><th>Reason</th></tr></thead>
    <tbody id="ledger"></tbody>
  </table></div>
</section>
${agent.__dev ? `<section class="card"><h2>Dev: simulate a Property Finder message</h2>
  <textarea id="sim-text" rows="4">New lead! Reference number: PF-TEST-1 Title: 2BR Apartment, The Pearl https://www.propertyfinder.qa/leads/test-${Date.now()}</textarea>
  <button class="btn" id="sim">Inject message</button></section>` : ''}
`, { agent, script: '/dashboard.js' });

const adminNav = (active) => `<div class="tabs">
  <a href="/admin" class="${active === 'overview' ? 'on' : ''}">Overview &amp; agents</a>
  <a href="/admin/leads" class="${active === 'leads' ? 'on' : ''}">All leads</a>
</div>`;

export const adminPage = (agent) => layout('Super admin', `
${adminNav('overview')}
<section class="grid4" id="kpis"></section>

<section class="card">
  <div class="row between"><h2>Leads opened per day</h2><span class="muted small" id="chart-note"></span></div>
  <div id="chart" class="chart" role="img" aria-label="Leads opened per day, last 30 days"></div>
  <details><summary class="muted small">Show as table</summary><div class="table-wrap"><table id="chart-table"></table></div></details>
</section>

<section class="card">
  <h2>Top agents (last 30 days)</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Agent</th><th>Opened 30d</th><th>Failed 30d</th><th>Waiting now</th><th>Credits</th><th>WhatsApp</th><th>Last lead</th></tr></thead>
    <tbody id="top"></tbody>
  </table></div>
</section>

<section class="card">
  <p class="muted small" style="margin-top:0">New sign-ups appear at the top as <b>Pending approval</b>. Approving gives them their welcome credits and lets them connect WhatsApp. <b>∞ Unlimited</b> accounts are never charged and never wait for credits. <b>Reset password</b> gives you a temporary password to pass on. Click a name to see everything about that account.</p>
  <div class="row between"><h2>Agents</h2>
    <div class="row"><input id="q" placeholder="Search name / email" class="small-input"><a class="btn ghost" href="/admin/leads.csv">Download all leads (CSV)</a></div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Agent</th><th>WhatsApp</th><th>Credits</th><th>Opened</th><th>Waiting</th><th>Failed</th><th>Joined</th><th>Adjust credits</th></tr></thead>
    <tbody id="agents"></tbody>
  </table></div>
</section>`, { agent, script: ['/common.js', '/admin.js'] });

export const adminAgentPage = (agent, id) => layout('Agent', `
${adminNav('')}
<p><a href="/admin">← All agents</a></p>
<section class="card" id="profile" data-id="${Number(id)}"><p class="muted">Loading…</p></section>
<section class="grid4" id="kpis"></section>
<section class="card">
  <h2>Leads opened per day</h2>
  <div id="chart" class="chart" role="img" aria-label="Leads opened per day, last 30 days"></div>
  <details><summary class="muted small">Show as table</summary><div class="table-wrap"><table id="chart-table"></table></div></details>
</section>
<section class="card">
  <div class="row between"><h2>Leads</h2><a class="btn ghost" href="/admin/leads.csv?agent=${Number(id)}">Download CSV</a></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Reference</th><th>Title</th><th>Status</th><th>Time to open</th><th>Credit</th></tr></thead>
    <tbody id="leads"></tbody>
  </table></div>
</section>
<section class="grid2">
  <section class="card"><h2>Credit history</h2><div class="table-wrap"><table>
    <thead><tr><th>When</th><th>Change</th><th>Balance</th><th>Reason</th></tr></thead><tbody id="ledger"></tbody></table></div></section>
  <section class="card"><h2>Alerts sent to this agent</h2><div id="alerts"></div></section>
</section>`, { agent, script: ['/common.js', '/admin-agent.js'] });

export const adminLeadsPage = (agent) => layout('All leads', `
${adminNav('leads')}
<section class="card">
  <div class="row between"><h2>All leads, every agent</h2>
    <div class="row">
      <input id="q" placeholder="Search ref, title, agent" class="small-input">
      <select id="status" class="small-input">
        <option value="">All statuses</option><option value="opened">Opened</option><option value="queued">Queued</option>
        <option value="waiting_credits">Waiting – no credits</option><option value="failed">Failed</option>
        <option value="expired">Expired</option><option value="skipped">Skipped</option>
      </select>
      <a class="btn ghost" href="/admin/leads.csv">Download CSV</a>
    </div></div>
  <p class="muted small" id="count"></p>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Agent</th><th>Reference</th><th>Title</th><th>Status</th><th>Time to open</th><th>Credit</th></tr></thead>
    <tbody id="leads"></tbody>
  </table></div>
</section>`, { agent, script: ['/common.js', '/admin-leads.js'] });
