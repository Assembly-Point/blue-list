// MCP server of Blue List (Model Context Protocol, "Streamable HTTP" transport, stateless JSON replies), so that
// ChatGPT, Claude and any other MCP client can read and drive the board: /<app>/api/v1/mcp.
// It is a thin layer over the REST routes of api-v1.js (same key, same rules, same limits), never a second code path:
// each tool builds the matching REST request and hands it to `callRoute`.
//   getBoard, searchTasks, getTask, createTask, updateTask (no delete: archived=true is undoable, as in the REST API)

import { UPDATE_FIELDS, WRITE_FIELDS } from './api-v1-openapi.js';

/** Protocol versions this server speaks, newest first. A client asking for another one gets the newest. */
export const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const text = (value) => JSON.stringify(value, null, 2);

export const MCP_TOOLS = [
  {
    name: 'getBoard',
    title: 'Board',
    description: 'Lists (the columns, which give the status), labels and members of the board. Call first to learn the list and label names before creating or moving tasks.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    request: () => ({ method: 'GET', route: '/board' }),
  },
  {
    name: 'searchTasks',
    title: 'Search tasks',
    description: 'Open (not archived) tasks, soonest due first. Combine the filters. Use done=false for what is left to do. Search before creating a task, to avoid duplicates.',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Words that must all appear in the name or description (accents ignored).' },
        list: { type: 'string', description: 'List name or id.' },
        label: { type: 'string', description: 'Label name.' },
        done: { type: 'boolean' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    request: (args) => {
      const query = new URLSearchParams();
      for (const key of ['q', 'list', 'label', 'done', 'limit']) if (args[key] !== undefined && args[key] !== null && args[key] !== '') query.set(key, String(args[key]));
      return { method: 'GET', route: '/tasks', query };
    },
  },
  {
    name: 'getTask',
    title: 'One task',
    description: 'One task in full: the whole description and the Blue List data (priority, completion, subtasks...).',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'The task id, from searchTasks.' } }, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    request: (args) => ({ method: 'GET', route: `/tasks/${encodeURIComponent(String(args.id || ''))}` }),
  },
  {
    name: 'createTask',
    title: 'Create a task',
    description: 'Creates a task. Without list, it goes to the Inbox (or the first list).',
    inputSchema: { type: 'object', required: ['name'], properties: WRITE_FIELDS, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    request: (args) => ({ method: 'POST', route: '/tasks', body: args }),
  },
  {
    name: 'updateTask',
    title: 'Change a task',
    description: 'Send only the fields to change. done=true marks it complete; archived=true hides it (can be undone in the app). appendNote adds a paragraph to the description.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'The task id, from searchTasks.' }, ...UPDATE_FIELDS }, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    request: (args) => {
      const { id, ...changes } = args;
      return { method: 'PATCH', route: `/tasks/${encodeURIComponent(String(id || ''))}`, body: changes };
    },
  },
];

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });

/** Answers one JSON-RPC message, or null for a notification (no reply is owed). */
async function handleMessage(message, callRoute) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return rpcError(message && message.id, -32600, 'invalid request');
  const { id, method } = message;
  const params = message.params && typeof message.params === 'object' ? message.params : {};
  if (id === undefined || id === null) return null; // notifications/initialized, notifications/cancelled...

  if (method === 'initialize') {
    const version = MCP_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : MCP_VERSIONS[0];
    return rpcResult(id, {
      protocolVersion: version,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'blue-list', title: 'Blue List', version: '1.0.0' },
      instructions: 'Blue List holds the user’s tasks in lists (columns); the list gives the status. Call getBoard to learn the list and label names, search with searchTasks before creating, and archive instead of deleting. The user is in Québec (America/Toronto); dates are ISO 8601.',
    });
  }
  if (method === 'ping') return rpcResult(id, {});
  if (method === 'tools/list') {
    return rpcResult(id, { tools: MCP_TOOLS.map(({ request, ...tool }) => tool) });
  }
  if (method === 'tools/call') {
    const tool = MCP_TOOLS.find((t) => t.name === params.name);
    if (!tool) return rpcError(id, -32602, `unknown tool: ${String(params.name).slice(0, 60)}`);
    const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
    // A failure of the task itself (unknown list, empty name...) is a tool result with isError, so the model can read and fix it.
    const out = await callRoute(tool.request(args));
    const payload = out.body && typeof out.body === 'object' ? out.body : { error: String(out.body || `error ${out.status}`) };
    return rpcResult(id, { content: [{ type: 'text', text: text(payload) }], structuredContent: out.status < 400 ? payload : undefined, isError: out.status >= 400 });
  }
  if (method === 'resources/list') return rpcResult(id, { resources: [] });
  if (method === 'prompts/list') return rpcResult(id, { prompts: [] });
  return rpcError(id, -32601, `method not found: ${method.slice(0, 60)}`);
}

/**
 * The /mcp route, once the key is checked. `callRoute({method, route, query, body})` runs one REST route of the
 * public API as the key's owner and answers `{ status, body }`.
 */
export async function handleMcp(request, callRoute) {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  // This server never opens a stream: a client that tries GET (for server messages) is told so, as the spec allows.
  if (request.method !== 'POST') return new Response(JSON.stringify(rpcError(null, -32000, 'use POST')), { status: 405, headers: { ...headers, allow: 'POST' } });
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify(rpcError(null, -32700, 'parse error')), { status: 400, headers });
  }
  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) return new Response(JSON.stringify(rpcError(null, -32600, 'invalid batch')), { status: 400, headers });
    const replies = (await Promise.all(body.map((m) => handleMessage(m, callRoute)))).filter(Boolean);
    return replies.length ? new Response(JSON.stringify(replies), { headers }) : new Response(null, { status: 202 });
  }
  const reply = await handleMessage(body, callRoute);
  return reply ? new Response(JSON.stringify(reply), { headers }) : new Response(null, { status: 202 });
}
