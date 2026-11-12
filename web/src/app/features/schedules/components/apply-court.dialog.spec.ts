import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtType, Schedule } from '../../../shared/models';
import { DAYS } from '../../schedule/schedule-labels';
import { rangesOf } from '../schedule-matrix.utils';
import { MatrixRow } from '../schedules.facade';
import { ApplyCourtDialog, ApplyCourtDialogData } from './apply-court.dialog';

describe('ApplyCourtDialog', () => {
  const pc1: Court = { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true };
  const pc2: Court = { id: 2, name: 'PC-02', type: CourtType.WALL, indoor: false, active: true };
  const pe3: Court = { id: 3, name: 'PE-03', type: CourtType.GLASS, indoor: false, active: true };
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'MONDAY', open: '08:00', close: '14:00' },
      { day: 'MONDAY', open: '17:00', close: '22:00' },
      { day: 'SATURDAY', open: '09:00', close: '21:00' },
    ],
  };
  const source: MatrixRow = {
    court: pc1,
    schedule,
    missing: false,
    days: DAYS.map((day) => ({ day, ranges: rangesOf(schedule, day) })),
  };

  let dialogRef: { close: ReturnType<typeof vi.fn> };

  function render(targets: Court[] = [pc2, pe3]) {
    dialogRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ApplyCourtDialog],
      providers: [
        provideSpanishLocale(),
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { source, targets } satisfies ApplyCourtDialogData },
      ],
    });
    const fixture = TestBed.createComponent(ApplyCourtDialog);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const byTestId = (element: HTMLElement, id: string) =>
    element.querySelector(`[data-testid="${id}"]`) as HTMLElement;

  it('is titled with the source court', () => {
    expect(text(render().querySelector('h2'))).toBe('Aplicar PC-01 a todas las pistas');
  });

  it('summarises the 7 days with mini bars and captions, and the price and slot length', () => {
    const element = render();
    const days = [...element.querySelectorAll('[data-testid="summary-day"]')];

    expect(days.map((day) => text(day.querySelector('.label')))).toEqual([
      'LUN',
      'MAR',
      'MIÉ',
      'JUE',
      'VIE',
      'SÁB',
      'DOM',
    ]);
    expect(days.map((day) => text(day.querySelector('.caption')))).toEqual([
      '08–14 · 17–22',
      'Cerrado',
      'Cerrado',
      'Cerrado',
      'Cerrado',
      '09–21',
      'Cerrado',
    ]);
    expect(days[0].querySelectorAll('.segment')).toHaveLength(2);
    expect(text(byTestId(element, 'price'))).toBe('14,00 €/turno · 60 min');
  });

  it('lists every court that will be overwritten, with its type', () => {
    const element = render();

    expect(text(byTestId(element, 'overwrite'))).toBe(
      'Se sobrescribirán el horario, el precio y la duración de turno de:',
    );
    expect([...element.querySelectorAll('[data-testid="target"]')].map((t) => text(t))).toEqual([
      'PC-02 · Muro',
      'PE-03 · Cristal',
    ]);
  });

  it('confirms with the number of courts on the primary button', () => {
    const element = render();
    const confirm = byTestId(element, 'confirm');

    expect(text(confirm)).toBe('Aplicar a 2 pistas');
    confirm.click();

    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('says "1 pista" for a single court', () => {
    expect(text(byTestId(render([pc2]), 'confirm'))).toBe('Aplicar a 1 pista');
  });

  it('cancels', () => {
    const element = render();

    byTestId(element, 'cancel').click();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });
});
