// The automations of one account: saved workflows, encrypted connections, a durable job queue and the run log.
// `store` is the account's WorkStore (getValue, getBucket, put); the Durable Object alarm calls tick().

import '../../../../../components/automations/automations-model.js';
import '../../../../../components/automations/automations-nodes.js';
import { runFlow } from './engine.js';
import { handlersFor } from './handlers.js';
import { open, seal } from './crypto.js';
import { nextRun } from './schedule.js';

const model = () => globalThis.AutomationsModel;

export const LIMITS = { flows: 50, nodes: 60, queue: 50, runsKept: 100, runsPerDay: 500, text: 4000, jobTries: 3 };

export const BUCKETS = ['autoflow', 'autosecret', 'autoqueue', 'autorun', 'autometa'];

export function createAutomations({ store, secret, timeZone, rest, boardId, notify, fetcher, now = Date.now, sleep }) {
  const meta = () => store.getValue('autometa', 'state') || { day: '', count: 0, seq: 0 };
  const flows = () => store.getValue('autoflow', 'flows') || [];
  const schedule = () => store.getValue('autoflow', 'schedule') || {};

  /** Keeps a flow's next time unless its hour or day changed. */
  function plan(list) {
    const before = schedule();
    const next = {};
    for (const flow of list) {
      const node = flow.enabled && flow.nodes.find((n) => n.type === 'schedule.in');
      if (!node) continue;
      const sig = `${node.config.time}|${node.config.day || ''}`;
      const at = before[flow.id] && before[flow.id].sig === sig ? before[flow.id].at : nextRun(node.config, now(), timeZone);
      if (at) next[flow.id] = { at, sig };
    }
    store.put('autoflow', { schedule: next });
  }

  function saveFlows(input) {
    const list = model().normalize({ workflows: (Array.isArray(input) ? input : []).slice(0, LIMITS.flows) }).workflows;
    if (list.some((f) => f.nodes.length > LIMITS.nodes)) throw new Error('too_many_nodes');
    store.put('autoflow', { flows: list });
    plan(list);
    return list;
  }

  async function connection(provider) {
    const row = store.getValue('autosecret', provider);
    return row ? open(secret, row.sealed) : null;
  }

  /** A blank secret keeps the one already saved. */
  async function connect(provider, values) {
    const def = model().provider(provider);
    if (!def || def.soon) throw new Error('unknown_provider');
    const next = (await connection(provider)) || {};
    for (const field of def.fields) {
      const value = String((values && values[field.key]) || '').trim().slice(0, 500);
      if (value || !field.secret) next[field.key] = value;
    }
    if (!def.fields.some((f) => f.secret && next[f.key])) throw new Error('missing_secret');
    store.put('autosecret', { [provider]: { sealed: await seal(secret, next), at: now() } });
    return next;
  }

  function disconnect(provider) {
    store.put('autosecret', { [provider]: null });
  }

  /** What the browser may see of the connections: the public fields, never a secret. */
  async function connections() {
    const out = {};
    for (const provider of Object.keys(store.getBucket('autosecret'))) {
      const def = model().provider(provider);
      const values = await connection(provider);
      out[provider] = Object.fromEntries(def.fields.filter((f) => !f.secret).map((f) => [f.key, values[f.key] || '']));
    }
    return out;
  }

  const queue = () => Object.values(store.getBucket('autoqueue')).sort((a, b) => a.due - b.due);
  const runs = () => Object.values(store.getBucket('autorun')).sort((a, b) => b.seq - a.seq);

  function enqueue(flow, event) {
    const state = meta();
    const day = new Date(now()).toISOString().slice(0, 10);
    if (state.day !== day) Object.assign(state, { day, count: 0 });
    if (state.count >= LIMITS.runsPerDay) throw new Error('daily_limit');
    if (queue().length >= LIMITS.queue) throw new Error('queue_full');
    state.count += 1;
    state.seq += 1;
    store.put('autometa', { state });
    const job = { id: `r${state.seq}`, seq: state.seq, flow: flow.id, due: now(), created: now(), tries: 0, done: {}, event: { source: event.source, text: String(event.text || '').slice(0, LIMITS.text) } };
    store.put('autoqueue', { [job.id]: job });
    return job;
  }

  /** Every enabled workflow that starts on this source gets its own job. */
  function dispatch(source, text, flowId) {
    const hit = flows().filter((f) => f.enabled && (!flowId || f.id === flowId) && f.nodes.some((n) => model().nodeType(n.type).source === source));
    return hit.map((f) => enqueue(f, { source, text }));
  }

  function record(job, flow, result) {
    const run = { id: job.id, seq: job.seq, flow: job.flow, name: flow.name, at: job.created, status: result.status, ms: now() - job.created, text: job.event.text.slice(0, 200), steps: {} };
    for (const [id, s] of Object.entries(result.steps)) {
      const value = s.out ? Object.values(s.out)[0] : '';
      run.steps[id] = { status: s.status, at: s.at ? s.at - job.created : 0, ms: s.ms || 0, tries: s.tries || 0, error: s.error || '', value: String(value || '').slice(0, 300) };
    }
    store.put('autorun', { [job.id]: run });
    const old = runs().slice(LIMITS.runsKept);
    if (old.length) store.put('autorun', Object.fromEntries(old.map((r) => [r.id, null])));
    return run;
  }

  async function runJob(job) {
    const flow = flows().find((f) => f.id === job.flow);
    if (!flow) return store.put('autoqueue', { [job.id]: null });
    job.tries += 1;
    store.put('autoqueue', { [job.id]: job });
    // A job that keeps crashing the object is dropped instead of running forever.
    if (job.tries > LIMITS.jobTries) {
      record(job, flow, { status: 'error', steps: job.done });
      return store.put('autoqueue', { [job.id]: null });
    }
    const handlers = handlersFor({ model: model(), secrets: connection, rest, boardId: typeof boardId === 'function' ? boardId() : boardId, notify, fetcher });
    const result = await runFlow({
      model: model(), flow, event: job.event, handlers, done: job.done, now, sleep,
      checkpoint: (steps) => store.put('autoqueue', { [job.id]: { ...job, done: steps } }),
    });
    record(job, flow, result);
    if (result.status === 'waiting') store.put('autoqueue', { [job.id]: { ...job, tries: 0, done: result.steps, due: result.resumeAt } });
    else store.put('autoqueue', { [job.id]: null });
    return null;
  }

  async function work() {
    const planned = schedule();
    for (const flow of flows()) {
      const next = planned[flow.id];
      if (!next || next.at > now()) continue;
      const node = flow.nodes.find((n) => n.type === 'schedule.in');
      if (flow.enabled && node) {
        try {
          enqueue(flow, { source: 'schedule', text: node.config.text || '' });
        } catch (err) {
          console.error('automation not queued', err.message);
        }
      }
      planned[flow.id] = { ...next, at: nextRun(node ? node.config : {}, now(), timeZone) };
    }
    store.put('autoflow', { schedule: planned });
    // Jobs added while one runs are picked up before returning.
    for (;;) {
      const job = queue().find((j) => j.due <= now());
      if (!job) break;
      await runJob(job);
    }
  }

  let running = null;
  /** One pass at a time. A call made during a pass waits for it and then does its own. */
  async function tick() {
    while (running) await running;
    running = work().finally(() => { running = null; });
    await running;
  }

  /** When the alarm must ring next (ms), or 0. */
  function nextDue() {
    const times = [...queue().map((j) => j.due), ...Object.values(schedule()).map((s) => s.at)].filter(Boolean);
    return times.length ? Math.min(...times) : 0;
  }

  return { flows, saveFlows, connect, connection, connections, disconnect, dispatch, enqueue, runs, queue, tick, nextDue };
}
