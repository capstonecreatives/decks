/* Subtitle Studio · team service (Google Apps Script)
 *
 * Keeps the ElevenLabs and Anthropic keys on Google's side, so teammates who are signed in to the
 * Capstone app can detect and translate captions without ever handling a key. This file holds no keys.
 *
 * Setup (about 5 minutes, once):
 *  1. script.google.com → New project → paste this whole file over Code.gs → Save.
 *  2. Project Settings (gear) → Script properties → add:
 *       ELEVENLABS_KEY  your ElevenLabs API key
 *       ANTHROPIC_KEY   your Anthropic API key
 *       LOGIN_URL       the sign-in web-app URL (LOGIN_URL at the top of auth/gate.js)
 *  3. Deploy → New deployment → type "Web app" → Execute as: Me · Who has access: Anyone → Deploy,
 *     allow the permissions it asks for, copy the web-app URL.
 *  4. Put that URL in TEAM_SERVICE near the top of subtitle-studio/index.html (or send it to whoever maintains the site).
 *
 * "Anyone" only means the URL can be reached: every request must carry a valid Capstone sign-in token,
 * which this script checks with the sign-in service before it spends anything.
 */
var CLAUDE_MODEL = 'claude-opus-5-5';

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  try {
    if (!signedIn_(req.token)) return json_({ ok: false, error: 'Your sign-in has expired. Reload the page and sign in again.' });
    if (req.action === 'transcribe') return json_(transcribe_(req));
    if (req.action === 'phrase') return json_(phrase_(req));
    if (req.action === 'ping') return json_({ ok: true });
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function prop_(k) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  if (!v) throw new Error('The team service is missing the ' + k + ' setting.');
  return v;
}

/* Valid Capstone sign-in? Asks the existing sign-in service, remembers a yes for 30 minutes. */
function signedIn_(token) {
  if (!token || typeof token !== 'string' || token.length > 1024) return false;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token);
  var key = 'tok_' + Utilities.base64EncodeWebSafe(digest);
  var cache = CacheService.getScriptCache();
  if (cache.get(key) === '1') return true;
  var r = UrlFetchApp.fetch(prop_('LOGIN_URL'), {
    method: 'post', contentType: 'text/plain', followRedirects: true, muteHttpExceptions: true,
    payload: JSON.stringify({ action: 'check', token: token })
  });
  var ok = false;
  try { ok = JSON.parse(r.getContentText()).ok === true; } catch (err) {}
  if (ok) cache.put(key, '1', 1800);
  return ok;
}

/* Speech to text with word timings (ElevenLabs Scribe). Input: 16 kHz mono WAV as base64. */
function transcribe_(req) {
  if (!req.audio || typeof req.audio !== 'string') throw new Error('No audio received.');
  if (req.audio.length > 40000000) throw new Error('The video is too long for one pass (about 15 minutes maximum).');
  var blob = Utilities.newBlob(Utilities.base64Decode(req.audio), 'audio/wav', 'audio.wav');
  var r = UrlFetchApp.fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'post', muteHttpExceptions: true,
    headers: { 'xi-api-key': prop_('ELEVENLABS_KEY') },
    payload: { model_id: 'scribe_v1', timestamps_granularity: 'word', tag_audio_events: 'false', file: blob }
  });
  if (r.getResponseCode() !== 200) throw new Error('ElevenLabs ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  var j = JSON.parse(r.getContentText());
  var words = (j.words || []).filter(function (w) { return w.type === 'word'; })
    .map(function (w) { return { text: w.text, start: w.start, end: w.end, type: 'word' }; });
  return { ok: true, language_code: j.language_code || '', words: words };
}

/* Phrasing, key words and translation (Claude). The page sends the prompt and the JSON schema. */
function phrase_(req) {
  var body = {
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    fallbacks: 'default',                                   // another model takes over if this one declines
    output_config: { effort: 'low', format: { type: 'json_schema', schema: req.schema } },
    system: String(req.system || '').slice(0, 12000),
    messages: [{ role: 'user', content: String(req.user || '').slice(0, 120000) }]
  };
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {
      'x-api-key': prop_('ANTHROPIC_KEY'),
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01'
    },
    payload: JSON.stringify(body)
  });
  if (r.getResponseCode() !== 200) throw new Error('Claude ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  var m = JSON.parse(r.getContentText());
  var text = (m.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  return { ok: true, stop_reason: m.stop_reason, text: text };
}
