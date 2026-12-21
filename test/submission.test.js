'use strict';

// The directory submission kit: the listing stays within the directories' limits and matches the real MCP server.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const listing = require('../docs/submission/listing.json');
const { pluginFiles } = require('../scripts/build-plugin.js');

const work = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
const load = (f) => import(pathToFileURL(path.join(work, f)).href);

test('submission: texts fit the limits and the test cases name real tools', async () => {
  const { MCP_TOOLS } = await load('api-v1-mcp.js');
  for (const [field, max] of [['displayName', 30], ['shortDescription', 30], ['oneLiner', 200], ['longDescription', 2000]]) {
    assert.ok(listing[field].length <= max, `${field}: ${listing[field].length} > ${max}`);
  }
  assert.equal(listing.testCases.positive.length, 5);
  assert.equal(listing.testCases.negative.length, 3);
  const names = MCP_TOOLS.map((t) => t.name);
  for (const c of listing.testCases.positive) for (const tool of c.tools_triggered.split(', ')) assert.ok(names.includes(tool), tool);
  for (const tool of MCP_TOOLS) {
    for (const hint of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof tool.annotations[hint], 'boolean', `${tool.name} ${hint}`);
  }
});

test('submission: the OAuth addresses in the plugin are the ones the server announces', async () => {
  const { discovery, mcpUrl } = await load('oauth.js');
  const server = discovery('https://bluelist.io', '/.well-known/oauth-authorization-server');
  const auth = JSON.parse(pluginFiles()['mcp.json']).mcpServers['blue-list'];
  assert.equal(auth.url, mcpUrl('https://bluelist.io'));
  const { authorizationUrl, tokenUrl, registrationUrl } = auth.extensions['com.openai'].auth;
  assert.deepEqual([authorizationUrl, tokenUrl, registrationUrl], [server.authorization_endpoint, server.token_endpoint, server.registration_endpoint]);
});
