// The small standalone page of the API key and the OAuth approval: dark by default (light follows the system),
// Lexend, no capitals.

export const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function pageShell({ title, prefix, body }) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="robots" content="noindex"><title>${title}</title>
<link rel="icon" type="image/svg+xml" href="${prefix}/assets/icon.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&amp;display=swap"><style>
:root{color-scheme:dark light;--bg:#14171b;--card:#1d2228;--line:rgba(255,255,255,.09);--fg:#f1f4f7;--muted:#8b96a3;--accent:#4da3ff;--code:#0f1215}
@media (prefers-color-scheme:light){:root{--bg:#f3f6fa;--card:#fff;--line:rgba(20,30,45,.1);--fg:#141a22;--muted:#5f6b78;--code:#eef2f6}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:start center;padding:32px 16px;background:var(--bg);color:var(--fg);font:15px/1.5 Lexend,system-ui,sans-serif}
main{width:100%;max-width:560px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:28px 24px}
h1{margin:0 0 18px;font-size:22px;font-weight:600}h2{margin:22px 0 8px;font-size:16px;font-weight:600}
.m{color:var(--muted);margin:0 0 14px}
button{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--accent);color:#fff;font:inherit;font-weight:500;cursor:pointer}
button.s{background:transparent;color:var(--fg)}button:hover{filter:brightness(1.08)}button:disabled{opacity:.5;cursor:default}
.row{display:flex;gap:8px;align-items:stretch;margin:6px 0 4px}
code{flex:1;min-width:0;display:block;padding:10px 12px;border-radius:10px;background:var(--code);border:1px solid var(--line);font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere}
ol{margin:6px 0 0;padding-left:20px}li{margin:4px 0}
.e{color:#f87168}[hidden]{display:none!important}
svg{width:18px;height:18px;flex:none}
a{color:var(--accent)}form{margin:0}.row .s,.row button{justify-content:center}
</style></head><body><main>
${body}
</main></body></html>`;
}
