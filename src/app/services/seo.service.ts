import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

const HOST = 'https://app-tarifa-luz-front.vercel.app';

interface SeoConfig {
  title: string;
  description: string;
  canonical: string;
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
}

const ROUTE_SEO: Record<string, SeoConfig> = {
  '/hoy': {
    title: 'Precio de la Luz Hoy | Tarifa Luz Hora',
    description:
      'Consulta el precio de la electricidad hora a hora hoy en España. Descubre las horas más baratas y más caras de la tarifa PVPC.',
    canonical: `${HOST}/hoy`,
    ogTitle: 'Precio de la Luz Hoy | Tarifa Luz Hora',
    ogDescription:
      'Consulta el precio de la electricidad hora a hora hoy en España. Descubre las horas más baratas y más caras de la tarifa PVPC.',
    ogUrl: `${HOST}/hoy`,
  },
  '/manana': {
    title: 'Precio de la Luz Mañana | Tarifa Luz Hora',
    description:
      'Consulta el precio de la electricidad hora a hora mañana en España. Planifica tu consumo eléctrico con la tarifa PVPC.',
    canonical: `${HOST}/manana`,
    ogTitle: 'Precio de la Luz Mañana | Tarifa Luz Hora',
    ogDescription:
      'Consulta el precio de la electricidad hora a hora mañana en España. Planifica tu consumo eléctrico con la tarifa PVPC.',
    ogUrl: `${HOST}/manana`,
  },
  '/historico': {
    title: 'Histórico de Precios de la Luz | Tarifa Luz Hora',
    description:
      'Consulta el histórico de precios de la electricidad en España. Analiza la evolución de la tarifa PVPC por períodos.',
    canonical: `${HOST}/historico`,
    ogTitle: 'Histórico de Precios de la Luz | Tarifa Luz Hora',
    ogDescription:
      'Consulta el histórico de precios de la electricidad en España. Analiza la evolución de la tarifa PVPC por períodos.',
    ogUrl: `${HOST}/historico`,
  },
};

// DEFAULT_SEO removed: unknown paths (e.g. the wildcard 404 route) are handled
// by their own component (NotFoundComponent) and must not be overridden here.

@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(
    private readonly titleService: Title,
    private readonly meta: Meta,
    @Inject(DOCUMENT) private readonly doc: Document,
    private readonly router: Router,
  ) {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(e => this.updateForUrl(e.urlAfterRedirects));
  }

  /** Update all head SEO tags for the given URL path. Public for testability.
   *  Unknown paths (e.g. the 404 wildcard route) are intentionally skipped so
   *  that NotFoundComponent can apply its own SEO without an ordering dependency.
   */
  updateForUrl(url: string): void {
    const path = url.split('?')[0].split('#')[0];
    const cfg = ROUTE_SEO[path];
    if (!cfg) return; // unknown route: let the component handle its own SEO
    this.applyConfig(cfg);
  }

  private applyConfig(cfg: SeoConfig): void {
    this.titleService.setTitle(cfg.title);
    this.meta.updateTag({ name: 'description', content: cfg.description });
    this.meta.updateTag({ property: 'og:title', content: cfg.ogTitle });
    this.meta.updateTag({ property: 'og:description', content: cfg.ogDescription });
    this.meta.updateTag({ property: 'og:url', content: cfg.ogUrl });
    this.setCanonical(cfg.canonical);
  }

  private setCanonical(href: string): void {
    let link = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.doc.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}
