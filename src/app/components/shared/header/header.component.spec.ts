import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  it('shows the "próximamente" settings and profile buttons as visibly disabled', async () => {
    await TestBed.configureTestingModule({ imports: [HeaderComponent, RouterTestingModule] }).compileComponents();
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')) as HTMLButtonElement[];
    const comingSoon = buttons.filter(button => /próximamente/.test(button.getAttribute('aria-label') || ''));

    expect(comingSoon.length).toBe(2);
    for (const button of comingSoon) {
      expect(button.disabled).toBeTrue();
      expect(parseFloat(getComputedStyle(button).opacity)).toBeLessThan(1);
      expect(getComputedStyle(button).cursor).toBe('not-allowed');
    }
  });
});
