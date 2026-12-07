// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// One WhatsApp "linked device" per linked number (see wa-accounts.js), kept
// alive on the server. Agents have one number; the super admin can have several.
//
// It only LISTENS. It never sends a message, never marks anything read, and
// does not appear online (markOnlineOnConnect: false), so the agent's phone
// keeps getting its normal notifications.
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers, DisconnectReason, fetchLatestBaileysVersion, normalizeMessageContent, isJidGroup, isJidBroadcast, isJidNewsletter,
} from 'baileys';
import { config } from './config.js';
import { useDbAuthState, hasSession, clearSession, importAllLegacy } from './wa-auth.js';
import { all } from './db.js';
import { getAccount, setAccountStatus } from './wa-accounts.js';
import { ingestMessage } from './leads.js';
import { notify } from './notify.js';

const logger = pino({ level: process.env.WA_LOG_LEVEL || 'warn' });
const sessions = new Map();   // accountId -> { agentId, sock, qr, status, retries, timer, stopping }
let waVersion = null;


function setStatus(accId, status, extra = {}) {
  const s = sessions.get(accId);
  if (s) s.status = status;
  setAccountStatus(accId, status, extra);
}

let onNewLeads = () => {};
export function onLeads(fn) { onNewLeads = fn; }

function handleMessages(agentId, accId, { messages, type }) {
  // 'notify' = arrived live; 'append' = arrived while we were disconnected.
  if (type !== 'notify' && type !== 'append') return;
  let created = 0;
  for (const m of messages) {
    const jid = m.key?.remoteJid || '';
    if (m.key?.fromMe) continue;
    if (jid === 'status@broadcast' || jid.endsWith('@g.us') || jid.endsWith('@newsletter')) continue;
    const content = normalizeMessageContent(m.message);
    if (!content) continue;
    const ts = Number(m.messageTimestamp || 0) * 1000 || Date.now();
    const sender = m.verifiedBizName || m.pushName || jid;
    created += ingestMessage(agentId, { message: content, timestampMs: ts, sender, accountId: accId }).length;
  }
  if (created) onNewLeads(agentId);
}

export async function connect(accId) {
  const acc = getAccount(accId);
  if (!acc) throw new Error('No such WhatsApp account');
  const agentId = acc.agent_id;
  let s = sessions.get(accId);
  if (s?.sock && ['connected', 'connecting', 'waiting_qr'].includes(s.status)) return s.status;
  if (!s) { s = { retries: 0, agentId }; sessions.set(accId, s); }
  s.stopping = false;
  clearTimeout(s.timer);
  setStatus(accId, 'connecting');

  if (!waVersion) {
    try { waVersion = (await fetchLatestBaileysVersion()).version; } catch { /* use bundled version */ }
  }
  const { state, saveCreds } = useDbAuthState(accId);
  const paired = !!state.creds.me;

  const sock = makeWASocket({
    auth: state,
    logger,
    ...(waVersion ? { version: waVersion } : {}),
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    // History still syncs (Baileys needs it for its ID mappings), but history
    // messages arrive on a different event that we ignore: only new messages
    // become leads.
    generateHighQualityLinkPreview: false,
    // Leads only come in 1-to-1 chats. Groups, status updates, broadcasts and
    // channels are dropped before they are decrypted, so none of their
    // messages or keys are ever stored.
    shouldIgnoreJid: (jid) => isJidGroup(jid) || isJidBroadcast(jid) || isJidNewsletter(jid),
  });
  s.sock = sock;
  s.qr = null;

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('messages.upsert', (u) => {
    try { handleMessages(agentId, accId, u); } catch (e) { console.error('[wa] message handling failed', e); }
  });

  sock.ev.on('connection.update', async (u) => {
    if (s.sock !== sock) return;   // an old socket we already replaced
    if (u.qr) {
      s.qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 280 });
      setStatus(accId, 'waiting_qr');
    }
    if (u.connection === 'open') {
      s.qr = null;
      s.retries = 0;
      s.lastError = null;
      const phone = (sock.user?.id || '').split(':')[0].split('@')[0];
      setStatus(accId, 'connected', { phone });
      console.log(`[wa] agent=${agentId} account=${accId} connected as ${phone}`);
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      s.lastError = u.lastDisconnect?.error?.message || null;
      s.sock = null;
      s.qr = null;
      if (s.stopping) return;
      if (code === DisconnectReason.loggedOut) {
        clearSession(accId);
        setStatus(accId, 'logged_out');
        const num = getAccount(accId)?.phone ? ` (+${getAccount(accId).phone})` : '';
        notify(agentId, 'wa_logged_out',
          `WhatsApp${num} was unlinked (logged out from the phone, or the phone was offline too long). ` +
          'Leads from that number are NOT being opened. Open the dashboard and scan the QR code again.');
        return;
      }
      if (code === DisconnectReason.connectionReplaced) {
        setStatus(accId, 'replaced');
        console.warn(`[wa] agent=${agentId} account=${accId} session opened elsewhere; not reconnecting`);
        return;
      }
      if (!paired && !sock.authState.creds.me && code !== DisconnectReason.restartRequired) {
        // QR was never scanned and it expired. Don't keep generating QR codes
        // forever; the agent can press Connect again.
        console.log(`[wa] agent=${agentId} account=${accId} closed before linking (code ${code}: ${s.lastError})`);
        setStatus(accId, 'not_linked');
        return;
      }
      // Normal network hiccup / restart after pairing: reconnect with backoff.
      const delay = code === DisconnectReason.restartRequired ? 500 : Math.min(300e3, 2000 * 2 ** s.retries++);
      setStatus(accId, 'reconnecting');
      console.log(`[wa] agent=${agentId} account=${accId} disconnected (code ${code}); reconnecting in ${Math.round(delay / 1000)}s`);
      s.timer = setTimeout(() => connect(accId).catch((e) => console.error('[wa] reconnect failed', e)), delay);
    }
  });
  return 'connecting';
}

// "Disconnect" (or "Remove"): unlink the device and forget its saved login.
export async function disconnect(accId) {
  const s = sessions.get(accId);
  if (s) {
    s.stopping = true;
    clearTimeout(s.timer);
    try { await s.sock?.logout(); } catch { /* already gone */ }
    try { s.sock?.end(undefined); } catch { /* ignore */ }
    sessions.delete(accId);
  }
  clearSession(accId);
  if (getAccount(accId)) setStatus(accId, 'not_linked');
}

// Close and reopen the connection with the saved login (no QR). Used after a
// number is moved to another account, so new leads go to the new owner.
export async function restart(accId) {
  const s = sessions.get(accId);
  if (s) {
    s.stopping = true;
    clearTimeout(s.timer);
    try { s.sock?.end(undefined); } catch { /* ignore */ }
    sessions.delete(accId);
  }
  if (hasSession(accId)) return connect(accId);
  return null;
}

export function getState(accId) {
  const s = sessions.get(accId);
  return { status: s?.status, qr: s?.qr || null, lastError: s?.lastError || null };
}

// On server start, reconnect every number that had a linked device.
export async function restoreAll() {
  importAllLegacy();
  const rows = all(`SELECT id FROM wa_accounts WHERE status IN ('connected','connecting','reconnecting','waiting_qr')`);
  for (const { id } of rows) {
    if (hasSession(id)) {
      connect(id).catch((e) => console.error(`[wa] restore account=${id} failed`, e));
    } else {
      setStatus(id, 'not_linked');
    }
  }
  if (rows.length) console.log(`[wa] restoring ${rows.length} WhatsApp session(s)`);
}

export async function shutdownAll() {
  for (const s of sessions.values()) {
    s.stopping = true;
    clearTimeout(s.timer);
    try { s.sock?.end(undefined); } catch { /* ignore */ }
  }
}
