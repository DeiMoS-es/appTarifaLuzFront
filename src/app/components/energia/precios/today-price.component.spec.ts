import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AvailableResult } from '../../../interfaces/data';
import { TodayPriceComponent } from './today-price.component';

function measureChartLayout(host: HTMLElement): { widths: number[]; gaps: number[]; labelOffsets: number[] } {
  const bars = Array.from(host.querySelectorAll('.chart-grid .bar')).map(bar => bar.getBoundingClientRect());
  const widths = bars.map(rect => rect.width);
  const gaps = bars.slice(1).map((rect, index) => rect.left - bars[index].right);
  const labelOffsets = (Array.from(host.querySelectorAll('.chart-grid [data-axis-label]')) as HTMLElement[]).map(label => {
    const bar = label.closest('li')!.querySelector('.bar')!.getBoundingClientRect();
    const box = label.getBoundingClientRect();
    return Math.abs((box.left + box.right) / 2 - (bar.left + bar.right) / 2);
  });
  return { widths, gaps, labelOffsets };
}

function expectEvenChartLayout(host: HTMLElement): void {
  const { widths, gaps, labelOffsets } = measureChartLayout(host);
  expect(widths.length).toBe(24);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(3.5);
  expect(labelOffsets.length).toBeGreaterThan(0);
  expect(Math.max(...labelOffsets)).toBeLessThan(1);
}

describe('TodayPriceComponent', () => {
  let fixture: ComponentFixture<TodayPriceComponent>;
  const result: AvailableResult = {
    selector: 'today', resolvedDate: '2026-08-21', timeZone: 'Europe/Madrid',
    expectedIntervalCount: 3, receivedIntervalCount: 3, state: 'available',
    values: [10, 20, 30].map((valueEurMWh, hour) => ({
      startsAt: `2026-08-21T0${hour}:00:00+02:00`,
      instant: new Date(Date.parse('2026-08-20T22:00:00Z') + hour * 3_600_000).toISOString(),
      utcOffsetMinutes: 120, valueEurMWh
    }))
  };

  beforeEach(async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-08-20T22:30:00Z'));
    await TestBed.configureTestingModule({ imports: [TodayPriceComponent] }).compileComponents();
    fixture = TestBed.createComponent(TodayPriceComponent);
    fixture.componentRef.setInput('result', result);
    fixture.detectChanges();
  });

  afterEach(() => jasmine.clock().uninstall());

  it('renders the current-price hero, contextual recommendation, chart, and summary cards', () => {
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('[data-today-hero]')?.textContent).toContain('0,010 €/kWh');
    expect(element.querySelector('[data-today-hero]')?.textContent).toContain('Precio valle hasta las 01:00');
    expect(element.querySelector('[data-recommendation]')?.textContent).toContain('Buen momento para consumir');
    expect(element.querySelectorAll('[role="meter"]').length).toBe(3);
    expect(element.querySelector('[aria-label="Gráfico de precios de hoy"]')?.textContent).toContain('Ahora');
    expect(element.querySelector('[data-today-summary]')?.textContent).toContain('Mínimo');
    expect(element.querySelector('[data-today-summary]')?.textContent).toContain('Media diaria');
  });

  it('keeps every bar accessible and exposes its classified semantic label', () => {
    const meters = Array.from(fixture.nativeElement.querySelectorAll('[role="meter"]')) as HTMLElement[];

    expect(meters.map(meter => meter.getAttribute('aria-label'))).toEqual([
      '00:00, 0,010 €/kWh, precio valle',
      '01:00, 0,020 €/kWh, precio medio',
      '02:00, 0,030 €/kWh, precio punta'
    ]);
  });

  it('renders a dl[data-today-summary] where every div child contains only dt and dd elements', () => {
    const dl = fixture.nativeElement.querySelector('dl[data-today-summary]') as HTMLElement;
    expect(dl).not.toBeNull();
    for (const child of Array.from(dl.children) as HTMLElement[]) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'div') {
        const invalid = Array.from(child.children).filter(
          (c) => !['dt', 'dd'].includes((c as HTMLElement).tagName.toLowerCase())
        );
        expect(invalid.length).withContext(
          `div inside dl must contain only dt/dd, found: ${invalid.map((c) => (c as HTMLElement).tagName).join(', ')}`
        ).toBe(0);
      } else {
        expect(['dt', 'dd'].includes(tag)).withContext(
          `dl direct child must be div, dt, or dd — found <${tag}>`
        ).toBeTrue();
      }
    }
    // No dt/dd must exist outside the dl
    const allTerms = Array.from(
      fixture.nativeElement.querySelectorAll('dt, dd')
    ) as HTMLElement[];
    for (const el of allTerms) {
      expect(dl.contains(el)).withContext(
        `<${el.tagName.toLowerCase()}> found outside dl[data-today-summary]`
      ).toBeTrue();
    }
  });

  it('renders all 24 accessible bars with only four sparse visible hour ticks', () => {
    fixture.componentRef.setInput('result', {
      ...result, expectedIntervalCount: 24, receivedIntervalCount: 24,
      values: Array.from({ length: 24 }, (_, hour) => ({
        startsAt: `2026-08-21T${hour.toString().padStart(2, '0')}:00:00+02:00`,
        instant: new Date(Date.parse('2026-08-20T22:00:00Z') + hour * 3_600_000).toISOString(),
        utcOffsetMinutes: 120, valueEurMWh: 10 + hour
      }))
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="meter"]').length).toBe(24);
    const ticks = Array.from(fixture.nativeElement.querySelectorAll('[data-axis-label]')) as HTMLElement[];
    expect(ticks.map(tick => tick.textContent?.trim())).toEqual(['0h', '6h', '12h', '18h']);
  });

  it('keeps the 24 chart columns equally wide with a visible gap at mobile width, labels centred on their bar', () => {
    fixture.nativeElement.style.display = 'block';
    fixture.nativeElement.style.width = '288px';
    fixture.componentRef.setInput('result', {
      ...result, expectedIntervalCount: 24, receivedIntervalCount: 24,
      values: Array.from({ length: 24 }, (_, hour) => ({
        startsAt: `2026-08-21T${hour.toString().padStart(2, '0')}:00:00+02:00`,
        instant: new Date(Date.parse('2026-08-20T22:00:00Z') + hour * 3_600_000).toISOString(),
        utcOffsetMinutes: 120, valueEurMWh: 10 + hour
      }))
    });
    fixture.detectChanges();

    expectEvenChartLayout(fixture.nativeElement);
  });

  it('refreshes exactly on the next clock-minute boundary and clears the timer on destroy', () => {
    jasmine.clock().tick(29 * 60_000 + 59_999);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-today-hero]')?.textContent).toContain('0,010 €/kWh');

    jasmine.clock().tick(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-today-hero]')?.textContent).toContain('0,020 €/kWh');

    const viewAtDestroy = fixture.componentInstance.view;
    fixture.destroy();
    jasmine.clock().tick(60_000);
    expect(fixture.componentInstance.view).toBe(viewAtDestroy);
  });
});

describe('TodayPriceComponent – platform guard', () => {
  const result: AvailableResult = {
    selector: 'today', resolvedDate: '2026-08-21', timeZone: 'Europe/Madrid',
    expectedIntervalCount: 1, receivedIntervalCount: 1, state: 'available',
    values: [{ startsAt: '2026-08-21T00:00:00+02:00', instant: '2026-08-20T22:00:00Z',
               utcOffsetMinutes: 120, valueEurMWh: 50 }]
  };

  it('does NOT schedule a refresh timer when platform is server', () => {
    const mockCdr = { markForCheck: jasmine.createSpy('markForCheck') } as unknown as ChangeDetectorRef;
    const serverComp = new TodayPriceComponent(mockCdr, 'server' as unknown as object);
    serverComp.result = result;
    serverComp.ngOnInit();
    // timer property stays undefined when platform is server (no window.setTimeout scheduled)
    expect((serverComp as any).timer).toBeUndefined();
    serverComp.ngOnDestroy();
  });

  it('schedules a refresh timer when platform is browser', () => {
    const mockCdr = { markForCheck: jasmine.createSpy('markForCheck') } as unknown as ChangeDetectorRef;
    const browserComp = new TodayPriceComponent(mockCdr, 'browser' as unknown as object);
    browserComp.result = result;
    browserComp.ngOnInit();
    // timer should be set to some numeric ID when platform is browser
    expect((browserComp as any).timer).toBeDefined();
    browserComp.ngOnDestroy();
  });
});
