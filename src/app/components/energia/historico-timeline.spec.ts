import { PrecioDiario } from 'src/app/interfaces/data';
import { buildTimeline, splitByDateMidpoint } from './historico-timeline';

const day = (fecha: string, media: number | null = 100): PrecioDiario => ({ fecha, media, minimo: media, maximo: media });
const geometry = { width: 600, height: 200, padding: 30 };

describe('buildTimeline', () => {
  it('places points by real date, not by position', () => {
    const t = buildTimeline([day('2026-08-24'), day('2026-08-31'), day('2026-11-09'), day('2026-11-16')], 'anio', geometry);
    const xs = t.points.map(p => p.x);
    expect(xs[0]).toBe(30);
    expect(xs[3]).toBe(570);
    // 7 days vs 70 days: the gap must take ~10x the horizontal space of a normal week
    expect((xs[2] - xs[1]) / (xs[1] - xs[0])).toBeCloseTo(10, 5);
  });

  it('detects a gap larger than the expected step and reports its real dates', () => {
    const t = buildTimeline([day('2026-08-24'), day('2026-08-31'), day('2026-11-09'), day('2026-11-16')], 'anio', geometry);
    expect(t.gaps.length).toBe(1);
    expect(t.gaps[0].from).toBe('2026-09-07'); // the 31 Aug weekly bucket covers up to 6 Sep
    expect(t.gaps[0].to).toBe('2026-11-08');
    expect(t.gaps[0].days).toBe(63);
    expect(t.gaps[0].x1).toBeGreaterThan(t.points[1].x);
    expect(t.gaps[0].x2).toBe(t.points[2].x);
  });

  it('uses a 1-day step for week and month ranges', () => {
    const t = buildTimeline([day('2026-12-01'), day('2026-12-02'), day('2026-12-05')], 'mes', geometry);
    expect(t.gaps.map(g => [g.from, g.to, g.days])).toEqual([['2026-12-03', '2026-12-04', 2]]);
  });

  it('never draws a line across a gap or a missing value', () => {
    const t = buildTimeline([day('2026-12-01'), day('2026-12-02'), day('2026-12-05'), day('2026-12-06', null), day('2026-12-07'), day('2026-12-08')], 'mes', geometry);
    expect(t.segments.map(s => s.length)).toEqual([2, 1, 2]);
    expect(t.points[3].y).toBeNull();
  });

  it('does not invent values: every drawn point comes from a real numeric media', () => {
    const values = [day('2026-12-01', 120), day('2026-12-04', 80)];
    const t = buildTimeline(values, 'semana', geometry);
    const drawn = t.segments.flat();
    expect(drawn.length).toBe(2);
    expect(t.points.map(p => p.value)).toEqual([120, 80]);
  });

  it('sorts unsorted input by date and handles a single day', () => {
    const t = buildTimeline([day('2026-12-03'), day('2026-12-01')], 'semana', geometry);
    expect(t.points.map(p => p.meta.fecha)).toEqual(['2026-12-01', '2026-12-03']);
    const single = buildTimeline([day('2026-12-03')], 'semana', geometry);
    expect(single.points[0].x).toBe(300);
    expect(single.gaps).toEqual([]);
  });

  it('maps any date inside the range to its x position', () => {
    const t = buildTimeline([day('2026-01-01'), day('2026-01-11')], 'mes', geometry);
    expect(t.xForDate('2026-01-06')).toBe(300);
  });
});

describe('splitByDateMidpoint', () => {
  it('splits by the midpoint of the real date range, not by count', () => {
    const values = [day('2026-01-01'), day('2026-01-02'), day('2026-01-03'), day('2026-03-01')];
    const { previous, current } = splitByDateMidpoint(values);
    expect(previous.map(v => v.fecha)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(current.map(v => v.fecha)).toEqual(['2026-03-01']);
  });
});
