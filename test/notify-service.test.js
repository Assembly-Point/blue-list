'use strict';

// The notifications of the open app (workers/trello-sheet-sync/src/work/notify): what goes to which channel, the
// reminders the board produces, and the wire format of each channel, with every outside service answered here.

const test = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');

const dir = '../workers/trello-sheet-sync/src/work/notify';
const load = async () => ({
  model: await import(`${dir}/model.js`),
  service: await import(`${dir}/service.js`),
  webpush: await import(`${dir}/webpush.js`),
  hub: await import(`${dir}/hub.js`),
  routes: await import(`${dir}/routes.js`),
  account: await import(`${dir}/account.js`),
});

function memoryStore(env = {}) {
  const data = {};
  return {
    data, env,
    getValue: (b, k) => (data[b] && data[b][k] !== undefined ? JSON.parse(data[b][k]) : null),
    getBucket: (b) => Object.fromEntries(Object.entries(data[b] || {}).map(([k, v]) => [k, JSON.parse(v)])),
    put(b, values) {
      data[b] = data[b] || {};
      for (const [k, v] of Object.entries(values)) {
        if (v === null || v === undefined) delete data[b][k];
        else data[b][k] = JSON.stringify(v);
      }
    },
    wake: async () => {},
    board: () => ({ state: { cards: [] } }),
  };
}

const ENV = {
  SENDGRID_API_KEY: 'sg-value', NOTIFY_EMAIL_FROM: 'bonjour@bluelist.io', TELEGRAM_BOT_TOKEN: 'bot-value',
  SIGNAL_API_URL: 'https://signal.example.org/', SIGNAL_NUMBER: '+15550000000', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'cs', SESSION_SECRET: 'session-secret',
};
const USER = { sub: 'sub-1', email: 'ada@example.com', name: 'Ada' };
// A Tuesday, 10:00 in Toronto.
const START = Date.parse('2026-12-15T15:00:00Z');

async function setup({ env = ENV, replies = {}, cards = [] } = {}) {
  const mods = await load();
  const store = memoryStore(env);
  const calls = [];
  const clock = { at: START };
  const vapid = await mods.webpush.createVapidKeys();
  const fetcher = async (url, init) => {
    const host = new URL(url).hostname;
    calls.push({ url: String(url), host, init, json: typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : null });
    const status = (replies[host] && replies[host].shift()) || 200;
    return { ok: status < 400, status, text: async () => 'refused', json: async () => ({ access_token: 'access', result: { username: 'BlueListBot' } }) };
  };
  const notifier = mods.service.createNotifier({ store, env, fetcher, now: () => clock.at, vapid: async () => vapid, cards: () => cards });
  notifier.remember(USER, 'https://bluelist.io');
  return { ...mods, store, calls, clock, notifier, vapid, fetcher, cards };
}

/** A browser's push subscription, with the private half kept to read what arrives. */
function browser(endpoint = 'https://fcm.googleapis.com/fcm/send/device-1') {
  const ecdh = nodeCrypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = nodeCrypto.randomBytes(16);
  const subscription = { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
  function decrypt(body) {
    const bytes = Buffer.from(body);
    const salt = bytes.subarray(0, 16);
    const senderKey = bytes.subarray(21, 21 + bytes[20]);
    const shared = ecdh.computeSecret(senderKey);
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), senderKey]);
    const ikm = Buffer.from(nodeCrypto.hkdfSync('sha256', shared, auth, info, 32));
    const key = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
    const nonce = Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
    const sealed = bytes.subarray(21 + bytes[20]);
    const decipher = nodeCrypto.createDecipheriv('aes-128-gcm', key, nonce);
    decipher.setAuthTag(sealed.subarray(sealed.length - 16));
    const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
    assert.equal(plain[plain.length - 1], 2, 'the record ends with the last-record mark');
    return JSON.parse(plain.subarray(0, plain.length - 1).toString('utf8'));
  }
  return { subscription, decrypt };
}

test('a push can be read by the subscribed browser only, and is signed for its push service', async () => {
  const s = await setup();
  const device = browser();
  s.notifier.pushSubscribe(device.subscription, 'Chrome');
  const item = await s.notifier.send({ kind: 'timer', title: 'Lessive terminée', body: 'Le minuteur est fini.', url: '/app/popup?__card=c1', key: 'timer:c1' });
  assert.equal(item.sent.push, 'ok');
  const call = s.calls.find((c) => c.host === 'fcm.googleapis.com');
  assert.deepEqual(device.decrypt(call.init.body), { title: 'Lessive terminée', body: 'Le minuteur est fini.', url: 'https://bluelist.io/app/popup?__card=c1', tag: 'timer:c1', kind: 'timer' });
  assert.throws(() => browser().decrypt(call.init.body), 'another browser cannot read it');

  const [, jwt, key] = /^vapid t=([^,]+), k=(.+)$/.exec(call.init.headers.authorization);
  const [head, claims, signature] = jwt.split('.');
  const point = Buffer.from(key, 'base64url');
  const publicKey = nodeCrypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') } });
  assert.ok(nodeCrypto.verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://fcm.googleapis.com');
});

test('a device the browser dropped is forgotten, and only real push services are ever called', async () => {
  const s = await setup({ replies: { 'fcm.googleapis.com': [410] } });
  s.notifier.pushSubscribe(browser().subscription);
  const item = await s.notifier.send({ kind: 'timer', title: 'Fini' });
  assert.notEqual(item.sent.push, 'ok');
  assert.deepEqual(s.notifier.connected(), []);
  assert.throws(() => s.notifier.pushSubscribe(browser('https://internal.example.com/push').subscription), /bad_subscription/);
});

test('each kind goes to the channels chosen for it, and always to the bell', async () => {
  const s = await setup();
  s.notifier.emailOn(true);
  s.notifier.telegramLinked({ chat: 42, name: 'ada' });
  const prefs = s.model.defaultPrefs();
  prefs.kinds.timer.telegram = false;
  prefs.kinds.timer.email = true;
  s.notifier.setPrefs(prefs);

  await s.notifier.send({ kind: 'timer', title: 'Lessive' });
  assert.deepEqual(s.calls.map((c) => c.host), ['api.sendgrid.com']);
  const mail = s.calls[0].json;
  assert.deepEqual(mail.personalizations, [{ to: [{ email: 'ada@example.com' }] }]);
  assert.equal(mail.from.email, 'bonjour@bluelist.io');
  assert.equal(mail.subject, 'Lessive');
  assert.ok(mail.content[1].value.includes('https://bluelist.io/app/'), 'the button opens the app');

  s.calls.length = 0;
  await s.notifier.send({ kind: 'automation', title: 'Un <b>message</b>', body: 'ligne 2' });
  assert.deepEqual(s.calls.map((c) => c.host), ['api.telegram.org']);
  assert.equal(s.calls[0].json.chat_id, '42');
  assert.equal(s.calls[0].json.text, '<b>Un &lt;b&gt;message&lt;/b&gt;</b>\nligne 2');

  const view = await s.notifier.view();
  assert.deepEqual(view.items.map((i) => i.title), ['Un <b>message</b>', 'Lessive']);
  assert.equal(view.unread, 2);
  s.notifier.read('all');
  assert.equal((await s.notifier.view()).unread, 0);
});

test('a note with a key is announced once; quiet hours keep it in the bell only', async () => {
  const s = await setup();
  s.notifier.telegramLinked({ chat: 42 });
  assert.ok(await s.notifier.send({ kind: 'due', title: 'A', key: 'due:c1:x' }));
  assert.equal(await s.notifier.send({ kind: 'due', title: 'A', key: 'due:c1:x' }), null);
  assert.equal(s.calls.length, 1);

  s.notifier.setPrefs({ ...s.model.defaultPrefs(), quiet: { on: true, from: '09:00', to: '11:00' } });
  const item = await s.notifier.send({ kind: 'due', title: 'B' });
  assert.deepEqual(item.sent, {});
  assert.equal(s.calls.length, 1);
  assert.equal((await s.notifier.view()).items[0].title, 'B');
});

test('a service that fails once is tried again; a refusal is recorded and not repeated', async () => {
  const s = await setup({ replies: { 'api.telegram.org': [500, 200, 403] } });
  s.notifier.telegramLinked({ chat: 42 });
  assert.equal((await s.notifier.send({ kind: 'timer', title: 'A' })).sent.telegram, 'ok');
  assert.equal(s.calls.length, 2);
  assert.equal((await s.notifier.send({ kind: 'timer', title: 'B' })).sent.telegram, 'Telegram a répondu 403');
  assert.equal(s.calls.length, 3);
});

test('a card is announced once before its due date, by the chosen lead, and the alarm follows the next one', async () => {
  const cards = [
    { id: 'c1', name: 'Payer le loyer', due: new Date(START + 30 * 60000).toISOString() },
    { id: 'c2', name: 'Plus tard', due: new Date(START + 5 * 3600000).toISOString() },
    { id: 'c3', name: 'Faite', due: new Date(START + 10 * 60000).toISOString(), dueComplete: true },
    { id: 'c4', name: 'Vieille', due: new Date(START - 3 * 86400000).toISOString() },
  ];
  const s = await setup({ cards });
  s.notifier.telegramLinked({ chat: 42 });
  await s.notifier.tick();
  await s.notifier.tick();
  assert.deepEqual(s.calls.map((c) => c.json.text.split('\n')[0]), ['<b>Échéance : Payer le loyer</b>']);
  assert.equal(s.calls[0].json.reply_markup.inline_keyboard[0][0].url, 'https://bluelist.io/app/popup?__card=c1');
  assert.equal(s.notifier.nextDue(), START + 4 * 3600000, 'one hour before the next card');

  // The date moves: the card is announced again for its new date.
  cards[0].due = new Date(START + 45 * 60000).toISOString();
  await s.notifier.tick();
  assert.equal(s.calls.length, 2);
});

test('the morning summary goes out at its hour, only when a channel wants it', async () => {
  const cards = [
    { id: 'c1', name: 'Aujourd’hui', due: new Date(START + 27 * 3600000).toISOString() },
    { id: 'c2', name: 'En retard', due: new Date(START - 2 * 3600000).toISOString() },
  ];
  const s = await setup({ cards });
  s.notifier.emailOn(true);
  assert.equal(s.notifier.nextDue(), START + 26 * 3600000, 'no summary planned: only the reminder of c1');
  const prefs = s.model.defaultPrefs();
  prefs.kinds.due.email = false;
  prefs.kinds.digest.email = true;
  prefs.digestTime = '07:00';
  s.notifier.setPrefs(prefs);
  // 07:00 in Toronto the next day is 12:00 UTC.
  const morning = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(s.notifier.nextDue(), morning);
  s.clock.at = morning + 1000;
  await s.notifier.tick();
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].json.subject, 'Ce matin : 1 tâche aujourd’hui, 1 en retard');
  assert.ok(s.calls[0].json.content[0].value.includes('• Aujourd’hui\n• En retard'));
  assert.equal(s.notifier.nextDue(), START + 26 * 3600000, 'then the reminder of c1, before the next morning');
});

test('a note planned for later is sent at its time, can be taken back, and can be planned again', async () => {
  const s = await setup();
  s.notifier.telegramLinked({ chat: 42 });
  const note = { kind: 'timer', title: 'Lessive terminée', key: 'timer:c1' };
  s.notifier.schedule(note, START + 60000);
  assert.equal(s.notifier.nextDue(), START + 60000);
  await s.notifier.tick();
  assert.equal(s.calls.length, 0);
  s.clock.at = START + 61000;
  await s.notifier.tick();
  assert.equal(s.calls.length, 1);
  assert.equal(s.notifier.nextDue(), 0);

  s.notifier.schedule(note, START + 120000);
  s.clock.at = START + 121000;
  await s.notifier.tick();
  assert.equal(s.calls.length, 2, 'the same timer started again announces again');

  s.notifier.schedule(note, START + 300000);
  s.notifier.cancel('timer:c1');
  s.clock.at = START + 400000;
  await s.notifier.tick();
  assert.equal(s.calls.length, 2);
});

test('Signal: nothing is sent to a number before its code comes back', async () => {
  const s = await setup();
  const texts = [];
  await s.notifier.signalStart('+1 (514) 555-0100', async (text, number) => texts.push([text, number]));
  assert.equal(texts[0][1], '+15145550100');
  assert.deepEqual(s.notifier.connected(), []);
  assert.throws(() => s.notifier.signalConfirm('000000x'), /bad_code/);
  s.notifier.signalConfirm(/(\d{6})/.exec(texts[0][0])[1]);
  assert.deepEqual(s.notifier.connected(), ['signal']);
  await s.notifier.send({ kind: 'timer', title: 'Fini' });
  assert.equal(s.calls[0].url, 'https://signal.example.org/v2/send');
  assert.deepEqual(s.calls[0].json, { message: 'Fini\nhttps://bluelist.io/app/', number: '+15550000000', recipients: ['+15145550100'] });
  await assert.rejects(s.notifier.signalStart('5145550100', async () => {}), /bad_number/);
});

test('Gmail: the mail is sent as the person to themselves; a withdrawn access disconnects the channel', async () => {
  const s = await setup({ replies: { 'oauth2.googleapis.com': [200, 400] } });
  s.notifier.gmailConnect({ refreshToken: 'grant', email: 'ada@example.com' });
  const prefs = s.model.defaultPrefs();
  prefs.kinds.timer.gmail = true;
  s.notifier.setPrefs(prefs);
  await s.notifier.send({ kind: 'timer', title: 'Été fini' });
  const mail = Buffer.from(s.calls[1].json.raw, 'base64url').toString('utf8');
  assert.ok(mail.includes('To: ada@example.com'));
  assert.ok(mail.includes(`Subject: =?UTF-8?B?${Buffer.from('Été fini').toString('base64')}?=`));
  assert.equal(s.calls[1].init.headers.authorization, 'Bearer access');

  const item = await s.notifier.send({ kind: 'timer', title: 'Encore' });
  assert.notEqual(item.sent.gmail, 'ok');
  const gmail = (await s.notifier.view()).channels.find((c) => c.id === 'gmail');
  assert.deepEqual([gmail.connected, gmail.error], [false, 'revoked']);
  assert.ok(!JSON.stringify(await s.notifier.view()).includes('grant'), 'the grant never reaches the browser');
});

test('only the channels this server can use are offered; a trial ignores the preferences', async () => {
  const s = await setup({ env: { SESSION_SECRET: 'x', TELEGRAM_BOT_TOKEN: 'bot-value' } });
  assert.deepEqual((await s.notifier.view()).channels.map((c) => c.id), ['push', 'telegram']);
  s.notifier.telegramLinked({ chat: 42 });
  const prefs = s.model.defaultPrefs();
  for (const kind of s.model.KINDS) prefs.kinds[kind].telegram = false;
  s.notifier.setPrefs(prefs);
  const item = await s.notifier.send({ kind: 'test', title: 'Essai' }, { only: 'telegram' });
  assert.equal(item.sent.telegram, 'ok');
});

test('the Telegram bot links a private conversation with a one-time code, and /stop unlinks it', async () => {
  const mods = await load();
  const env = { ...ENV };
  const hubStore = memoryStore(env);
  const accounts = {};
  const said = [];
  const fetcher = async (url, init) => {
    said.push({ method: String(url).split('/').pop(), body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ result: { username: 'BlueListBot' } }) };
  };
  const hub = mods.hub.createHub({ store: hubStore, env, fetcher });
  const stub = (name) => {
    if (name === 'notify') return { notifyHub: async (op, a) => ({ telegramRedeem: () => hub.telegramRedeem(a.code, a.chat), telegramWho: () => hub.telegramWho(a.chat), telegramForget: () => hub.telegramForget(a.chat) })[op]() };
    accounts[name] = accounts[name] || memoryStore(env);
    return { notifications: (user, op, args) => mods.account.notifyOp(accounts[name], user, op, args) };
  };
  env.WORK_STORE = { idFromName: (name) => name, get: stub };

  const { url } = await hub.telegramLink('sub-1', 'https://bluelist.io');
  assert.match(url, /^https:\/\/t\.me\/BlueListBot\?start=[\w-]{20,64}$/);
  assert.equal(said.find((c) => c.method === 'setWebhook').body.url, 'https://bluelist.io/app/api/notify/telegram');
  await hub.telegramLink('sub-1', 'https://bluelist.io');
  assert.equal(said.filter((c) => c.method === 'setWebhook').length, 1, 'the webhook is registered once');

  const secret = await mods.hub.botSecret(env);
  const update = (text, chat = { id: 77, type: 'private' }, header = secret) => mods.routes.handleTelegramBot(new Request('https://bluelist.io/app/api/notify/telegram', {
    method: 'POST', headers: { 'x-telegram-bot-api-secret-token': header }, body: JSON.stringify({ message: { text, chat, from: { username: 'ada' } } }),
  }), env, fetcher);
  const code = new URL(url).searchParams.get('start');
  const linked = () => accounts['app:sub-1'] && (accounts['app:sub-1'].getValue('notify', 'channels') || {}).telegram;

  assert.equal((await update(`/start ${code}`, { id: 77, type: 'private' }, 'wrong')).status, 404);
  await update(`/start ${code}`, { id: -5, type: 'group' });
  assert.equal(linked(), undefined, 'a group is never linked');
  await update(`/start ${code}`);
  assert.deepEqual(linked(), { chat: '77', name: 'ada' });
  assert.match(said[said.length - 1].body.text, /^C’est connecté/);
  await update(`/start ${code}`, { id: 99, type: 'private' });
  assert.deepEqual(linked(), { chat: '77', name: 'ada' }, 'a code works once');
  await update('/stop');
  assert.equal(linked(), undefined);
});
