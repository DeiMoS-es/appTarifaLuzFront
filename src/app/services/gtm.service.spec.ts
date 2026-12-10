import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { GtmService, GTM_CONTAINER_ID, GTM_INTERACTION_EVENTS } from './gtm.service';

type Win = Window & { dataLayer?: object[] };

/** Reset window.dataLayer between tests. */
function cleanupDataLayer(): void {
  delete (window as Win).dataLayer;
}

// ---------------------------------------------------------------------------
// Browser platform
// ---------------------------------------------------------------------------
//
// Design: `insertGtmScript` is stubbed via spyOn so no real
// googletagmanager.com/gtm.js script is ever inserted into the Karma page DOM
// and no network request is made.  `service.destroy()` removes any interaction
// listeners registered by `init()` that an event did not already fire, keeping
// each test isolated without dispatching real interaction events (which would
// cause the previous "drain" approach to actually hit the network).
// ---------------------------------------------------------------------------

describe('GtmService — browser platform', () => {
  let service: GtmService;
  /** Script element captured by the insertGtmScript stub (not in the DOM). */
  let capturedScript: HTMLScriptElement | null;

  beforeEach(() => {
    capturedScript = null;
    cleanupDataLayer();

    TestBed.configureTestingModule({
      providers: [
        GtmService,
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: DOCUMENT, useValue: document },
      ],
    });
    service = TestBed.inject(GtmService);

    // Stub insertGtmScript: build the element but do NOT insert it into the
    // Karma page, so the test cannot trigger a real network request.
    spyOn(service as any, 'insertGtmScript').and.callFake((src: string) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      capturedScript = el;
      return el;
    });
  });

  afterEach(() => {
    // Remove any pending interaction listeners left by init() that no event
    // fired during this test.  This is the proper isolation mechanism —
    // no interaction event is dispatched here, so no GTM load can happen.
    service.destroy();
    cleanupDataLayer();
    capturedScript = null;
  });

  // ---- no load before interaction ----------------------------------------

  it('does not load GTM before any interaction', () => {
    service.init();

    expect((window as Win).dataLayer).toBeUndefined();
    expect(capturedScript).toBeNull();
  });

  // ---- load on first interaction event -----------------------------------

  it('loads GTM after the first pointerdown interaction', () => {
    service.init();
    window.dispatchEvent(new Event('pointerdown'));

    expect(capturedScript).not.toBeNull();
    expect(capturedScript!.src).toContain(GTM_CONTAINER_ID);
  });

  it('loads GTM after the first keydown interaction', () => {
    service.init();
    window.dispatchEvent(new Event('keydown'));

    expect(capturedScript).not.toBeNull();
  });

  it('loads GTM after the first touchstart interaction', () => {
    service.init();
    window.dispatchEvent(new Event('touchstart'));

    expect(capturedScript).not.toBeNull();
  });

  it('loads GTM after the first scroll interaction', () => {
    service.init();
    window.dispatchEvent(new Event('scroll'));

    expect(capturedScript).not.toBeNull();
  });

  // ---- exactly once ------------------------------------------------------

  it('loads GTM exactly once even if multiple interaction events fire', () => {
    service.init();
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('keydown'));
    window.dispatchEvent(new Event('scroll'));

    expect((service as any).insertGtmScript).toHaveBeenCalledTimes(1);
    expect((window as Win).dataLayer!.length).toBe(1);
  });

  // ---- init guard — meaningful assertion ---------------------------------
  //
  // Without the `if (this.loaded) return` guard in init(), addEventListener
  // would be called 8 times (4 per init() call).  The guard makes it 4.
  // DOM listener deduplication would prevent double-firing regardless, but
  // the guard avoids unnecessary work and is explicitly verified here.

  it('does not register additional listeners when init() is called a second time', () => {
    const added: string[] = [];
    const originalAdd = window.addEventListener.bind(window);
    spyOn(window, 'addEventListener').and.callFake(
      (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
        added.push(type);
        originalAdd(type, listener, options as AddEventListenerOptions);
      }
    );

    service.init();
    service.init(); // second call must be a no-op per the loaded guard

    for (const evt of GTM_INTERACTION_EVENTS) {
      expect(added.filter(e => e === evt).length)
        .withContext(`${evt} must appear exactly once in addEventListener calls`)
        .toBe(1);
    }
  });

  // ---- script shape -------------------------------------------------------

  it('injects an async script pointing at the correct GTM container URL', () => {
    service.init();
    window.dispatchEvent(new Event('pointerdown'));

    expect(capturedScript).not.toBeNull();
    expect(capturedScript!.src).toContain(`gtm.js?id=${GTM_CONTAINER_ID}`);
    expect(capturedScript!.async).toBeTrue();
  });

  it('pushes a correctly shaped gtm.start event to window.dataLayer', () => {
    service.init();
    window.dispatchEvent(new Event('pointerdown'));

    const dl = (window as Win).dataLayer!;
    const gtmEvent = dl[0] as Record<string, unknown>;
    expect(gtmEvent['event']).toBe('gtm.js');
    expect(typeof gtmEvent['gtm.start']).toBe('number');
  });

  // ---- destroy() removes pending listeners (advisory A1) ----------------

  it('destroy() removes pending listeners so GTM never loads if called before any event', () => {
    service.init();
    service.destroy(); // cancel before the user interacts

    window.dispatchEvent(new Event('pointerdown'));

    // Listeners were removed — GTM must not load.
    expect(capturedScript).toBeNull();
    expect((window as Win).dataLayer).toBeUndefined();
  });

  // ---- listener options (advisory 2) -------------------------------------

  it('registers each interaction listener with { passive: true, once: true }', () => {
    const registrations: Array<{ type: string; options: AddEventListenerOptions }> = [];
    const originalAdd = window.addEventListener.bind(window);
    spyOn(window, 'addEventListener').and.callFake(
      (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
        if (typeof options === 'object') registrations.push({ type, options });
        originalAdd(type, listener, options as AddEventListenerOptions);
      }
    );

    service.init();

    for (const evt of GTM_INTERACTION_EVENTS) {
      const reg = registrations.find(r => r.type === evt);
      expect(reg).withContext(`${evt} should be registered`).toBeTruthy();
      expect(reg!.options.passive).withContext(`${evt} passive:true`).toBeTrue();
      expect(reg!.options.once).withContext(`${evt} once:true`).toBeTrue();
    }
  });

  // ---- listener removal (advisory 2) ------------------------------------

  it('removes all interaction listeners after the first event fires', () => {
    const removedEvents: string[] = [];
    const originalRemove = window.removeEventListener.bind(window);
    spyOn(window, 'removeEventListener').and.callFake(
      (type: string, listener: EventListenerOrEventListenerObject) => {
        removedEvents.push(type);
        originalRemove(type, listener);
      }
    );

    service.init();
    window.dispatchEvent(new Event('pointerdown')); // triggers onFirstInteraction

    for (const evt of GTM_INTERACTION_EVENTS) {
      expect(removedEvents).withContext(`${evt} must be removed`).toContain(evt);
    }
  });
});

// ---------------------------------------------------------------------------
// Server platform
// ---------------------------------------------------------------------------

describe('GtmService — server platform', () => {
  let service: GtmService;

  beforeEach(() => {
    cleanupDataLayer();

    TestBed.configureTestingModule({
      providers: [
        GtmService,
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: DOCUMENT, useValue: document },
      ],
    });
    service = TestBed.inject(GtmService);
  });

  afterEach(() => {
    cleanupDataLayer();
  });

  it('does not add any interaction listeners or load GTM when platform is server', () => {
    const addedEvents: string[] = [];
    spyOn(window, 'addEventListener').and.callFake((type: string) => {
      addedEvents.push(type);
    });

    service.init();

    for (const evt of GTM_INTERACTION_EVENTS) {
      expect(addedEvents).not.toContain(evt);
    }
    expect((window as Win).dataLayer).toBeUndefined();
  });
});
