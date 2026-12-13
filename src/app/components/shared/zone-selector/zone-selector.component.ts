import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PriceZone } from 'src/app/interfaces/data';
import { PRICE_ZONES, isZoneAvailable, zoneLabel } from 'src/app/services/zone.service';
import { IconComponent } from '../icon/icon.component';

/**
 * Zone chip: a native <select> styled as a rounded chip with a map pin and a chevron.
 * Native select keeps the platform picker on mobile (bottom sheet / wheel) and full
 * keyboard and screen-reader support for free.
 */
@Component({
  selector: 'app-zone-selector',
  standalone: true,
  imports: [CommonModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="sr-only" [attr.for]="controlId">Zona</label>
    <span class="zone-chip">
      <span class="zone-icon" aria-hidden="true"><app-icon name="map-pin"></app-icon></span>
      <span class="zone-current" data-zone-current aria-hidden="true">{{ label(zone) }}</span>
      <span class="zone-icon" aria-hidden="true"><app-icon name="chevron-down"></app-icon></span>
      <select [id]="controlId" class="zone-select" (change)="onChange($any($event.target).value)">
        <option *ngFor="let option of zones" [value]="option" [selected]="option === zone" [disabled]="!available(option)">{{ label(option) }}{{ available(option) ? '' : ' (próximamente)' }}</option>
      </select>
    </span>
  `,
  styles: [`
    :host { display: inline-flex; max-width: 100%; }
    /* The chip is sized by the visible zone name; the native select sits on top of it,
       transparent, so a tap anywhere opens the platform picker and keyboard/screen-reader
       support stays native. A native select alone would take the width of its longest option. */
    .zone-chip {
      position: relative; display: inline-flex; align-items: center; gap: 0.5rem;
      box-sizing: border-box; min-height: 44px; max-width: 100%;
      padding: 0 0.85rem 0 0.9rem; border-radius: 9999px;
      background: #e0f2fe; color: #073f78;
      font-size: 16px; font-weight: 600; line-height: 1.25;
    }
    .zone-chip:hover { background: #bae6fd; }
    .zone-chip:has(.zone-select:focus-visible) { outline: 3px solid #073f78; outline-offset: 2px; }
    .zone-current { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .zone-icon { display: inline-flex; flex: none; width: 1.125rem; height: 1.125rem; }
    .zone-icon app-icon { width: 100%; height: 100%; }
    .zone-select {
      -webkit-appearance: none; appearance: none;
      position: absolute; inset: 0; width: 100%; height: 100%;
      margin: 0; padding: 0; border: 0; border-radius: 9999px;
      opacity: 0; cursor: pointer;
      font: inherit; font-size: 16px; color: #073f78; background: transparent;
    }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
  `]
})
export class ZoneSelectorComponent {
  @Input({ required: true }) controlId!: string;
  @Input() zone: PriceZone = 'peninsular';
  @Output() readonly zoneChange = new EventEmitter<PriceZone>();

  readonly zones = PRICE_ZONES;

  label(zone: PriceZone): string {
    return zoneLabel(zone);
  }

  available(zone: PriceZone): boolean {
    return isZoneAvailable(zone);
  }

  onChange(value: string): void {
    if ((PRICE_ZONES as readonly string[]).includes(value) && isZoneAvailable(value as PriceZone)) {
      this.zoneChange.emit(value as PriceZone);
    }
  }
}
