'use strict';

/**
 * Deploy smoke tests — run against a live Vercel deployment.
 *
 * Usage:
 *   DEPLOY_URL=https://your-deployment.vercel.app node --test scripts/deploy-smoke.test.js
 *
 * Optional bypass header for Vercel Password Protection / Deployment Protection:
 *   VERCEL_BYPASS=<token> DEPLOY_URL=... node --test scripts/deploy-smoke.test.js
 *   (the token is sent as x-vercel-protection-bypass and is never logged)
 *
 * When DEPLOY_URL is not set, all tests are registered as skipped so that
 * local `node --test` and `pnpm test:deploy` stay green without a deploy.
 */

const assert = require('node:assert/strict');
const { test } = require('node:test');

const DEPLOY_URL = (process.env.DEPLOY_URL || '').replace(/\/$/, '');
const BYPASS = process.env.VERCEL_BYPASS; // never logged

const skip = !DEPLOY_URL
  ? 'Set DEPLOY_URL=https://your-deployment.vercel.app to run deploy smoke tests'
  : false;

/** Build request headers, optionally adding the Vercel protection bypass. */
function makeHeaders() {
  /** @type {Record<string, string>} */
  const h = { 'User-Agent': 'deploy-smoke-test/1.0' };
  if (BYPASS) h['x-vercel-protection-bypass'] = BYPASS;
  return h;
}

/** Fetch a URL, following redirects. */
async function fetchFollow(urlPath) {
  return fetch(`${DEPLOY_URL}${urlPath}`, {
    redirect: 'follow',
    headers: makeHeaders(),
  });
}

/** Fetch a URL without following redirects (to inspect 3xx status + Location). */
async function fetchNoRedirect(urlPath) {
  return fetch(`${DEPLOY_URL}${urlPath}`, {
    redirect: 'manual',
    headers: makeHeaders(),
  });
}

// ---------------------------------------------------------------------------
// Known-good routes — must return 200 HTML
// ---------------------------------------------------------------------------

// Exact titles and canonical URLs taken from app/SeoService source (seo.service.ts ROUTE_SEO).
// If a CSR shell were served instead of the prerendered page the title would be
// the generic default from index.html and these assertions would fail.
const ROUTES = [
  {
    path: '/hoy',
    title: 'Precio de la Luz Hoy | Tarifa Luz Hora',
    canonical: 'https://app-tarifa-luz-front.vercel.app/hoy',
  },
  {
    path: '/manana',
    title: 'Precio de la Luz Ma\u00f1ana | Tarifa Luz Hora',
    canonical: 'https://app-tarifa-luz-front.vercel.app/manana',
  },
  {
    path: '/historico',
    title: 'Hist\u00f3rico de Precios de la Luz | Tarifa Luz Hora',
    canonical: 'https://app-tarifa-luz-front.vercel.app/historico',
  },
];

for (const { path, title, canonical } of ROUTES) {
  test(`${path} returns 200 HTML with prerendered title and canonical`, { skip }, async () => {
    const res = await fetchFollow(path);
    assert.equal(res.status, 200, `${path}: expected 200, got ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    assert.ok(ct.includes('text/html'), `${path}: expected text/html content-type, got: ${ct}`);
    const body = await res.text();
    // Prerendered page has the route-specific <title>; a CSR shell would have the generic default.
    assert.ok(
      body.includes(`<title>${title}</title>`),
      `${path}: body must contain prerendered <title>${title}</title>`
    );
    // Prerendered page has its own canonical URL.
    assert.ok(
      body.includes(`rel="canonical"`) && body.includes(canonical),
      `${path}: body must contain canonical URL ${canonical}`
    );
  });
}

// ---------------------------------------------------------------------------
// 404 behaviour — unknown paths must NOT return 200 or the SPA shell
// ---------------------------------------------------------------------------

test('/no-existe returns 404 with 404-page content and no canonical', { skip }, async () => {
  const res = await fetchFollow('/no-existe');
  assert.equal(res.status, 404, `/no-existe: expected 404, got ${res.status}`);
  const body = await res.text();
  assert.ok(
    body.includes('P\u00e1gina no encontrada'),
    '/no-existe response body must contain the 404 page heading "P\u00e1gina no encontrada"'
  );
  // The 404 page must not emit any canonical link (not even with an empty href).
  assert.ok(
    !body.includes('rel="canonical"'),
    '/no-existe: 404 response body must not contain rel="canonical" (search engines must not index the 404 page via canonical)'
  );
});

test('/main.0000000000000000.js returns 404 without immutable cache header', { skip }, async () => {
  // A missing hashed asset must not receive an immutable Cache-Control header;
  // that would permanently poison the browser cache.
  const res = await fetchFollow('/main.0000000000000000.js');
  assert.equal(
    res.status,
    404,
    `/main.0000000000000000.js: expected 404 for missing hashed asset, got ${res.status}`
  );
  const cc = (res.headers.get('cache-control') || '').toLowerCase();
  assert.ok(
    !cc.includes('immutable'),
    `Cache-Control must not contain "immutable" on a 404 response, got: ${cc}`
  );
});

// ---------------------------------------------------------------------------
// Redirect — /precios must permanently redirect to /hoy
// ---------------------------------------------------------------------------

test('/precios returns a permanent redirect (301 or 308) to /hoy', { skip }, async () => {
  const res = await fetchNoRedirect('/precios');
  assert.ok(
    res.status === 301 || res.status === 308,
    `/precios: expected 301 or 308 permanent redirect, got ${res.status}`
  );
  const location = res.headers.get('location') || '';
  assert.ok(
    location.endsWith('/hoy'),
    `/precios: redirect Location must end with /hoy, got: ${location}`
  );
});

// ---------------------------------------------------------------------------
// Static assets — must be served directly with correct content-type
// ---------------------------------------------------------------------------

test('/robots.txt returns 200 with text/plain content-type', { skip }, async () => {
  const res = await fetchFollow('/robots.txt');
  assert.equal(res.status, 200, `/robots.txt: expected 200, got ${res.status}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  assert.ok(ct.includes('text/plain'), `/robots.txt: expected text/plain content-type, got: ${ct}`);
});

test('/sitemap.xml returns 200 with XML content-type', { skip }, async () => {
  const res = await fetchFollow('/sitemap.xml');
  assert.equal(res.status, 200, `/sitemap.xml: expected 200, got ${res.status}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  assert.ok(
    ct.includes('xml'),
    `/sitemap.xml: expected XML content-type (text/xml or application/xml), got: ${ct}`
  );
});
