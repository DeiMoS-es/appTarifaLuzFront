import { Component, Inject, OnDestroy, OnInit, Optional, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HistoricoService } from 'src/app/services/historico.service';
import { PrecioDiario, PriceZone } from 'src/app/interfaces/data';
import { ZoneService } from 'src/app/services/zone.service';
import { TimelineGap, buildTimeline, splitByDateMidpoint } from './historico-timeline';
import { Subscription } from 'rxjs';

type Range = 'semana' | 'mes' | 'anio';

@Component({
  selector: 'app-historico',
  templateUrl: './historico.component.html',
  styleUrls: ['./historico.component.css'],
  // ngSkipHydration: two incompatibilities with Angular 16 DOM reconciliation:
  // 1. showTooltipAtPoint() calls document.querySelector('.chart-area') directly
  //    (~line 274) — raw DOM access bypasses Angular's hydration bookkeeping and
  //    produces NG0500 node-not-found errors when the client tries to reconcile.
  // 2. The insight card uses [innerHTML]="insightSummary().text" (~line 85 of the
  //    template) — Angular 16 hydration cannot reconcile innerHTML-bound content.
  host: { ngSkipHydration: 'true' },
})
export class HistoricoComponent implements OnInit, OnDestroy {
  range: Range = 'semana';
  selectedZone: PriceZone;
  loading = false;
  /** Reloading for a new zone: the previous data stays visible, dimmed, until the new data arrives. */
  refreshing = false;
  /** Periods without records inside the shown range, on the real time axis. */
  gaps: TimelineGap[] = [];
  /** Days the backend reported as missing for the requested window (null when complete). */
  missingDays: number | null = null;
  private loadSubscription?: Subscription;
  private readonly zoneStore: ZoneService;
  error: string | null = null;
  values: PrecioDiario[] = [];

  // chart derived
  chartPath = '';
  chartAreaPath = '';
  chartPoints: { x: number; y: number; value: number; label: string; meta?: PrecioDiario }[] = [];
  // axis ticks
  chartXAxisTicks: { x: number; label: string }[] = [];
  chartYAxisTicks: { y: number; label: string }[] = [];
  // values to display in the list (newest first)
  displayValues: PrecioDiario[] = [];

  // tooltip state
  tooltipVisible = false;
  tooltipX = 0;
  tooltipY = 0;
  // structured meta for template rendering (avoid innerHTML)
  tooltipMeta: { dateText: string; avgText: string; minText: string; maxText: string } | null = null;
  tooltipArrowX = 0; // position of arrow inside tooltip (px)
  tooltipLocked = false; // tap-to-lock state
  currentTooltipPointIndex: number | null = null;

  // drilldown
  selectedWeekStart: string | null = null;
  selectedWeekDays: PrecioDiario[] | null = null;


  constructor(
    private historicoService: HistoricoService,
    @Inject(PLATFORM_ID) private platformId: object,
    @Optional() zoneService?: ZoneService
  ) {
    this.zoneStore = zoneService ?? new ZoneService(platformId, null);
    this.selectedZone = this.zoneStore.current;
  }

  ngOnDestroy(): void {
    this.loadSubscription?.unsubscribe();
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.load(this.range);
  }

  select(range: Range) {
    if (this.range === range) return;
    this.range = range;
    this.load(range);
  }

  changeZone(zone: PriceZone): void {
    if (this.selectedZone === zone) return;
    this.selectedZone = zone;
    this.zoneStore.set(zone);
    this.load(this.range, true);
  }

  private load(range: Range, keepCurrent = false) {
    this.loadSubscription?.unsubscribe();
    if (keepCurrent && !this.loading && !this.error && this.values.length > 0) {
      this.refreshing = true;
    } else {
      this.refreshing = false;
      this.loading = true;
      this.values = [];
    }
    this.error = null;
    const obs = range === 'semana' ? this.historicoService.getSemana(this.selectedZone)
      : range === 'mes' ? this.historicoService.getMes(this.selectedZone)
      : this.historicoService.getAnio(this.selectedZone);

    this.loadSubscription = obs.subscribe({
      next: resp => {
        try {
          this.values = resp.values || [];
          this.missingDays = resp.partial && typeof resp.metadata?.missingDays === 'number' && resp.metadata.missingDays > 0
            ? resp.metadata.missingDays : (resp.partial ? 0 : null);

          // keep chart data chronological (oldest -> newest)
          this.buildChart();

          // reverse a copy for list display so newest appears first
          this.displayValues = [...this.values].reverse();
          this.selectedWeekDays = null;
          this.selectedWeekStart = null;
        } catch (e) {
          // Ensure any rendering errors don't leave the UI stuck in loading
          // Log to console for debugging and surface a generic error to the user
          try { console.error('historico build error', e); } catch(e2) {}
          this.error = 'Error procesando datos históricos';
        } finally {
          this.loading = false;
          this.refreshing = false;
        }
      },
      error: err => {
        this.error = err?.message || 'No se pudieron cargar los datos históricos';
        this.loading = false;
        this.refreshing = false;
      }
    });
  }

  // Build the SVG chart on a real time axis: x follows the date, gaps are explicit, nothing is interpolated.
  private buildChart(): void {
    const width = 600; // viewBox width
    const height = 200; // viewBox height
    const padding = 30;
    this.gaps = [];
    if (this.values.length === 0) {
      this.chartPath = '';
      this.chartAreaPath = '';
      this.chartPoints = [];
      this.chartXAxisTicks = [];
      this.chartYAxisTicks = [];
      return;
    }

    const timeline = buildTimeline(this.values, this.range, { width, height, padding });
    this.chartPoints = timeline.points.map(p => ({ x: p.x, y: p.y, value: p.value, label: this.dayLabel(p.meta.fecha), meta: p.meta })) as any;
    this.gaps = timeline.gaps;

    if (timeline.min === null || timeline.max === null) {
      // No numeric data to draw
      this.chartPath = '';
      this.chartAreaPath = '';
      this.chartXAxisTicks = [];
      this.chartYAxisTicks = [];
      return;
    }

    // Smooth path per contiguous segment; the area is closed per segment so it never spans a gap.
    const segmentPath = (seg: { x: number; y: number }[]): string => seg.map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = seg[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `Q ${prev.x} ${prev.y} ${cx} ${(prev.y + p.y) / 2} T ${p.x} ${p.y}`;
    }).join(' ');
    this.chartPath = timeline.segments.map(segmentPath).join(' ');
    this.chartAreaPath = timeline.segments
      .filter(seg => seg.length > 1)
      .map(seg => `${segmentPath(seg)} L ${seg[seg.length - 1].x} ${height} L ${seg[0].x} ${height} Z`)
      .join(' ');

    // Y axis ticks: min, average of the available days, max (display cts)
    const min = timeline.min;
    const max = timeline.max;
    const avg = this.overallAverage() ?? (min + max) / 2;
    this.chartYAxisTicks = [min, avg, max].map(v => ({ y: timeline.yForValue(v), label: this.formatCurrency(v) }));

    // X axis ticks on the real time axis
    const xTicks: { x: number; label: string }[] = [];
    const firstFecha = timeline.points[0].meta.fecha;
    const lastFecha = timeline.points[timeline.points.length - 1].meta.fecha;
    if (this.range === 'anio') {
      // one tick per calendar month at the 1st of the month, including months without data
      const cursor = new Date(firstFecha + 'T00:00:00Z');
      cursor.setUTCDate(1);
      if (cursor.toISOString().slice(0, 10) < firstFecha) cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      while (cursor.toISOString().slice(0, 10) <= lastFecha) {
        const iso = cursor.toISOString().slice(0, 10);
        xTicks.push({ x: timeline.xForDate(iso), label: cursor.toLocaleDateString('es-ES', { month: 'short', timeZone: 'UTC' }).replace('.', '').slice(0, 3).toUpperCase() });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    } else if (this.range === 'mes') {
      // every ~5 days, plus the last day
      const step = Math.max(1, Math.floor(timeline.points.length / 6));
      for (let i = 0; i < timeline.points.length; i += step) {
        xTicks.push({ x: timeline.points[i].x, label: this.dayNumber(timeline.points[i].meta.fecha) });
      }
      const lastPoint = timeline.points[timeline.points.length - 1];
      if (xTicks[xTicks.length - 1]?.x !== lastPoint.x) xTicks.push({ x: lastPoint.x, label: this.dayNumber(lastPoint.meta.fecha) });
    } else {
      // semana: weekday name for each record
      for (const point of timeline.points) {
        const d = new Date(point.meta.fecha + 'T00:00:00');
        xTicks.push({ x: point.x, label: d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '').toUpperCase() });
      }
    }
    this.chartXAxisTicks = xTicks;
  }

  /** Backend-reported missing days, when it reports more than the gaps visible between records. */
  get extraMissingDays(): number | null {
    if (this.missingDays === null || this.missingDays === 0) return null;
    const visible = this.gaps.reduce((total, gap) => total + gap.days, 0);
    return this.missingDays > visible ? this.missingDays : null;
  }

  /** True when the shown period has days without data (gaps between records or reported by the backend). */
  get hasMissingData(): boolean {
    return this.gaps.length > 0 || this.missingDays !== null;
  }

  /** Short human date, e.g. "7 sep 2026". */
  gapDate(fecha: string): string {
    return new Date(fecha + 'T00:00:00Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('.', '');
  }

  // Tooltip helpers
  showTooltipAtPoint(point: { x: number; y: number; value: number; label: string; meta?: PrecioDiario }, ev: MouseEvent | TouchEvent) {
    // position relative to chart-area
    const chartEl = (document.querySelector('.chart-area') as HTMLElement);
    if (!chartEl) return;
    const rect = chartEl.getBoundingClientRect();
    let clientX = 0, clientY = 0;
    if (ev instanceof MouseEvent) { clientX = ev.clientX; clientY = ev.clientY; }
    else if ((ev as TouchEvent).touches && (ev as TouchEvent).touches.length) {
      clientX = (ev as TouchEvent).touches[0].clientX;
      clientY = (ev as TouchEvent).touches[0].clientY;
    }

    // Set initial tooltip position (above the pointer). We'll clamp after rendering.
    this.tooltipX = clientX - rect.left;
    this.tooltipY = clientY - rect.top - 40; // above pointer

    const meta = point.meta;
    const dateText = meta ? `${meta.fecha}` : '';
    const minText = meta && meta.minimo !== null ? `${(meta.minimo/10).toFixed(1)} cts` : '—';
    const maxText = meta && meta.maximo !== null ? `${(meta.maximo/10).toFixed(1)} cts` : '—';
    const avgText = meta && meta.media !== null ? `${(meta.media/10).toFixed(1)} cts` : '—';

    // populate structured meta for template rendering
    this.tooltipMeta = { dateText, avgText, minText, maxText };
    this.tooltipVisible = true;

    // remember which point triggered tooltip (index) to support tap-to-lock toggle
    this.currentTooltipPointIndex = this.chartPoints.indexOf(point);

    // Allow DOM to render the tooltip then clamp its position to the visible chart area and compute arrow position
    setTimeout(() => {
      const tt = chartEl.querySelector('.chart-tooltip') as HTMLElement | null;
      if (!tt) return;
      const ttRect = tt.getBoundingClientRect();
      const chartRect = chartEl.getBoundingClientRect();
      let tx = this.tooltipX;
      let ty = this.tooltipY;

      // If it overflows right edge, move left
      if (tx + ttRect.width > chartRect.width) tx = Math.max(8, chartRect.width - ttRect.width - 8);
      // If it overflows left edge, move right
      if (tx < 8) tx = 8;
      // Clamp vertically
      if (ty < 8) ty = 8;
      if (ty + ttRect.height > chartRect.height) ty = Math.max(8, chartRect.height - ttRect.height - 8);

      // Compute arrow position inside tooltip: targetX (relative to chart) - tooltipLeft
      const targetX = clientX - rect.left;
      let arrowX = targetX - tx;
      // keep arrow inside tooltip padding bounds
      const pad = 10;
      if (arrowX < pad) arrowX = pad;
      if (arrowX > ttRect.width - pad) arrowX = ttRect.width - pad;

      this.tooltipArrowX = arrowX;
      this.tooltipX = tx;
      this.tooltipY = ty;
    }, 0);
  }

  hideTooltip(force = false) {
    // hide only if not locked, unless force == true
    if (!force && this.tooltipLocked) return;
    this.tooltipVisible = false;
    this.tooltipMeta = null;
    this.currentTooltipPointIndex = null;
    this.tooltipLocked = false;
  }

  // Touch handler for tap-to-lock behavior
  onTouchPoint(point: { x: number; y: number; value: number; label: string; meta?: PrecioDiario }, ev: TouchEvent) {
    ev.preventDefault();
    const idx = this.chartPoints.indexOf(point);
    if (this.tooltipLocked && this.currentTooltipPointIndex === idx) {
      // toggle off
      this.tooltipLocked = false;
      this.hideTooltip(true);
      return;
    }
    // lock tooltip on tap
    this.tooltipLocked = true;
    this.currentTooltipPointIndex = idx;
    this.showTooltipAtPoint(point, ev);
  }

  async onPointClick(point: { x: number; y: number; value: number; label: string; meta?: PrecioDiario }) {
    if (!point.meta) return;
    // toggle selection
    const start = point.meta.fecha;
    if (this.selectedWeekStart === start) {
      this.selectedWeekStart = null;
      this.selectedWeekDays = null;
      return;
    }
    this.selectedWeekStart = start;
    try {
      const resp = await this.historicoService.getWeek(start, this.selectedZone).toPromise();
      this.selectedWeekDays = (resp && resp.values) ? resp.values : [];
    } catch (err) {
      this.selectedWeekDays = null;
    }
  }

  dayLabel(fecha: string): string {
    try {
      const d = new Date(fecha + 'T00:00:00');
      if (this.range === 'mes') {
        // For month range show numeric day for clarity
        return String(d.getDate());
      }
      if (this.range === 'anio') {
        // For year range show month abbreviation
        return d.toLocaleDateString('es-ES', { month: 'short' }).toUpperCase();
      }
      return d.toLocaleDateString('es-ES', { weekday: 'short' }).toUpperCase();
    } catch {
      return '';
    }
  }

  averageFor(values: PrecioDiario[]): number | null {
    const nums = values.map(v => v.media).filter(n => n !== null) as number[];
    if (nums.length === 0) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }

  insightSummary(): { title: string; text: string } {
    if (this.values.length < 2) {
      return {
        title: 'Resumen',
        text: 'No hay suficiente información para comparar tendencias.'
      };
    }

    const { previous, current } = splitByDateMidpoint(this.values);
    const previousAvg = this.averageFor(previous);
    const currentAvg = this.averageFor(current);

    if (previousAvg === null || currentAvg === null) {
      return {
        title: 'Resumen',
        text: 'Todavía no hay datos suficientes para comparar.'
      };
    }

    const delta = ((currentAvg - previousAvg) / previousAvg) * 100;
    const abs = Math.abs(delta);

    if (delta < -5) {
      return {
        title: 'Buen ritmo',
        text: `La media de ${this.range === 'semana' ? 'esta semana' : this.range === 'mes' ? 'este mes' : 'este año'} ha sido un <strong>${abs.toFixed(1)}% más barata</strong> que la anterior.`
      };
    }

    if (delta > 5) {
      return {
        title: 'Más cara',
        text: `La media de ${this.range === 'semana' ? 'esta semana' : this.range === 'mes' ? 'este mes' : 'este año'} ha sido un <strong>${abs.toFixed(1)}% más cara</strong> que la anterior.`
      };
    }

    return {
      title: 'Estable',
      text: `La media de ${this.range === 'semana' ? 'esta semana' : this.range === 'mes' ? 'este mes' : 'este año'} está <strong>muy cercana</strong> a la anterior (${abs.toFixed(1)}% de diferencia).`
    };
  }

  overallAverage(): number | null {
    return this.averageFor(this.values);
  }

  overallMin(): number | null {
    const nums = this.values.map(v => v.minimo).filter(n => n !== null) as number[];
    if (nums.length === 0) return null;
    return Math.min(...nums);
  }

  overallMax(): number | null {
    const nums = this.values.map(v => v.maximo).filter(n => n !== null) as number[];
    if (nums.length === 0) return null;
    return Math.max(...nums);
  }

  formatCurrency(value: number | null): string {
    if (value === null) return '—';
    // Convert to cts/kWh and round to nearest integer for axis readability (opción A)
    const cts = value / 10;
    return `${Math.round(cts)} cts`;
  }

  // helpers for list: weekday name and day number
  dayNumber(fecha: string): string {
    const d = new Date(fecha + 'T00:00:00');
    return String(d.getDate());
  }

  private statusThreshold = 0.05; // 5%

  // Determine status based on overall average and thresholds
  dayStatus(v: PrecioDiario): 'barato' | 'normal' | 'caro' {
    const avg = this.overallAverage();
    if (avg === null || v.media === null) return 'normal';
    const val = v.media;
    if (val <= avg * (1 - this.statusThreshold)) return 'barato';
    if (val >= avg * (1 + this.statusThreshold)) return 'caro';
    return 'normal';
  }

  statusColorFor(v: PrecioDiario): string {
    const status = this.dayStatus(v);
    if (status === 'barato') return '#36B37E'; // green
    if (status === 'caro') return '#FF4D4F'; // red
    return '#1E90FF'; // blue for normal
  }

  statusLabel(v: PrecioDiario): string {
    const status = this.dayStatus(v);
    if (status === 'barato') return 'Barato';
    if (status === 'caro') return 'Caro';
    return 'Normal';
  }

  // Helper usado desde plantilla para comprobar si p.y es un número finito
  isFiniteNumber(x: any): boolean {
    return typeof x === 'number' && isFinite(x);
  }

}
