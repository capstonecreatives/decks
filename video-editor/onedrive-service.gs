/* Video Editor · OneDrive helper (Google Apps Script)
 *
 * OneDrive does not let other web pages read a shared folder, so this small helper opens the link and
 * returns the list of videos. The videos themselves go straight from OneDrive to the editor, never through here.
 * It only opens links that work without signing in ("Anyone with the link"), and only on Capstone's own OneDrive.
 *
 * Setup (about 5 minutes, once):
 *  1. script.google.com → New project → paste this whole file over Code.gs → Save.
 *  2. Project Settings (gear) → Script properties → add LOGIN_URL: the sign-in web-app URL (top of auth/gate.js).
 *  3. Deploy → New deployment → type "Web app" → Execute as: Me · Who has access: Anyone → Deploy,
 *     allow the permissions it asks for, copy the web-app URL.
 *  4. Put that URL in ONEDRIVE_SERVICE near the top of the script in video-editor/index.html.
 *
 * "Anyone" only means the URL can be reached: every request must carry a valid Capstone sign-in token.
 */
var HOSTS = ['capstonepropertyit-my.sharepoint.com', 'capstonepropertyit.sharepoint.com'];
var VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  try {
    if (!signedIn_(req.token)) return json_({ ok: false, error: 'Sign in again with your WhatsApp code to use OneDrive links.' });
    if (req.action === 'list') return json_(list_(String(req.url || ''), String(req.folder || '')));
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Valid Capstone sign-in? Asks the existing sign-in service, remembers a yes for 30 minutes. */
function signedIn_(token) {
  if (!token || typeof token !== 'string' || token.length > 1024) return false;
  var key = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var cache = CacheService.getScriptCache();
  if (cache.get(key) === '1') return true;
  var login = PropertiesService.getScriptProperties().getProperty('LOGIN_URL');
  if (!login) throw new Error('The OneDrive helper is missing the LOGIN_URL setting.');
  var r = UrlFetchApp.fetch(login, { method: 'post', contentType: 'text/plain', followRedirects: true, muteHttpExceptions: true, payload: JSON.stringify({ action: 'check', token: token }) });
  var ok = false;
  try { ok = JSON.parse(r.getContentText()).ok === true; } catch (err) {}
  if (ok) cache.put(key, '1', 1800);
  return ok;
}

function parts_(url) {
  var m = /^https:\/\/([^\/?#:@\\\s]+)(?::443)?(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(url);   // anchored: "ours@other-site" must not pass as ours
  return m ? { host: m[1].toLowerCase(), path: m[2] || '/', query: m[3] || '' } : null;
}
function param_(query, name) {
  var all = query.split('&');
  for (var i = 0; i < all.length; i++) { var j = all[i].indexOf('='); if (all[i].slice(0, j) === name) return decodeURIComponent(all[i].slice(j + 1).replace(/\+/g, ' ')); }
  return '';
}
function encPath_(p) { return p.split('/').map(function (x) { return encodeURIComponent(x).replace(/'/g, '%27'); }).join('/'); }
function lower_(h) { var o = {}; for (var k in h) o[k.toLowerCase()] = h[k]; return o; }

/* Opens the link the way a visitor's browser does: follow the redirects, keep the visitor cookie. */
function open_(url) {
  var jar = {}, next = url;
  for (var hop = 0; hop < 8; hop++) {
    var p = parts_(next);
    if (!p) throw new Error('That is not a full link. Copy it from OneDrive with Share, then Copy link.');
    if (HOSTS.indexOf(p.host) < 0) {
      if (hop === 0) throw new Error('Only links from the Capstone OneDrive work here.');
      throw new Error('This link asks for a sign-in. In OneDrive, share it with “Anyone with the link”.');
    }
    var r = UrlFetchApp.fetch(next, { followRedirects: false, muteHttpExceptions: true, headers: { Cookie: cookie_(jar) } });
    var h = lower_(r.getAllHeaders()), set = [].concat(h['set-cookie'] || []);
    set.forEach(function (c) { var kv = c.split(';')[0], i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i)] = kv.slice(i + 1); });
    var code = r.getResponseCode();
    if (code >= 300 && code < 400 && h.location) {
      var to = String(h.location);
      next = /^https:/i.test(to) ? to : 'https://' + p.host + to;
      continue;
    }
    var id = param_(p.query, 'id');
    if (code === 200 && jar.FedAuth && id) return { host: p.host, id: id, cookie: cookie_(jar) };
    if (code === 404 || code === 410) throw new Error('This link no longer works. It may have expired.');
    throw new Error('This link asks for a sign-in. In OneDrive, share it with “Anyone with the link”.');
  }
  throw new Error('OneDrive kept redirecting this link. Try copying it again.');
}
function cookie_(jar) { return Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; '); }

function api_(o, url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false, headers: { Cookie: o.cookie, Accept: 'application/json' } });
  if (r.getResponseCode() !== 200) throw new Error('OneDrive did not share this folder (' + r.getResponseCode() + ').');
  return JSON.parse(r.getContentText());
}

function list_(url, folder) {
  var o = open_(url.trim()), m = /^\/(personal|sites|teams)\/[^\/]+/.exec(o.id);
  if (!m) throw new Error('I could not find a folder in this link.');
  var site = 'https://' + o.host + encPath_(m[0]) + '/_api/v2.0', here = o.id;
  if (folder && folder !== o.id) {                                             // a folder inside the shared one, never outside it
    if (folder.indexOf(o.id + '/') !== 0 || /(^|\/)\.\.?(\/|$)/.test(folder)) throw new Error('That folder is not part of this link.');
    here = folder;
  }
  var drives = api_(o, site + '/drives').value || [], base = '', drive = '';
  drives.forEach(function (d) { var p = parts_(d.webUrl || ''), w = p ? decodeURIComponent(p.path).replace(/\/$/, '') : ''; if (w && (here + '/').indexOf(w + '/') === 0 && w.length > base.length) { base = w; drive = d.id; } });
  if (!drive) throw new Error('I could not find a folder in this link.');
  var rel = here.slice(base.length + 1), at = site + '/drives/' + encodeURIComponent(drive) + '/root' + (rel ? ':/' + encPath_(rel) : ''), out = [], name = here.split('/').pop();
  var me = api_(o, at);
  if (me.file) { out = [me]; }
  else {
    var next = at + (rel ? ':' : '') + '/children?$top=200';
    for (var i = 0; next && i < 5; i++) { var p2 = parts_(next); if (!p2 || p2.host !== o.host) break; var d = api_(o, next); out = out.concat(d.value || []); next = d['@odata.nextLink']; }
  }
  var folders = [], files = [];
  out.forEach(function (x) {
    if (x.folder) folders.push({ name: x.name, folder: here + '/' + x.name, count: x.folder.childCount || 0 });
    else if (VIDEO.test(x.name)) {
      var v = x.video || {};
      files.push({ name: x.name, size: x.size, seconds: v.duration ? v.duration / 1000 : 0, url: x['@content.downloadUrl'] || x['@microsoft.graph.downloadUrl'] || '' });
    }
  });
  var by = function (a, b) { return a.name < b.name ? -1 : 1; };
  return { ok: true, name: name, up: here === o.id ? '' : here.split('/').slice(0, -1).join('/'), root: here === o.id, folders: folders.sort(by), files: files.filter(function (f) { return f.url; }).sort(by) };
}
