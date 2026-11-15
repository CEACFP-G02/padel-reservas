import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular';

import { Role, User } from '../../../shared/models';
import { textOf } from '../../../testing/text';
import { ProfileFacade, ProfileSaveResult } from '../profile.facade';
import { EditProfileModalComponent } from './edit-profile.modal';

describe('EditProfileModalComponent', () => {
  const user: User = { id: 42, name: 'Ana López', email: 'ana@padel.test', phone: '600000000', role: Role.CLIENT };
  let facade: {
    profile: WritableSignal<User | null>;
    saving: WritableSignal<boolean>;
    updateProfile: ReturnType<typeof vi.fn>;
  };
  let dismiss: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<EditProfileModalComponent>;

  const saved: ProfileSaveResult = { saved: true, fieldErrors: {}, error: null };

  function render(profile: User = user): HTMLElement {
    facade = { profile: signal(profile), saving: signal(false), updateProfile: vi.fn().mockResolvedValue(saved) };
    dismiss = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [EditProfileModalComponent],
      providers: [
        provideIonicAngular(),
        { provide: ProfileFacade, useValue: facade },
        { provide: ModalController, useValue: { dismiss } },
      ],
    });
    fixture = TestBed.createComponent(EditProfileModalComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const form = () => fixture.componentInstance['form'];
  const q = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const save = () => q('save') as HTMLElement & { disabled: boolean };

  function edit(field: 'name' | 'phone', value: string): void {
    form().controls[field].setValue(value);
    form().controls[field].markAsDirty();
    fixture.detectChanges();
  }

  it('starts with the current name and phone, and the email read-only with its note', () => {
    render();

    expect(form().getRawValue()).toEqual({ name: 'Ana López', phone: '600000000' });
    expect(textOf(q('email'))).toBe('ana@padel.test');
    expect(textOf(q('email-note'))).toBe('El email no se puede cambiar');
    expect(textOf(q('phone-hint'))).toContain('Ej.: 600111222 o +34600111222');
    expect(form().contains('email')).toBe(false);
  });

  it('starts with an empty phone when there is none', () => {
    render({ ...user, phone: null });

    expect(form().getRawValue().phone).toBe('');
  });

  it('keeps Guardar disabled while nothing changed', () => {
    render();
    expect(save().disabled).toBe(true);

    edit('name', '  Ana López  ');
    expect(save().disabled).toBe(true);

    edit('name', 'Ana Ruiz');
    expect(save().disabled).toBe(false);
  });

  it('rejects a name shorter than 2 or longer than 80 characters', () => {
    render();

    edit('name', ' A ');
    expect(textOf(q('name-error'))).toBe('El nombre debe tener entre 2 y 80 caracteres.');
    expect(save().disabled).toBe(true);

    edit('name', 'a'.repeat(81));
    expect(textOf(q('name-error'))).toBe('El nombre debe tener entre 2 y 80 caracteres.');

    edit('name', 'a'.repeat(80));
    expect(q('name-error')).toBeNull();
  });

  it('rejects a phone that is neither E.164 nor a Spanish 9-digit number, and accepts empty', () => {
    render();

    for (const bad of ['abc', '60011', '500111222', '600 111 222']) {
      edit('phone', bad);
      expect(textOf(q('phone-error'))).toBe('Teléfono no válido. Ej.: 600111222 o +34600111222.');
      expect(save().disabled).toBe(true);
    }
    for (const good of ['+34600111222', '700111222', '']) {
      edit('phone', good);
      expect(q('phone-error')).toBeNull();
      expect(save().disabled).toBe(false);
    }
  });

  it('saves the form values and closes as saved', async () => {
    render();
    edit('phone', '');

    save().click();
    await fixture.whenStable();

    expect(facade.updateProfile).toHaveBeenCalledWith({ name: 'Ana López', phone: '' });
    expect(dismiss).toHaveBeenCalledWith(null, 'saved');
  });

  it('shows the server field errors under the right field and stays open', async () => {
    render();
    facade.updateProfile.mockResolvedValue({
      saved: false,
      fieldErrors: { phone: 'Teléfono no válido. Ej.: 600111222 o +34600111222.' },
      error: null,
    });
    edit('phone', '+34600111222');

    save().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(textOf(q('phone-error'))).toBe('Teléfono no válido. Ej.: 600111222 o +34600111222.');
    expect(q('name-error')).toBeNull();
    expect(dismiss).not.toHaveBeenCalled();

    edit('phone', '+34600111223');
    expect(q('phone-error')).toBeNull();
  });

  it('shows a general error and stays open', async () => {
    render();
    facade.updateProfile.mockResolvedValue({ saved: false, fieldErrors: {}, error: 'No se pudo guardar tu perfil.' });
    edit('name', 'Ana Ruiz');

    save().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(textOf(q('save-error'))).toBe('No se pudo guardar tu perfil.');
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('keeps Guardar disabled while saving', () => {
    render();
    edit('name', 'Ana Ruiz');

    facade.saving.set(true);
    fixture.detectChanges();

    expect(save().disabled).toBe(true);
  });

  it('Cancelar closes without saving', () => {
    render();
    edit('name', 'Ana Ruiz');

    q('cancel')!.click();

    expect(textOf(q('cancel'))).toBe('Cancelar');
    expect(facade.updateProfile).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(null, 'cancel');
  });
});
