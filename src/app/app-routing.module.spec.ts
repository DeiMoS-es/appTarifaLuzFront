import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { Title, Meta } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';
import { routes } from './app-routing.module';
import { NotFoundComponent } from './components/not-found/not-found.component';

/** Minimal host component that provides a router outlet for navigation tests */
@Component({ template: '<router-outlet></router-outlet>' })
class TestHostComponent {}

describe('AppRoutingModule', () => {
  it('wildcard route is last in the routes array', () => {
    const last = routes[routes.length - 1];
    expect(last.path).toBe('**');
  });

  it('wildcard route uses NotFoundComponent', () => {
    const last = routes[routes.length - 1];
    expect(last.component).toBe(NotFoundComponent);
  });
});

describe('AppRoutingModule — navigation to unknown URL', () => {
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([
          { path: '**', component: NotFoundComponent }
        ]),
      ],
      declarations: [TestHostComponent, NotFoundComponent],
      providers: [
        Title,
        Meta,
        { provide: DOCUMENT, useValue: document },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
  });

  it('renders NotFoundComponent for an unknown URL', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await router.navigateByUrl('/unknown-page-xyz');
    fixture.detectChanges();
    const nf = fixture.debugElement.query(By.directive(NotFoundComponent));
    expect(nf).not.toBeNull();
  });
});
