import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';

import { ClubError, ClubFacade } from '../../../core/club/club.facade';
import { Club } from '../../../shared/models';
import { clubFixture } from '../../../testing/fixtures';
import { ClubFormDialog } from './club-form.dialog';

describe('ClubFormDialog', () => {
  const valencia = clubFixture({ id: 2, name: 'Valencia' });

  let facade: { createClub: ReturnType<typeof vi.fn>; updateClub: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let loader: HarnessLoader;
  let element: HTMLElement;

  function open(data: Club | null) {
    facade = { createClub: vi.fn(), updateClub: vi.fn() };
    dialogRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ClubFormDialog],
      providers: [
        { provide: ClubFacade, useValue: facade },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    const fixture = TestBed.createComponent(ClubFormDialog);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
    element = fixture.nativeElement;
  }

  const nameInput = () =>
    loader.getHarness(MatInputHarness.with({ selector: '[formControlName="name"]' }));
  const activeBox = () => loader.getHarness(MatCheckboxHarness.with({ label: 'Activo' }));
  const save = async () =>
    (await loader.getHarness(MatButtonHarness.with({ text: 'Guardar' }))).click();
  const nameErrors = async () =>
    (
      await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: 'Nombre' }))
    ).getTextErrors();
  const failure = () => element.querySelector('[data-testid="form-error"]')?.textContent?.trim();

  describe('create', () => {
    beforeEach(() => open(null));

    it('is titled for a new club and asks only for its name', async () => {
      expect(element.querySelector('h2')?.textContent).toContain('Nuevo club');
      expect(await (await nameInput()).getValue()).toBe('');
      expect(await loader.getAllHarnesses(MatCheckboxHarness)).toHaveLength(0);
    });

    it('requires a name', async () => {
      await (await nameInput()).setValue('   ');
      await save();

      expect(facade.createClub).not.toHaveBeenCalled();
      expect(await nameErrors()).toEqual(['El nombre es obligatorio.']);
    });

    it('creates the club with the trimmed name and closes with it', async () => {
      const girona = clubFixture({ id: 3, name: 'Girona' });
      facade.createClub.mockResolvedValue(girona);
      await (await nameInput()).setValue('  Girona ');

      await save();

      expect(facade.createClub).toHaveBeenCalledWith({ name: 'Girona' });
      expect(dialogRef.close).toHaveBeenCalledWith(girona);
    });

    it('shows a duplicate name (409) on the name field and stays open', async () => {
      facade.createClub.mockRejectedValue(
        new ClubError('Ya existe un club con ese nombre.', {
          name: 'Ya existe un club con ese nombre.',
        }),
      );
      await (await nameInput()).setValue('Valencia');

      await save();

      expect(await nameErrors()).toEqual(['Ya existe un club con ese nombre.']);
      expect(dialogRef.close).not.toHaveBeenCalled();
    });
  });

  describe('edit', () => {
    beforeEach(() => open(valencia));

    it('is titled for the club, with its name and Activo checked', async () => {
      expect(element.querySelector('h2')?.textContent).toContain('Editar club');
      expect(await (await nameInput()).getValue()).toBe('Valencia');
      expect(await (await activeBox()).isChecked()).toBe(true);
    });

    it('sends only the changed fields and closes with the saved club', async () => {
      const saved = { ...valencia, name: 'Valencia Centro', active: false };
      facade.updateClub.mockResolvedValue(saved);
      await (await nameInput()).setValue('Valencia Centro ');
      await (await activeBox()).uncheck();

      await save();

      expect(facade.updateClub).toHaveBeenCalledWith(2, { name: 'Valencia Centro', active: false });
      expect(dialogRef.close).toHaveBeenCalledWith(saved);
    });

    it('closes without saving when nothing changed', async () => {
      await save();

      expect(facade.updateClub).not.toHaveBeenCalled();
      expect(dialogRef.close).toHaveBeenCalledWith();
    });

    it('shows why the default club cannot be deactivated (409) and stays open', async () => {
      facade.updateClub.mockRejectedValue(
        new ClubError('El club principal no se puede desactivar.'),
      );
      await (await activeBox()).uncheck();

      await save();

      expect(failure()).toBe('El club principal no se puede desactivar.');
      expect(dialogRef.close).not.toHaveBeenCalled();
    });

    it('shows a name another club uses (409) on the name field', async () => {
      facade.updateClub.mockRejectedValue(
        new ClubError('Ya existe un club con ese nombre.', {
          name: 'Ya existe un club con ese nombre.',
        }),
      );
      await (await nameInput()).setValue('Barcelona');

      await save();

      expect(await nameErrors()).toEqual(['Ya existe un club con ese nombre.']);
      expect(failure()).toBeUndefined();
    });
  });
});
