'use strict';
/**
 * gtm-inline-loader.test.js -- node --test
 *
 * Extracts the inline GTM loader from src/index.html and executes it inside
 * a node:vm sandbox with a fake window/document/location (no jsdom install
 * required) to verify the following guarantees:
 *
 *  1. Landing push to dataLayer at load time, before any user interaction
 *  2. Captured URL is the initial location (not affected by later SPA navigation)
 *  3. No script injected before first interaction; no timers registered
 *  4. Each interaction event type (pointerdown, keydown, touchstart, scroll)
 *     triggers exactly one GTM injection with the right container src
 *  5. All four interaction listeners are removed after the first event fires
 *  6. Second events do nothing (listeners removed, no duplicate injection)
 *  7. Listeners registered with { passive: true, once: true } when passive
 *     support is detected (the fake window simulates a passive-capable browser)
 *  8. No-passive fallback: options === false, still exactly one injection
 *  9. gtm.start push shape is correct on interaction
 * 10. <meta charset> is within the first 1024 bytes of src/index.html
 * 11. Inline loader parses as ECMAScript 5 (via acorn if resolvable)
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------------
// Extract inline loader script from src/index.html
// ---------------------------------------------------------------------------

const INDEX_HTML = path.resolve(__dirname, '..', 'src', 'index.html');

function extractLoaderScript() {
  const html = fs.readFileSync(INDEX_HTML, 'utf-8');
  const m = html.match(/<script[^>]*id="gtm-loader"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('No <script id="gtm-loader"> found in src/index.html');
  return m[1];
}

const LOADER_SCRIPT = extractLoaderScript();
const GTM_ID = 'GTM-WQ85NK9F';
const INTERACTION_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'];

// ---------------------------------------------------------------------------
// Fake browser context factory
// ---------------------------------------------------------------------------

/**
 * Creates a minimal fake window/document/location for vm.runInContext.
 *
 * @param {object} [opts]
 * @param {string}  [opts.href]       Initial location.href
 * @param {string}  [opts.referrer]   document.referrer
 * @param {boolean} [opts.noPassive]  When true, do NOT trigger the passive
 *                                    probe getter — simulates a browser that
 *                                    does not support EventListenerOptions.
 *                                    The script should then fall back to
 *                                    listenerOpts = false.
 */
function makeContext(opts) {
  opts = opts || {};
  var href = opts.href !== undefined ? opts.href : 'https://example.com/hoy?z=1';
  var referrer = opts.referrer !== undefined ? opts.referrer : 'https://google.com';
  var url = new URL(href);

  /** Registered listeners: type -> Array<{fn, options}> */
  var listeners = {};
  /** Scripts passed to insertBefore */
  var injectedScripts = [];
  var setTimeoutCalled = false;
  var setIntervalCalled = false;

  var fakeHead = {
    insertBefore: function(el) { injectedScripts.push(el); return el; }
  };

  var fakeDoc = {
    referrer: referrer,
    createElement: function(tag) {
      return { tag: tag, async: false, src: '' };
    },
    getElementsByTagName: function(tag) {
      if (tag === 'script') {
        return [{ parentNode: fakeHead }];
      }
      return [];
    },
  };

  var fakeLocation = {
    href: href,
    pathname: url.pathname,
    search: url.search,
  };

  var fakeWindow = {
    location: fakeLocation,
    document: fakeDoc,
    setTimeout: function() { setTimeoutCalled = true; },
    setInterval: function() { setIntervalCalled = true; },

    addEventListener: function(type, fn, options) {
      // Simulate passive support: accessing options.passive triggers the probe getter.
      // Skip this when noPassive is requested, so passiveSupported stays false in
      // the script and listenerOpts falls back to false.
      if (!opts.noPassive && options !== null && typeof options === 'object') {
        try { void options.passive; } catch(e) {}
      }
      // Ignore probe registrations (fn === null)
      if (fn !== null && fn !== undefined) {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push({ fn: fn, options: options });
      }
    },

    // (b) Compare capture flag like a real browser so a listener added with
    //     { passive:true, once:true } (capture=false) is correctly matched by
    //     removeEventListener(type, fn, { passive:true, once:true }).
    removeEventListener: function(type, fn, options) {
      var capture = typeof options === 'boolean'
        ? options
        : !!(options && options.capture);
      if (listeners[type]) {
        listeners[type] = listeners[type].filter(function(e) {
          var regCapture = typeof e.options === 'boolean'
            ? e.options
            : !!(e.options && e.options.capture);
          return !(e.fn === fn && regCapture === capture);
        });
      }
    },
  };

  var ctx = vm.createContext({
    window: fakeWindow,
    document: fakeDoc,
    location: fakeLocation,
  });

  /** Fire all currently registered listeners for the given event type. */
  function fireEvent(type) {
    var handlers = (listeners[type] || []).slice(); // copy before iteration
    for (var i = 0; i < handlers.length; i++) {
      handlers[i].fn();
    }
  }

  return {
    ctx: ctx,
    window: fakeWindow,
    document: fakeDoc,
    location: fakeLocation,
    listeners: listeners,
    injectedScripts: injectedScripts,
    fireEvent: fireEvent,
    setTimeoutCalled: function() { return setTimeoutCalled; },
    setIntervalCalled: function() { return setIntervalCalled; },
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('inline loader script is extractable from src/index.html', () => {
  assert.ok(LOADER_SCRIPT.length > 0, 'Loader script content must not be empty');
  assert.ok(LOADER_SCRIPT.includes(GTM_ID), 'Loader must reference GTM container ID ' + GTM_ID);
  assert.ok(LOADER_SCRIPT.includes('landing_page_location'), 'Loader must capture landing_page_location');
  assert.ok(LOADER_SCRIPT.includes('landing_page_path'), 'Loader must capture landing_page_path');
  assert.ok(LOADER_SCRIPT.includes('landing_page_referrer'), 'Loader must capture landing_page_referrer');
});

// ---- landing push at load time -------------------------------------------

test('pushes landing event to dataLayer immediately at load (before interaction)', () => {
  const c = makeContext({ href: 'https://example.com/hoy?z=1', referrer: 'https://google.com' });
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  const dl = c.window.dataLayer;
  assert.ok(Array.isArray(dl), 'dataLayer must be an array after script runs');
  const landing = dl.find(function(e) { return e.event === 'landing'; });
  assert.ok(landing, 'landing event must be in dataLayer');
  assert.strictEqual(landing.landing_page_location, 'https://example.com/hoy?z=1',
    'landing_page_location must equal initial location.href');
  assert.strictEqual(landing.landing_page_path, '/hoy?z=1',
    'landing_page_path must equal pathname + search');
  assert.strictEqual(landing.landing_page_referrer, 'https://google.com',
    'landing_page_referrer must equal document.referrer');
});

test('landing URL is captured even if location.href changes before first interaction', () => {
  const c = makeContext({ href: 'https://example.com/hoy' });
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  // Simulate SPA pushState changing the displayed URL
  c.location.href = 'https://example.com/manana';

  c.fireEvent('pointerdown');

  const dl = c.window.dataLayer;
  const landing = dl.find(function(e) { return e.event === 'landing'; });
  assert.ok(landing, 'landing event must still be present');
  assert.strictEqual(landing.landing_page_location, 'https://example.com/hoy',
    'landing_page_location must reflect the original landing URL, not the post-navigation URL');
});

test('empty referrer is preserved as empty string', () => {
  const c = makeContext({ href: 'https://example.com/hoy', referrer: '' });
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  const landing = c.window.dataLayer.find(function(e) { return e.event === 'landing'; });
  assert.ok(landing, 'landing event must be present with empty referrer');
  assert.strictEqual(landing.landing_page_referrer, '',
    'empty referrer must be preserved as empty string, not undefined');
});

// ---- no side effects at load time ----------------------------------------

test('does not inject any network script before first interaction', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  assert.strictEqual(c.injectedScripts.length, 0,
    'No script element must be injected at load time');
});

test('does not register any timers (no setTimeout or setInterval)', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  assert.strictEqual(c.setTimeoutCalled(), false, 'setTimeout must not be called');
  assert.strictEqual(c.setIntervalCalled(), false, 'setInterval must not be called');
});

// ---- listener registration — passive-supported context -------------------

test('registers listeners for all four interaction event types', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  for (const ev of INTERACTION_EVENTS) {
    assert.ok((c.listeners[ev] || []).length > 0,
      'Listener for ' + ev + ' must be registered');
  }
});

// (a) Assert passive/once unconditionally in the passive-supported context.
// The fake window triggers the passive probe getter, so the script MUST choose
// { passive:true, once:true } -- not false.  Any escape hatch would hide a bug
// where the probe fires but the script ignores it.
test('registers listeners with { passive: true, once: true } when passive is supported', () => {
  const c = makeContext(); // default: passive probe getter is triggered
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  for (const ev of INTERACTION_EVENTS) {
    const reg = (c.listeners[ev] || [])[0];
    assert.ok(reg, ev + ' listener must be registered');
    // Unconditional: in the passive-supported context, options must be an object.
    assert.ok(
      typeof reg.options === 'object' && reg.options !== null,
      ev + ' options must be an object (not false) when passive is supported'
    );
    assert.strictEqual(reg.options.passive, true, ev + ' listener must have passive: true');
    assert.strictEqual(reg.options.once, true, ev + ' listener must have once: true');
  }
});

// ---- per-event injection — passive-supported context ---------------------

for (const ev of INTERACTION_EVENTS) {
  test('injects exactly one GTM script after first ' + ev + ' event', () => {
    const c = makeContext();
    vm.runInContext(LOADER_SCRIPT, c.ctx);
    c.fireEvent(ev);

    assert.strictEqual(c.injectedScripts.length, 1,
      'Exactly one script must be injected after ' + ev);
    assert.ok(c.injectedScripts[0].src.includes('gtm.js?id=' + GTM_ID),
      'Script src must reference GTM container ID after ' + ev);
    assert.ok(c.injectedScripts[0].async,
      'Script must be async after ' + ev);
  });
}

// ---- exactly once --------------------------------------------------------

test('injects GTM exactly once even if multiple interaction events fire', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);

  c.fireEvent('pointerdown');
  c.fireEvent('keydown');
  c.fireEvent('scroll');
  c.fireEvent('touchstart');

  assert.strictEqual(c.injectedScripts.length, 1,
    'GTM script must be injected exactly once regardless of how many events fire');
});

// ---- listener cleanup ----------------------------------------------------

test('removes all four listeners after the first interaction event fires', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);
  c.fireEvent('pointerdown');

  for (const ev of INTERACTION_EVENTS) {
    assert.strictEqual((c.listeners[ev] || []).length, 0,
      ev + ' listener must be removed after first interaction');
  }
});

test('second same-event fire does nothing -- no additional script injection', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);
  c.fireEvent('scroll');
  // Listener was removed; second fire is a no-op
  c.fireEvent('scroll');

  assert.strictEqual(c.injectedScripts.length, 1,
    'Script must not be injected again on second scroll event');
});

// ---- gtm.start push shape ------------------------------------------------

test('pushes correctly shaped gtm.start event to dataLayer on first interaction', () => {
  const c = makeContext();
  vm.runInContext(LOADER_SCRIPT, c.ctx);
  c.fireEvent('pointerdown');

  const dl = c.window.dataLayer;
  const gtmEvent = dl.find(function(e) { return e.event === 'gtm.js'; });
  assert.ok(gtmEvent, 'gtm.js event must be pushed on first interaction');
  assert.strictEqual(typeof gtmEvent['gtm.start'], 'number',
    'gtm.start must be a number (Unix timestamp in ms)');
});

// ---- (c) no-passive fallback ---------------------------------------------
// When the browser does not support EventListenerOptions, the script falls back
// to listenerOpts = false (non-capturing boolean).  GTM must still load exactly
// once and all listeners must be cleaned up.

test('falls back to capture=false (options===false) and still loads exactly once without passive support', () => {
  const c = makeContext({ noPassive: true }); // probe getter never triggered

  vm.runInContext(LOADER_SCRIPT, c.ctx);

  // Every registered listener must have options === false (not an object)
  for (const ev of INTERACTION_EVENTS) {
    const reg = (c.listeners[ev] || [])[0];
    assert.ok(reg, ev + ' listener must be registered even without passive support');
    assert.strictEqual(reg.options, false,
      ev + ' options must be boolean false when passive is not supported');
  }

  // Fire two events -- only one GTM injection, all listeners removed
  c.fireEvent('keydown');
  c.fireEvent('pointerdown');

  assert.strictEqual(c.injectedScripts.length, 1,
    'GTM must be injected exactly once even without passive support');

  for (const ev of INTERACTION_EVENTS) {
    assert.strictEqual((c.listeners[ev] || []).length, 0,
      ev + ' listener must be removed after first interaction (no-passive path)');
  }
});

// ---- (d) ECMAScript 5 parse check ----------------------------------------
// Attempt to load acorn via webpack's dependency tree (pnpm store).
// Skip gracefully if the resolution path is unavailable.

test('inline loader parses as ECMAScript 5', function(t) {
  let acorn;
  try {
    acorn = require(require.resolve('acorn', { paths: [require.resolve('webpack')] }));
  } catch (e) {
    t.skip('acorn not resolvable via webpack dependency path: ' + e.message);
    return;
  }
  assert.doesNotThrow(
    function() { acorn.parse(LOADER_SCRIPT, { ecmaVersion: 5 }); },
    'Inline loader must parse without errors under ecmaVersion: 5'
  );
});

// ---- (e) <meta charset> position -----------------------------------------
// HTML spec: charset declaration must appear in the first 1024 bytes.

test('meta charset="utf-8" is within the first 1024 bytes of src/index.html', () => {
  const buf = fs.readFileSync(INDEX_HTML);
  const needle = Buffer.from('<meta charset="utf-8">');
  const i = buf.indexOf(needle);
  assert.ok(i > -1, '<meta charset="utf-8"> must be present in src/index.html');
  assert.ok(i < 1024,
    '<meta charset="utf-8"> must appear within the first 1024 bytes (HTML spec); ' +
    'found at byte ' + i);
});
