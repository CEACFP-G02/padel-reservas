import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatInputHarness } from '@angular/material/input/testing';

import { Schedule } from '../../../shared/models';
import { ScheduleError } from '../../schedule/schedule.facade';
import { SchedulesFacade } from '../schedules.facade';
import { DayEditorDialog, DayEditorDialogData } from './day-editor.dialog';

describe('DayEditorDialog', () => {
  const data: DayEditorDialogData = {
    courtId: 1,
    courtName: 'PC-01',
    day: 'WEDNESDAY',
    slotMinutes: 60,
    ranges: [
      { open: '08:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ],
  };
  const saved: Schedule = { slotMinutes: 60, price: 14, weekdays: [] };

  let facade: { updateDay: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let loader: HarnessLoader;
  let element: HTMLElement;

  function open(dialogData: DayEditorDialogData = data) {
    facade = { updateDay: vi.fn().mockResolvedValue(saved) };
    dialogRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [DayEditorDialog],
      providers: [
        { provide: SchedulesFacade, useValue: facade },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
      ],
    });
    const fixture = TestBed.createComponent(DayEditorDialog);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
    element = fixture.nativeElement;
  }

  const times = (name: 'open' | 'close') =>
    loader.getAllHarnesses(MatInputHarness.with({ selector: `[formControlName="${name}"]` }));
  const values = async (name: 'open' | 'close') =>
    Promise.all((await times(name)).map((i) => i.getValue()));
  const button = async (text: string | RegExp) =>
    (await loader.getHarness(MatButtonHarness.with({ text }))).click();
  const removeButtons = () =>
    loader.getAllHarnesses(MatButtonHarness.with({ selector: '[aria-label="Quitar tramo"]' }));
  const save = () => button('Guardar');
  const rangeErrors = () =>
    [...element.querySelectorAll('[data-testid="range-error"]')].map((e) => e.textContent?.trim());

  async function addRange(from: string, to: string) {
    await button(/Añadir tramo$/);
    const index = (await times('open')).length - 1;
    await (await times('open'))[index].setValue(from);
    await (await times('close'))[index].setValue(to);
  }

  it("is titled with the court and the day and prefilled with that day's ranges", async () => {
    open();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Editar día · PC-01 · Miércoles');
    expect(await values('open')).toEqual(['08:00', '17:00']);
    expect(await values('close')).toEqual(['14:00', '22:00']);
  });

  it('saves only that day, ranges by start time, and closes with the saved schedule', async () => {
    open();
    await addRange('14:30', '16:00');

    await save();

    expect(facade.updateDay).toHaveBeenCalledWith(1, 'WEDNESDAY', [
      { open: '08:00', close: '14:00' },
      { open: '14:30', close: '16:00' },
      { open: '17:00', close: '22:00' },
    ]);
    expect(dialogRef.close).toHaveBeenCalledWith(saved);
  });

  it('removes a range', async () => {
    open();
    await (await removeButtons())[1].click();

    await save();

    expect(facade.updateDay).toHaveBeenCalledWith(1, 'WEDNESDAY', [
      { open: '08:00', close: '14:00' },
    ]);
  });

  it('closes the day when every range is removed', async () => {
    open();
    for (const remove of (await removeButtons()).reverse()) {
      await remove.click();
    }
    expect(element.textContent).toContain('Sin tramos: el día quedará cerrado.');

    await save();

    expect(facade.updateDay).toHaveBeenCalledWith(1, 'WEDNESDAY', []);
  });

  it('rejects inverted, overlapping and out-of-scale ranges without calling the API', async () => {
    open();
    await addRange('13:00', '15:00');
    await addRange('21:00', '20:00');
    await addRange('22:00', '23:30');

    await save();

    expect(facade.updateDay).not.toHaveBeenCalled();
    expect(rangeErrors()).toEqual([
      'Se solapa con el tramo 08:00–14:00.',
      'La hora de fin debe ser posterior a la de inicio.',
      'El tramo debe estar entre las 07:00 y las 23:00.',
    ]);
  });

  it('shows an API rejection inline and stays open', async () => {
    open();
    facade.updateDay.mockRejectedValue(new ScheduleError('El servidor rechazó el horario: x'));

    await save();

    expect(element.querySelector('[data-testid="form-error"]')?.textContent?.trim()).toBe(
      'El servidor rechazó el horario: x',
    );
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('closes empty on Cancelar', async () => {
    open();

    await button('Cancelar');

    expect(dialogRef.close).toHaveBeenCalledWith();
    expect(facade.updateDay).not.toHaveBeenCalled();
  });
});
