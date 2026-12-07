// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// One-off changes the super admin asked to have made for them, applied at
// start-up from Railway variables (then the variables are removed). Each step
// is safe to run again: it only changes what isn't already as asked.
//
//   AURA_SETUP_CONTACT = "Company name|contact@email"   main contact of a company
//   AURA_SETUP_MOVE    = "97411111111,97422222222>contact@email"   move linked numbers
import { all, one } from './db.js';
import { createCompany, extraNumberError, setMainContact } from './companies.js';
import { maxAccounts, moveAccount } from './wa-accounts.js';

export function runSetupTasks(env = process.env) {
  if (env.AURA_SETUP_CONTACT) {
    try {
      const [name, email] = env.AURA_SETUP_CONTACT.split('|').map((s) => s.trim());
      let c = one('SELECT id FROM companies WHERE name = ? COLLATE NOCASE', name);
      if (!c) {
        c = { id: createCompany(name, 10) };
        console.log(`[setup] created company "${name}" with 10 agent seats`);
      }
      setMainContact(c.id, email);
      console.log(`[setup] ${email} is now in "${name}" as its main contact`);
    } catch (e) { console.error('[setup] main contact not set:', e.message); }
  }
  if (env.AURA_SETUP_MOVE) {
    const [phones, emailRaw] = env.AURA_SETUP_MOVE.split('>');
    const email = String(emailRaw || '').trim().toLowerCase();
    const to = one('SELECT * FROM agents WHERE email = ?', email);
    if (!to) { console.error(`[setup] no account ${email}; nothing moved`); return; }
    for (const p of phones.split(',').map((s) => s.replace(/\D/g, '')).filter(Boolean)) {
      const acc = one('SELECT * FROM wa_accounts WHERE phone = ?', p);
      if (!acc) { console.error(`[setup] no linked number +${p}`); continue; }
      if (acc.agent_id === to.id) { console.log(`[setup] +${p} already belongs to ${email}`); continue; }
      if (all('SELECT id FROM wa_accounts WHERE agent_id = ?', to.id).length >= maxAccounts(to)) {
        console.error(`[setup] ${email} cannot take more numbers; +${p} not moved`); continue;
      }
      const seat = extraNumberError(to.id);
      if (seat) { console.error(`[setup] +${p} not moved: ${seat}`); continue; }
      moveAccount(acc.id, to.id);
      console.log(`[setup] moved +${p} (account=${acc.id}) from agent ${acc.agent_id} to ${email} (agent ${to.id})`);
    }
  }
}
