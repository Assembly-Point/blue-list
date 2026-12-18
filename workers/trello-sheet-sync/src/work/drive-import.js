// Reading the person's own Google Drive for the Drive view and Notes, under /app/api/drive-import.
// Asked separately from the saves (drive.readonly), read only: nothing is ever written back to Google.
// Every network call goes through `fetchImpl` so tests can answer for Google.

import { GoogleAccessError, accessToken, revokeToken } from './google.js';

export const IMPORT_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const MAX_FILES = 150;
export const MAX_FOLDERS = 50;
const MAX_TEXT = 200 * 1000;
const DRIVE = 'https://www.googleapis.com/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const EXPORTS = {
  'application/vnd.google-apps.document': 'text/markdown',
  'application/vnd.google-apps.spreadsheet': 'text/csv',
  'application/vnd.google-apps.presentation': 'text/plain',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ID = /^[A-Za-z0-9_-]{1,120}$/;

async function driveGet(token, path, fetchImpl) {
  const res = await fetchImpl(`${DRIVE}${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new GoogleAccessError('Google refused the saved access');
  if (res.status === 404) throw new Error('not_found');
  if (!res.ok) throw new Error(`Drive read failed: ${res.status}`);
  return res;
}

async function children(token, parent, extra, fetchImpl) {
  const out = [];
  let page = '';
  do {
    const query = new URLSearchParams({
      q: `'${parent}' in parents and trashed = false${extra}`,
      fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)',
      orderBy: 'folder,name',
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      ...(page ? { pageToken: page } : {}),
    });
    const body = await (await driveGet(token, `/files?${query}`, fetchImpl)).json();
    out.push(...(body.files || []));
    page = body.nextPageToken || '';
  } while (page && out.length < 1000);
  return out;
}

/** The chosen folder, its sub-folders and their files, parents before children. */
export async function readTree(token, rootId, fetchImpl = fetch) {
  const root = await (await driveGet(token, `/files/${rootId}?fields=id,name,mimeType&supportsAllDrives=true`, fetchImpl)).json();
  if (root.mimeType !== FOLDER) throw new Error('not_a_folder');
  const folders = [{ id: root.id, name: root.name, parent: null }];
  const files = [];
  let truncated = false;
  for (let i = 0; i < folders.length; i += 1) {
    for (const item of await children(token, folders[i].id, '', fetchImpl)) {
      if (item.mimeType === FOLDER) {
        if (folders.length < MAX_FOLDERS) folders.push({ id: item.id, name: item.name, parent: folders[i].id });
        else truncated = true;
      } else if (EXPORTS[item.mimeType] || String(item.mimeType).startsWith('text/')) { // audio, images, videos and shortcuts have no text to import
        if (files.length < MAX_FILES) files.push({ id: item.id, name: item.name, mime: item.mimeType, modified: item.modifiedTime || '', url: item.webViewLink || '', folder: folders[i].id });
        else truncated = true;
      }
    }
  }
  return { folders, files, truncated };
}

/** The text of one file: exported for Google's own formats, downloaded for plain text, empty otherwise. */
export async function readContent(token, id, fetchImpl = fetch) {
  const file = await (await driveGet(token, `/files/${id}?fields=mimeType&supportsAllDrives=true`, fetchImpl)).json();
  const exported = EXPORTS[file.mimeType];
  let path = '';
  if (exported) path = `/files/${id}/export?mimeType=${encodeURIComponent(exported)}`;
  else if (String(file.mimeType).startsWith('text/')) path = `/files/${id}?alt=media&supportsAllDrives=true`;
  if (!path) return { mime: file.mimeType, text: '' };
  const res = await driveGet(token, path, fetchImpl);
  return { mime: file.mimeType, text: (await res.text()).slice(0, MAX_TEXT) };
}

/** Returns null for a path that is not one of them. */
export async function handleDriveImport(request, env, url, store, route, configured, fetchImpl = fetch) {
  if (route !== '/drive-import' && !route.startsWith('/drive-import/')) return null;

  if (route === '/drive-import/disconnect' && request.method === 'POST') {
    const connection = await store.importConnection();
    await store.disconnectImport();
    // Revoking one token withdraws every permission of this app: only when nothing else uses it.
    if (connection && !(await store.connection()) && !(await store.calendarConnection())) await revokeToken(connection.refreshToken, fetchImpl);
    return json({ connected: false });
  }
  if (route === '/drive-import/registry' && request.method === 'POST') {
    const registry = await request.json().catch(() => null);
    if (!registry || typeof registry !== 'object' || JSON.stringify(registry).length > 200000) return json({ error: 'bad_registry' }, 400);
    await store.saveImportRegistry(registry);
    return json({ ok: true });
  }

  const connection = await store.importConnection();
  if (route === '/drive-import' && request.method === 'GET') {
    return json({ configured, connected: Boolean(connection), email: connection ? connection.email || '' : '', registry: await store.importRegistry() });
  }
  if (!connection) return json({ error: 'not_connected' }, 409);

  const id = url.searchParams.get('id') || 'root';
  if (!ID.test(id)) return json({ error: 'bad_id' }, 400);
  try {
    const token = await accessToken(env, connection.refreshToken, fetchImpl);
    if (route === '/drive-import/folders') {
      const list = await children(token, id, ` and mimeType = '${FOLDER}'`, fetchImpl);
      return json({ folders: list.map((f) => ({ id: f.id, name: f.name })) });
    }
    if (route === '/drive-import/tree') return json(await readTree(token, id, fetchImpl));
    if (route === '/drive-import/content') return json(await readContent(token, id, fetchImpl));
    return json({ error: 'not found' }, 404);
  } catch (err) {
    if (err instanceof GoogleAccessError) return json({ error: 'revoked' }, 409);
    console.error('drive import failed', err.message);
    return json({ error: String(err.message || err) }, 409);
  }
}
