import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { of } from 'rxjs';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtType, Schedule } from '../../../shared/models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import { DAYS } from '../../schedule/schedule-labels';
import { ScheduleError } from '../../schedule/schedule.facade';
import { ScheduleFormDialog } from '../../schedule/pages/schedule-form.dialog';
import { rangesOf } from '../schedule-matrix.utils';
import { MatrixRow, SchedulesFacade, TemplateResult } from '../schedules.facade';
import { ApplyCourtDialog } from '../components/apply-court.dialog';
import { ScheduleMatrixPage } from './schedule-matrix.page';

describe('ScheduleMatrixPage', () => {
  const pc1: Court = { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true };
  const pc2: Court = { id: 2, name: 'PC-02', type: CourtType.WALL, indoor: false, active: true };
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [{ day: 'WEDNESDAY', open: '08:00', close: '14:00' }],
  };
  const template: Schedule = { slotMinutes: 90, price: 20, weekdays: [] };
  const row = (court: Court, s: Schedule | null): MatrixRow => ({
    court,
    schedule: s,
    missing: s === null,
    days: DAYS.map((day) => ({ day, ranges: rangesOf(s, day) })),
  });

  let facade: {
    courts: ReturnType<typeof signal<Court[]>>;
    weekMatrix: ReturnType<typeof signal<MatrixRow[]>>;
    template: ReturnType<typeof signal<Schedule | null>>;
    canApplyTemplate: ReturnType<typeof signal<boolean>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    loadMatrix: ReturnType<typeof vi.fn>;
    setTemplate: ReturnType<typeof vi.fn>;
    applyTemplateToAll: ReturnType<typeof vi.fn>;
    applyCourtToAll: ReturnType<typeof vi.fn>;
    copyDayToWeek: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ScheduleMatrixPage>;
  let loader: HarnessLoader;

  function render(withTemplate = false) {
    facade = {
      courts: signal([pc1, pc2]),
      weekMatrix: signal([row(pc1, schedule), row(pc2, null)]),
      template: signal(withTemplate ? template : null),
      canApplyTemplate: signal(withTemplate),
      loading: signal(false),
      error: signal<string | null>(null),
      loadMatrix: vi.fn().mockResolvedValue(undefined),
      setTemplate: vi.fn(),
      applyTemplateToAll: vi.fn(),
      applyCourtToAll: vi.fn(),
      copyDayToWeek: vi.fn(),
    };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ScheduleMatrixPage],
      providers: [
        provideSpanishLocale(),
        { provide: SchedulesFacade, useValue: facade },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    fixture = TestBed.createComponent(ScheduleMatrixPage);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  const byTestId = (element: HTMLElement, id: string) =>
    element.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const cell = (element: HTMLElement, rowIndex: number, day: number) =>
    element
      .querySelectorAll('[data-testid="court-row"]')
      [rowIndex].querySelectorAll('app-schedule-cell button')[day] as HTMLButtonElement;
  const dialogClosingWith = (value: unknown) =>
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(value) });
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  it('loads the matrix, with title, subtitle, actions and legend', () => {
    const element = render();

    expect(facade.loadMatrix).toHaveBeenCalled();
    expect(text(element.querySelector('h1'))).toBe('Horarios');
    expect(text(byTestId(element, 'subtitle'))).toBe(
      'Horario semanal de todas las pistas · haz clic en una celda para editar ese día',
    );
    expect(text(byTestId(element, 'apply-template'))).toBe('Aplicar plantilla a todas');
    expect(text(byTestId(element, 'new-template'))).toContain('Plantilla semanal');
    expect(element.querySelectorAll('[data-testid="court-row"]')).toHaveLength(2);
    const legend = byTestId(element, 'legend');
    expect([...legend.querySelectorAll('.key')].map((key) => text(key))).toEqual([
      'Abierto',
      'Cerrado',
      'Sin horario',
    ]);
    expect(text(legend.querySelector('.hint'))).toBe(
      'Escala 07h–23h en cada celda · un clic edita el día, el lápiz edita la semana',
    );
  });

  describe('error state', () => {
    it('shows the error and retries', () => {
      const element = render();
      facade.error.set('No se pudieron cargar los horarios.');
      fixture.detectChanges();

      expect(text(byTestId(element, 'load-error'))).toContain(
        'No se pudieron cargar los horarios.',
      );
      byTestId(element, 'retry').click();

      expect(facade.loadMatrix).toHaveBeenCalledTimes(2);
    });
  });

  describe('week editor', () => {
    it('opens from the row pencil, prefilled with the loaded schedule', async () => {
      const element = render();
      dialogClosingWith(schedule);

      byTestId(element, 'edit-week').click();
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(ScheduleFormDialog, {
        data: { courtId: 1, courtName: 'PC-01', schedule },
      });
      expect(snackBar.open).toHaveBeenCalledWith('Horario guardado.', 'OK', expect.anything());
    });

    it('opens from any cell of a court without schedule, to create it', async () => {
      const element = render();
      dialogClosingWith(undefined);

      cell(element, 1, 0).click();
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(ScheduleFormDialog, {
        data: { courtId: 2, courtName: 'PC-02', schedule: null },
      });
      expect(snackBar.open).not.toHaveBeenCalled();
    });
  });

  it('opens the day popover for a cell of a court with schedule', () => {
    const element = render();

    cell(element, 0, 2).click();
    fixture.detectChanges();

    const popover = document.querySelector('.cdk-overlay-container app-day-popover');
    expect(text(popover?.querySelector('[data-testid="title"]'))).toBe('PC-01 · Miércoles');
    expect(dialog.open).not.toHaveBeenCalled();
  });

  describe('weekly template', () => {
    it('is created in the week editor detached from any court and kept in the facade', async () => {
      const element = render();
      dialogClosingWith(template);

      byTestId(element, 'new-template').click();
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(ScheduleFormDialog, {
        data: { courtId: null, schedule: null },
      });
      expect(facade.setTemplate).toHaveBeenCalledWith(template);
      expect(snackBar.open).toHaveBeenCalledWith('Plantilla guardada', 'OK', expect.anything());
    });

    it('edits the current template when there is one', async () => {
      const element = render(true);
      dialogClosingWith(undefined);

      byTestId(element, 'new-template').click();
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(ScheduleFormDialog, {
        data: { courtId: null, schedule: template },
      });
      expect(facade.setTemplate).not.toHaveBeenCalled();
    });

    it('cannot be applied before it exists, and says why', async () => {
      const element = render();

      expect(byTestId(element, 'apply-template').disabled).toBe(true);
      const tooltip = await loader.getHarness(
        MatTooltipHarness.with({ selector: '[data-testid="apply-template-tip"]' }),
      );
      await tooltip.show();
      expect(await tooltip.getTooltipText()).toBe('Crea primero una plantilla semanal');
    });

    async function apply(result: TemplateResult) {
      const element = render(true);
      dialogClosingWith(true);
      facade.applyTemplateToAll.mockResolvedValue(result);

      byTestId(element, 'apply-template').click();
      await flush();
    }

    it('is applied to every court after confirming which courts are overwritten', async () => {
      await apply({ applied: [pc1, pc2], failed: [] });

      expect(dialog.open).toHaveBeenCalledWith(ConfirmDialog, {
        data: {
          title: 'Aplicar plantilla a todas',
          message: 'Se sobrescribirá el horario de 2 pistas: PC-01, PC-02.',
          confirmLabel: 'Aplicar',
        },
      });
      expect(facade.applyTemplateToAll).toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        'Horario aplicado a 2 pistas',
        'OK',
        expect.anything(),
      );
    });

    it('names the courts that failed', async () => {
      await apply({ applied: [pc1], failed: [pc2] });

      expect(snackBar.open).toHaveBeenCalledWith(
        'Horario aplicado a 1 pista. No se pudo aplicar a: PC-02.',
        'OK',
        expect.anything(),
      );
    });

    it('says so when it failed everywhere', async () => {
      await apply({ applied: [], failed: [pc1, pc2] });

      expect(snackBar.open).toHaveBeenCalledWith(
        'No se pudo aplicar la plantilla a: PC-01, PC-02.',
        'OK',
        expect.anything(),
      );
    });

    it('is not applied when the confirmation is cancelled', async () => {
      const element = render(true);
      dialogClosingWith(false);

      byTestId(element, 'apply-template').click();
      await flush();

      expect(facade.applyTemplateToAll).not.toHaveBeenCalled();
    });
  });

  describe('Aplicar esta pista a todas', () => {
    const pe3: Court = { id: 3, name: 'PE-03', type: CourtType.GLASS, indoor: false, active: true };

    async function copyFirstCourt(result: TemplateResult | Error, confirmed = true) {
      const element = render();
      facade.courts.set([pc1, pc2, pe3]);
      facade.weekMatrix.set([row(pc1, schedule), row(pc2, null), row(pe3, null)]);
      fixture.detectChanges();
      dialogClosingWith(confirmed);
      if (result instanceof Error) {
        facade.applyCourtToAll.mockRejectedValue(result);
      } else {
        facade.applyCourtToAll.mockResolvedValue(result);
      }

      byTestId(element, 'copy-court').click();
      await flush();
    }

    it('confirms with the source and every other court, then applies it', async () => {
      await copyFirstCourt({ applied: [pc2, pe3], failed: [] });

      expect(dialog.open).toHaveBeenCalledWith(ApplyCourtDialog, {
        data: { source: row(pc1, schedule), targets: [pc2, pe3] },
      });
      expect(facade.applyCourtToAll).toHaveBeenCalledWith(1);
      expect(snackBar.open).toHaveBeenCalledWith(
        'Configuración de PC-01 aplicada a 2 pistas',
        'OK',
        expect.anything(),
      );
    });

    it('names every court that failed', async () => {
      await copyFirstCourt({ applied: [pc2], failed: [pe3] });

      expect(snackBar.open).toHaveBeenCalledWith(
        'Aplicada a 1 pista · falló en PE-03',
        'OK',
        expect.anything(),
      );
    });

    it('does nothing when cancelled', async () => {
      await copyFirstCourt({ applied: [], failed: [] }, false);

      expect(facade.applyCourtToAll).not.toHaveBeenCalled();
      expect(snackBar.open).not.toHaveBeenCalled();
    });

    it('shows why it could not start', async () => {
      await copyFirstCourt(new ScheduleError('Esta pista no tiene horario'));

      expect(snackBar.open).toHaveBeenCalledWith(
        'Esta pista no tiene horario',
        'OK',
        expect.anything(),
      );
    });

    it('says so when there is no other court', () => {
      const element = render();
      facade.courts.set([pc1]);
      facade.weekMatrix.set([row(pc1, schedule)]);
      fixture.detectChanges();

      byTestId(element, 'copy-court').click();

      expect(dialog.open).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        'No hay otras pistas activas.',
        'OK',
        expect.anything(),
      );
    });
  });
});
