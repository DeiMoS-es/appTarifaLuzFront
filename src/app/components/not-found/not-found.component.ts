import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';

@Component({
  selector: 'app-not-found',
  templateUrl: './not-found.component.html',
  styleUrls: ['./not-found.component.css'],
})
export class NotFoundComponent implements OnInit, OnDestroy {
  constructor(
    private readonly title: Title,
    private readonly meta: Meta,
    @Inject(DOCUMENT) private readonly doc: Document,
  ) {}

  ngOnInit(): void {
    // SeoService skips unknown paths, so this call is deterministic: no ordering
    // dependency on SeoService's NavigationEnd subscription.
    this.apply404Seo();
  }

  ngOnDestroy(): void {
    // Remove robots noindex when navigating away so other pages are not affected.
    this.meta.removeTag('name="robots"');
  }

  private apply404Seo(): void {
    this.title.setTitle('Página no encontrada | Tarifa Luz Hora');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    // Remove the canonical link element entirely — 404 pages must not emit any
    // canonical URL (not even an empty href), because the prerender serialises
    // the DOM as-is and an empty <link rel="canonical"> confuses search engines.
    const canonical = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.parentNode?.removeChild(canonical);
  }
}
