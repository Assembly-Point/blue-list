'use strict';

// The hands-free conversation decides what the user said, what ends it and what is read aloud.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../components/shared/voice-talk-model.js');

describe('voice-talk-model', () => {
  const spoken = 'Ta carte la plus urgente est Payer le loyer, prévue pour demain.';

  it('ignores the assistant hearing its own voice', () => {
    assert.equal(M.strip('la plus urgente est payer le loyer', spoken), '');
  });

  it('keeps a correction said over the answer, minus the echo it starts with', () => {
    assert.equal(M.strip('prévue pour demain non mets-la à vendredi', spoken), 'non mets-la à vendredi');
  });

  it('keeps a new sentence when nothing was said', () => {
    assert.equal(M.strip('ajoute une carte acheter du lait', ''), 'ajoute une carte acheter du lait');
  });

  it('ends on goodbyes, not on sentences that contain them', () => {
    assert.equal(M.isEnd('Au revoir!'), true);
    assert.equal(M.isEnd('merci, c’est tout'.replace('’', "'")), true);
    assert.equal(M.isEnd('écris au revoir à Julie'), false);
  });

  it('only silences on short quiet words', () => {
    assert.equal(M.isQuiet('chut'), true);
    assert.equal(M.isQuiet('arrête de trier par date'), false);
  });

  it('reads text without links, markdown or emoji', () => {
    assert.equal(
      M.clean('**Fait** ✅ : voir [la carte](https://trello.com/c/abc) et https://x.io\n- Payer le loyer'),
      'Fait : voir la carte et\nPayer le loyer'
    );
  });

  it('cuts by sentence and keeps decimals whole', () => {
    assert.deepEqual(M.chunks('Il reste 2.5 jours. Ensuite, la revue!'), ['Il reste 2.5 jours.', 'Ensuite, la revue!']);
    const long = M.chunks('mot '.repeat(100), 50);
    assert.ok(long.length > 1 && long.every((c) => c.length <= 50));
  });
});
