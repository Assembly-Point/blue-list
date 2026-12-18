// Connection secrets are encrypted at rest (AES-GCM, key derived from SESSION_SECRET) and incoming webhook
// addresses are signed, so an address names one account and cannot be forged.

const encoder = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function aesKey(secret) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`automations:${secret}`));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(secret, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), encoder.encode(JSON.stringify(value)));
  return `${b64(iv)}.${b64(data)}`;
}

export async function open(secret, sealed) {
  const [iv, data] = String(sealed).split('.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(secret), unb64(data));
  return JSON.parse(new TextDecoder().decode(plain));
}

async function sign(secret, text) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, encoder.encode(`hook:${text}`)));
}

/** { sub, kind, flow } as a signed path segment, at most 256 characters of [A-Za-z0-9_-.]. */
export async function hookToken(secret, { sub, kind, flow = '' }) {
  const body = b64(encoder.encode([sub, kind, flow].join('\n')));
  return `${body}.${await sign(secret, body)}`;
}

export async function readHookToken(secret, token) {
  const [body, mac] = String(token).split('.');
  if (!body || !mac) return null;
  const good = await sign(secret, body);
  let diff = good.length ^ mac.length;
  for (let i = 0; i < good.length; i += 1) diff |= good.charCodeAt(i) ^ mac.charCodeAt(i);
  if (diff) return null;
  const [sub, kind, flow] = new TextDecoder().decode(unb64(body)).split('\n');
  return { sub, kind, flow, mac };
}
