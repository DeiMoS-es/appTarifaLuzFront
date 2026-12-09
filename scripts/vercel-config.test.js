'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const vercelPath = path.join(__dirname, '..', 'vercel.json');
let config; // set in first test; subsequent tests depend on it

test('vercel.json is valid JSON', () => {
  const raw = fs.readFileSync(vercelPath, 'utf8');
  config = JSON.parse(raw); // throws JSONDecodeError if invalid
  assert.ok(typeof config === 'object' && config !== null);
});

test('buildCommand is pnpm build:ssg', () => {
  assert.equal(config.buildCommand, 'pnpm build:ssg');
});

test('outputDirectory is dist/app-tarifa-luz-front', () => {
  assert.equal(config.outputDirectory, 'dist/app-tarifa-luz-front');
});

test('headers[0].source regex matches hashed Angular bundles', () => {
  const source = config.headers[0].source;
  const re = new RegExp('^' + source + '$');

  // must match Angular output-hashed filenames (16 lowercase hex chars)
  assert.ok(re.test('/main.758b2784c463f3f6.js'),     'hashed .js');
  assert.ok(re.test('/styles.a38eb1ee5b3ea9c2.css'),   'hashed .css');
  assert.ok(re.test('/font.0123456789abcdef.woff2'),   'hashed .woff2');

  // must NOT match non-hashed or unrelated files
  assert.ok(!re.test('/robots.txt'),       'robots.txt must not match');
  assert.ok(!re.test('/sitemap.xml'),      'sitemap.xml must not match');
  assert.ok(!re.test('/favicon.ico'),      'favicon.ico must not match');
  assert.ok(!re.test('/index.html'),       'index.html must not match');
  assert.ok(!re.test('/hoy/index.html'),   'hoy/index.html must not match');
  assert.ok(!re.test('/main.js'),          'non-hashed main.js must not match');
});

test('headers[0] Cache-Control value contains immutable', () => {
  const hdrs = config.headers[0].headers;
  const cc = hdrs.find(h => h.key === 'Cache-Control');
  assert.ok(cc, 'Cache-Control header must exist');
  assert.ok(cc.value.includes('immutable'), 'Cache-Control must contain immutable');
});

test('/hoy, /manana, /historico rewrites each point to /<route>/index.html', () => {
  const rewrites = config.rewrites;
  for (const route of ['hoy', 'manana', 'historico']) {
    const rw = rewrites.find(r => r.source === `/${route}`);
    assert.ok(rw, `rewrite for /${route} must exist`);
    assert.equal(rw.destination, `/${route}/index.html`);
  }
});

test('/hoy, /manana, /historico rewrites come before the /(.*) fallback', () => {
  const rewrites = config.rewrites;
  const fallbackIdx = rewrites.findIndex(r => r.source === '/(.*)');
  assert.ok(fallbackIdx >= 0, '/(.*) fallback must exist');
  for (const route of ['hoy', 'manana', 'historico']) {
    const idx = rewrites.findIndex(r => r.source === `/${route}`);
    assert.ok(idx >= 0, `rewrite for /${route} must exist`);
    assert.ok(idx < fallbackIdx, `/${route} must come before /(.*) fallback`);
  }
});

test('/(.*) fallback is the last rewrite and points to /index.html', () => {
  const rewrites = config.rewrites;
  const last = rewrites[rewrites.length - 1];
  assert.equal(last.source, '/(.*)', 'last source must be /(.*)');
  assert.equal(last.destination, '/index.html', 'last destination must be /index.html');
});
