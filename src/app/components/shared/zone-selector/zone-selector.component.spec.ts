import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ZoneSelectorComponent } from './zone-selector.component';

describe('ZoneSelectorComponent', () => {
  let fixture: ComponentFixture<ZoneSelectorComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ZoneSelectorComponent] }).compileComponents();
    fixture = TestBed.createComponent(ZoneSelectorComponent);
    fixture.componentRef.setInput('controlId', 'price-zone');
    fixture.componentRef.setInput('zone', 'peninsular');
    fixture.detectChanges();
    host = fixture.nativeElement;
  });

  it('renders a native select labelled "Zona" with the five zones and the current one selected', () => {
    const select = host.querySelector('select#price-zone') as HTMLSelectElement;
    const label = host.querySelector('label[for="price-zone"]') as HTMLLabelElement;
    expect(select).not.toBeNull();
    expect(label.textContent?.trim()).toBe('Zona');
    expect(Array.from(select.options).map(option => option.textContent?.trim()))
      .toEqual(['Península', 'Canarias (próximamente)', 'Baleares (próximamente)', 'Ceuta (próximamente)', 'Melilla (próximamente)']);
    expect(Array.from(select.options).map(option => option.disabled)).toEqual([false, true, true, true, true]);
    expect(select.value).toBe('peninsular');
  });

  it('reflects a new zone input', () => {
    fixture.componentRef.setInput('zone', 'melilla');
    fixture.detectChanges();
    expect((host.querySelector('select') as HTMLSelectElement).value).toBe('melilla');
  });

  it('emits zoneChange only for zones with data', () => {
    const emitted: string[] = [];
    fixture.componentInstance.zoneChange.subscribe(zone => emitted.push(zone));
    fixture.componentInstance.onChange('canarias');
    fixture.componentInstance.onChange('peninsular');
    expect(emitted).toEqual(['peninsular']);
  });

  it('is a touch-friendly chip: 16px text, at least 44px tall, decorative icons hidden from assistive tech', () => {
    const select = host.querySelector('select') as HTMLSelectElement;
    const style = getComputedStyle(select);
    expect(parseFloat(style.fontSize)).toBeGreaterThanOrEqual(16);
    expect(style.appearance === 'none' || (style as unknown as Record<string, string>)['webkitAppearance'] === 'none').toBeTrue();
    expect(select.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    const icons = Array.from(host.querySelectorAll('app-icon'));
    expect(icons.length).toBe(2);
    icons.forEach(icon => expect(icon.closest('[aria-hidden="true"]')).not.toBeNull());
  });

  it('sizes the chip to the current zone name, not to the longest option', () => {
    host.style.display = 'block';
    host.style.width = '328px';
    fixture.detectChanges();
    const chip = (host.querySelector('.zone-chip') as HTMLElement).getBoundingClientRect();
    const current = host.querySelector('[data-zone-current]') as HTMLElement;
    expect(current.textContent?.trim()).toBe('Península');
    const text = current.getBoundingClientRect();
    // pin + paddings + chevron leave room for ~5rem around the text; no long empty gap.
    expect(chip.width - text.width).toBeLessThan(90);
    expect(chip.right).toBeLessThanOrEqual(host.getBoundingClientRect().right + 0.5);
    expect(current.scrollWidth).toBeLessThanOrEqual(current.clientWidth + 1);
  });

  it('keeps the native select covering the whole chip so any tap opens the picker', () => {
    const chip = (host.querySelector('.zone-chip') as HTMLElement).getBoundingClientRect();
    const select = (host.querySelector('select') as HTMLSelectElement).getBoundingClientRect();
    expect(Math.abs(select.width - chip.width)).toBeLessThan(1);
    expect(Math.abs(select.height - chip.height)).toBeLessThan(1);
  });
});
