import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtType, Schedule } from '../../../shared/models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import { DAYS } from '../../schedule/schedule-labels';
import { ScheduleError } from '../../schedule/schedule.facade';
import { rangesOf } from '../schedule-matrix.utils';
import { MatrixRow, SchedulesFacade } from '../schedules.facade';
import { DayEditorDialog } from './day-editor.dialog';
import { DAY_POPOVER_DATA, DayPopover, DayPopoverData, DayPopoverRef } from './day-popover';

describe('DayPopover', () => {
  const court: Court = { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true };
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'WEDNESDAY', open: '08:00', close: '14:00' },
      { day: 'WEDNESDAY', open: '17:00', close: '22:00' },
    ],
  };
  const row: MatrixRow = {
    court,
    schedule,
    missing: false,
    days: DAYS.map((day) => ({ day, ranges: rangesOf(schedule, day) })),
  };

  let facade: { copyDayToWeek: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };
  let popoverRef: { close: ReturnType<typeof vi.fn> };

  function render(data: DayPopoverData = { row, day: 'WEDNESDAY' }) {
    facade = { copyDayToWeek: vi.fn().mockResolvedValue(schedule) };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    popoverRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [DayPopover],
      providers: [
        provideSpanishLocale(),
        { provide: SchedulesFacade, useValue: facade },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: DayPopoverRef, useValue: popoverRef },
        { provide: DAY_POPOVER_DATA, useValue: data },
      ],
    });
    const fixture = TestBed.createComponent(DayPopover);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: HTMLElement, testId: string) =>
    element.querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  const click = (element: HTMLElement, testId: string) =>
    (element.querySelector(`[data-testid="${testId}"]`) as HTMLElement).click();
  const dialogClosingWith = (value: unknown) =>
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(value) });
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it("shows the court and day, that day's ranges and the price", () => {
    const element = render();

    expect(text(element, 'title')).toBe('PC-01 · Miércoles');
    expect(text(element, 'ranges')).toBe('08:00–14:00 · 17:00–22:00');
    expect(text(element, 'price')).toBe('14,00 €/turno · 60 min');
  });

  it('says Cerrado for a closed day', () => {
    expect(text(render({ row, day: 'MONDAY' }), 'ranges')).toBe('Cerrado');
  });

  it('Editar día closes the popover and opens the day editor for that day', async () => {
    const element = render();
    dialogClosingWith(schedule);

    click(element, 'edit-day');
    await flush();

    expect(popoverRef.close).toHaveBeenCalled();
    expect(dialog.open).toHaveBeenCalledWith(DayEditorDialog, {
      data: {
        courtId: 1,
        courtName: 'PC-01',
        day: 'WEDNESDAY',
        slotMinutes: 60,
        ranges: [
          { open: '08:00', close: '14:00' },
          { open: '17:00', close: '22:00' },
        ],
      },
    });
    expect(snackBar.open).toHaveBeenCalledWith('Horario guardado.', 'OK', expect.anything());
  });

  it('says nothing when the day editor is cancelled', async () => {
    const element = render();
    dialogClosingWith(undefined);

    click(element, 'edit-day');
    await flush();

    expect(snackBar.open).not.toHaveBeenCalled();
  });

  it('Copiar a la semana asks first, then copies the day to the whole week', async () => {
    const element = render();
    dialogClosingWith(true);

    click(element, 'copy-week');
    await flush();

    expect(popoverRef.close).toHaveBeenCalled();
    expect(dialog.open).toHaveBeenCalledWith(ConfirmDialog, {
      data: {
        title: 'Copiar a la semana',
        message: '¿Copiar el horario del miércoles a los 7 días de PC-01?',
        confirmLabel: 'Copiar',
      },
    });
    expect(facade.copyDayToWeek).toHaveBeenCalledWith(1, 'WEDNESDAY');
    expect(snackBar.open).toHaveBeenCalledWith(
      'Horario del miércoles copiado a toda la semana.',
      'OK',
      expect.anything(),
    );
  });

  it('does not copy when the confirmation is cancelled', async () => {
    const element = render();
    dialogClosingWith(false);

    click(element, 'copy-week');
    await flush();

    expect(facade.copyDayToWeek).not.toHaveBeenCalled();
  });

  it('shows why the copy failed', async () => {
    const element = render();
    dialogClosingWith(true);
    facade.copyDayToWeek.mockRejectedValue(new ScheduleError('La pista ya no existe.'));

    click(element, 'copy-week');
    await flush();

    expect(snackBar.open).toHaveBeenCalledWith('La pista ya no existe.', 'OK', expect.anything());
  });
});
