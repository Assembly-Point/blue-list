// Optional saves of the standalone app (bluelist.io/app) to the signed-in person's own Google Drive.
//
// Everything goes in one "Blue List" folder, and none of it is needed to use the app:
//   - "Blue List.json"   a full backup (board, lists, cards, labels and every Power-Up setting) that can be
//                        read back to restore the board;
//   - cartes/, images/   one readable file per card and the pictures of the board (drive-folder.js);
//   - "Blue List"        an optional Google Sheet with one row per card.
//
// Only the `drive.file` permission is requested: the app can see the files it created and nothing else in the
// Drive. That permission is not "sensitive" for Google's verification. The Sheet's content is written as CSV
// that Drive converts (mimeType google-apps.spreadsheet); its look is then set with the Sheets API, which the
// same permission allows on files the app created (the API must be enabled in the Google Cloud project).
//
// Every network call goes through the `fetchImpl` argument so tests can answer for Google.

import { FOLDER_NAME, folderFiles } from './drive-folder.js';

const TOKEN = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';

export const BACKUP_NAME = 'Blue List.json';
export const SHEET_NAME = 'Blue List';
export const BACKUP_FORMAT = 'blue-list-backup';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
/** Extra files sent in one run (a Worker may only make so many calls); the rest follow a moment later. */
export const MAX_UPLOADS = 30;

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
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`;
  const tail = `\r\n--${boundary}--`;
  const body = typeof content === 'string' ? head + content + tail : new Blob([head, content, tail]);
  return { body, type: `multipart/related; boundary=${boundary}` };
}

/**
 * Writes a file: replaces the content of `fileId` when it still exists, otherwise creates it.
 * Returns { id, url, created }. A file the person deleted in Drive (404) or moved to the trash is created again.
 */
export async function saveFile(token, { fileId, name, mimeType, content, contentType, parent }, fetchImpl = fetch) {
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
  const { body, type } = multipartBody({ name, mimeType: mimeType || contentType, ...(parent ? { parents: [parent] } : {}) }, content, contentType);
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

/** The Sheets requests that dress up the imported CSV: Lexend, frozen header, no unused rows or columns. */
export function sheetStyle(sheetId, rowCount) {
  const columnCount = SHEET_HEADERS.length;
  const column = (name) => ({ sheetId, dimension: 'COLUMNS', startIndex: SHEET_HEADERS.indexOf(name), endIndex: SHEET_HEADERS.indexOf(name) + 1 });
  const cells = (range, format) => ({
    repeatCell: { range: { sheetId, ...range }, cell: { userEnteredFormat: format }, fields: Object.keys(format).map((key) => `userEnteredFormat.${key}`).join(',') },
  });
  return [
    // A frozen row needs at least one row under it, even on an empty board.
    { updateSheetProperties: { properties: { sheetId, gridProperties: { rowCount: Math.max(rowCount, 2), columnCount, frozenRowCount: 1 } }, fields: 'gridProperties(rowCount,columnCount,frozenRowCount)' } },
    cells({}, { textFormat: { fontFamily: 'Lexend' }, verticalAlignment: 'TOP', wrapStrategy: 'CLIP' }),
    cells({ startRowIndex: 0, endRowIndex: 1 }, { textFormat: { fontFamily: 'Lexend', bold: true }, backgroundColor: { red: 0.93, green: 0.95, blue: 0.97 } }),
    { autoResizeDimensions: { dimensions: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: columnCount } } },
    // Long texts would make their column as wide as the screen.
    ...['Titre', 'Description'].map((name) => ({ updateDimensionProperties: { range: column(name), properties: { pixelSize: 320 }, fields: 'pixelSize' } })),
  ];
}

/** Applies sheetStyle. Looks are optional: a refusal is logged and the save stands. */
async function styleSheet(token, fileId, rowCount, fetchImpl) {
  const base = `${SHEETS}/${encodeURIComponent(fileId)}`;
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  try {
    const info = await fetchImpl(`${base}?fields=sheets.properties.sheetId`, { headers });
    if (!info.ok) throw new Error(`read ${info.status}`);
    const sheetId = (await info.json()).sheets[0].properties.sheetId;
    const res = await fetchImpl(`${base}:batchUpdate`, { method: 'POST', headers, body: JSON.stringify({ requests: sheetStyle(sheetId, rowCount) }) });
    if (!res.ok) throw new Error(`batchUpdate ${res.status}`);
  } catch (err) {
    console.warn(`Sheet formatting skipped: ${err.message}`);
  }
}

/** Renames, moves or trashes a file. A file that no longer exists is left alone. */
async function patchFile(token, fileId, change, query, fetchImpl) {
  const res = await fetchImpl(`${DRIVE}/files/${encodeURIComponent(fileId)}${query}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(change),
  });
  if (!res.ok && res.status !== 404) throw new Error(`Drive change failed: ${res.status}`);
}

/** True while the folder is still there (not deleted, not in the trash). */
async function folderAlive(token, folderId, fetchImpl) {
  const res = await fetchImpl(`${DRIVE}/files/${encodeURIComponent(folderId)}?fields=id,trashed`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Drive read failed: ${res.status}`);
  return !(await res.json()).trashed;
}

async function createFolder(token, name, parent, fetchImpl) {
  const res = await fetchImpl(`${DRIVE}/files?fields=id,webViewLink`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}) }),
  });
  if (res.status === 401 || res.status === 403) throw new GoogleAccessError('Drive refused the save');
  if (!res.ok) throw new Error(`Drive folder failed: ${res.status}`);
  const folder = await res.json();
  return { id: folder.id, url: folder.webViewLink || '' };
}

/** Sends the card files and pictures that changed, and trashes those that are gone. Returns true when some remain. */
async function syncFiles(token, drive, data, fetchImpl) {
  const wanted = folderFiles(data.state, data.buckets);
  let budget = MAX_UPLOADS;
  for (const file of wanted) {
    const known = drive.files[file.key];
    if (known && known.hash === file.hash) continue;
    if (budget === 0) return true;
    budget -= 1;
    if (file.folder && !drive.folders[file.folder]) drive.folders[file.folder] = (await createFolder(token, file.folder, drive.folderId, fetchImpl)).id;
    if (known && known.name !== file.name) await patchFile(token, known.id, { name: file.name }, '', fetchImpl);
    const parent = file.folder ? drive.folders[file.folder] : drive.folderId;
    const saved = await saveFile(token, { fileId: known && known.id, name: file.name, contentType: file.contentType, content: file.content(), parent }, fetchImpl);
    drive.files[file.key] = { id: saved.id, hash: file.hash, name: file.name };
  }
  const keys = new Set(wanted.map((file) => file.key));
  for (const [key, known] of Object.entries(drive.files)) {
    if (keys.has(key)) continue;
    if (budget === 0) return true;
    budget -= 1;
    await patchFile(token, known.id, { trashed: true }, '', fetchImpl);
    delete drive.files[key];
  }
  return false;
}

/**
 * Runs the saves the person switched on. `connection` is what the store keeps: { refreshToken,
 * drive: {on, fileId, folderId, folders, files}, sheet: {on, fileId} }. Returns the new connection pieces to store,
 * plus `more: true` when card files are still waiting. A failure carries what was already done in `err.partial`.
 */
export async function runSaves(env, connection, { state, buckets }, fetchImpl = fetch, now = new Date()) {
  const token = await accessToken(env, connection.refreshToken, fetchImpl);
  const result = {};
  const driveOn = Boolean(connection.drive && connection.drive.on);
  const sheet = { ...connection.sheet };
  if (!driveOn && !sheet.on) return result;
  const before = connection.drive || {};
  const drive = { ...before, folders: { ...before.folders }, files: { ...before.files } };
  try {
    if (drive.folderId && !(await folderAlive(token, drive.folderId, fetchImpl))) {
      Object.assign(drive, { folderId: '', folders: {}, files: {}, fileId: '' });
      sheet.fileId = '';
    }
    if (!drive.folderId) {
      const folder = await createFolder(token, FOLDER_NAME, '', fetchImpl);
      Object.assign(drive, { folderId: folder.id, url: folder.url });
      result.drive = drive;
      // Copies made before there was a folder move into it.
      for (const id of [drive.fileId, sheet.fileId]) {
        if (id) await patchFile(token, id, {}, `?addParents=${encodeURIComponent(folder.id)}&removeParents=root`, fetchImpl);
      }
    }
    result.drive = drive;
    if (driveOn) {
      const doc = backupDocument({ state, buckets, savedAt: now.toISOString() });
      const file = await saveFile(token, { fileId: drive.fileId, name: BACKUP_NAME, contentType: 'application/json', content: JSON.stringify(doc, null, 2), parent: drive.folderId }, fetchImpl);
      Object.assign(drive, { fileId: file.id, savedAt: now.toISOString() });
    }
    if (sheet.on) {
      const file = await saveFile(token, { fileId: sheet.fileId, name: SHEET_NAME, mimeType: SHEET_MIME, contentType: 'text/csv', content: sheetCsv(state, buckets), parent: drive.folderId }, fetchImpl);
      result.sheet = { ...sheet, fileId: file.id, url: file.url, savedAt: now.toISOString() };
      await styleSheet(token, file.id, sheetRows(state, buckets).length + 1, fetchImpl);
    }
    if (driveOn && (await syncFiles(token, drive, { state, buckets }, fetchImpl))) result.more = true;
  } catch (err) {
    err.partial = result;
    throw err;
  }
  return result;
}
