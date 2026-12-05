// One WhatsApp "linked device" per agent, kept alive on the server.
//
// It only LISTENS. It never sends a message, never marks anything read, and
// does not appear online (markOnlineOnConnect: false), so the agent's phone
// keeps getting its normal notifications.
import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers, DisconnectReason, fetchLatestBaileysVersion, normalizeMessageContent, useMultiFileAuthState,
} from 'baileys';
import { config } from './config.js';
import { all, run } from './db.js';
import { ingestMessage } from './leads.js';
import { notify } from './notify.js';

const logger = pino({ level: process.env.WA_LOG_LEVEL || 'warn' });
const sessions = new Map();   // agentId -> { sock, qr, status, retries, timer, stopping }
let waVersion = null;

const authDir = (agentId) => path.join(config.dataDir, 'wa-sessions', String(agentId));

function setStatus(agentId, status, extra = {}) {
  const s = sessions.get(agentId);
  if (s) s.status = status;
  run('UPDATE agents SET wa_status = ? WHERE id = ?', status, agentId);
  if (extra.phone !== undefined) {
    run('UPDATE agents SET wa_phone = ?, wa_connected_at = ? WHERE id = ?',
      extra.phone, new Date().toISOString(), agentId);
  }
}

let onNewLeads = () => {};
export function onLeads(fn) { onNewLeads = fn; }

function handleMessages(agentId, { messages, type }) {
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
    created += ingestMessage(agentId, { message: content, timestampMs: ts, sender }).length;
  }
  if (created) onNewLeads(agentId);
}

export async function connect(agentId) {
  let s = sessions.get(agentId);
  if (s?.sock && ['connected', 'connecting', 'waiting_qr'].includes(s.status)) return s.status;
  if (!s) { s = { retries: 0 }; sessions.set(agentId, s); }
  s.stopping = false;
  clearTimeout(s.timer);
  setStatus(agentId, 'connecting');

  if (!waVersion) {
    try { waVersion = (await fetchLatestBaileysVersion()).version; } catch { /* use bundled version */ }
  }
  const { state, saveCreds } = await useMultiFileAuthState(authDir(agentId));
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
  });
  s.sock = sock;
  s.qr = null;

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('messages.upsert', (u) => {
    try { handleMessages(agentId, u); } catch (e) { console.error('[wa] message handling failed', e); }
  });

  sock.ev.on('connection.update', async (u) => {
    if (s.sock !== sock) return;   // an old socket we already replaced
    if (u.qr) {
      s.qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 280 });
      setStatus(agentId, 'waiting_qr');
    }
    if (u.connection === 'open') {
      s.qr = null;
      s.retries = 0;
      s.lastError = null;
      const phone = (sock.user?.id || '').split(':')[0].split('@')[0];
      setStatus(agentId, 'connected', { phone });
      console.log(`[wa] agent=${agentId} connected as ${phone}`);
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      s.lastError = u.lastDisconnect?.error?.message || null;
      s.sock = null;
      s.qr = null;
      if (s.stopping) return;
      if (code === DisconnectReason.loggedOut) {
        fs.rmSync(authDir(agentId), { recursive: true, force: true });
        setStatus(agentId, 'logged_out');
        notify(agentId, 'wa_logged_out',
          'WhatsApp was unlinked (logged out from the phone, or the phone was offline too long). ' +
          'Leads are NOT being opened. Open the dashboard and scan the QR code again.');
        return;
      }
      if (code === DisconnectReason.connectionReplaced) {
        setStatus(agentId, 'replaced');
        console.warn(`[wa] agent=${agentId} session opened elsewhere; not reconnecting`);
        return;
      }
      if (!paired && !sock.authState.creds.me && code !== DisconnectReason.restartRequired) {
        // QR was never scanned and it expired. Don't keep generating QR codes
        // forever; the agent can press Connect again.
        console.log(`[wa] agent=${agentId} closed before linking (code ${code}: ${s.lastError})`);
        setStatus(agentId, 'not_linked');
        return;
      }
      // Normal network hiccup / restart after pairing: reconnect with backoff.
      const delay = code === DisconnectReason.restartRequired ? 500 : Math.min(300e3, 2000 * 2 ** s.retries++);
      setStatus(agentId, 'reconnecting');
      console.log(`[wa] agent=${agentId} disconnected (code ${code}); reconnecting in ${Math.round(delay / 1000)}s`);
      s.timer = setTimeout(() => connect(agentId).catch((e) => console.error('[wa] reconnect failed', e)), delay);
    }
  });
  return 'connecting';
}

// Agent pressed "Disconnect": unlink the device and forget the session.
export async function disconnect(agentId) {
  const s = sessions.get(agentId);
  if (s) {
    s.stopping = true;
    clearTimeout(s.timer);
    try { await s.sock?.logout(); } catch { /* already gone */ }
    try { s.sock?.end(undefined); } catch { /* ignore */ }
    sessions.delete(agentId);
  }
  fs.rmSync(authDir(agentId), { recursive: true, force: true });
  setStatus(agentId, 'not_linked');
}

export function getState(agentId) {
  const s = sessions.get(agentId);
  return { status: s?.status, qr: s?.qr || null, lastError: s?.lastError || null };
}

// On server start, reconnect every agent that had a linked device.
export async function restoreAll() {
  const rows = all(`SELECT id FROM agents WHERE wa_status IN ('connected','connecting','reconnecting','waiting_qr')`);
  for (const { id } of rows) {
    if (fs.existsSync(path.join(authDir(id), 'creds.json'))) {
      connect(id).catch((e) => console.error(`[wa] restore agent=${id} failed`, e));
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
