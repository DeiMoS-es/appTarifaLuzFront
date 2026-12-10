import { Component } from '@angular/core';
import { SeoService } from './services/seo.service';
import { GtmService } from './services/gtm.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent {
  title = 'AppTarifaLuzFront';

  constructor(
    // Injecting SeoService causes Angular to instantiate it, which starts
    // the router-event subscription that keeps head tags up to date per route.
    readonly seoService: SeoService,
    gtmService: GtmService,
  ) {
    // Register first-interaction listeners; GTM loads only when the user
    // interacts with the page (pointerdown | keydown | touchstart | scroll).
    // No-op during prerender/SSR (platform guard inside GtmService).
    gtmService.init();
  }
}
