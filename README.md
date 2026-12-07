# Aura by Capstone Property

Opens new Property Finder lead links from WhatsApp **on a server, 24/7**, so it keeps
working when the agent's browser is closed or laptop is off. It replaces the
"WhatsApp PropertyFinder Lead Opener" userscript.

It never sends a message, never opens a customer chat and never marks anything as read.

## How it works

**Menu (left panel).** *Dashboard* (credits, WhatsApp, auto-open switch, a report for any dates:
Today / 7 days / 30 days / This month / Last month or From–To, with leads per agent), *Agents*
(the WhatsApp numbers, each counted as an agent, with their leads in the chosen dates),
*Leads history* (filters + CSV), *Credits* (history with dates). Super admin also gets
*Overview* (all agents, same date report), *Accounts*, *Companies* and *All leads*.
Every list shows 20 rows per page.

1. **Register:** an agent signs up. Their account is **pending** until an admin clicks
   **Approve** on the Admin page; only then do they get `SIGNUP_CREDITS` (100) free credits
   and can link WhatsApp. Admins are notified of each sign-up. Admins can also **Suspend**
   an agent (unlinks WhatsApp, stops opening, keeps credits). `REQUIRE_APPROVAL=0` turns this off.
2. **Link WhatsApp once:** *Agents* (or *WhatsApp*) → Connect → scan the QR code from
   *WhatsApp → Settings → Linked devices*. The server is now a linked device. It
   only listens, and does not show as "online", so the phone still gets notifications.
3. **A lead arrives:** any incoming 1-to-1 message containing a
   `propertyfinder.*/leads/...` link becomes a lead. The reference number and title
   are read from the message. The same link is never handled twice. Leads older than
   48h, group messages and your own messages are ignored.
4. **Opening:** the server requests the PF link and follows its redirects. It
   **stops at the hop to wa.me / api.whatsapp.com and never requests it**, the same
   point where the userscript turned back. If PF redirects with JavaScript, headless
   Chromium runs the page, and every request to WhatsApp is blocked.
5. **Credits:** 1 credit is charged **only after a successful open**. Failures are
   retried 3 times (after 1, 5 and 15 minutes) and are free. Every change is in
   the credit history.
6. **0 credits:** leads wait as "Waiting – no credits" and the agent is notified.
   When an admin tops up, waiting leads still inside 48h are opened automatically.
7. **Companies and agent seats (super admin):** *Companies* page → add a company with its number
   of agent seats and share its sign-up link. Agents who register through it join that company.
   Each WhatsApp number is one agent (a main contact with 3 numbers uses 3 seats; an agent with
   no number yet uses 1). When all are used the link refuses sign-ups, approval is refused
   and nobody can be moved in. Lowering the limit never suspends anyone. Move an agent between
   companies on their agent page.
7. **Main contact and moving numbers:** each company can have a *main contact* (Companies page),
   who can link several WhatsApp numbers like the super admin. On the *Agents* page the super admin
   can **Move to…** any of their linked numbers to another account by email: the link is kept (no
   new QR scan); new leads from it go to that account, earlier leads stay where they were.
7. **Several WhatsApp numbers (super admin):** the super admin can link up to 10 numbers
   (`WA_MAX_ADMIN`) from *Agents → WhatsApp numbers → + Add number*, and name, disconnect
   or remove each one. Agents link one number. A lead that reaches two numbers is opened and
   counted once; the leads table shows which number it came in on.
7. **Auto-open switch (agent):** each agent can turn auto-open **off** from their dashboard.
   While off, new leads are listed as "Skipped – opener was off" and are neither opened nor
   charged (Retry still opens one by hand). Turning it on resumes with new leads.
8. **Alerts** (in the dashboard, and by email if SMTP is set): low credits (≤10),
   0 credits, WhatsApp unlinked, a lead that failed 3 times.
9. **Admin page:** every agent's credits, WhatsApp status and counts, plus
   top-up / deduct with a note.

## Run locally

Requires Node.js 22.13+ (it uses the built-in `node:sqlite`).

```bash
npm install
```

```bash
DEV_TOOLS=1 npm start
```

Open http://localhost:3000 and register.

## Roles

- **Super admin:** the email(s) in `ADMIN_EMAILS`, synced on every start. Always approved and
  unlimited. Approves/suspends agents, adds or removes credits, gives **∞ unlimited** credits,
  resets agents' passwords (gets a temporary password to pass on).
- **Super admin pages:** *Overview* (leads opened today/7d/30d, success rate, median time to
  open, waiting/queued, agents, WhatsApp links needing a re-scan, credits used and held, a
  30-day chart, top agents), *All leads* (every agent, search, status filter, CSV), and a page
  per agent (profile, stats, chart, full lead log, credit history, alerts sent) with **Log in as**
  (opens their account in a 2-hour session with a "Back to super admin" banner; logged as
  `[audit]` in the server log).
- **Agent:** everyone else. Any other account that was an admin is changed to agent.
- With `ADMIN_EMAILS` empty (local development only) the first account to register is admin.
- **Super admin forgot their password?** In Railway → Variables set `ADMIN_RESET_PASSWORD` to a
  temporary password (8+ characters). The app restarts and sets it on the super admin account.
  Log in, then **delete the variable**. With
`DEV_TOOLS=1` the dashboard has a box for simulating a PF message.

For the JavaScript-redirect fallback, add Chromium:

```bash
npm install playwright && npx playwright install chromium
```

```bash
npm test
```

## Email (forgot password, alerts)

Without email the app works, but "Forgot password?" is switched off and alerts show only in
the dashboard. Railway blocks SMTP on its cheaper plans, so use **Brevo** (free, 300/day):

1. Sign up at brevo.com → **Senders, Domains & Dedicated IPs → Senders → Add a sender** with
   your Gmail address, and click the confirmation email Brevo sends you.
2. **SMTP & API → API keys → Generate a new API key.**
3. In Railway → service → **Variables**, add `BREVO_API_KEY` = the key and
   `MAIL_FROM` = `Aura by Capstone Property <the Gmail you verified>`.

Once email works, new accounts must also confirm their email before getting credits.

## Deploy on Railway

1. railway.com → **New Project** → **Deploy from GitHub repo** → `capstonecreatives/decks`.
2. Open the new service → **Settings** → **Source** → set **Branch** to `pf-lead-opener`.
   (The `Dockerfile` and `railway.json` are picked up automatically.)
3. Right-click the service on the canvas → **Attach volume** → mount path **`/data`**.
4. **Settings → Networking → Generate Domain** (port 3000). Copy the `https://….up.railway.app` address.
5. **Variables** → add:
   - `BASE_URL` = that address
   - `COOKIE_SECURE` = `1`
   - `ADMIN_EMAILS` = your email
6. Deploy. Open the address and register: the first account is the admin.

Keep it at **1 replica**: two copies would fight over the same WhatsApp link.

## Deploy (other hosts)

It must run on an **always-on server with a persistent disk**, because `DATA_DIR`
holds the database and the WhatsApp sessions. A small VPS, Railway or Render with
a volume, or Fly.io all work. With Docker:

```bash
docker build -t pf-lead-opener .
```

```bash
docker run -d --restart=always -p 3000:3000 -v pflo-data:/data -e BASE_URL=https://your-domain -e COOKIE_SECURE=1 pf-lead-opener
```

Put it behind HTTPS (Caddy, nginx or the host's TLS). See `.env.example` for all settings.

## First real test (do this before onboarding agents)

1. Link your own WhatsApp and wait for a real PF lead.
2. Confirm in the dashboard that it shows **Opened**, and note the *method* (`http` or `browser`).
3. **Check in your Property Finder account that the lead registered as opened or
   responded.** If it did not, PF needs something only the agent's own click
   provides; try `OPEN_MODE=browser` and test again.

## Known limits

- Uses an unofficial WhatsApp client (Baileys). WhatsApp may restrict numbers that
  use unofficial clients. Agents accept this at signup.
- A linked device drops if the phone stays offline for about 14 days. The agent is
  alerted and must scan again.
- Top-ups are manual (admin page). Online payment is not built yet.
- WhatsApp session files in `DATA_DIR` are not encrypted. Protect that disk.

## Code map

| File | What it does |
|---|---|
| `src/whatsapp.js` | One linked-device connection per agent, QR, reconnects, restores on restart |
| `src/leads.js` | Finds PF lead links in messages, dedupes, 48h window |
| `src/opener.js` | Follows the PF redirect and stops before WhatsApp (HTTP or headless Chromium) |
| `src/worker.js` | Queue: opens leads, charges credits, retries, expires |
| `src/credits.js` | Balance + ledger: signup bonus, charge per lead, admin top-ups |
| `src/app.js` | Routes: register/login, dashboard API, CSV, admin |

---
© 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential; see [LICENSE](LICENSE).
