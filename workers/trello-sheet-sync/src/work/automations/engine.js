// Runs one workflow for one event. Independent branches run in parallel, each step is retried with a growing delay and
// a time limit, and every finished step is checkpointed: a run that is interrupted (or waits) resumes without doing
// anything twice. Pure: the model and the step handlers are passed in.

const RETRY_DELAYS_MS = [500, 2000];
const STEP_TIMEOUT_MS = 30 * 1000;

/** An error that a retry cannot fix (bad setting, refused request). */
export class PermanentError extends Error {
  constructor(message) {
    super(message);
    this.permanent = true;
  }
}

const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Délai dépassé')), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

async function attempt(fn, sleep, timeoutMs) {
  for (let tries = 1; ; tries += 1) {
    try {
      return { out: await withTimeout(Promise.resolve().then(fn), timeoutMs), tries };
    } catch (err) {
      if (err.permanent || tries > RETRY_DELAYS_MS.length) throw Object.assign(err, { tries });
      await sleep(RETRY_DELAYS_MS[tries - 1]);
    }
  }
}

/**
 * `event` is { source, text }. `done` holds the steps of an earlier pass. Returns
 * { status: 'ok' | 'error' | 'waiting', steps, resumeAt }. A step is { status, at, ms, tries, out, error }.
 */
export async function runFlow({ model, flow, event, handlers, done = {}, checkpoint = () => {}, sleep = sleepMs, now = Date.now, timeoutMs = STEP_TIMEOUT_MS }) {
  const steps = { ...done };
  const resolved = (id) => steps[id] && steps[id].status !== 'waiting';

  // A wait that is over becomes a finished step.
  for (const step of Object.values(steps)) if (step.status === 'waiting' && step.until <= now()) step.status = 'ok';

  async function runNode(node) {
    const def = model.nodeType(node.type);
    const inputs = {};
    for (const edge of flow.edges) {
      if (edge.to.node !== node.id) continue;
      const source = steps[edge.from.node];
      const value = source && source.status === 'ok' ? source.out[edge.from.port] : undefined;
      if (value !== undefined) inputs[edge.to.port] = value;
    }
    const isTrigger = def.category === 'Déclencheurs';
    const ready = isTrigger ? def.source === event.source : def.inputs.every((p) => !p.required || inputs[p.name] !== undefined);
    if (!ready) {
      steps[node.id] = { status: 'skipped' };
      return;
    }
    const at = now();
    try {
      const handler = handlers[node.type];
      if (!isTrigger && !handler && !def.run) throw new PermanentError('Bientôt disponible');
      const { out, tries } = await attempt(
        () => (handler ? handler(inputs, node.config, { node, event }) : def.run(inputs, node.config, { text: event.text })),
        sleep,
        timeoutMs,
      );
      const { waitMs, ...values } = out || {};
      steps[node.id] = { status: waitMs > 0 ? 'waiting' : 'ok', at, ms: now() - at, tries, out: values };
      if (waitMs > 0) steps[node.id].until = now() + waitMs;
    } catch (err) {
      steps[node.id] = { status: 'error', at, ms: now() - at, tries: err.tries || 1, out: {}, error: String(err.message || err).slice(0, 200) };
    }
    await checkpoint(steps);
  }

  for (;;) {
    const ready = flow.nodes.filter((n) => !steps[n.id] && flow.edges.every((e) => e.to.node !== n.id || resolved(e.from.node)));
    if (!ready.length) break;
    await Promise.all(ready.map(runNode));
  }

  const all = Object.values(steps);
  const waiting = all.filter((s) => s.status === 'waiting');
  if (waiting.length) return { status: 'waiting', steps, resumeAt: Math.min(...waiting.map((s) => s.until)) };
  return { status: all.some((s) => s.status === 'error') ? 'error' : 'ok', steps };
}
