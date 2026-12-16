// Optional saves of the standalone app (bluelist.io/app) to the signed-in person's own Google Drive.
//
// Two copies, each switched on separately and neither needed to use the app:
//   - "Blue List.json"   a full backup (board, lists, cards, labels and every Power-Up setting) that can be
//                        read back to restore the board;
//   - "Blue List"        a Google Sheet with one row per card, to read or share outside the app.
//
// Only the `drive.file` permission is requested: the app can see the files it created and nothing else in the
// Drive. That permission is not "sensitive" for Google's verification, which is why the Sheet is written as CSV
// that Drive converts (mimeType google-apps.spreadsheet) instead of through the Sheets API.
//
// Every network call goes through the `fetchImpl` argument so tests can answer for Google.

const TOKEN = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export const BACKUP_NAME = 'Blue List.json';
export const SHEET_NAME = 'Blue List';
export const BACKUP_FORMAT = 'blue-list-backup';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

/** Google no longer accepts the saved refresh token (the person revoked access): the connection must be redone. */
export class GoogleAccessError extends Error {}

/** A short-lived access token from the saved refresh token. */
export async function accessToken(env, refreshToken, fetchImpl = fetch) {
  const res = await fetchImpl(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (res.status === 400 || res.status === 401) throw new GoogleAccessError('Google refused the saved access');
  if (!res.ok) throw new Error(`Google token refresh failed: ${res.status}`);
  const { access_token: token } = await res.json();
  if (!token) throw new Error('Google returned no access token');
  return token;
}

/** Revokes the refresh token at Google when the person disconnects (best effort: a failure changes nothing here). */
export async function revokeToken(refreshToken, fetchImpl = fetch) {
  try {
    await fetchImpl('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refreshToken }),
    });
  } catch {
    /* the local copy of the token is deleted either way */
  }
}

/** The body of a Drive "multipart" upload: the file's description, then its content. */
function multipartBody(metadata, content, contentType) {
  const boundary = `bl${crypto.randomUUID().replace(/-/g, '')}`;
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n${content}\r\n--${boundary}--`;
  return { body, type: `multipart/related; boundary=${boundary}` };
}

/**
 * Writes a file: replaces the content of `fileId` when it still exists, otherwise creates it.
 * Returns { id, url, created }. A file the person deleted in Drive (404) or moved to the trash is created again.
 */
export async function saveFile(token, { fileId, name, mimeType, content, contentType }, fetchImpl = fetch) {
  const auth = { authorization: `Bearer ${token}` };
  if (fileId) {
    const res = await fetchImpl(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,webViewLink,trashed`, {
      method: 'PATCH',
      headers: { ...auth, 'content-type': contentType },
      body: content,
    });
    if (res.ok) {
      const file = await res.json();
      if (!file.trashed) return { id: file.id, url: file.webViewLink || '', created: false };
    } else if (res.status !== 404 && res.status !== 403 && res.status !== 400) {
      throw new Error(`Drive update failed: ${res.status}`);
    }
  }
  const { body, type } = multipartBody({ name, mimeType: mimeType || contentType }, content, contentType);
  const res = await fetchImpl(`${UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: { ...auth, 'content-type': type }, body });
  if (res.status === 401 || res.status === 403) throw new GoogleAccessError('Drive refused the save');
  if (!res.ok) throw new Error(`Drive create failed: ${res.status}`);
  const file = await res.json();
  return { id: file.id, url: file.webViewLink || '', created: true };
}

/** The text of a Drive file this app created (used to restore a backup). */
export async function readFileText(token, fileId, fetchImpl = fetch) {
  const res = await fetchImpl(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 404) throw new Error('backup_missing');
  if (!res.ok) throw new Error(`Drive read failed: ${res.status}`);
  return res.text();
}

/* ── what is written ──────────────────────────────────────────────────── */

/** The backup file: everything needed to rebuild the board, and nothing secret (tokens never leave the store). */
export function backupDocument({ state, buckets, savedAt }) {
  return { format: BACKUP_FORMAT, version: 1, savedAt, state, buckets };
}

/** A backup read back from Drive, or throws when it is not one of ours. */
export function parseBackup(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error('not_a_backup');
  }
  if (!doc || doc.format !== BACKUP_FORMAT || !doc.state || typeof doc.state !== 'object') throw new Error('not_a_backup');
  if (doc.version !== 1) throw new Error('backup_version');
  return { state: doc.state, buckets: doc.buckets && typeof doc.buckets === 'object' ? doc.buckets : {} };
}

export const SHEET_HEADERS = ['Titre', 'Liste', 'Échéance', 'Début', 'Terminée', 'Étiquettes', 'Impact', 'Facilité', 'Avancement (%)', 'Description', 'Identifiant'];

/** A cell the spreadsheet must show as text: a leading = + - @ would otherwise be run as a formula. */
export function safeCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** One CSV line, quoted where needed (RFC 4180). */
export function csvLine(cells) {
  return cells
    .map((cell) => {
      const text = safeCell(cell);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    })
    .join(',');
}

/** The rows of the Sheet: one per open card, in list order then card order. */
export function sheetRows(state, buckets) {
  const lists = new Map(state.lists.map((list) => [list.id, list]));
  const labels = new Map(state.labels.map((label) => [label.id, label.name || label.color || '']));
  const listPos = (card) => (lists.get(card.idList) ? lists.get(card.idList).pos : 0);
  const open = state.cards.filter((card) => !card.closed).sort((a, b) => listPos(a) - listPos(b) || a.pos - b.pos);
  return open.map((card) => {
    const data = (buckets && buckets[`card:${card.id}|shared`]) || {};
    const priority = data.cardPriority || {};
    const completion = data.cardCompletion || {};
    return [
      card.name,
      lists.get(card.idList) ? lists.get(card.idList).name : '',
      card.due ? card.due.slice(0, 10) : '',
      card.start ? card.start.slice(0, 10) : '',
      card.dueComplete ? 'Oui' : '',
      card.idLabels.map((id) => labels.get(id)).filter(Boolean).join(', '),
      priority.impact ?? '',
      priority.ease ?? '',
      completion.progress ?? '',
      card.desc,
      card.id,
    ];
  });
}

/** The whole Sheet as CSV text, header first. */
export function sheetCsv(state, buckets) {
  return [SHEET_HEADERS, ...sheetRows(state, buckets)].map(csvLine).join('\r\n');
}

/**
 * Runs the saves the person switched on. `connection` is what the store keeps: { refreshToken, drive: {on, fileId},
 * sheet: {on, fileId} }. Returns the new connection pieces to store (file ids change when a file is created again).
 */
export async function runSaves(env, connection, { state, buckets }, fetchImpl = fetch, now = new Date()) {
  const token = await accessToken(env, connection.refreshToken, fetchImpl);
  const result = {};
  if (connection.drive && connection.drive.on) {
    const doc = backupDocument({ state, buckets, savedAt: now.toISOString() });
    const file = await saveFile(token, { fileId: connection.drive.fileId, name: BACKUP_NAME, contentType: 'application/json', content: JSON.stringify(doc) }, fetchImpl);
    result.drive = { fileId: file.id, url: file.url, savedAt: now.toISOString() };
  }
  if (connection.sheet && connection.sheet.on) {
    const file = await saveFile(token, { fileId: connection.sheet.fileId, name: SHEET_NAME, mimeType: SHEET_MIME, contentType: 'text/csv', content: sheetCsv(state, buckets) }, fetchImpl);
    result.sheet = { fileId: file.id, url: file.url, savedAt: now.toISOString() };
  }
  return result;
}
