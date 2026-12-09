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
# node --test scripts/vercel-config.test.js  (8 tests: JSON validity, build command, rewrites, cache-header regex)
```

### Platform guards

`PreciosComponent`, `HistoricoComponent` and `TodayPriceComponent` inject `PLATFORM_ID` and call `isPlatformBrowser()` before making any HTTP request or scheduling timers. On the server (prerender), those calls are skipped and the component renders its static loading shell.

### Vercel deploy configuration (`vercel.json`)

The `vercel.json` at the repo root sets:

| Setting | Value |
|---|---|
| `buildCommand` | `pnpm build:ssg` |
| `outputDirectory` | `dist/app-tarifa-luz-front` |
| Rewrites | `/hoy → /hoy/index.html`, `/manana → /manana/index.html`, `/historico → /historico/index.html`, `/(.*) → /index.html` (SPA fallback) |
| Static files | `robots.txt` and `sitemap.xml` are present in the output root; Vercel's filesystem routing serves them directly without hitting the SPA fallback |
| Cache headers | Hashed JS/CSS/woff2 bundles (16-char hex in filename) get `Cache-Control: public, max-age=31536000, immutable`; non-hashed files (favicon, robots.txt, sitemap.xml) are excluded to avoid stale caches |

Clean URLs are preserved — no trailing-slash redirects break the canonical `/hoy`, `/manana`, `/historico` paths.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
