import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Title, Meta } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  let fixture: ComponentFixture<NotFoundComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [NotFoundComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundComponent);
    fixture.detectChanges();
  });

  it('renders exactly one h1', () => {
    const h1s = fixture.nativeElement.querySelectorAll('h1');
    expect(h1s).toHaveSize(1);
  });

  it('renders exact h1 text «Página no encontrada»', () => {
    const h1 = fixture.nativeElement.querySelector('h1');
    expect(h1.textContent.trim()).toBe('Página no encontrada');
  });

  it('contains the full description text', () => {
    expect(fixture.nativeElement.textContent).toContain(
      'La página que buscas no existe o ha cambiado de dirección'
    );
  });

  it('renders a link to /hoy', () => {
    const link = fixture.nativeElement.querySelector('a[href="/hoy"]');
    expect(link).not.toBeNull();
  });

  it('renders a link to /manana', () => {
    const link = fixture.nativeElement.querySelector('a[href="/manana"]');
    expect(link).not.toBeNull();
  });

  it('renders a link to /historico', () => {
    const link = fixture.nativeElement.querySelector('a[href="/historico"]');
    expect(link).not.toBeNull();
  });

  it('renders exactly three links', () => {
    const links = fixture.nativeElement.querySelectorAll('a');
    expect(links).toHaveSize(3);
  });

  it('sets page title to «Página no encontrada | Tarifa Luz Hora»', () => {
    expect(document.title).toBe('Página no encontrada | Tarifa Luz Hora');
  });

  it('sets meta robots noindex', () => {
    const metaTag = document.querySelector('meta[name="robots"]');
    expect(metaTag?.getAttribute('content')).toBe('noindex');
  });
});
