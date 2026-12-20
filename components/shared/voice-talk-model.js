/*
 * Role: pure helpers for the hands-free conversation (voice-talk.js). No DOM, so the tests load it as is.
 * Ported from Orville (vvd-photo-metadata, orville-converse.js and orville-voice.js).
 *
 *   VoiceTalkModel.strip(heard, spoken)  what the user said once the assistant's own voice is taken out ("" if only echo)
 *   VoiceTalkModel.isEnd(text)           "au revoir", "merci, c'est tout"... ends the conversation
 *   VoiceTalkModel.isQuiet(text)         "chut", "stop"... said while it talks only silences it
 *   VoiceTalkModel.clean(text)           what is worth hearing in an answer: no links, markdown signs or emoji
 *   VoiceTalkModel.chunks(text, max)     sentence by sentence, so speech starts before the whole answer is read
 */
(function (global) {
  'use strict';

  var END = /^(?:au revoir|bye|bonne journ[ée]e|merci(?: beaucoup)?,? c'?est tout|c'?est tout|arr[eê]te la conversation|fin de la conversation|goodbye|stop)[.! ]*$/i;
  var QUIET = /^(?:stop|arr[eê]te|tais[- ]toi|chut|silence|quiet)[.! ]*$/i;

  function words(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || [];
  }

  // The microphone stays open while the assistant talks, so it hears itself: most of its own words means echo.
  // A run of at least three of its words at the start is cut, so "…demain. Non, après-demain" keeps the correction.
  function strip(text, spoken) {
    var said = words(spoken);
    if (!said.length) return String(text || '');
    var line = ' ' + said.join(' ') + ' ';
    var raw = String(text || '').trim().split(/\s+/);
    var lead = 0;
    while (lead < raw.length && line.indexOf(' ' + words(raw.slice(0, lead + 1).join(' ')).join(' ') + ' ') >= 0) lead++;
    var rest = raw.slice(lead >= 3 || lead === raw.length ? lead : 0);
    var got = words(rest.join(' '));
    var fresh = got.filter(function (w) { return line.indexOf(' ' + w + ' ') < 0; }).length;
    if (!got.length || (fresh * 2 < got.length && !QUIET.test(rest.join(' ')))) return '';
    return rest.join(' ');
  }

  function isEnd(text) { return END.test(String(text || '').trim()); }
  function isQuiet(text) { return QUIET.test(String(text || '').trim()); }

  function clean(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, function (m, label) { return label; })
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/^\s*(#+|[-*•]|\d+[.)])\s+/gm, '')
      .replace(/[*_`#<>|~]/g, ' ')
      .replace(/[\ud800-\udfff]|[\u2600-\u27bf]|\ufe0f/g, '')
      .replace(/[ \t\u00a0\u202f]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .trim();
  }

  // Chrome stops a long utterance after about 15 s, and short ones let the user cut in sooner.
  function chunks(text, max) {
    var limit = max || 220;
    var out = [];
    (String(text || '').match(/(?:\d[.,]\d|[^.!?…;\n])+[.!?…;]*/g) || []).forEach(function (s) {
      s = s.trim();
      while (s.length > limit) {
        var cut = s.lastIndexOf(' ', limit);
        if (cut < 1) cut = limit;
        out.push(s.slice(0, cut));
        s = s.slice(cut).trim();
      }
      if (/[\p{L}\p{N}]/u.test(s)) out.push(s);
    });
    return out;
  }

  var api = { strip: strip, isEnd: isEnd, isQuiet: isQuiet, clean: clean, chunks: chunks, words: words };
  global.VoiceTalkModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
