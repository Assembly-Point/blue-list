// GET /app/api/status (public): how the server is doing and whether the outside services the app relies on are up.
// Nothing here is private: no account, board, secret or count is read. Results are kept a minute per isolate so the
// public route cannot be used to hammer the providers.

const TTL_MS = 60000;
const TIMEOUT_MS = 6000;

// probe: the address the app really calls (any answer under 500 means reachable). page: the provider's own status page.
export const SERVICES = [
  { id: 'cloudflare', name: 'Cloudflare', role: 'Hébergement et base de données', probe: 'https://www.cloudflare.com/cdn-cgi/trace', page: 'https://www.cloudflarestatus.com' },
  { id: 'google', name: 'Google Workspace', role: 'Connexion, Drive, Sheets, Agenda', probe: 'https://www.googleapis.com/discovery/v1/apis?name=drive', page: 'https://www.google.com/appsstatus/dashboard/', google: true },
  { id: 'trello', name: 'Trello', role: 'Tableaux et synchronisation', probe: 'https://api.trello.com/1/', page: 'https://trello.status.atlassian.com' },
  { id: 'github', name: 'GitHub', role: 'Code et déploiement', probe: 'https://api.github.com/zen', page: 'https://www.githubstatus.com' },
  { id: 'openrouter', name: 'OpenRouter', role: 'Assistant IA', probe: 'https://openrouter.ai/api/v1/models' },
  { id: 'openai', name: 'OpenAI', role: 'Assistant IA (votre clé)', probe: 'https://api.openai.com/v1/models', page: 'https://status.openai.com' },
  { id: 'anthropic', name: 'Anthropic', role: 'Assistant IA (votre clé)', probe: 'https://api.anthropic.com/v1/models', page: 'https://status.claude.com' },
  { id: 'tavily', name: 'Tavily', role: 'Recherche Web', probe: 'https://api.tavily.com' },
  { id: 'unsplash', name: 'Unsplash', role: 'Couvertures de documents', probe: 'https://api.unsplash.com', page: 'https://status.unsplash.com' },
  { id: 'resend', name: 'Resend', role: 'Courriels des minuteries', probe: 'https://api.resend.com', page: 'https://resend-status.com' },
  { id: 'openmeteo', name: 'Open-Meteo', role: 'Météo', probe: 'https://api.open-meteo.com/v1/forecast?latitude=45.5&longitude=-73.6' },
  { id: 'nominatim', name: 'OpenStreetMap', role: 'Recherche de lieux', probe: 'https://nominatim.openstreetmap.org/status' },
  { id: 'microlink', name: 'Microlink', role: 'Aperçus de liens', probe: 'https://api.microlink.io' },
  { id: 'jsdelivr', name: 'jsDelivr', role: 'Icônes et librairies', probe: 'https://cdn.jsdelivr.net/npm/@tabler/icons-webfont/package.json' },
];

const HEADERS = { 'user-agent': 'BlueList-status/1.0 (+https://bluelist.io)', accept: 'application/json, */*' };

async function timed(run) {
  const start = Date.now();
  try {
    const value = await run();
    return { ok: true, ms: Date.now() - start, value };
  } catch (e) {
    console.warn('status check failed:', String((e && e.message) || e));
    return { ok: false, ms: Date.now() - start, value: null };
  }
}

const get = (fetcher, url) => fetcher(url, { method: 'GET', headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });

/** Pure: an Atlassian Statuspage summary.json into { state, incidents }. */
export function readStatuspage(body) {
  const indicator = body && body.status && body.status.indicator;
  const state = { none: 'ok', minor: 'warn', maintenance: 'warn', major: 'down', critical: 'down' }[indicator] || 'unknown';
  const incidents = ((body && body.incidents) || []).filter((i) => i.status !== 'resolved' && i.status !== 'postmortem');
  return { state, incidents: incidents.slice(0, 3).map((i) => String(i.name)) };
}

/** Pure: Google's incidents.json; an incident without an end is still open. Only the products the app uses count. */
export function readGoogle(list) {
  if (!Array.isArray(list)) return { state: 'unknown', incidents: [] };
  const used = /drive|sheets|calendar|keep|gmail|identity|sign|login/i;
  const open = list.filter((i) => !i.end && (i.affected_products || [{ title: i.service_name }]).some((p) => used.test(String(p.title))));
  const down = open.some((i) => i.status_impact === 'SERVICE_OUTAGE');
  return {
    state: down ? 'down' : open.length ? 'warn' : 'ok',
    incidents: open.slice(0, 3).map((i) => String(i.external_desc || i.service_name).replace(/\*\*Title\*\*\s*/, '').split('\n')[0].slice(0, 160)),
  };
}

/** Pure: what the provider says, corrected by what this server sees. */
export function combine(reported, probe) {
  if (!probe.ok) return 'down';
  return reported === 'unknown' || !reported ? 'ok' : reported;
}

async function checkService(service, fetcher) {
  const probe = timed(async () => {
    const res = await get(fetcher, service.probe);
    if (res.body) res.body.cancel().catch(() => {});
    if (res.status >= 500) throw new Error(String(res.status));
    return res.status;
  });
  const report = !service.page ? null : timed(async () => {
    const res = await get(fetcher, service.google ? `${service.page}incidents.json` : `${service.page}/api/v2/summary.json`);
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  });
  const [p, r] = await Promise.all([probe, report]);
  const read = !r || !r.ok ? { state: 'unknown', incidents: [] } : service.google ? readGoogle(r.value) : readStatuspage(r.value);
  return {
    id: service.id,
    name: service.name,
    role: service.role,
    state: combine(read.state, p),
    latencyMs: p.ok ? p.ms : null,
    // 'provider': from their status page; 'probe': only what this server could reach.
    source: r && r.ok ? 'provider' : 'probe',
    incidents: read.incidents,
    url: service.page || null,
  };
}

let cached = null;

export async function checkServices(fetcher = (u, o) => fetch(u, o), now = Date.now()) {
  if (cached && now - cached.at < TTL_MS) return cached;
  const list = await Promise.all(SERVICES.map((s) => checkService(s, fetcher)));
  // Nothing at all reachable means this server's own network failed, not fourteen providers: say unknown, ask again.
  if (list.every((s) => s.latencyMs === null)) return { at: now, list: list.map((s) => ({ ...s, state: 'unknown' })) };
  cached = { at: now, list };
  return cached;
}

export function resetStatusCache() {
  cached = null;
}

/** The whole report. `probes` are the server's own parts: each is a function that throws when the part is broken. */
export async function statusReport({ request, probes, signInConfigured, fetcher }) {
  const [services, ...parts] = await Promise.all([checkServices(fetcher), ...probes.map((p) => timed(p.run))]);
  const server = probes.map((p, i) => ({ id: p.id, name: p.name, state: parts[i].ok ? 'ok' : 'down', latencyMs: parts[i].ms }));
  const cf = request.cf || {};
  return {
    checkedAt: new Date(services.at).toISOString(),
    region: cf.colo || null,
    protocol: cf.httpProtocol || null,
    tls: cf.tlsVersion || null,
    signInConfigured,
    server,
    services: services.list,
  };
}
