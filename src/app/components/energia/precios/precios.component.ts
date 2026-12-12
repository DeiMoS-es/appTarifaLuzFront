import { Component, Inject, Input, OnDestroy, OnInit, Optional, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { PreciosService } from 'src/app/services/precios.service';
import { AvailableResult, DayPriceResult, DaySelector, FailureResult, PriceZone, UnavailableResult } from 'src/app/interfaces/data';
import { Subscription } from 'rxjs';
import { buildPriceChartPoints, PriceChartPoint } from './price-chart';
import { ZoneService, zoneLabel } from 'src/app/services/zone.service';

type LoadedDayViewModel = {
  [State in DayPriceResult['state']]: {
    readonly selector: DaySelector;
    readonly state: State;
    readonly result: Extract<DayPriceResult, { state: State }>;
  }
}[DayPriceResult['state']];

export type DayViewModel = LoadedDayViewModel | {
  readonly selector: DaySelector;
  readonly state: 'loading';
  readonly result: null;
};

interface PriceSummary {
  readonly minimum: string;
  readonly maximum: string;
  readonly average: string;
  readonly bestHour: string;
}

@Component({
  selector: 'app-precios',
  templateUrl: './precios.component.html',
  styleUrls: ['./precios.component.css'],
})
export class PreciosComponent implements OnInit, OnDestroy {
  @Input() selectedDay: DaySelector = 'today';
  selectedZone: PriceZone;
  /** Days being reloaded for a new zone: the previous data stays visible, dimmed, until the new data arrives. */
  readonly refreshing: Record<DaySelector, boolean> = { today: false, tomorrow: false };
  todayDay: DayViewModel = this.loadingDay('today');
  tomorrowDay: DayViewModel = this.loadingDay('tomorrow');
  private readonly daySubscriptions: Partial<Record<DaySelector, Subscription>> = {};
  private routeParamSubscription?: Subscription;

  constructor(
    private preciosService: PreciosService,
    @Inject(PLATFORM_ID) private platformId: object,
    @Optional() private route?: ActivatedRoute,
    @Optional() zoneService?: ZoneService
  ) {
    this.zoneStore = zoneService ?? new ZoneService(platformId, null);
    this.selectedZone = this.zoneStore.current;
  }

  private readonly zoneStore: ZoneService;

  get selectedZoneLabel(): string {
    return zoneLabel(this.selectedZone);
  }

  ngOnInit() {
    this.routeParamSubscription = this.route?.paramMap.subscribe(params => {
      const selectedDay = params.get('selectedDay');
      if (selectedDay === 'today' || selectedDay === 'tomorrow') this.selectedDay = selectedDay;
    });
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadDay('today');
    this.loadDay('tomorrow');
  }

  retry(selector: DaySelector): void {
    this.loadDay(selector);
  }

  changeZone(zone: PriceZone): void {
    if (this.selectedZone === zone) return;
    this.selectedZone = zone;
    this.zoneStore.set(zone);
    this.loadDay('today', true);
    this.loadDay('tomorrow', true);
  }

  ngOnDestroy(): void {
    this.daySubscriptions.today?.unsubscribe();
    this.daySubscriptions.tomorrow?.unsubscribe();
    this.routeParamSubscription?.unsubscribe();
  }

  private loadDay(selector: DaySelector, keepCurrent = false): void {
    this.daySubscriptions[selector]?.unsubscribe();
    const current = selector === 'today' ? this.todayDay : this.tomorrowDay;
    if (keepCurrent && current.state !== 'loading') {
      this.refreshing[selector] = true;
    } else {
      this.refreshing[selector] = false;
      this.setDay(selector, this.loadingDay(selector));
    }
    this.daySubscriptions[selector] = this.preciosService.getPrecios(selector, this.selectedZone).subscribe({
      next: result => {
        const typedResult = result as unknown as DayPriceResult;
        this.refreshing[selector] = false;
        this.setDay(selector, this.loadedDay(selector, typedResult));
      },
      error: response => {
        const failure = this.failureFrom(response, selector);
        this.refreshing[selector] = false;
        this.setDay(selector, this.loadedDay(selector, failure));
      }
    });
  }

  private failureFrom(response: unknown, selector: DaySelector): FailureResult {
    if (typeof response === 'object' && response !== null && 'error' in response
      && this.isFailureResult(response.error)) {
      return response.error;
    }

    return {
      selector, resolvedDate: '', timeZone: 'Europe/Madrid',
      expectedIntervalCount: 0, receivedIntervalCount: 0,
      state: 'failure', values: [], retryable: true,
      error: { code: 'transport', message: 'Unable to load electricity prices.' }
    };
  }

  private isFailureResult(result: unknown): result is FailureResult {
    if (typeof result !== 'object' || result === null) return false;
    const failure = result as Partial<FailureResult>;
    return failure.state === 'failure' && (failure.selector === 'today' || failure.selector === 'tomorrow')
      && typeof failure.resolvedDate === 'string' && failure.timeZone === 'Europe/Madrid'
      && typeof failure.expectedIntervalCount === 'number' && typeof failure.receivedIntervalCount === 'number'
      && Array.isArray(failure.values) && failure.values.length === 0 && typeof failure.retryable === 'boolean'
      && typeof failure.error === 'object' && failure.error !== null
      && ['transport', 'timeout', 'provider', 'malformed_payload'].includes(failure.error.code)
      && typeof failure.error.message === 'string';
  }

  private loadingDay(selector: DaySelector): DayViewModel {
    return { selector, state: 'loading', result: null };
  }

  private loadedDay(selector: DaySelector, result: DayPriceResult): LoadedDayViewModel {
    switch (result.state) {
      case 'available':
        return { selector, state: result.state, result };
      case 'unavailable':
        return { selector, state: result.state, result };
      case 'incomplete':
        return { selector, state: result.state, result };
      case 'empty':
        return { selector, state: result.state, result };
      case 'failure':
        return { selector, state: result.state, result };
    }
  }

  private setDay(selector: DaySelector, day: DayViewModel): void {
    if (selector === 'today') {
      this.todayDay = day;
      return;
    }

    this.tomorrowDay = day;
  }

  availableResult(day: DayViewModel): AvailableResult | null {
    return day.state === 'available' ? day.result : null;
  }

  unavailableResult(day: DayViewModel): UnavailableResult | null {
    return day.state === 'unavailable' ? day.result : null;
  }

  chartPoints(result: AvailableResult): PriceChartPoint[] {
    return buildPriceChartPoints(result.values);
  }

  priceSummary(result: AvailableResult): PriceSummary {
    const points = this.chartPoints(result);
    const prices = points.map(point => point.valueEurMWh);
    const minimum = Math.min(...prices);
    const maximum = Math.max(...prices);
    const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
    const bestHour = points.find(point => point.valueEurMWh === minimum)?.label ?? '';
    return {
      minimum: this.formatPrice(minimum), maximum: this.formatPrice(maximum),
      average: this.formatPrice(average), bestHour
    };
  }

  trackPoint(_: number, point: PriceChartPoint): string {
    return point.key;
  }

  isCurrent(selector: DaySelector, point: PriceChartPoint): boolean {
    const startsAt = Date.parse(point.key);
    return selector === 'today' && startsAt <= Date.now() && Date.now() < startsAt + 60 * 60 * 1000;
  }

  minimumPrice(result: AvailableResult): number {
    const minimum = Math.min(...result.values.map(value => value.valueEurMWh));
    const maximum = Math.max(...result.values.map(value => value.valueEurMWh));
    return minimum === maximum ? Math.min(0, minimum) : minimum;
  }

  maximumPrice(result: AvailableResult): number {
    const minimum = Math.min(...result.values.map(value => value.valueEurMWh));
    const maximum = Math.max(...result.values.map(value => value.valueEurMWh));
    return minimum === maximum ? (maximum === 0 ? 1 : Math.max(0, maximum)) : maximum;
  }

  barHeight(value: number, result: AvailableResult): number {
    const minimum = this.minimumPrice(result);
    return (value - minimum) / (this.maximumPrice(result) - minimum) * 100;
  }

  private formatPrice(valueEurMWh: number): string {
    return (valueEurMWh / 1000).toLocaleString('es-ES', {
      minimumFractionDigits: 3, maximumFractionDigits: 3
    });
  }
}
