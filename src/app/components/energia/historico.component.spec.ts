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

  describe('real time axis and missing data', () => {
    const week = (fecha: string, media = 200) => ({ fecha, media, minimo: media - 50, maximo: media + 50 });
    const gappedYear: HistoricoResponse = {
      range: 'anio',
      values: [week('2026-08-17'), week('2026-08-24'), week('2026-08-31'), week('2026-11-09'), week('2026-11-16')],
      partial: true, metadata: { requestedDays: 365, availableDays: 296, missingDays: 69 }
    };

    function showYear(resp: HistoricoResponse): HTMLElement {
      spies.getAnio.and.returnValue(of(resp));
      component.select('anio');
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('draws the annual gap as an explicit "Sin datos" band with its real dates, not as continuity', () => {
      const el = showYear(gappedYear);
      expect(component.gaps.length).toBe(1);
      expect(el.querySelectorAll('[data-gap]').length).toBe(1);
      expect(el.querySelector('.gap-label')?.textContent?.trim()).toBe('Sin datos');
      const notice = el.querySelector('[data-missing-notice]')!.textContent!.replace(/\s+/g, ' ');
      expect(notice).toContain('del 7 sept 2026 al 8 nov 2026 (63 días)');
      expect(notice).toContain('solo usan los días con datos');
      expect(notice).toContain('En total faltan 69 días en el periodo.');
      expect(component.chartXAxisTicks.every((t: any) => t.label.length <= 3)).toBeTrue();
      expect(el.querySelector('[data-partial-subtitle]')).not.toBeNull();
      // the line has one subpath per contiguous run: 3 weeks, then 2 weeks
      expect((component.chartPath.match(/M /g) || []).length).toBe(2);
    });

    it('spaces points by date: the 70-day jump is ten times a normal week', () => {
      showYear(gappedYear);
      const xs = component.chartPoints.map((p: any) => p.x);
      expect((xs[3] - xs[2]) / (xs[1] - xs[0])).toBeCloseTo(10, 5);
    });

    it('keeps the big average on one line', () => {
      const el = showYear(gappedYear);
      expect(getComputedStyle(el.querySelector('.big-metric')!).whiteSpace).toBe('nowrap');
    });

    it('shows no gap band or notice when the period is complete', () => {
      const el = showYear({ range: 'anio', values: [week('2026-11-02'), week('2026-11-09'), week('2026-11-16')], partial: false });
      expect(el.querySelector('[data-gap]')).toBeNull();
      expect(el.querySelector('[data-missing-notice]')).toBeNull();
      expect(el.querySelector('[data-partial-subtitle]')).toBeNull();
    });

    it('still warns when the backend reports missing days without a visible gap', () => {
      const el = showYear({ range: 'anio', values: [week('2026-11-09'), week('2026-11-16')], partial: true, metadata: { missingDays: 12 } });
      expect(el.querySelector('[data-missing-notice]')!.textContent).toContain('Faltan datos de 12 días');
    });

    it('does not log debug output to the console', () => {
      const log = spyOn(console, 'log');
      showYear(gappedYear);
      expect(log).not.toHaveBeenCalled();
    });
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
