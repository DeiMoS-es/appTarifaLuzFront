'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');

const vercelPath = path.join(__dirname, '..', 'vercel.json');

// R3-001 fix: parse vercel.json once in the before hook so a JSON syntax error
// gives a precise failure message on EVERY test rather than cascading TypeErrors.
let config;
before(() => {
  const raw = fs.readFileSync(vercelPath, 'utf8');
  config = JSON.parse(raw); // throws SyntaxError with exact position if invalid
  assert.ok(typeof config === 'object' && config !== null, 'vercel.json must be a non-null JSON object');
});

test('vercel.json parses as a valid non-null JSON object', () => {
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

test('/precios has a permanent redirect to /hoy', () => {
  const redirects = config.redirects ?? [];
  const redir = redirects.find(r => r.source === '/precios');
  assert.ok(redir, '/precios redirect must exist in config.redirects');
  assert.equal(redir.destination, '/hoy', '/precios must redirect to /hoy');
  assert.ok(
    redir.permanent === true || redir.statusCode === 301,
    '/precios redirect must be permanent (permanent:true or statusCode:301)'
  );
});

test('/hoy, /manana, /historico rewrites each point to /<route>/index.html', () => {
  const rewrites = config.rewrites ?? [];
  for (const route of ['hoy', 'manana', 'historico']) {
    const rw = rewrites.find(r => r.source === `/${route}`);
    assert.ok(rw, `rewrite for /${route} must exist`);
    assert.equal(rw.destination, `/${route}/index.html`);
  }
});

test('rewrites do not contain a /(.*) catch-all — unknown paths must reach the real 404 page', () => {
  const rewrites = config.rewrites ?? [];
  const catchAll = rewrites.find(r => r.source === '/(.*)');
  assert.ok(
    !catchAll,
    '/(.*) catch-all rewrite must not exist; removing it lets Vercel serve 404.html with status 404 for unknown paths'
  );
});

test('framework is null — disables Vercel Angular preset SPA fallback so unknown paths return real 404', () => {
  // The Angular framework preset auto-adds a SPA fallback that serves index.html
  // for every unmatched path (including missing hashed assets), defeating 404.html.
  // Setting "framework": null opts out of the preset while keeping our explicit
  // buildCommand, outputDirectory, rewrites, redirects and headers intact.
  assert.ok(
    Object.prototype.hasOwnProperty.call(config, 'framework'),
    'vercel.json must have an explicit "framework" key (not rely on auto-detection)'
  );
  assert.strictEqual(
    config.framework,
    null,
    '"framework" must be null to disable the Angular preset SPA fallback'
  );
});
