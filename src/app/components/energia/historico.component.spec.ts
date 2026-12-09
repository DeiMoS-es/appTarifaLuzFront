import { Observable, Subject, of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, PLATFORM_ID } from '@angular/core';
import { HistoricoComponent } from './historico.component';
import { HistoricoService } from 'src/app/services/historico.service';
import { HistoricoResponse, PriceZone } from 'src/app/interfaces/data';

const emptyResponse: HistoricoResponse = { range: 'semana', values: [] };

function makeHistoricoService(spy: jasmine.Spy): HistoricoService {
  return {
    getSemana: spy,
    getMes: spy,
    getAnio: spy,
    getWeek: spy,
  } as unknown as HistoricoService;
}

describe('HistoricoComponent – platform guard', () => {
  let getSemana: jasmine.Spy;

  beforeEach(() => {
    getSemana = jasmine.createSpy('getSemana').and.returnValue(of(emptyResponse));
  });

  it('does NOT call historicoService when platform is server', () => {
    const comp = new HistoricoComponent(
      makeHistoricoService(getSemana), 'server' as unknown as object
    );
    comp.ngOnInit();
    expect(getSemana).not.toHaveBeenCalled();
  });

  it('calls getSemana (default range) when platform is browser', () => {
    const comp = new HistoricoComponent(
      makeHistoricoService(getSemana), 'browser' as unknown as object
    );
    comp.ngOnInit();
    expect(getSemana).toHaveBeenCalledWith('peninsular');
  });
});

describe('HistoricoComponent – TestBed (browser env)', () => {
  let component: HistoricoComponent;
  let fixture: ComponentFixture<HistoricoComponent>;
  let getSemana: jasmine.Spy;

  beforeEach(async () => {
    getSemana = jasmine.createSpy('getSemana').and.returnValue(of(emptyResponse));

    await TestBed.configureTestingModule({
      declarations: [HistoricoComponent],
      providers: [
        { provide: HistoricoService, useValue: makeHistoricoService(getSemana) },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(HistoricoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders with no crash when getSemana returns empty values', () => {
    expect(component).toBeTruthy();
    expect(getSemana).toHaveBeenCalled();
  });
});
