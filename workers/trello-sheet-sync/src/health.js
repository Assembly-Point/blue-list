// The public /health answer: which build is running and whether each dependency is set up.
// Only booleans and the build stamp leave this file, never a configured value.

const DEFAULT_ASSETS = 'https://bluelist.io';

const present = (v) => typeof v === 'string' ? v.trim() !== '' : !!v;

/** The build stamp the site deploy writes (build-info.json); null when it cannot be read. */
async function readBuild(env, fetcher) {
  const origin = String(env.WORK_ASSETS_ORIGIN || DEFAULT_ASSETS).replace(/\/+$/, '');
  try {
    const res = await fetcher(`${origin}/build-info.json`, { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const info = await res.json();
    return { version: info.version || null, builtAt: info.builtAt || null, commit: info.commit || null };
  } catch (e) {
    return null;
  }
}

export async function healthReport(env, fetcher = fetch) {
  const build = await readBuild(env, fetcher);
  return {
    ok: true,
    version: build ? build.version : null,
    builtAt: build ? build.builtAt : null,
    commit: build ? build.commit : null,
    dependencies: {
      trello: present(env.TRELLO_KEY) && present(env.TRELLO_TOKEN) && present(env.TRELLO_BOARD_ID),
      sheet: present(env.GOOGLE_SHEET_ID),
      drive: present(env.GOOGLE_DRIVE_FOLDER_ID),
      store: !!env.WORK_STORE,
      site: !!build,
    },
  };
}
