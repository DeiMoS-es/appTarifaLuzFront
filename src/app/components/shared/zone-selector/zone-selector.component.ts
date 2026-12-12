import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PriceZone } from 'src/app/interfaces/data';
import { PRICE_ZONES, zoneLabel } from 'src/app/services/zone.service';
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
      <span class="zone-icon zone-pin" aria-hidden="true"><app-icon name="map-pin"></app-icon></span>
      <select [id]="controlId" class="zone-select" (change)="onChange($any($event.target).value)">
        <option *ngFor="let option of zones" [value]="option" [selected]="option === zone">{{ label(option) }}</option>
      </select>
      <span class="zone-icon zone-chevron" aria-hidden="true"><app-icon name="chevron-down"></app-icon></span>
    </span>
  `,
  styles: [`
    :host { display: inline-flex; max-width: 100%; }
    .zone-chip { position: relative; display: inline-flex; align-items: center; max-width: 100%; }
    .zone-select {
      -webkit-appearance: none; appearance: none;
      box-sizing: border-box; min-height: 44px; max-width: 100%;
      margin: 0; padding: 0 2.25rem 0 2.5rem;
      border: 0; border-radius: 9999px;
      background: #e0f2fe; color: #073f78;
      font: inherit; font-size: 16px; font-weight: 600; line-height: 44px;
      cursor: pointer;
    }
    .zone-select:hover { background: #bae6fd; }
    .zone-select:focus-visible { outline: 3px solid #073f78; outline-offset: 2px; }
    .zone-icon { position: absolute; top: 50%; display: inline-flex; width: 1.125rem; height: 1.125rem; transform: translateY(-50%); color: #073f78; pointer-events: none; }
    .zone-icon app-icon { width: 100%; height: 100%; }
    .zone-pin { left: 0.9rem; }
    .zone-chevron { right: 0.85rem; }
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

  onChange(value: string): void {
    if ((PRICE_ZONES as readonly string[]).includes(value)) this.zoneChange.emit(value as PriceZone);
  }
}
