// What the "Blue List" folder in the person's Drive holds besides the full copy: one readable file per card,
// the pictures pasted in the board as real image files, and a note explaining the folder. Pure functions.

export const FOLDER_NAME = 'Blue List';
export const CARDS_FOLDER = 'cartes';
export const IMAGES_FOLDER = 'images';

const DATA_IMAGE = /data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)/g;
const EXTENSIONS = { jpeg: 'jpg', jpg: 'jpg', 'svg+xml': 'svg', png: 'png', gif: 'gif', webp: 'webp' };

/** A short, stable fingerprint: a file is only sent again when it changes. */
export function fingerprint(text) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x85ebca6b);
  }
  return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}

export function safeName(text) {
  return String(text || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Sans titre';
}

function readme() {
  return [
    '# Blue List',
    '',
    'Ce dossier est la sauvegarde de votre tableau. Blue List le tient à jour après chaque changement.',
    '',
    '- `Blue List.json` : la copie complète, utilisée pour restaurer le tableau.',
    `- \`${CARDS_FOLDER}/\` : un fichier lisible par carte.`,
    `- \`${IMAGES_FOLDER}/\` : les images du tableau.`,
    '- `Blue List` (Google Sheets) : la liste des cartes, si vous l’avez activée.',
    '',
    'Les changements faits ici à la main sont remplacés à la prochaine sauvegarde.',
    '',
  ].join('\n');
}

/**
 * Every extra file of the folder: { key, folder, name, contentType, hash, content() }.
 * `key` stays the same when a card is renamed, so its file is renamed rather than duplicated.
 */
export function folderFiles(state, buckets) {
  const files = [];
  const images = new Map();
  /** Swaps each pasted picture for a link to its file in images/. */
  const lift = (text) => String(text).replace(DATA_IMAGE, (match, type, base64) => {
    const hash = fingerprint(base64);
    const name = `${hash}.${EXTENSIONS[type]}`;
    if (!images.has(hash)) images.set(hash, { key: `image:${hash}`, folder: IMAGES_FOLDER, name, contentType: `image/${type}`, hash, content: () => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) });
    return `../${IMAGES_FOLDER}/${name}`;
  });
  const text = (key, folder, name, content) => {
    files.push({ key, folder, name, contentType: 'text/markdown', hash: fingerprint(`${name}\n${content}`), content: () => content });
  };

  text('readme', '', 'LISEZ-MOI.md', readme());

  const lists = new Map(state.lists.map((list) => [list.id, list.name]));
  const labels = new Map(state.labels.map((label) => [label.id, label.name || label.color || '']));
  for (const card of state.cards) {
    if (card.closed) continue;
    const data = (buckets && buckets[`card:${card.id}|shared`]) || {};
    const facts = [
      ['Liste', lists.get(card.idList)],
      ['Début', card.start && card.start.slice(0, 10)],
      ['Échéance', card.due && card.due.slice(0, 10)],
      ['Terminée', card.dueComplete && 'Oui'],
      ['Étiquettes', (card.idLabels || []).map((id) => labels.get(id)).filter(Boolean).join(', ')],
    ].filter(([, value]) => value);
    const attached = (state.attachments || []).filter((a) => a.cardId === card.id && a.url);
    const lines = [`# ${card.name}`, '', ...facts.map(([label, value]) => `- ${label} : ${value}`), ''];
    if (card.desc) lines.push(card.desc, '');
    if (attached.length) lines.push('## Pièces jointes', '', ...attached.map((a) => `- [${a.name || 'fichier'}](${a.url})`), '');
    // Pictures kept in the card's own settings are written out too.
    for (const found of JSON.stringify(data).match(DATA_IMAGE) || []) lines.push(`![](${found})`);
    text(`card:${card.id}`, CARDS_FOLDER, `${safeName(card.name)} (${String(card.id).slice(-6)}).md`, lift(lines.join('\n')));
  }
  // Pictures anywhere else (board settings, documents).
  for (const [bucket, values] of Object.entries(buckets || {})) {
    if (!bucket.startsWith('card:')) lift(JSON.stringify(values));
  }
  return [...files, ...images.values()];
}
