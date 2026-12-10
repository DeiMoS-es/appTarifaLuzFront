# AppTarifaLuzFront

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 16.0.3.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## SEO

Per-route titles, meta descriptions, canonical URLs and Open Graph tags are managed by `SeoService` (`src/app/services/seo.service.ts`), which listens to Angular Router `NavigationEnd` events and updates the document head for `/hoy`, `/manana` and `/historico`. The canonical host is `https://app-tarifa-luz-front.vercel.app`; `/hoy` is the canonical home.

`src/robots.txt` and `src/sitemap.xml` are shipped as build assets (registered in `angular.json`) so they land at the dist root and are served directly by the host, avoiding the SPA fallback that caused Lighthouse to report 31 robots.txt errors.

## Prerendered SSG build (T5)

The project uses Angular 16 SSR prerender (`@nguniversal/builders:prerender`) to generate static HTML for the three public routes. Prices are intentionally **not** fetched during prerender; they load client-side after hydration.

### Build the SSG output

```bash
pnpm build:ssg
# ng run AppTarifaLuzFront:prerender
```

Output is written to two directories:

```
dist/app-tarifa-luz-front/      ← Vercel outputDirectory (published)
  index.html                    ← root SPA shell (SPA fallback)
  hoy/index.html                ← prerendered /hoy
  manana/index.html             ← prerendered /manana
  historico/index.html          ← prerendered /historico
  robots.txt
  sitemap.xml
  *.js / *.css                  ← hashed browser bundles

dist/app-tarifa-luz-front-server/   ← server bundle (NOT published)
  main.js                           ← used by prerender builder only
```

The server bundle is intentionally outside the Vercel `outputDirectory` so `server/main.js` is never served as a public static file.

Each prerendered `index.html` contains the route-specific `<title>`, `<meta name="description">`, `<link rel="canonical">`, and Open Graph tags baked in by `SeoService` during server-side render — no backend call is made at build time.

### Preview locally

Install any static file server (`npx serve`, `npx http-server`, etc.) and point it at the output folder:

```bash
npx serve dist/app-tarifa-luz-front -p 8080
# Then open http://localhost:8080/hoy
```

### Verify the Vercel config

```bash
pnpm test:config
# node --test scripts/vercel-config.test.js  (9 tests: JSON validity, build command, rewrites, cache-header regex, framework:null)
```

### Deploy smoke tests

After deploying to Vercel, run the smoke test suite to confirm that:
- `/hoy`, `/manana`, `/historico` → 200 HTML
- Unknown paths (`/no-existe`) → 404 with the 404-page content
- Missing hashed assets (`/main.0000000000000000.js`) → 404 without an `immutable` cache header
- `/precios` → permanent redirect (301/308) to `/hoy`
- `/robots.txt` and `/sitemap.xml` → 200 with correct content-type

```bash
DEPLOY_URL=https://your-deployment.vercel.app pnpm test:deploy
```

If the deployment is protected, pass the bypass token (never logged or committed):

```bash
DEPLOY_URL=https://your-deployment.vercel.app VERCEL_BYPASS=<token> pnpm test:deploy
```

When `DEPLOY_URL` is unset, all smoke tests are skipped — `pnpm test:deploy` exits green locally.

### Platform guards

`PreciosComponent`, `HistoricoComponent` and `TodayPriceComponent` inject `PLATFORM_ID` and call `isPlatformBrowser()` before making any HTTP request or scheduling timers. On the server (prerender), those calls are skipped and the component renders its static loading shell.

### Client-side hydration

Angular 16's `provideClientHydration()` is registered in `AppModule` so the browser can reuse the prerendered DOM nodes instead of discarding and re-rendering them from scratch. This is expected to eliminate the DOM-discard render delay on `/hoy` and `/manana` (pending T6 measurement).

`HistoricoComponent` opts out via `host: { ngSkipHydration: 'true' }` because of two incompatibilities with Angular 16 DOM reconciliation:
- `showTooltipAtPoint()` calls `document.querySelector('.chart-area')` directly — raw DOM access bypasses Angular's hydration bookkeeping and produces NG0500 errors.
- The insight card uses `[innerHTML]` binding — Angular 16 hydration cannot reconcile innerHTML-bound content.

### Google Tag Manager — inline loader and first-interaction loading

GTM (container `GTM-WQ85NK9F`) is loaded by a minimal, ES5-compatible inline `<script id="gtm-loader">` placed in the `<head>` of `src/index.html`. The script is **independent of Angular bootstrap**: it runs even if Angular fails to parse or load (old browser, CDN/chunk error), so sessions are always captured.

#### Landing URL capture

At script execution (page load, before any SPA navigation), the loader pushes a `landing` event to `window.dataLayer`:

| dataLayer key | Value | Description |
|---|---|---|
| `event` | `'landing'` | Identifies this push |
| `landing_page_location` | `location.href` | Full URL at landing (scheme, host, path, query) |
| `landing_page_path` | `pathname + search` | Path and query without scheme/host |
| `landing_page_referrer` | `document.referrer` | Referring URL; empty string for direct visits |

This push happens **before** any Angular router navigation, so the values always reflect the true landing URL — not the destination URL of the first router link the user taps.

> **GTM container change required (exact steps):**
>
> 1. **Create Data Layer Variables.** In GTM go to Variables → New → Variable Type: Data Layer Variable (Version 2). Create one per key:
>    - Name `DLV - landing_page_location`, Data Layer Variable Name: `landing_page_location`
>    - Name `DLV - landing_page_path`, Data Layer Variable Name: `landing_page_path`
>    - Name `DLV - landing_page_referrer`, Data Layer Variable Name: `landing_page_referrer`
>
> 2. **Override `page_location` on the initial page_view only.** Create (or edit) a GA4 Event tag with event name `page_view` and add the Event Parameter `page_location` → `{{DLV - landing_page_location}}`. Use **one** of these triggers so it fires only once per page load, before GTM processes any other hits:
>    - **Initialization - All Pages** (fires before other tags on each page load), or
>    - **Custom Event** matching event name `landing` (fires when GTM loads after the first interaction; the `landing` push is already in `dataLayer` and is replayed).
>    - On the **Google tag / GA4 Configuration tag**, set `send_page_view` = `false` to disable the automatic page_view it fires on initialization — otherwise the first page load is counted twice.
>
> 3. **Do NOT set `landing_page_location` on a tag that fires on every hit** (e.g. the base GA4 Configuration tag). The `landing_page_location` value is written once at page load and never updated, so attaching it as a persistent config parameter would stamp every subsequent SPA page_view with the original landing URL.

#### First-interaction GTM loading

After the landing push, the loader registers passive+once listeners for the first user interaction — whichever of these events fires first:

| Event | Description |
|---|---|
| `pointerdown` | Mouse button press or touch start |
| `keydown` | First keystroke |
| `touchstart` | Touch screen |
| `scroll` | Page scroll |

All listeners are registered with `{ passive: true, once: true }` where supported (feature-detected safely for old browsers, falling back to `false`). After the first event fires, all four listeners are removed and `gtm.js` is injected exactly once. There is **no timeout fallback**: if the user never interacts, GTM never loads.

The `<noscript>` iframe fallback is kept in `index.html` for no-JS environments.

> **Early dataLayer access:** `window.dataLayer` exists from page load because the inline loader initialises it. If other code pushes to it before the `landing` event, it must still guard with `window.dataLayer = window.dataLayer || []` for safety.

The prerendered HTML for `/hoy`, `/manana`, `/historico`, and `404.html` contains the inline loader (which Angular's prerender does not execute) but **no external `<script src="...gtm.js...">` tag** — `gtm.js` is never injected at build/prerender time. The `<noscript>` iframe is the only GTM element that activates when JavaScript is unavailable.

### Zone.js event coalescing

Angular is bootstrapped with `ngZoneEventCoalescing: true` and `ngZoneRunCoalescing: true` (see `src/main.ts`). These options batch change-detection cycles triggered by multiple synchronous events, reducing main-thread work from event handlers.

### Vercel deploy configuration (`vercel.json`)

The `vercel.json` at the repo root sets:

| Setting | Value |
|---|---|
| `framework` | `null` — disables the Vercel Angular framework preset (which otherwise auto-adds a SPA fallback that returns 200 for every unknown path, defeating `404.html`) |
| `buildCommand` | `pnpm build:ssg` |
| `outputDirectory` | `dist/app-tarifa-luz-front` |
| Redirects | `/precios → /hoy` (permanent 308) — mirrors the Angular client-side redirect so the legacy path works at the CDN edge. Vercel issues 308 (not 301) when `"permanent": true` is set in `vercel.json`. |
| Rewrites | `/hoy → /hoy/index.html`, `/manana → /manana/index.html`, `/historico → /historico/index.html` |
| 404 behavior | No SPA catch-all rewrite. Unknown paths are served by Vercel as `404.html` (status 404). `dist/app-tarifa-luz-front/404.html` is generated by `pnpm build:ssg` (prerendered `/404` route + `scripts/copy-404.js` post-build step). The 404 page carries `meta[robots]=noindex` and no canonical URL. |
| Static files | `robots.txt` and `sitemap.xml` are present in the output root; Vercel's filesystem routing serves them directly |
| Cache headers | Hashed JS/CSS/woff2 bundles (16-char hex in filename) get `Cache-Control: public, max-age=31536000, immutable`; non-hashed files (favicon, robots.txt, sitemap.xml, 404.html) are excluded to avoid stale caches |

Clean URLs are preserved — no trailing-slash redirects break the canonical `/hoy`, `/manana`, `/historico` paths.

The absence of the `/(.*) → /index.html` SPA catch-all is intentional: it previously caused unknown paths (including missing hashed JS/CSS chunks) to receive the SPA `index.html` with an `immutable` cache header, poisoning the browser cache. Now unknown asset paths correctly return 404.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
