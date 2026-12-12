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
      .toEqual(['Península', 'Canarias', 'Baleares', 'Ceuta', 'Melilla']);
    expect(select.value).toBe('peninsular');
  });

  it('reflects a new zone input', () => {
    fixture.componentRef.setInput('zone', 'melilla');
    fixture.detectChanges();
    expect((host.querySelector('select') as HTMLSelectElement).value).toBe('melilla');
  });

  it('emits zoneChange with the chosen zone', () => {
    const emitted: string[] = [];
    fixture.componentInstance.zoneChange.subscribe(zone => emitted.push(zone));
    const select = host.querySelector('select') as HTMLSelectElement;
    select.value = 'canarias';
    select.dispatchEvent(new Event('change'));
    expect(emitted).toEqual(['canarias']);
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

  it('keeps "Península" fully visible at 360px', () => {
    host.style.display = 'block';
    host.style.width = '328px';
    fixture.detectChanges();
    const select = host.querySelector('select') as HTMLSelectElement;
    expect(select.scrollWidth).toBeLessThanOrEqual(select.clientWidth + 1);
    expect(select.getBoundingClientRect().right).toBeLessThanOrEqual(host.getBoundingClientRect().right + 0.5);
  });
});
