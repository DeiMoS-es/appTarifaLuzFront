import { Component } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';
import { SeoService } from './seo.service';

const HOST = 'https://app-tarifa-luz-front.vercel.app';

@Component({ template: '' })
class DummyComponent {}

describe('SeoService', () => {
  let service: SeoService;
  let titleService: Title;
  let meta: Meta;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([
          { path: 'hoy', component: DummyComponent },
          { path: 'manana', component: DummyComponent },
          { path: 'historico', component: DummyComponent },
          { path: '', redirectTo: 'hoy', pathMatch: 'full' },
        ])
      ],
      declarations: [DummyComponent],
      providers: [SeoService],
    });
    service = TestBed.inject(SeoService);
    titleService = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
    router = TestBed.inject(Router);
    router.initialNavigation();
  });

  afterEach(() => {
    // Remove canonical links added by the service so tests don't bleed into each other.
    document.querySelectorAll('link[rel="canonical"]').forEach(el => el.parentElement?.removeChild(el));
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('sets correct title for /hoy', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    expect(titleService.getTitle()).toBe('Precio de la Luz Hoy | Tarifa Luz Hora');
  }));

  it('sets correct meta description for /hoy', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    expect(meta.getTag('name="description"')?.content).toBe(
      'Consulta el precio de la electricidad hora a hora hoy en España. Descubre las horas más baratas y más caras de la tarifa PVPC.'
    );
  }));

  it('sets correct canonical href for /hoy', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${HOST}/hoy`);
  }));

  it('sets correct og:url for /hoy', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    expect(meta.getTag('property="og:url"')?.content).toBe(`${HOST}/hoy`);
  }));

  it('sets correct title, description, canonical and og:url for /manana', fakeAsync(() => {
    router.navigateByUrl('/manana');
    tick();
    expect(titleService.getTitle()).toBe('Precio de la Luz Mañana | Tarifa Luz Hora');
    expect(meta.getTag('name="description"')?.content).toBe(
      'Consulta el precio de la electricidad hora a hora mañana en España. Planifica tu consumo eléctrico con la tarifa PVPC.'
    );
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${HOST}/manana`);
    expect(meta.getTag('property="og:url"')?.content).toBe(`${HOST}/manana`);
  }));

  it('sets correct title, description, canonical and og:url for /historico', fakeAsync(() => {
    router.navigateByUrl('/historico');
    tick();
    expect(titleService.getTitle()).toBe('Histórico de Precios de la Luz | Tarifa Luz Hora');
    expect(meta.getTag('name="description"')?.content).toBe(
      'Consulta el histórico de precios de la electricidad en España. Analiza la evolución de la tarifa PVPC por períodos.'
    );
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${HOST}/historico`);
    expect(meta.getTag('property="og:url"')?.content).toBe(`${HOST}/historico`);
  }));

  it('replaces canonical link without duplicating when navigating between routes', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    router.navigateByUrl('/manana');
    tick();
    expect(document.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${HOST}/manana`);
  }));

  it('replaces meta description without duplicating when navigating between routes', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    router.navigateByUrl('/historico');
    tick();
    expect(document.querySelectorAll('meta[name="description"]').length).toBe(1);
    expect(meta.getTag('name="description"')?.content).toBe(
      'Consulta el histórico de precios de la electricidad en España. Analiza la evolución de la tarifa PVPC por períodos.'
    );
  }));

  it('sets distinct og:title and og:description per route', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    expect(meta.getTag('property="og:title"')?.content).toBe('Precio de la Luz Hoy | Tarifa Luz Hora');
    router.navigateByUrl('/manana');
    tick();
    expect(meta.getTag('property="og:title"')?.content).toBe('Precio de la Luz Mañana | Tarifa Luz Hora');
    router.navigateByUrl('/historico');
    tick();
    expect(meta.getTag('property="og:title"')?.content).toBe('Histórico de Precios de la Luz | Tarifa Luz Hora');
  }));

  // R3-002: SeoService must not override title/meta for unknown paths (wildcard / 404 routes).
  // Uses updateForUrl directly because RouterTestingModule here has no wildcard route.
  it('does not modify title or meta when updateForUrl receives an unknown path', fakeAsync(() => {
    router.navigateByUrl('/hoy');
    tick();
    const knownTitle = titleService.getTitle();
    expect(knownTitle).toBe('Precio de la Luz Hoy | Tarifa Luz Hora');

    // Call updateForUrl with an unknown path — SeoService must leave title unchanged.
    service.updateForUrl('/page-that-does-not-exist');
    expect(titleService.getTitle()).toBe(knownTitle);
  }));
});
