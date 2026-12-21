'use strict';

// Builds the plugin ZIP uploaded to ChatGPT's directory (platform.openai.com/plugins) from
// docs/submission/listing.json, the one source of the listing texts:
//   node scripts/build-plugin.js [--video <demo recording URL>]  ->  tmp/bluelist-plugin.zip

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');

function manifests(listing, video) {
  const { mcp } = listing;
  const plugin = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: listing.name,
    version: listing.version,
    description: listing.oneLiner,
    author: { name: listing.displayName, url: listing.websiteURL },
    homepage: listing.websiteURL,
    repository: listing.repositoryURL,
    license: 'MIT',
    keywords: listing.keywords,
    extensions: {
      'com.openai': {
        interface: {
          displayName: listing.displayName,
          shortDescription: listing.shortDescription,
          longDescription: listing.longDescription,
          developerName: listing.displayName,
          category: listing.category,
          capabilities: listing.capabilities,
          websiteURL: listing.websiteURL,
          supportURL: listing.supportURL,
          privacyPolicyURL: listing.privacyPolicyURL,
          termsOfServiceURL: listing.termsOfServiceURL,
          defaultPrompt: listing.defaultPrompt,
          brandColor: listing.brandColor,
          logo: './assets/logo.svg',
          composerIcon: './assets/logo.svg',
        },
        review: { test_cases: listing.testCases, ...(video ? { demo_recording_url: video } : {}) },
        publication: { release_notes: listing.releaseNotes },
      },
    },
  };
  const servers = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: {
      [listing.name]: {
        type: 'streamable-http',
        url: mcp.url,
        extensions: { 'com.openai': { auth: { type: 'oauth', authorizationUrl: mcp.authorizationUrl, tokenUrl: mcp.tokenUrl, registrationUrl: mcp.registrationUrl, client: { mode: 'dcr' } } } },
      },
    },
  };
  return { 'plugin.json': plugin, 'mcp.json': servers };
}

/** A minimal ZIP writer (deflate), so that entry names keep forward slashes and nothing has to be installed. */
function zip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const packed = zlib.deflateRawSync(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(33, 12); // 1980-01-01, so that the same input gives the same file
    head.writeUInt32LE(zlib.crc32(data), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(Buffer.byteLength(name), 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    head.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(offset, 42);
    local.push(head, Buffer.from(name), packed);
    central.push(entry, Buffer.from(name));
    offset += 30 + Buffer.byteLength(name) + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

function pluginFiles(video) {
  const listing = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'submission', 'listing.json'), 'utf8'));
  const files = {};
  for (const [name, value] of Object.entries(manifests(listing, video))) files[name] = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
  files['assets/logo.svg'] = fs.readFileSync(path.join(root, 'assets', 'icon.svg'));
  return files;
}

if (require.main === module) {
  const at = process.argv.indexOf('--video');
  const out = path.join(root, 'tmp', 'bluelist-plugin.zip');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, zip(pluginFiles(at > 0 ? process.argv[at + 1] : '')));
  console.log(out);
}

module.exports = { manifests, pluginFiles, zip };
