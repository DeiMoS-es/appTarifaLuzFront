import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter, take } from 'rxjs/operators';

@Component({
  selector: 'app-not-found',
  templateUrl: './not-found.component.html',
  styleUrls: ['./not-found.component.css'],
})
export class NotFoundComponent implements OnInit, OnDestroy {
  private navSub?: Subscription;

  constructor(
    private readonly title: Title,
    private readonly meta: Meta,
    @Inject(DOCUMENT) private readonly doc: Document,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    // Apply immediately — covers SSR (prerender) where NavigationEnd may already
    // have fired, and also gives an early value before SeoService overrides.
    this.apply404Seo();

    // Re-apply after NavigationEnd to override SeoService's DEFAULT_SEO fallback
    // (SeoService subscribed first in its constructor, so our callback fires second).
    this.navSub = this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      take(1),
    ).subscribe(() => this.apply404Seo());
  }

  ngOnDestroy(): void {
    this.navSub?.unsubscribe();
    // Remove robots noindex when navigating away so other pages are not affected.
    this.meta.removeTag('name="robots"');
  }

  private apply404Seo(): void {
    this.title.setTitle('Página no encontrada | Tarifa Luz Hora');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    // Clear canonical — 404 pages must not point to any real URL.
    const canonical = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.removeAttribute('href');
  }
}
