// Small shared security helpers of the data Worker. Pure logic, no Cloudflare imports, so it runs under Node tests.

/**
 * Headers every answer of the Worker gets unless it already sets them. X-Frame-Options is NOT here on purpose:
 * Trello embeds the Power-Up pages this Worker serves (/work, /life) in an iframe.
 * (A full Content-Security-Policy is not possible yet: the pages carry inline scripts.)
 */
export const BASELINE_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), geolocation=(), payment=(), usb=()',
};

/** Same response with the baseline headers added. Responses with immutable headers (from fetch) are copied. */
export function withBaselineHeaders(res) {
  if (!res || res.status === 101) return res; // an upgrade answer must not be rebuilt
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASELINE_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** Compares two secrets in time that does not depend on where they differ. */
export function safeEqual(a, b) {
  const x = String(a == null ? '' : a);
  const y = String(b == null ? '' : b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

/**
 * Fixed-window limiter kept in this isolate's memory: it slows a flood from one address without a store. Another
 * isolate has its own count, so this is a brake, not a guarantee.
 */
const windows = new Map();
export function resetRateLimits() {
  windows.clear();
}
export function rateLimited(request, name, max, windowMs = 60000, now = Date.now()) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'local';
  const key = `${name}|${ip}`;
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    if (windows.size > 5000) for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
    windows.set(key, { n: 1, resetAt: now + windowMs });
    return false;
  }
  w.n += 1;
  return w.n > max;
}

export function tooMany() {
  return new Response(JSON.stringify({ error: 'too_many_requests' }), { status: 429, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' } });
}
