import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';
import { NotFoundComponent } from './not-found.component';
import { SeoService } from '../../services/seo.service';

describe('NotFoundComponent', () => {
  let fixture: ComponentFixture<NotFoundComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [NotFoundComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundComponent);
    fixture.detectChanges();
  });

  // R3-001: destroy the fixture after each spec so ngOnDestroy removes the
  // robots noindex meta and it does not bleed into later specs.
  afterEach(() => {
    fixture.destroy();
    // Safety net: remove any residual robots meta the component may not have
    // cleaned up (e.g. if ngOnDestroy is ever removed).
    document.querySelector('meta[name="robots"]')?.remove();
  });

  it('renders exactly one h1', () => {
    const h1s = fixture.nativeElement.querySelectorAll('h1');
    expect(h1s).toHaveSize(1);
  });

  it('renders exact h1 text «Página no encontrada»', () => {
    const h1 = fixture.nativeElement.querySelector('h1');
    expect(h1.textContent.trim()).toBe('Página no encontrada');
  });

  it('contains the full description text', () => {
    expect(fixture.nativeElement.textContent).toContain(
      'La página que buscas no existe o ha cambiado de dirección'
    );
  });

  it('renders a link to /hoy', () => {
    const link = fixture.nativeElement.querySelector('a[href="/hoy"]');
    expect(link).not.toBeNull();
  });

  it('renders a link to /manana', () => {
    const link = fixture.nativeElement.querySelector('a[href="/manana"]');
    expect(link).not.toBeNull();
  });

  it('renders a link to /historico', () => {
    const link = fixture.nativeElement.querySelector('a[href="/historico"]');
    expect(link).not.toBeNull();
  });

  it('renders exactly three links', () => {
    const links = fixture.nativeElement.querySelectorAll('a');
    expect(links).toHaveSize(3);
  });

  it('sets page title to «Página no encontrada | Tarifa Luz Hora»', () => {
    expect(document.title).toBe('Página no encontrada | Tarifa Luz Hora');
  });

  it('sets meta robots noindex', () => {
    const metaTag = document.querySelector('meta[name="robots"]');
    expect(metaTag?.getAttribute('content')).toBe('noindex');
  });

  // R3-001: verify ngOnDestroy cleans up the robots noindex meta so it does
  // not persist in document.head after the component is destroyed.
  it('removes meta[name="robots"][content="noindex"] after component is destroyed', () => {
    // Confirm the meta is present while the component is alive.
    expect(document.querySelector('meta[name="robots"][content="noindex"]')).not.toBeNull();
    fixture.destroy();
    expect(document.querySelector('meta[name="robots"][content="noindex"]')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// R3-002: integration describe — SeoService + NotFoundComponent together.
// Proves the final title and robots are correct after a real router navigation
// to an unknown URL, regardless of NavigationEnd subscription order.
// ---------------------------------------------------------------------------
@Component({ template: '<router-outlet></router-outlet>' })
class RootComponent {}

describe('NotFoundComponent — SeoService routing integration', () => {
  let router: Router;

  beforeEach(fakeAsync(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule.withRoutes([
        { path: '**', component: NotFoundComponent },
      ])],
      declarations: [NotFoundComponent, RootComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();

    // Instantiate SeoService (providedIn: 'root') to subscribe to NavigationEnd
    // just as it does in the real app, so the ordering risk is exercised.
    TestBed.inject(SeoService);

    const root = TestBed.createComponent(RootComponent);
    router = TestBed.inject(Router);
    root.detectChanges();
    router.initialNavigation();
    tick();
    root.detectChanges();
  }));

  afterEach(() => {
    document.querySelector('meta[name="robots"]')?.remove();
  });

  it('sets title «Página no encontrada | Tarifa Luz Hora» after navigation to unknown URL', fakeAsync(() => {
    router.navigateByUrl('/a-completely-unknown-path');
    tick();
    expect(document.title).toBe('Página no encontrada | Tarifa Luz Hora');
  }));

  it('sets meta robots=noindex after navigation to unknown URL', fakeAsync(() => {
    router.navigateByUrl('/another-unknown-path');
    tick();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  }));
});

// ---------------------------------------------------------------------------
// Canonical link handling on the 404 page (T9 / S7).
// The prerendered /404 output must not contain a <link rel="canonical"> with
// an empty href (or any href at all) — search engines treat an empty canonical
// as a signal to the wrong URL.  The component must remove the element entirely.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Regression (T9 advisory): navigating 404 → /hoy must restore the canonical
// link via SeoService.setCanonical.  Uses the real SeoService subscription to
// NavigationEnd — exactly as the app does — so a broken wiring is caught.
// ---------------------------------------------------------------------------
@Component({ template: '' })
class StubHoyComponent {}

@Component({ template: '<router-outlet></router-outlet>' })
class RootNav404HoyComponent {}

describe('NotFoundComponent — canonical restored on navigation to /hoy', () => {
  let router: Router;

  beforeEach(fakeAsync(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule.withRoutes([
        { path: 'hoy', component: StubHoyComponent },
        { path: '**', component: NotFoundComponent },
      ])],
      declarations: [NotFoundComponent, RootNav404HoyComponent, StubHoyComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();

    // Inject SeoService so its NavigationEnd subscription is active—
    // exactly as the real app bootstrap does (providedIn: 'root').
    TestBed.inject(SeoService);

    const root = TestBed.createComponent(RootNav404HoyComponent);
    router = TestBed.inject(Router);
    root.detectChanges();
    router.initialNavigation();
    tick();
    root.detectChanges();
  }));

  afterEach(() => {
    document.querySelector('link[rel="canonical"]')?.remove();
    document.querySelector('meta[name="robots"]')?.remove();
  });

  it('removes canonical on unknown path then restores href on /hoy', fakeAsync(() => {
    // Step 1: navigate to an unknown path—NotFoundComponent removes canonical.
    router.navigateByUrl('/no-existe');
    tick();
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();

    // Step 2: navigate to /hoy—SeoService.updateForUrl('/hoy') fires and
    // recreates <link rel="canonical" href="https://app-tarifa-luz-front.vercel.app/hoy">.
    router.navigateByUrl('/hoy');
    tick();
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical).not.toBeNull();
    expect(canonical?.getAttribute('href')).toBe('https://app-tarifa-luz-front.vercel.app/hoy');
  }));
});

describe('NotFoundComponent — canonical link', () => {
  let fix: ComponentFixture<NotFoundComponent>;

  beforeEach(async () => {
    // Plant a canonical link so the component has a real element to remove.
    // (The Karma test document does not load src/index.html, so we inject one.)
    const planted = document.createElement('link');
    planted.setAttribute('rel', 'canonical');
    planted.setAttribute('href', 'https://app-tarifa-luz-front.vercel.app/hoy');
    document.head.appendChild(planted);

    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [NotFoundComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();

    fix = TestBed.createComponent(NotFoundComponent);
    fix.detectChanges(); // triggers ngOnInit → apply404Seo()
  });

  afterEach(() => {
    // R3-002: null-guard so cleanup always runs even if beforeEach failed
    // before fix was assigned (e.g. compileComponents() threw).
    fix?.destroy();
    // Safety-net cleanup in case the component failed to remove these.
    document.querySelector('link[rel="canonical"]')?.remove();
    document.querySelector('meta[name="robots"]')?.remove();
  });

  it('removes the canonical link element from the document head so the 404 page has no empty canonical', () => {
    // After apply404Seo() the <link rel="canonical"> must be gone entirely.
    // An element with a missing/empty href attribute is NOT acceptable because
    // prerender serialises the DOM as-is, producing invalid markup in 404.html.
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
  });
});
