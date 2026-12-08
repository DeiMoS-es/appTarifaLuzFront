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

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
