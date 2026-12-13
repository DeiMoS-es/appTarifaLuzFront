import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, InjectionToken, PLATFORM_ID, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { PriceZone } from '../interfaces/data';

export const ZONE_STORAGE_KEY = 'tarifaLuz.zone';

/** Storage used to remember the zone. `null` keeps it in memory only. Defaults to localStorage in the browser. */
export const ZONE_STORAGE = new InjectionToken<Storage | null>('ZONE_STORAGE', {
  providedIn: 'root',
  factory: () => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return null;
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null; // Access to localStorage can throw when site data is blocked.
    }
  },
});

export const PRICE_ZONES: readonly PriceZone[] = ['peninsular', 'canarias', 'baleares', 'ceuta', 'melilla'];

/**
 * Zones with a real data source today. REE's precios-mercados-tiempo-real widget only serves the
 * peninsular system (other geo_limit values return HTTP 400), so the rest are shown as "próximamente".
 */
export const AVAILABLE_ZONES: readonly PriceZone[] = ['peninsular'];

export function isZoneAvailable(zone: PriceZone): boolean {
  return AVAILABLE_ZONES.includes(zone);
}

const LABELS: Record<PriceZone, string> = {
  peninsular: 'Península',
  canarias: 'Canarias',
  baleares: 'Baleares',
  ceuta: 'Ceuta',
  melilla: 'Melilla',
};

export function zoneLabel(zone: PriceZone): string {
  return LABELS[zone];
}

function isPriceZone(value: unknown): value is PriceZone {
  return typeof value === 'string' && (PRICE_ZONES as readonly string[]).includes(value);
}

/** Selected price zone shared by Hoy, Mañana and Histórico, remembered across visits. */
@Injectable({ providedIn: 'root' })
export class ZoneService {
  private readonly storage: Storage | null;
  private readonly subject: BehaviorSubject<PriceZone>;
  readonly zone$: Observable<PriceZone>;

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    @Inject(ZONE_STORAGE) storage: Storage | null
  ) {
    this.storage = isPlatformBrowser(platformId) ? storage : null;
    this.subject = new BehaviorSubject<PriceZone>(this.read());
    this.zone$ = this.subject.asObservable();
  }

  get current(): PriceZone {
    return this.subject.value;
  }

  set(zone: PriceZone): void {
    if (!isPriceZone(zone) || zone === this.current) return;
    this.subject.next(zone);
    try {
      this.storage?.setItem(ZONE_STORAGE_KEY, zone);
    } catch {
      // Storage blocked or full (private mode, quotas): keep the in-memory choice.
    }
  }

  private read(): PriceZone {
    try {
      const stored = this.storage?.getItem(ZONE_STORAGE_KEY);
      return isPriceZone(stored) && isZoneAvailable(stored) ? stored : 'peninsular';
    } catch {
      return 'peninsular';
    }
  }
}
