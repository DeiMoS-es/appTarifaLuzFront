import { Component } from '@angular/core';
import { SeoService } from './services/seo.service';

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
  ) {}
}
