'use strict';
/**
 * prerender-gtm.test.js — node --test
 *
 * Verifies that every prerendered HTML file produced by `pnpm build:ssg`:
 *   • contains the inline GTM loader (<script id="gtm-loader">) — added in T11.
 *   • contains NO external <script src="...googletagmanager.com..."> tag
 *     (gtm.js is loaded only on first user interaction via the inline script,
 *     never at page-load / prerender time).
 *   • contains NO external <script src="...gtm.js..."> tag.
 *   • KEEPS the <noscript> GTM iframe (required for no-JS analytics).
 *   • carries the ng-server-context="ssg|..." attribute that confirms the
 *     prerender ran with provideClientHydration() active.
 *
 * R3-001 fix: each file is checked individually — if a specific output file is
 * missing (e.g. 404.html before the copy step ran), only that file's tests are
 * skipped with an instructive message; other files still run.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '..', 'dist', 'app-tarifa-luz-front');
const REPO_ROOT = path.resolve(__dirname, '..');

/** Routes to validate: { label, file } */
const ROUTES = [
  { label: '/hoy',      file: path.join(DIST, 'hoy',      'index.html') },
  { label: '/manana',   file: path.join(DIST, 'manana',   'index.html') },
  { label: '/historico',file: path.join(DIST, 'historico','index.html') },
  { label: '404.html',  file: path.join(DIST, '404.html') },
];

for (const { label, file } of ROUTES) {
  // R3-001 fix: check each file independently so a missing file (e.g. 404.html
  // before scripts/copy-404.js runs) skips only that file's tests with an
  // instructive message rather than throwing ENOENT.
  const fileExists = fs.existsSync(file);
  const relFile = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
  const skipOpts = fileExists ? {} : {
    skip: relFile + ' not found — run pnpm build:ssg first'
  };

  // -------------------------------------------------------------------------
  // Inline GTM loader is present (T11)
  // -------------------------------------------------------------------------
  test(`${label}: inline GTM loader <script id="gtm-loader"> is present`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    const hasLoader = /<script[^>]*id="gtm-loader"/.test(html);
    assert.ok(hasLoader,
      `Inline <script id="gtm-loader"> not found in ${label} — was src/index.html used as the template?`
    );
  });

  // -------------------------------------------------------------------------
  // No external <script> that loads googletagmanager.com
  // -------------------------------------------------------------------------
  test(`${label}: no external <script> tag loads googletagmanager.com`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    // Match any <script ... googletagmanager.com (src attribute only — inline
    // script content may reference it as a URL string; that is expected).
    const match = html.match(/<script[^>]*googletagmanager\.com[^>]*>/);
    assert.ok(
      !match,
      `Found a <script> loading googletagmanager.com in ${label}: ${match?.[0]}`
    );
  });

  // -------------------------------------------------------------------------
  // No external <script src> loading gtm.js
  // -------------------------------------------------------------------------
  test(`${label}: no external <script src> loading gtm.js`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    // Only check src attributes — the inline loader script contains 'gtm.js'
    // as a string inside its content; that is intentional and expected.
    const hasExternalGtmJs = /<script\b[^>]+src="[^"]*gtm\.js[^"]*"/.test(html);
    assert.ok(
      !hasExternalGtmJs,
      `Found external <script src="...gtm.js..."> in ${label} — GTM must load only on interaction`
    );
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
