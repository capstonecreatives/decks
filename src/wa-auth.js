// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// WhatsApp login state stored in the database. Baileys' own file store writes
// one small file per key: tens of thousands of files that fill the volume
// (each takes a whole disk block). Here every key is one row instead.
// Keys use the same names as the files, so an old login folder is imported
// once and then deleted: no new QR scan.
import fs from 'node:fs';
import path from 'node:path';
import { BufferJSON, initAuthCreds, proto } from 'baileys';
import { config } from './config.js';
import { getDb, one, run, tx } from './db.js';

export const legacyDir = (accId) => path.join(config.dataDir, 'wa-sessions', 'acc-' + accId);
// Group encryption keys: not needed, groups are ignored (see whatsapp.js).
const SKIP = new Set(['sender-key', 'sender-key-memory']);
const fix = (file) => file.replace(/\//g, '__').replace(/\\/g, '__').replace(/:/g, '-');

// Move an old file-based login into the database, then remove the folder.
export function importLegacy(accId) {
  const dir = legacyDir(accId);
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  if (fs.existsSync(path.join(dir, 'creds.json'))) {
    const ins = getDb().prepare('INSERT OR REPLACE INTO wa_auth (acc_id, k, v) VALUES (?, ?, ?)');
    tx(() => {
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.json') || /^sender-key/.test(f)) continue;
        ins.run(accId, f, fs.readFileSync(path.join(dir, f), 'utf8'));
        n++;
      }
    });
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return n;
}

export const hasSession = (accId) => { importLegacy(accId); return !!one("SELECT 1 FROM wa_auth WHERE acc_id = ? AND k = 'creds.json'", accId); };
export const clearSession = (accId) => { run('DELETE FROM wa_auth WHERE acc_id = ?', accId); fs.rmSync(legacyDir(accId), { recursive: true, force: true }); };

export function useDbAuthState(accId) {
  importLegacy(accId);
  const db = getDb();
  const get = db.prepare('SELECT v FROM wa_auth WHERE acc_id = ? AND k = ?');
  const put = db.prepare('INSERT OR REPLACE INTO wa_auth (acc_id, k, v) VALUES (?, ?, ?)');
  const del = db.prepare('DELETE FROM wa_auth WHERE acc_id = ? AND k = ?');
  const read = (k) => { const r = get.get(accId, k); return r ? JSON.parse(r.v, BufferJSON.reviver) : null; };
  const creds = read('creds.json') || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          for (const id of ids) {
            let value = read(fix(`${type}-${id}.json`));
            if (type === 'app-state-sync-key' && value) value = proto.Message.AppStateSyncKeyData.fromObject(value);
            data[id] = value;
          }
          return data;
        },
        set: async (data) => {
          tx(() => {
            for (const category in data) {
              if (SKIP.has(category)) continue;
            for (const id in data[category]) {
                const value = data[category][id];
                const k = fix(`${category}-${id}.json`);
                if (value) put.run(accId, k, JSON.stringify(value, BufferJSON.replacer));
                else del.run(accId, k);
              }
            }
          });
        },
      },
    },
    saveCreds: async () => { put.run(accId, 'creds.json', JSON.stringify(creds, BufferJSON.replacer)); },
  };
}

// On start: move every old login folder into the database; drop folders of
// numbers that no longer exist. Frees the volume.
export function importAllLegacy() {
  const base = path.join(config.dataDir, 'wa-sessions');
  // Group keys saved before groups were ignored.
  const gone = run("DELETE FROM wa_auth WHERE k LIKE 'sender-key%'").changes;
  if (gone) console.log(`[wa] removed ${gone} stored group keys`);
  if (!fs.existsSync(base)) return;
  for (const name of fs.readdirSync(base)) {
    const m = /^acc-(\d+)$/.exec(name);
    if (m && one('SELECT 1 FROM wa_accounts WHERE id = ?', Number(m[1]))) {
      const n = importLegacy(Number(m[1]));
      if (n) console.log(`[wa] account=${m[1]} login moved into the database (${n} keys)`);
    } else {
      fs.rmSync(path.join(base, name), { recursive: true, force: true });
    }
  }
  if (!fs.readdirSync(base).length) fs.rmdirSync(base);
}
