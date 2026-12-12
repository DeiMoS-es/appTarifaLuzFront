'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');

const vercelPath = path.join(__dirname, '..', 'vercel.json');

// Parse vercel.json once so a JSON syntax error gives a precise failure on every test.
let config;
before(() => {
  config = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  assert.ok(typeof config === 'object' && config !== null, 'vercel.json must be a non-null JSON object');
});

// Files the SSG build publishes (dist/app-tarifa-luz-front), as Vercel's filesystem sees them.
const FILES = new Set([
  '/index.html', '/404.html', '/404/index.html',
  '/hoy/index.html', '/manana/index.html', '/historico/index.html',
  '/robots.txt', '/sitemap.xml', '/favicon.ico',
  '/main.758b2784c463f3f6.js', '/styles.a38eb1ee5b3ea9c2.css',
]);

/**
 * Minimal model of Vercel's legacy `routes` evaluation, enough to assert the outcome per URL:
 * routes run in order; a match with `continue` only merges headers; a match with `status`
 * but no `dest` ends with that status; a match with `dest` rewrites and resolves against the
 * filesystem; `{ handle: 'filesystem' }` serves an existing file for the current path.
 */
function resolve(urlPath) {
  const headers = {};
  for (const route of config.routes) {
    if (route.handle === 'filesystem') {
      if (FILES.has(urlPath)) return { status: 200, file: urlPath, headers };
      continue;
    }
    const match = new RegExp(route.src).exec(urlPath);
    if (!match) continue;
    Object.assign(headers, route.headers || {});
    if (route.continue) continue;
    if (!route.dest) return { status: route.status, file: null, headers };
    const dest = route.dest.replace(/\$(\d+)/g, (_, i) => match[Number(i)] ?? '');
    return { status: route.status ?? (FILES.has(dest) ? 200 : 404), file: dest, headers };
  }
  return { status: 404, file: null, headers };
}

test('framework is null, build command and output directory are the SSG ones', () => {
  assert.ok(Object.prototype.hasOwnProperty.call(config, 'framework'), 'explicit "framework" key');
  assert.strictEqual(config.framework, null);
  assert.equal(config.buildCommand, 'pnpm build:ssg');
  assert.equal(config.outputDirectory, 'dist/app-tarifa-luz-front');
});

test('uses explicit routes (no rewrites/redirects/headers), so no framework fallback can serve index.html for unknown paths', () => {
  assert.ok(Array.isArray(config.routes) && config.routes.length > 0, 'routes must exist');
  for (const key of ['rewrites', 'redirects', 'headers', 'cleanUrls', 'trailingSlash']) {
    assert.ok(!(key in config), `"${key}" cannot be combined with routes`);
  }
  assert.ok(config.routes.some(route => route.handle === 'filesystem'), 'filesystem handle must exist');
  const last = config.routes[config.routes.length - 1];
  assert.equal(last.status, 404, 'last route must be the 404 catch-all');
  assert.equal(last.dest, '/404.html');
});

test('/precios is a permanent redirect to /hoy', () => {
  const r = resolve('/precios');
  assert.ok(r.status === 308 || r.status === 301);
  assert.equal(r.headers.Location, '/hoy');
});

test('/hoy, /manana and /historico serve their prerendered page with 200', () => {
  for (const route of ['hoy', 'manana', 'historico']) {
    for (const url of [`/${route}`, `/${route}/`]) {
      const r = resolve(url);
      assert.equal(r.status, 200, url);
      assert.equal(r.file, `/${route}/index.html`, url);
    }
  }
});

test('static files are served from the filesystem with 200', () => {
  for (const url of ['/robots.txt', '/sitemap.xml', '/favicon.ico']) {
    assert.equal(resolve(url).status, 200, url);
  }
});

test('existing hashed bundles get the long immutable cache', () => {
  for (const url of ['/main.758b2784c463f3f6.js', '/styles.a38eb1ee5b3ea9c2.css']) {
    const r = resolve(url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers['Cache-Control'], /immutable/, url);
  }
});

test('the hashed-bundle pattern matches only Angular hashed files', () => {
  const route = config.routes.find(r => r.headers && /immutable/.test(r.headers['Cache-Control'] || ''));
  const re = new RegExp(route.src);
  for (const ok of ['/main.758b2784c463f3f6.js', '/styles.a38eb1ee5b3ea9c2.css', '/font.0123456789abcdef.woff2']) {
    assert.ok(re.test(ok), ok);
  }
  for (const no of ['/robots.txt', '/sitemap.xml', '/favicon.ico', '/index.html', '/hoy/index.html', '/main.js']) {
    assert.ok(!re.test(no), no);
  }
});

test('unknown paths and missing assets return the real 404 page with status 404 and no immutable cache', () => {
  for (const url of ['/no-existe', '/hoy/xyz', '/foo.txt', '/assets/no-existe.png', '/main.0000000000000000.js']) {
    const r = resolve(url);
    assert.equal(r.status, 404, url);
    assert.equal(r.file, '/404.html', url);
    assert.doesNotMatch(r.headers['Cache-Control'] || '', /immutable/, url);
  }
});
