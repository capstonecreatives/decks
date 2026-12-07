// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Opening a Property Finder lead link from the server.
//
// The userscript let the browser follow propertyfinder.qa/leads/... until it
// redirected to wa.me / api.whatsapp.com, then turned back before the
// customer's chat could open. We do the same: follow redirects from Property
// Finder and STOP the moment the next hop is WhatsApp. The WhatsApp URL itself
// is never requested, so no chat is opened and nothing is sent.
import { createRequire } from 'node:module';
import { config } from './config.js';

// Playwright is optional. A plain require also finds a globally installed
// copy through NODE_PATH, which ESM import() does not.
async function loadPlaywright() {
  try { return await import('playwright'); } catch {
    return createRequire(import.meta.url)('playwright');
  }
}

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/131.0.0.0 Mobile Safari/537.36';

const WA_HOST_RE = /(^|\.)(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp\.com)$/i;

export function isWhatsAppUrl(u) {
  try {
    const url = new URL(u);
    if (/^whatsapp:$/i.test(url.protocol) || /^intent:$/i.test(url.protocol)) return true;
    return WA_HOST_RE.test(url.hostname);
  } catch {
    return /^whatsapp:/i.test(String(u));
  }
}

// Look for a client-side redirect to WhatsApp inside an HTML page.
export function findWhatsAppInHtml(html) {
  const meta = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'>\s]+)/i);
  if (meta && isWhatsAppUrl(meta[1].replace(/&amp;/g, '&'))) return meta[1].replace(/&amp;/g, '&');
  const any = html.match(/(?:https?:)?\/\/(?:wa\.me|api\.whatsapp\.com)\/[^"'\s<>\\]*|whatsapp:\/\/[^"'\s<>\\]*/i);
  return any ? any[0].replace(/&amp;/g, '&') : null;
}

// Plain HTTP. Returns { ok, kind, finalUrl, hops, status, error }.
//   kind = 'redirect'  : PF answered with a redirect to WhatsApp (definite)
//          'html_link' : PF served a page that sends the browser to WhatsApp
//          'no_whatsapp' / 'http_error' / 'network_error'
export async function openViaHttp(url, { timeoutMs = config.openTimeoutMs } = {}) {
  const hops = [];
  let current = url;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const cookies = new Map();
  try {
    for (let i = 0; i < 10; i++) {
      const res = await fetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          ...(cookies.size ? { Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        },
      });
      for (const c of res.headers.getSetCookie?.() || []) {
        const [pair] = c.split(';');
        const eq = pair.indexOf('=');
        if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
      hops.push(`${res.status} ${current}`);
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!loc) return { ok: false, kind: 'http_error', status: res.status, hops, error: 'Redirect without Location' };
        const next = new URL(loc, current).toString();
        if (isWhatsAppUrl(next)) return { ok: true, kind: 'redirect', finalUrl: next, status: res.status, hops };
        current = next;
        continue;
      }
      if (res.status >= 400) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, kind: 'http_error', status: res.status, hops, error: `HTTP ${res.status}` };
      }
      const html = (await res.text()).slice(0, 500_000);
      const wa = findWhatsAppInHtml(html);
      if (wa) return { ok: true, kind: 'html_link', finalUrl: wa, status: res.status, hops };
      return { ok: false, kind: 'no_whatsapp', status: res.status, hops, error: 'Page did not lead to WhatsApp' };
    }
    return { ok: false, kind: 'http_error', hops, error: 'Too many redirects' };
  } catch (e) {
    return { ok: false, kind: 'network_error', hops, error: e.name === 'AbortError' ? 'Timed out' : e.message };
  } finally {
    clearTimeout(timer);
  }
}

// Headless Chromium (Playwright). Used when PF redirects with JavaScript, so
// the page has to actually run. Any request to WhatsApp is blocked.
let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      const { chromium } = await loadPlaywright();
      return chromium.launch({ args: ['--no-sandbox'] });
    })().catch((e) => { browserPromise = null; throw e; });
  }
  return browserPromise;
}

export async function browserAvailable() {
  try { await loadPlaywright(); return true; } catch { return false; }
}

export async function openViaBrowser(url, { timeoutMs = config.openTimeoutMs } = {}) {
  let browser;
  try { browser = await getBrowser(); } catch (e) {
    return { ok: false, kind: 'browser_unavailable', error: 'Playwright/Chromium not available: ' + e.message };
  }
  const context = await browser.newContext({ userAgent: UA, locale: 'en-US', viewport: { width: 412, height: 915 } });
  const hops = [];
  try {
    const page = await context.newPage();
    const reached = new Promise((resolve) => {
      context.route('**/*', (route) => {
        const u = route.request().url();
        if (isWhatsAppUrl(u)) { resolve(u); return route.abort(); }
        if (route.request().isNavigationRequest()) hops.push(u);
        return route.continue();
      });
      page.on('requestfailed', (r) => { if (isWhatsAppUrl(r.url())) resolve(r.url()); });
      page.on('framenavigated', (f) => { if (isWhatsAppUrl(f.url())) resolve(f.url()); });
    });
    page.goto(url, { timeout: timeoutMs, waitUntil: 'commit' }).catch(() => {});
    const finalUrl = await Promise.race([reached, new Promise((r) => setTimeout(() => r(null), timeoutMs))]);
    if (finalUrl) return { ok: true, kind: 'browser', finalUrl, hops };
    return { ok: false, kind: 'no_whatsapp', hops, error: 'Browser did not reach WhatsApp within ' + timeoutMs / 1000 + 's' };
  } catch (e) {
    return { ok: false, kind: 'browser_error', hops, error: e.message };
  } finally {
    await context.close().catch(() => {});
  }
}

export async function openLead(url, mode = config.openMode) {
  if (mode === 'browser') return { ...(await openViaBrowser(url)), method: 'browser' };
  const http = await openViaHttp(url);
  if (mode === 'http' || http.kind === 'redirect') return { ...http, method: 'http' };
  // auto: the HTTP result was not a definite redirect. Let a real browser
  // run the page if we have one; otherwise accept a page that clearly links
  // on to WhatsApp.
  if (http.kind === 'http_error' && http.status >= 400 && http.status < 500 && http.status !== 403 && http.status !== 429) {
    return { ...http, method: 'http' };   // e.g. 404 — a browser will not fix that
  }
  if (await browserAvailable()) {
    const b = await openViaBrowser(url);
    if (b.ok || b.kind !== 'browser_unavailable') return { ...b, method: 'browser' };
  }
  return { ...http, method: 'http' };
}

export async function closeBrowser() {
  if (browserPromise) { const b = await browserPromise.catch(() => null); browserPromise = null; await b?.close(); }
}
