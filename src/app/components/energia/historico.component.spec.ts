import { Observable, Subject, of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, PLATFORM_ID } from '@angular/core';
import { HistoricoComponent } from './historico.component';
import { HistoricoService } from 'src/app/services/historico.service';
import { HistoricoResponse, PriceZone } from 'src/app/interfaces/data';
import { ZoneSelectorComponent } from 'src/app/components/shared/zone-selector/zone-selector.component';
import { ZONE_STORAGE, ZoneService } from 'src/app/services/zone.service';

const emptyResponse: HistoricoResponse = { range: 'semana', values: [] };

interface HistoricoSpies {
  getSemana: jasmine.Spy;
  getMes: jasmine.Spy;
  getAnio: jasmine.Spy;
  getWeek: jasmine.Spy;
}

function makeSpies(): HistoricoSpies {
  return {
    getSemana: jasmine.createSpy('getSemana').and.returnValue(of(emptyResponse)),
    getMes: jasmine.createSpy('getMes').and.returnValue(of(emptyResponse)),
    getAnio: jasmine.createSpy('getAnio').and.returnValue(of(emptyResponse)),
    getWeek: jasmine.createSpy('getWeek').and.returnValue(of(emptyResponse)),
  };
}

function makeHistoricoService(spies: HistoricoSpies): HistoricoService {
  return spies as unknown as HistoricoService;
}

describe('HistoricoComponent – platform guard', () => {
  let spies: HistoricoSpies;

  beforeEach(() => {
    spies = makeSpies();
  });

  it('does NOT call historicoService when platform is server', () => {
    const comp = new HistoricoComponent(
      makeHistoricoService(spies), 'server' as unknown as object
    );
    comp.ngOnInit();
    expect(spies.getSemana).not.toHaveBeenCalled();
    expect(spies.getMes).not.toHaveBeenCalled();
    expect(spies.getAnio).not.toHaveBeenCalled();
    expect(spies.getWeek).not.toHaveBeenCalled();
  });

  it('calls getSemana (default range) when platform is browser and does not call the others', () => {
    const comp = new HistoricoComponent(
      makeHistoricoService(spies), 'browser' as unknown as object
    );
    comp.ngOnInit();
    expect(spies.getSemana).toHaveBeenCalledWith('peninsular');
    expect(spies.getMes).not.toHaveBeenCalled();
    expect(spies.getAnio).not.toHaveBeenCalled();
    expect(spies.getWeek).not.toHaveBeenCalled();
  });
});

describe('HistoricoComponent – TestBed (browser env)', () => {
  let component: HistoricoComponent;
  let fixture: ComponentFixture<HistoricoComponent>;
  let spies: HistoricoSpies;

  beforeEach(async () => {
    spies = makeSpies();

    await TestBed.configureTestingModule({
      imports: [ZoneSelectorComponent],
      declarations: [HistoricoComponent],
      providers: [
        { provide: HistoricoService, useValue: makeHistoricoService(spies) },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: ZONE_STORAGE, useValue: null },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(HistoricoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders with no crash when getSemana returns empty values', () => {
    expect(component).toBeTruthy();
    expect(spies.getSemana).toHaveBeenCalled();
  });

  it('shows the zone selector label and control', () => {
    const label = fixture.nativeElement.querySelector('label[for="historico-zone"]');
    const select = fixture.nativeElement.querySelector('#historico-zone');
    expect(label).not.toBeNull();
    expect(select).not.toBeNull();
  });

  it('keeps the current history visible and dimmed while a new zone loads, then swaps it in', () => {
    const week: HistoricoResponse = { range: 'semana', values: [{ fecha: '2026-08-20', media: 0.1, minimo: 0.05, maximo: 0.2 }] };
    (component as any).values = week.values;
    (component as any).loading = false;
    fixture.detectChanges();

    const next = new Subject<HistoricoResponse>();
    spies.getSemana.and.returnValue(next.asObservable());
    component.changeZone('canarias');
    fixture.detectChanges();

    const content: HTMLElement = fixture.nativeElement.querySelector('.content');
    expect(spies.getSemana).toHaveBeenCalledWith('canarias');
    expect(content).not.toBeNull();
    expect(content.classList).toContain('is-refreshing');
    expect(content.getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelector('.loading')).toBeNull();

    next.next(week);
    fixture.detectChanges();
    expect(component.refreshing).toBeFalse();
    expect(fixture.nativeElement.querySelector('.content').classList).not.toContain('is-refreshing');
    expect(TestBed.inject(ZoneService).current).toBe('canarias');
  });

  it('renders the SEO h1 and intro paragraph regardless of load state', () => {
    const el: HTMLElement = fixture.nativeElement;
    const h1 = el.querySelector('h1');
    expect(h1).not.toBeNull();
    expect(h1!.textContent!.trim()).toBe('Histórico del precio de la luz');
    const p = el.querySelector('p.page-intro');
    expect(p).not.toBeNull();
    expect(p!.textContent!.trim()).toContain('Revisa cómo ha evolucionado');
  });
});
