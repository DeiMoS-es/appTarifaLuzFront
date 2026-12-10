'use strict';
/**
 * prerender-gtm.test.js — node --test
 *
 * Verifies that every prerendered HTML file produced by `pnpm build:ssg`:
 *   • contains NO <script> tag that loads googletagmanager.com (GTM must be
 *     deferred to first user interaction via GtmService — no inline loader).
 *   • contains NO gtm.js reference inside any <script> tag.
 *   • KEEPS the <noscript> GTM iframe (required for no-JS analytics).
 *   • carries the ng-server-context="ssg|..." attribute that confirms the
 *     prerender ran with provideClientHydration() active.
 *
 * All tests are skipped with an informative message when the dist directory
 * does not exist (run `pnpm build:ssg` first).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '..', 'dist', 'app-tarifa-luz-front');
const DIST_EXISTS = fs.existsSync(DIST);
const SKIP_MSG = 'dist/app-tarifa-luz-front not found — run pnpm build:ssg first';

/** Routes to validate: { label, file } */
const ROUTES = [
  { label: '/hoy',      file: path.join(DIST, 'hoy',      'index.html') },
  { label: '/manana',   file: path.join(DIST, 'manana',   'index.html') },
  { label: '/historico',file: path.join(DIST, 'historico','index.html') },
  { label: '404.html',  file: path.join(DIST, '404.html') },
];

for (const { label, file } of ROUTES) {
  const skipOpts = DIST_EXISTS ? {} : { skip: SKIP_MSG };

  // -------------------------------------------------------------------------
  // No <script> that loads googletagmanager.com
  // -------------------------------------------------------------------------
  test(`${label}: no <script> tag loads googletagmanager.com`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    // Match any <script ... googletagmanager.com (src attribute or inline src=)
    const match = html.match(/<script[^>]*googletagmanager\.com[^>]*>/);
    assert.ok(
      !match,
      `Found a <script> loading googletagmanager.com in ${label}: ${match?.[0]}`
    );
  });

  // -------------------------------------------------------------------------
  // No gtm.js URL referenced inside a <script> tag
  // -------------------------------------------------------------------------
  test(`${label}: no gtm.js reference in <script> tags`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    // Extract everything inside <script ...> tags (both inline and src attrs)
    const scriptMatches = html.match(/<script\b[^>]*(?:src="[^"]*"|>[\s\S]*?<\/script>)/g) ?? [];
    const hasGtmJs = scriptMatches.some(s => /gtm\.js/.test(s));
    assert.ok(!hasGtmJs, `Found gtm.js inside a <script> tag in ${label}`);
  });

  // -------------------------------------------------------------------------
  // <noscript> GTM iframe is kept
  // -------------------------------------------------------------------------
  test(`${label}: <noscript> GTM iframe is present`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    const hasNoscriptGtm = /googletagmanager\.com\/ns\.html/.test(html);
    assert.ok(hasNoscriptGtm, `noscript GTM iframe missing from ${label}`);
  });

  // -------------------------------------------------------------------------
  // ng-server-context confirms SSR + hydration was active during prerender
  // -------------------------------------------------------------------------
  test(`${label}: ng-server-context="ssg|..." confirms hydration prerender`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    const hasCtx = /ng-server-context="ssg/.test(html);
    assert.ok(
      hasCtx,
      `ng-server-context="ssg..." not found in ${label} — was provideClientHydration() active?`
    );
  });
}
