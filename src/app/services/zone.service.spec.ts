import { TestBed } from '@angular/core/testing';
import { AVAILABLE_ZONES, ZONE_STORAGE_KEY, ZoneService, isZoneAvailable, zoneLabel } from './zone.service';

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.has(key) ? this.data.get(key)! : null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

describe('ZoneService', () => {
  it('defaults to peninsular when nothing is stored', () => {
    const service = new ZoneService('browser' as unknown as object, new MemoryStorage() as unknown as Storage);
    expect(service.current).toBe('peninsular');
  });

  it('restores a stored zone that has data', () => {
    const storage = new MemoryStorage();
    storage.setItem(ZONE_STORAGE_KEY, 'peninsular');
    const service = new ZoneService('browser' as unknown as object, storage as unknown as Storage);
    expect(service.current).toBe('peninsular');
  });

  it('falls back to peninsular for a stored zone without a data source yet', () => {
    const storage = new MemoryStorage();
    storage.setItem(ZONE_STORAGE_KEY, 'canarias');
    const service = new ZoneService('browser' as unknown as object, storage as unknown as Storage);
    expect(service.current).toBe('peninsular');
  });

  it('only peninsular has a data source today', () => {
    expect(AVAILABLE_ZONES).toEqual(['peninsular']);
    expect(isZoneAvailable('peninsular')).toBeTrue();
    for (const zone of ['canarias', 'baleares', 'ceuta', 'melilla'] as const) expect(isZoneAvailable(zone)).toBeFalse();
  });

  it('ignores an unknown stored value', () => {
    const storage = new MemoryStorage();
    storage.setItem(ZONE_STORAGE_KEY, 'atlantida');
    const service = new ZoneService('browser' as unknown as object, storage as unknown as Storage);
    expect(service.current).toBe('peninsular');
  });

  it('persists the chosen zone and emits it', () => {
    const storage = new MemoryStorage();
    const service = new ZoneService('browser' as unknown as object, storage as unknown as Storage);
    const seen: string[] = [];
    service.zone$.subscribe(zone => seen.push(zone));

    service.set('baleares');

    expect(service.current).toBe('baleares');
    expect(storage.getItem(ZONE_STORAGE_KEY)).toBe('baleares');
    expect(seen).toEqual(['peninsular', 'baleares']);
  });

  it('keeps working when storage throws on read and write', () => {
    const throwing = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    } as unknown as Storage;
    const service = new ZoneService('browser' as unknown as object, throwing);

    expect(service.current).toBe('peninsular');
    expect(() => service.set('ceuta')).not.toThrow();
    expect(service.current).toBe('ceuta');
  });

  it('never touches storage on the server', () => {
    const storage = jasmine.createSpyObj<Storage>('storage', ['getItem', 'setItem']);
    const service = new ZoneService('server' as unknown as object, storage);
    service.set('melilla');
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(service.current).toBe('melilla');
  });

  it('works memory-only when storage is null', () => {
    const service = new ZoneService('browser' as unknown as object, null);
    service.set('canarias');
    expect(service.current).toBe('canarias');
  });

  it('labels every zone in Spanish', () => {
    expect(zoneLabel('peninsular')).toBe('Península');
    expect(zoneLabel('canarias')).toBe('Canarias');
    expect(zoneLabel('baleares')).toBe('Baleares');
    expect(zoneLabel('ceuta')).toBe('Ceuta');
    expect(zoneLabel('melilla')).toBe('Melilla');
  });

  describe('through dependency injection, as the app uses it', () => {
    afterEach(() => localStorage.removeItem(ZONE_STORAGE_KEY));

    it('remembers the zone in localStorage when no storage is provided explicitly', () => {
      localStorage.removeItem(ZONE_STORAGE_KEY);
      TestBed.configureTestingModule({});
      TestBed.inject(ZoneService).set('canarias');
      expect(localStorage.getItem(ZONE_STORAGE_KEY)).toBe('canarias');
    });

    it('reads the zone saved in localStorage on a new visit (unavailable zones fall back to peninsular)', () => {
      localStorage.setItem(ZONE_STORAGE_KEY, 'peninsular');
      TestBed.configureTestingModule({});
      expect(TestBed.inject(ZoneService).current).toBe('peninsular');
      TestBed.resetTestingModule();
      localStorage.setItem(ZONE_STORAGE_KEY, 'melilla');
      TestBed.configureTestingModule({});
      expect(TestBed.inject(ZoneService).current).toBe('peninsular');
    });
  });
});
