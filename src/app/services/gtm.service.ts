import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { isPlatformBrowser } from '@angular/common';

/**
 * GTM container ID — keep in sync with the noscript fallback in index.html.
 * @internal
 */
export const GTM_CONTAINER_ID = 'GTM-WQ85NK9F';

/**
 * The set of user-interaction events that trigger GTM loading.
 * All listeners are registered as `passive` and `once` so they are
 * removed automatically after the first event fires.
 */
export const GTM_INTERACTION_EVENTS = [
  'pointerdown',
  'keydown',
  'touchstart',
  'scroll',
] as const;

export type GtmInteractionEvent = typeof GTM_INTERACTION_EVENTS[number];

/**
 * GtmService — deferred GTM loader.
 *
 * Strategy: «Solo en la primera interacción» (user decision L13).
 * GTM is NOT loaded during prerender/SSR and NOT loaded proactively on page
 * load. It loads exactly once, the first time the user interacts with the page
 * (pointerdown | keydown | touchstart | scroll), via passive + once listeners.
 * There is NO timeout fallback.
 *
 * Usage: inject this service in AppComponent and call `init()` once.
 * Call `destroy()` to cancel pending listeners before they fire (useful in tests).
 */
@Injectable({ providedIn: 'root' })
export class GtmService {
  /** True once loadGtm() completes — prevents double script injection. */
  private loaded = false;
  /** True once init() has registered listeners — prevents duplicate registration. */
  private initialized = false;
  private readonly interactionHandler: EventListener;

  constructor(
    @Inject(PLATFORM_ID) private readonly platformId: object,
    @Inject(DOCUMENT) private readonly doc: Document,
  ) {
    // Bind once so the same reference is used for both add and remove.
    this.interactionHandler = () => this.onFirstInteraction();
  }

  /**
   * Register first-interaction listeners on the browser window.
   * On server/prerender: no-op — GTM must not load during SSR.
   * Safe to call multiple times; subsequent calls are no-ops (guard on `loaded`
   * also prevents duplicate listener registration).
   */
  init(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.initialized) return; // guard: prevent duplicate listener registration
    this.initialized = true;
    const win = this.doc.defaultView as Window;
    for (const event of GTM_INTERACTION_EVENTS) {
      win.addEventListener(event, this.interactionHandler, { passive: true, once: true });
    }
  }

  /**
   * Remove all pending interaction listeners without loading GTM.
   * Useful in tests or in a hypothetical cleanup path.
   */
  destroy(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const win = this.doc.defaultView;
    if (!win) return;
    for (const event of GTM_INTERACTION_EVENTS) {
      win.removeEventListener(event, this.interactionHandler);
    }
  }

  private onFirstInteraction(): void {
    // `once: true` already removed the fired listener; remove the rest.
    const win = this.doc.defaultView as Window;
    for (const event of GTM_INTERACTION_EVENTS) {
      win.removeEventListener(event, this.interactionHandler);
    }
    this.loadGtm();
  }

  private loadGtm(): void {
    if (this.loaded) return;
    this.loaded = true;

    // Push the gtm.start event to dataLayer — identical to the standard snippet.
    // NOTE: window.dataLayer is undefined until the first interaction; callers
    // that push to it early must use `window.dataLayer = window.dataLayer || []`.
    const w = this.doc.defaultView as Window & { dataLayer?: object[] };
    w.dataLayer = w.dataLayer || [];
    (w.dataLayer as Array<object>).push({
      'gtm.start': new Date().getTime(),
      event: 'gtm.js',
    });

    // Delegate actual DOM insertion to the overridable seam so tests can stub it.
    this.insertGtmScript(
      `https://www.googletagmanager.com/gtm.js?id=${GTM_CONTAINER_ID}`,
    );
  }

  /**
   * Inject the GTM loader `<script>` into the page.
   * Protected to allow tests to spy on this method and prevent real network
   * requests while still asserting on the element's attributes.
   */
  protected insertGtmScript(src: string): HTMLScriptElement {
    const script = this.doc.createElement('script');
    script.async = true;
    script.src = src;
    const first = this.doc.getElementsByTagName('script')[0];
    (first?.parentNode ?? this.doc.head).insertBefore(script, first ?? null);
    return script;
  }
}
