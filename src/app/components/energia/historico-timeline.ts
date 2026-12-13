import { PrecioDiario } from 'src/app/interfaces/data';

export type HistoricoRange = 'semana' | 'mes' | 'anio';

export interface TimelinePoint {
  readonly x: number;
  /** null when the day has no numeric media: nothing is drawn for it. */
  readonly y: number | null;
  readonly value: number | null;
  readonly meta: PrecioDiario;
}

export interface TimelineGap {
  /** First day without data (YYYY-MM-DD). */
  readonly from: string;
  /** Last day without data (YYYY-MM-DD). */
  readonly to: string;
  readonly days: number;
  readonly x1: number;
  readonly x2: number;
}

export interface Timeline {
  readonly points: TimelinePoint[];
  /** Contiguous runs of drawable points; a line is never drawn across a gap or a missing value. */
  readonly segments: { x: number; y: number }[][];
  readonly gaps: TimelineGap[];
  readonly min: number | null;
  readonly max: number | null;
  xForDate(fecha: string): number;
  yForValue(value: number): number;
}

const DAY_MS = 86_400_000;

/** Days covered by each record: the annual range returns weekly buckets keyed by their first day. */
export function bucketDays(range: HistoricoRange): number {
  return range === 'anio' ? 7 : 1;
}

function dayNumber(fecha: string): number {
  return Math.round(Date.parse(`${fecha}T00:00:00Z`) / DAY_MS);
}

function isoFromDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

function isFiniteValue(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Lays the history out on a real time axis: x is proportional to the date, days without
 * records become explicit gaps, and only real numeric values are drawn (no interpolation).
 */
export function buildTimeline(
  input: readonly PrecioDiario[],
  range: HistoricoRange,
  geometry: { width: number; height: number; padding: number }
): Timeline {
  const { width, height, padding } = geometry;
  const values = [...input].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const first = values.length ? dayNumber(values[0].fecha) : 0;
  const last = values.length ? dayNumber(values[values.length - 1].fecha) : 0;
  const spanDays = last - first;

  const xForDate = (fecha: string): number => {
    if (spanDays <= 0) return width / 2;
    return padding + ((dayNumber(fecha) - first) / spanDays) * (width - padding * 2);
  };

  const numbers = values.map(v => v.media).filter(isFiniteValue);
  const min = numbers.length ? Math.min(...numbers) : null;
  const max = numbers.length ? Math.max(...numbers) : null;
  const span = min !== null && max !== null ? (max - min || 1) : 1;
  const yForValue = (value: number): number =>
    padding + (1 - (value - (min ?? 0)) / span) * (height - padding * 2);

  const points: TimelinePoint[] = values.map(meta => ({
    x: xForDate(meta.fecha),
    y: isFiniteValue(meta.media) ? yForValue(meta.media) : null,
    value: meta.media,
    meta,
  }));

  const step = bucketDays(range);
  const gaps: TimelineGap[] = [];
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];

  points.forEach((point, index) => {
    if (index > 0) {
      const previous = points[index - 1];
      const distance = dayNumber(point.meta.fecha) - dayNumber(previous.meta.fecha);
      if (distance > step) {
        const fromDay = dayNumber(previous.meta.fecha) + step;
        const toDay = dayNumber(point.meta.fecha) - 1;
        gaps.push({
          from: isoFromDayNumber(fromDay),
          to: isoFromDayNumber(toDay),
          days: toDay - fromDay + 1,
          x1: xForDate(isoFromDayNumber(fromDay)),
          x2: point.x,
        });
        if (current.length) segments.push(current);
        current = [];
      }
    }
    if (point.y === null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push({ x: point.x, y: point.y });
    }
  });
  if (current.length) segments.push(current);

  return { points, segments, gaps, min, max, xForDate, yForValue };
}

/** Splits records into the first and second half of the real date range (for period comparisons). */
export function splitByDateMidpoint(input: readonly PrecioDiario[]): { previous: PrecioDiario[]; current: PrecioDiario[] } {
  const values = [...input].sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (values.length < 2) return { previous: [], current: values };
  const mid = (dayNumber(values[0].fecha) + dayNumber(values[values.length - 1].fecha)) / 2;
  return {
    previous: values.filter(v => dayNumber(v.fecha) < mid),
    current: values.filter(v => dayNumber(v.fecha) >= mid),
  };
}
