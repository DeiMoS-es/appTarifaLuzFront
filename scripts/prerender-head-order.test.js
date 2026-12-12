'use strict';
/**
 * prerender-head-order.test.js -- node --test
 *
 * Verifies structural invariants of the <head> element in every prerendered
 * HTML file produced by `pnpm build:ssg`:
 *
 *  1. <meta charset="utf-8"> is within the first 1024 bytes (HTML spec).
 *  2. <meta charset="utf-8"> is the first child of <head> (no earlier element).
 *  3. <script id="gtm-loader"> appears before every type="module" script
 *     (the inline ES5 loader must run before Angular's ES-module bundles).
 *  4. Inside the loader, the landing push (event: 'landing') appears before
 *     the gtm.start push so the landing URL is captured first.
 *
 * Tests for a specific file are skipped with an instructive message when that
 * file is missing (R3-001 pattern: per-file skip, not suite-wide).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '..', 'dist', 'app-tarifa-luz-front');
const REPO_ROOT = path.resolve(__dirname, '..');

const ROUTES = [
  { label: '/hoy',       file: path.join(DIST, 'hoy',      'index.html') },
  { label: '/manana',    file: path.join(DIST, 'manana',   'index.html') },
  { label: '/historico', file: path.join(DIST, 'historico','index.html') },
  { label: '404.html',   file: path.join(DIST, '404.html') },
];

for (const { label, file } of ROUTES) {
  const fileExists = fs.existsSync(file);
  const relFile = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
  const skipOpts = fileExists ? {} : {
    skip: relFile + ' not found -- run pnpm build:ssg first'
  };

  // -------------------------------------------------------------------------
  // 1. charset within first 1024 bytes
  // -------------------------------------------------------------------------
  test(`${label}: <meta charset="utf-8"> is within the first 1024 bytes`, skipOpts, () => {
    const buf = fs.readFileSync(file);
    const i = buf.indexOf('<meta charset=');
    assert.ok(i > -1, '<meta charset> must be present in ' + label);
    assert.ok(i < 1024,
      '<meta charset> must appear within the first 1024 bytes (HTML spec); ' +
      'found at byte ' + i + ' in ' + label);
  });

  // -------------------------------------------------------------------------
  // 2. charset is the first child of <head>
  // -------------------------------------------------------------------------
  test(`${label}: <meta charset="utf-8"> is the first child of <head>`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    // After the closing > of the <head> opening tag, only whitespace is allowed
    // before the charset declaration.
    const m = html.match(/<head[^>]*>\s*<meta charset=/);
    assert.ok(
      m,
      '<meta charset> must be the very first element inside <head> in ' + label +
      ' (no other tags or non-whitespace content before it)'
    );
  });

  // -------------------------------------------------------------------------
  // 3. gtm-loader appears before every type="module" script
  // -------------------------------------------------------------------------
  test(`${label}: <script id="gtm-loader"> appears before all type="module" scripts`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    const loaderIdx = html.indexOf('id="gtm-loader"');
    assert.ok(loaderIdx > -1,
      '<script id="gtm-loader"> must be present in ' + label);

    const moduleRe = /<script\b[^>]*type="module"/g;
    let m;
    while ((m = moduleRe.exec(html)) !== null) {
      assert.ok(
        m.index > loaderIdx,
        'type="module" script at byte ' + m.index +
        ' must appear after gtm-loader at byte ' + loaderIdx + ' in ' + label
      );
    }
  });

  // -------------------------------------------------------------------------
  // 4. Inside the loader: landing push before gtm.start push
  // -------------------------------------------------------------------------
  test(`${label}: inside loader, landing push appears before gtm.start push`, skipOpts, () => {
    const html = fs.readFileSync(file, 'utf-8');
    const loaderMatch = html.match(
      /<script[^>]*id="gtm-loader"[^>]*>([\s\S]*?)<\/script>/
    );
    assert.ok(loaderMatch,
      '<script id="gtm-loader"> must be present in ' + label);

    const loader = loaderMatch[1];
    const landingIdx = loader.indexOf("event: 'landing'");
    const gtmStartIdx = loader.indexOf("'gtm.start'");

    assert.ok(landingIdx > -1,
      "landing push (event: 'landing') must exist inside the loader in " + label);
    assert.ok(gtmStartIdx > -1,
      "gtm.start push must exist inside the loader in " + label);
    assert.ok(
      landingIdx < gtmStartIdx,
      'landing push (at offset ' + landingIdx + ') must appear before ' +
      'gtm.start push (at offset ' + gtmStartIdx + ') in the loader in ' + label
    );
  });
}
