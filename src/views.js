// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Server-rendered page shells. Data is loaded by the page scripts in /public.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Fingerprint of /public: changes on every deploy that touches a script or
// style, so browsers fetch the new files instead of an hour-old cached copy.
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const V = (() => {
  const h = createHash('sha256');
  for (const f of readdirSync(publicDir).sort()) { try { h.update(f).update(readFileSync(publicDir + f)); } catch {} }
  return h.digest('hex').slice(0, 10);
})();
const asset = (path) => `${path}?v=${V}`;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  users: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01"/>',
  phone: '<path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2"/>',
  building: '<path d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 7h3M8 11h3M8 15h3"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

const head = (title) => `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Aura by Capstone Property</title>
<link rel="icon" href="${asset('/favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${asset('/style.css')}">
</head>`;

const brand = `<a class="brand" href="/"><span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="6.8"/><circle cx="12" cy="12" r="10.2" opacity=".45"/></svg></span><span class="brand-text"><b>Aura</b><small>by Capstone Property</small></span></a>`;

export function layout(title, body, { agent = null, script = '', active = '' } = {}) {
  const scripts = [].concat(script || []).map((src) => `<script src="${asset(src)}" defer></script>`).join('');
  if (!agent) {
    return `${head(title)}<body class="auth">
<div class="auth-wrap">
  <div class="auth-hero">
    ${brand}
    <h1 class="hero">Open every lead.<br><span class="grad">Automatically.</span></h1>
    <p class="muted">Property Finder leads from WhatsApp are opened for you 24/7, even when your laptop is off.</p>
  </div>
  <div class="auth-card">${body}</div>
</div>
<footer class="auth-foot">© ${new Date().getFullYear()} Aura by Capstone Property. All rights reserved.</footer>
${scripts}</body></html>`;
  }
  const imp = agent._imp_id ? `<div class="imp">You are logged in as <b>${esc(agent.name)}</b> (${esc(agent.email)}). Everything you do here happens on their account.
    <form method="post" action="/admin/return"><button class="btn sm">Back to super admin</button></form></div>` : '';
  const link = (href, key, ic, label) => `<a href="${href}" class="${active === key ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`;
  const initials = esc((String(agent.name || '').match(/\p{L}+/gu) || ['?']).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
  return `${head(title)}<body class="app" data-page="${esc(active)}">
<aside class="side">
  ${brand}
  <nav>
    ${link('/dashboard', 'dashboard', 'home', 'Dashboard')}
    ${link('/agents', 'agents', agent._multi ? 'users' : 'phone', agent._multi ? 'Agents' : 'WhatsApp')}
    ${link('/leads', 'leads', 'list', 'Leads history')}
    ${link('/credits', 'credits', 'wallet', 'Credits')}
    ${agent.is_admin ? `<div class="nav-label">Super admin</div>
    ${link('/admin', 'overview', 'chart', 'Overview')}
    ${link('/admin/accounts', 'accounts', 'users', 'Accounts')}
    ${link('/admin/companies', 'companies', 'building', 'Companies')}
    ${link('/admin/tracker', 'tracker', 'check', 'Tracker')}
    ${link('/admin/leads', 'allleads', 'list', 'All leads')}` : ''}
  </nav>
  <div class="me">
    <span class="avatar">${initials}</span>
    <span class="who"><b>${esc(agent.name)}</b><small>${agent.is_admin ? 'Super admin' : agent._multi ? 'Main contact' : 'Agent'}</small></span>
    <form method="post" action="/logout"><button class="icon-btn" title="Log out" aria-label="Log out">${icon('out')}</button></form>
  </div>
</aside>
<div class="shell">
  ${imp}
  <header class="topbar">
    <div><h1>${esc(title)}</h1><div class="sub"><span id="clock"></span><span class="live" id="live">● Opener running 24/7</span></div></div>
  </header>
  <main>${body}</main>
  <footer class="app-foot">© ${new Date().getFullYear()} Aura by Capstone Property. All rights reserved.</footer>
</div>
<script src="${asset('/shell.js')}" defer></script>
${scripts}</body></html>`;
}

const authForm = (title, action, fields, submit, foot, error, notice) => layout(title, `
  <h2>${esc(title)}</h2>
  ${error ? `<p class="alert err">${esc(error)}</p>` : ''}
  ${notice ? `<p class="alert ok">${esc(notice)}</p>` : ''}
  <form method="post" action="${action}" class="stack">
    ${fields}
    <button class="btn wide">${esc(submit)}</button>
  </form>
  <p class="muted small foot">${foot}</p>`);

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

export const registerPage = ({ error, values = {}, bonus, company } = {}) => authForm('Create your account', '/register', `
    ${company ? `<p class="alert ok" style="margin:0">Joining <b>${esc(company.name)}</b></p><input type="hidden" name="company" value="${esc(company.invite_code)}">` : ''}
    <label>Full name<input name="name" required value="${esc(values.name)}" autocomplete="name"></label>
    <label>Email<input type="email" name="email" required value="${esc(values.email)}" autocomplete="email"></label>
    <label>Mobile (WhatsApp)<input name="phone" required value="${esc(values.phone)}" placeholder="+974 5xxx xxxx" autocomplete="tel"></label>
    <label>Password<input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
    <label class="check"><input type="checkbox" name="accept" value="1" required>
      I understand this links an unofficial client to my WhatsApp as a "linked device". It only reads
      Property Finder lead messages and never sends anything, but WhatsApp may restrict numbers that use
      unofficial clients.</label>`,
  `Create account — get ${bonus} free credits`, 'Already registered? <a href="/login">Log in</a>', error);

// A date range for reports, with quick picks. Used by Dashboard and Overview.
const reportBar = (title) => `<div class="row between report-head"><h2>${title}</h2>
  <div class="filters" style="margin:0">
    <label>From<input type="date" id="r-from"></label><label>To<input type="date" id="r-to"></label>
    <div class="presets"><button class="btn ghost sm" data-rrange="today">Today</button><button class="btn ghost sm" data-rrange="7">7 days</button>
      <button class="btn ghost sm" data-rrange="30">30 days</button><button class="btn ghost sm" data-rrange="month">This month</button>
      <button class="btn ghost sm" data-rrange="lastmonth">Last month</button></div>
  </div></div>`;
const pager = (id) => `<div class="pager" id="${id}"></div>`;
const agentScripts = ['/common.js', '/dashboard.js'];

export const dashboardPage = (agent) => layout('Dashboard', `
<section class="grid3">
  <div class="card stat"><div class="label">Credits</div><div class="big" id="credits">–</div>
    <div class="muted small">1 credit per lead opened. Failed opens are free. <a href="/credits">History</a></div></div>
  <div class="card stat"><div class="label">WhatsApp</div><div class="big" id="wa-status">–</div>
    <div class="muted small"><span id="wa-phone"></span> <a href="/agents">Manage</a></div></div>
  <div class="card stat"><div class="label">Opened (24h)</div><div class="big" id="opened24">–</div>
    <div class="muted small" id="stat-line"></div></div>
</section>

<section class="card opener" id="opener-card">
  <div>
    <h2 style="margin:0 0 4px">Auto-open leads</h2>
    <div class="muted small" id="opener-text">Loading…</div>
  </div>
  <button class="switch" id="opener-switch" role="switch" aria-checked="false" aria-label="Auto-open leads" disabled><span></span></button>
</section>

<section class="card" id="notices" hidden></section>

<section class="card">
  ${reportBar('Report')}
  <div class="grid4" id="stats-kpis"></div>
  <h3 class="sub-h">Leads opened per day <span class="muted small" id="stats-note"></span></h3>
  <div id="stats-chart" class="chart" role="img" aria-label="Leads opened per day"></div>
  <details><summary class="muted small">Show as table</summary><div class="table-wrap"><table id="stats-table"></table></div></details>
</section>

<section class="card">
  <div class="row between"><h2 style="margin:0">Leads history <span class="muted small" id="leads-range"></span></h2><a class="btn ghost sm" href="/leads">Filters &amp; CSV →</a></div>
  <div class="summary" id="f-summary" style="margin-top:12px"></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Reference</th><th>Title</th><th>Status</th><th>Credit</th><th></th></tr></thead>
    <tbody id="leads"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
  </table></div>
  ${pager('leads-pager')}
</section>

<section class="card" id="numbers-card" hidden>
  <h2>Per agent <span class="muted small">(each WhatsApp number)</span></h2>
  <div id="stats-numbers"></div>
</section>
${agent.__dev ? `<section class="card"><h2>Dev: simulate a Property Finder message</h2>
  <textarea id="sim-text" rows="4">New lead! Reference number: PF-TEST-1 Title: 2BR Apartment, The Pearl https://www.propertyfinder.qa/leads/test-${Date.now()}</textarea>
  <button class="btn" id="sim">Inject message</button></section>` : ''}
`, { agent, script: agentScripts, active: 'dashboard' });

export const agentsPage = (agent) => layout(agent._multi ? 'Agents' : 'WhatsApp', `
<section class="card" id="wa-card">
  <div class="row between"><h2 id="wa-title">WhatsApp connection</h2><button class="btn ghost sm" id="wa-add" hidden>+ Add number</button></div>
  <div id="wa-body"></div>
</section>
<section class="card" id="numbers-report">
  ${reportBar('Leads per agent')}
  <div id="stats-numbers"></div>
</section>
`, { agent, script: agentScripts, active: 'agents' });

export const leadsPage = (agent) => layout('Leads history', `
<section class="card">
  <div class="row between">
    <h2>Leads</h2>
    <div class="row">
      <a class="btn ghost" href="/leads.csv" id="csv">Download CSV</a>
      <button class="btn ghost" id="fresh">Start fresh from now</button>
    </div>
  </div>
  <div class="filters" id="filters">
    <label id="f-number-wrap" hidden>Agent / number<select id="f-number"></select></label>
    <label>From<input type="date" id="f-from"></label>
    <label>To<input type="date" id="f-to"></label>
    <label>Status<select id="f-status">
      <option value="">All</option><option value="opened">Opened</option><option value="waiting_credits">Waiting – no credits</option>
      <option value="failed">Failed</option><option value="queued">Queued</option><option value="skipped">Skipped</option><option value="expired">Expired</option>
    </select></label>
    <label>Search<input id="q" placeholder="Ref / title"></label>
    <div class="presets"><button class="btn ghost sm" data-range="today">Today</button><button class="btn ghost sm" data-range="7">7 days</button>
      <button class="btn ghost sm" data-range="month">This month</button><button class="btn ghost sm" data-range="clear">Clear</button></div>
  </div>
  <div class="summary" id="f-summary"></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Reference</th><th>Title</th><th>Status</th><th>Credit</th><th></th></tr></thead>
    <tbody id="leads"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
  </table></div>
  ${pager('leads-pager')}
</section>
`, { agent, script: agentScripts, active: 'leads' });

export const creditsPage = (agent) => layout('Credits', `
<section class="grid3">
  <div class="card stat"><div class="label">Balance</div><div class="big" id="credits">–</div>
    <div class="muted small">1 credit per lead opened. Failed opens are free.</div></div>
  <div class="card stat"><div class="label">Used in period</div><div class="big" id="c-used">–</div><div class="muted small" id="c-used-sub"></div></div>
  <div class="card stat"><div class="label">Added in period</div><div class="big" id="c-added">–</div><div class="muted small">top-ups and welcome credits</div></div>
</section>
<section class="card">
  <div class="row between"><h2>Credit history</h2>
    <div class="filters" style="margin:0">
      <label>From<input type="date" id="c-from"></label><label>To<input type="date" id="c-to"></label>
      <div class="presets"><button class="btn ghost sm" data-crange="month">This month</button><button class="btn ghost sm" data-crange="lastmonth">Last month</button>
        <button class="btn ghost sm" data-crange="clear">All time</button></div>
    </div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>When</th><th>Change</th><th>Balance</th><th>Reason</th></tr></thead>
    <tbody id="ledger"><tr><td colspan="4" class="muted">Loading…</td></tr></tbody>
  </table></div>
  ${pager('ledger-pager')}
</section>
`, { agent, script: agentScripts, active: 'credits' });

export const adminPage = (agent) => layout('Overview', `
<section class="grid4" id="kpis-now"></section>

<section class="card" id="tracker-card" hidden>
  <div class="row between"><h2 style="margin:0">Onboarding tracker</h2><a class="btn ghost sm" href="/admin/tracker">Open tracker →</a></div>
  <div class="grid4" id="tracker-kpis" style="margin-top:14px"></div>
</section>

<section class="card">
  ${reportBar('Report')}
  <div class="grid4" id="kpis"></div>
  <h3 class="sub-h">Leads opened per day <span class="muted small" id="chart-note"></span></h3>
  <div id="chart" class="chart" role="img" aria-label="Leads opened per day"></div>
  <details><summary class="muted small">Show as table</summary><div class="table-wrap"><table id="chart-table"></table></div></details>
</section>

<section class="card">
  <div class="row between"><h2>Agents in this period</h2><a class="btn ghost sm" id="report-csv" href="/admin/leads.csv">Download these leads (CSV)</a></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Agent</th><th>Company</th><th class="num">Leads</th><th class="num">Opened</th><th class="num">Failed</th><th class="num">Credits</th><th>WhatsApp</th><th>Last lead</th></tr></thead>
    <tbody id="top"></tbody>
  </table></div>
  ${pager('top-pager')}
</section>`, { agent, script: ['/common.js', '/admin.js'], active: 'overview' });

export const adminAccountsPage = (agent) => layout('Accounts', `
<section class="card">
  <p class="muted small" style="margin-top:0">New sign-ups appear at the top as <b>Pending approval</b>. Approving gives them their welcome credits and lets them connect WhatsApp. <b>∞ Unlimited</b> accounts are never charged and never wait for credits. <b>Reset password</b> gives you a temporary password to pass on. Click a name to see everything about that account.</p>
  <div class="row between"><h2>Accounts</h2>
    <div class="row"><select id="f-company" class="small-input"><option value="">All companies</option></select>
      <input id="q" placeholder="Search name, email, company" class="small-input"></div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Agent</th><th>WhatsApp</th><th>Credits</th><th>Opened</th><th>Waiting</th><th>Failed</th><th>Joined</th><th>Adjust credits</th></tr></thead>
    <tbody id="agents"></tbody>
  </table></div>
  ${pager('agents-pager')}
</section>`, { agent, script: ['/common.js', '/admin.js'], active: 'accounts' });

export const adminAgentPage = (agent, id, name = 'Agent') => layout(name, `
<p><a href="/admin/accounts">← All accounts</a></p>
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
  <div class="pager" id="leads-pager"></div>
</section>
<section class="grid2">
  <section class="card"><h2>Credit history</h2><div class="table-wrap"><table>
    <thead><tr><th>When</th><th>Change</th><th>Balance</th><th>Reason</th></tr></thead><tbody id="ledger"></tbody></table></div>
    <div class="pager" id="ledger-pager"></div></section>
  <section class="card"><h2>Alerts sent to this agent</h2><div id="alerts"></div></section>
</section>`, { agent, script: ['/common.js', '/admin-agent.js'], active: 'accounts' });

export const adminCompaniesPage = (agent) => layout('Companies', `
<section class="card">
  <h2>Add a company</h2>
  <p class="muted small" style="margin-top:0">Set how many agents the company can have. <b>Each WhatsApp number is one agent</b>: an agent with one number uses one seat, a main contact with three numbers uses three. Share the sign-up link: everyone who registers through it joins that company. When all seats are used, the link stops accepting sign-ups, and no more agents can be approved or numbers linked.</p>
  <form id="new" class="row">
    <input name="name" placeholder="Company name, e.g. Capstone Property" required class="small-input" style="min-width:260px">
    <label class="row small" style="gap:6px">Agent seats <input name="max_agents" type="number" min="1" max="10000" step="1" value="5" required style="width:90px"></label>
    <button class="btn">Add company</button>
  </form>
</section>
<section class="card">
  <h2>Companies</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Company</th><th>Seats used</th><th>Agent seats</th><th>Sign-up link</th><th>Main contact</th><th></th></tr></thead>
    <tbody id="companies"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
  </table></div>
</section>`, { agent, script: ['/common.js', '/admin-companies.js'], active: 'companies' });

export const adminTrackerPage = (agent) => layout('Tracker', `
<section class="grid4" id="t-kpis"></section>
<section class="card">
  <div class="row between"><h2 style="margin:0">Agents to set up</h2>
    <div class="row"><select id="t-company" class="small-input"></select><input id="t-q" class="small-input" placeholder="Search name or notes"></div></div>
  <p class="muted small">Agents of each company as listed on Property Finder. Pick an agent's WhatsApp number once it is linked in Aura: the status then follows that number (<b>Linked</b> while connected, <b>Needs re-scan</b> if it drops). Until then, set the status by hand.</p>
  <div class="filters" id="t-filter"></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Agent</th><th>Status</th><th>WhatsApp number in Aura</th><th class="num">Listings</th><th>Notes</th><th></th></tr></thead>
    <tbody id="t-rows"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
  </table></div>
  ${pager('t-pager')}
</section>
<section class="card">
  <h2>Add an agent</h2>
  <form id="t-new" class="row">
    <input name="name" placeholder="Agent name" required class="small-input" style="min-width:220px">
    <select name="company_id" id="t-new-company" class="small-input"></select>
    <input name="listings" type="number" min="0" placeholder="Listings" style="width:110px">
    <label class="row small" style="gap:6px"><input type="checkbox" name="superagent"> SuperAgent</label>
    <button class="btn">Add</button>
  </form>
</section>`, { agent, script: ['/common.js', '/admin-tracker.js'], active: 'tracker' });

export const adminLeadsPage = (agent) => layout('All leads', `
<section class="card">
  <div class="row between"><h2>All leads, every agent</h2><a class="btn ghost" href="/admin/leads.csv" id="csv">Download CSV</a></div>
  <div class="filters">
    <label>Agent<select id="f-agent"><option value="">All agents</option></select></label>
    <label>From<input type="date" id="f-from"></label>
    <label>To<input type="date" id="f-to"></label>
    <label>Status<select id="status">
      <option value="">All</option><option value="opened">Opened</option><option value="queued">Queued</option>
      <option value="waiting_credits">Waiting – no credits</option><option value="failed">Failed</option>
      <option value="expired">Expired</option><option value="skipped">Skipped</option>
    </select></label>
    <label>Search<input id="q" placeholder="Ref, title, agent"></label>
    <div class="presets"><button class="btn ghost sm" data-range="today">Today</button><button class="btn ghost sm" data-range="7">7 days</button>
      <button class="btn ghost sm" data-range="month">This month</button><button class="btn ghost sm" data-range="clear">Clear</button></div>
  </div>
  <div class="summary" id="count"></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Received</th><th>Agent</th><th>Reference</th><th>Title</th><th>Status</th><th>Time to open</th><th>Credit</th></tr></thead>
    <tbody id="leads"></tbody>
  </table></div>
  <div class="pager" id="leads-pager"></div>
</section>`, { agent, script: ['/common.js', '/admin-leads.js'], active: 'allleads' });
