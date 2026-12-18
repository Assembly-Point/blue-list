// The next time a "Quand il est une certaine heure" block fires, in the app's time zone.

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function local(at, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(at)).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

/** The next moment (ms) after `after` that matches { time: 'HH:MM', day: '' | 'lundi'… }, or 0 when the time is invalid. */
export function nextRun({ time, day }, after, timeZone = 'America/Toronto') {
  const match = /^\s*([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)?\s*$/.exec(time || '');
  if (!match) return 0;
  const start = local(after, timeZone);
  const today = new Date(start);
  for (let add = 0; add <= 8; add += 1) {
    const wall = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + add, Number(match[1]), Number(match[2] || 0));
    if (day && DAYS[new Date(wall).getUTCDay()] !== day) continue;
    // Wall clock to instant: correct by the zone offset seen at that moment (twice, for a change of hour).
    let at = wall - (local(wall, timeZone) - wall);
    at = wall - (local(at, timeZone) - at);
    if (at > after) return at;
  }
  return 0;
}
