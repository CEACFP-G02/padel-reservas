import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';

import { AuthFacade, ProfileError } from '../../../core/auth/auth.facade';
import { Role, User } from '../../models';
import { ProfileDialog } from './profile.dialog';

describe('ProfileDialog', () => {
  const owner: User = {
    id: 1,
    name: 'Dueño',
    email: 'owner@padel.test',
    phone: '600000000',
    role: Role.OWNER,
  };
  let auth: { currentUser: WritableSignal<User | null>; updateProfile: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ProfileDialog>;

  function render(user: User = owner): HTMLElement {
    auth = { currentUser: signal(user), updateProfile: vi.fn() };
    dialogRef = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ProfileDialog],
      providers: [
        { provide: AuthFacade, useValue: auth },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    });
    fixture = TestBed.createComponent(ProfileDialog);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const form = () => fixture.componentInstance['form'];
  const q = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(
      `[data-testid="${id}"]`,
    ) as HTMLElement | null;
  const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const save = () => q('save') as HTMLButtonElement;

  function edit(field: 'name' | 'phone', value: string): void {
    form().controls[field].setValue(value);
    form().controls[field].markAsTouched();
    fixture.detectChanges();
  }

  it('shows "Mi perfil" with the current name and phone, and the email read-only with its note', () => {
    render();

    expect(text('title')).toBe('Mi perfil');
    expect(form().getRawValue()).toEqual({ name: 'Dueño', phone: '600000000' });
    expect(text('email')).toBe('owner@padel.test');
    expect(text('email-note')).toBe('El email no se puede cambiar');
    expect(text('phone-hint')).toContain('Ej.: 600111222 o +34600111222');
    expect(form().contains('email')).toBe(false);
  });

  it('keeps Guardar disabled while nothing changed', () => {
    render();
    expect(save().disabled).toBe(true);

    edit('name', ' Dueño ');
    expect(save().disabled).toBe(true);

    edit('name', 'Dueño Pistas');
    expect(save().disabled).toBe(false);
  });

  it('rejects a name shorter than 2 or longer than 80 characters', () => {
    render();

    edit('name', ' D ');
    expect(text('name-error')).toBe('El nombre debe tener entre 2 y 80 caracteres.');
    expect(save().disabled).toBe(true);

    edit('name', 'd'.repeat(81));
    expect(text('name-error')).toBe('El nombre debe tener entre 2 y 80 caracteres.');
  });

  it('rejects a phone that is neither E.164 nor a Spanish 9-digit number, and accepts empty', () => {
    render();

    for (const bad of ['abc', '60011', '500111222']) {
      edit('phone', bad);
      expect(text('phone-error')).toBe('Teléfono no válido. Ej.: 600111222 o +34600111222.');
      expect(save().disabled).toBe(true);
    }
    for (const good of ['+34600111222', '912345678', '']) {
      edit('phone', good);
      expect(q('phone-error')).toBeNull();
      expect(save().disabled).toBe(false);
    }
  });

  it('saves and closes with the updated user', async () => {
    render();
    const updated = { ...owner, name: 'Dueño Pistas' };
    auth.updateProfile.mockResolvedValue(updated);
    edit('name', 'Dueño Pistas');

    save().click();
    await fixture.whenStable();

    expect(auth.updateProfile).toHaveBeenCalledWith({ name: 'Dueño Pistas', phone: '600000000' });
    expect(dialogRef.close).toHaveBeenCalledWith(updated);
  });

  it('shows the server field errors under the right field and stays open', async () => {
    render();
    auth.updateProfile.mockRejectedValue(
      new ProfileError('Revisa los datos.', {
        phone: 'Teléfono no válido. Ej.: 600111222 o +34600111222.',
      }),
    );
    edit('phone', '+34600111222');

    save().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text('phone-error')).toBe('Teléfono no válido. Ej.: 600111222 o +34600111222.');
    expect(q('name-error')).toBeNull();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('shows a general failure and stays open', async () => {
    render();
    auth.updateProfile.mockRejectedValue(new ProfileError('No se pudo guardar tu perfil.'));
    edit('name', 'Dueño Pistas');

    save().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text('save-error')).toBe('No se pudo guardar tu perfil.');
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('keeps Guardar disabled while saving', async () => {
    render();
    let finish!: (user: User) => void;
    auth.updateProfile.mockReturnValue(new Promise<User>((resolve) => (finish = resolve)));
    edit('name', 'Dueño Pistas');

    save().click();
    fixture.detectChanges();
    expect(save().disabled).toBe(true);

    finish({ ...owner, name: 'Dueño Pistas' });
    await fixture.whenStable();
  });

  it('Cancelar closes without saving', () => {
    render();
    edit('name', 'Dueño Pistas');

    q('cancel')!.click();

    expect(text('cancel')).toBe('Cancelar');
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledWith();
  });
});
