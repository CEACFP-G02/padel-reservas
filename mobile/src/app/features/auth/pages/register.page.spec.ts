import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Mock } from 'vitest';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
import { Club, RegisterRequest } from '../../../shared/models';
import { clubFixture } from '../../../testing/fixtures';
import { RegisterPage } from './register.page';

describe('RegisterPage', () => {
  type Register = (request: RegisterRequest) => Promise<void>;
  let register: Mock<Register>;
  let clubs: {
    publicClubs: WritableSignal<Club[]>;
    error: WritableSignal<string | null>;
    listPublicClubs: Mock<() => Promise<void>>;
  };

  function render() {
    TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: AuthFacade, useValue: { register } },
        { provide: ClubFacade, useValue: clubs },
      ],
    });
    const fixture = TestBed.createComponent(RegisterPage);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    return { fixture, page: fixture.componentInstance, navigate, element: fixture.nativeElement as HTMLElement };
  }

  const valid = { name: 'Ana López', email: 'ana@example.com', password: 'secret123', phone: '', clubId: 2 as number | null };

  beforeEach(() => {
    register = vi.fn<Register>().mockResolvedValue();
    clubs = {
      publicClubs: signal([clubFixture({ id: 1, name: 'Barcelona' }), clubFixture({ id: 2, name: 'Valencia' })]),
      error: signal(null),
      listPublicClubs: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('shows the brand mark in the badge', () => {
    const { element } = render();

    expect(element.querySelector('.app-brand-badge app-brand-mark svg')?.getAttribute('width')).toBe('34');
  });

  it('shows the Spanish registration form', () => {
    const { element } = render();

    expect(element.querySelector('ion-title')?.textContent).toContain('Crear cuenta');
    const labels = [...element.querySelectorAll('ion-input, ion-select')].map((input) => input.getAttribute('label'));
    expect(labels).toEqual(['Nombre', 'Email', 'Contraseña', 'Teléfono (opcional)', 'Club']);
    expect(element.querySelector('ion-button[type="submit"]')?.textContent?.trim()).toBe('Registrarme');
  });

  it('offers the clubs open for sign-up, loaded when the page opens', () => {
    const { element } = render();

    expect(clubs.listPublicClubs).toHaveBeenCalledTimes(1);
    const options = [...element.querySelectorAll('ion-select ion-select-option')];
    expect(options.map((o) => o.textContent?.trim())).toEqual(['Barcelona', 'Valencia']);
  });

  it('explains when the clubs could not be loaded, with Reintentar', () => {
    clubs.error.set('No se pudieron cargar los clubes.');
    const { element } = render();
    clubs.listPublicClubs.mockClear();

    expect(element.querySelector('[data-testid="clubs-error"]')?.textContent).toContain('No se pudieron cargar los clubes.');
    (element.querySelector('[data-testid="clubs-retry"]') as HTMLElement).click();
    expect(clubs.listPublicClubs).toHaveBeenCalled();
  });

  it('requires a club', () => {
    const { page } = render();
    page['form'].setValue({ ...valid, clubId: null });
    expect(page['form'].invalid).toBe(true);
  });

  it('requires a name, a valid email and a password of at least 8 characters', () => {
    const { page } = render();
    const form = page['form'];

    form.setValue({ ...valid, password: 'short' });
    expect(form.invalid).toBe(true);
    form.setValue({ ...valid, email: 'not-an-email' });
    expect(form.invalid).toBe(true);
    form.setValue({ ...valid, name: '  ' });
    expect(form.invalid).toBe(true);
    form.setValue(valid);
    expect(form.valid).toBe(true);
  });

  it('registers through the facade without the empty phone and goes to the availability search', async () => {
    const { page, navigate } = render();
    page['form'].setValue(valid);

    await page['submit']();

    expect(register).toHaveBeenCalledWith({
      name: 'Ana López',
      email: 'ana@example.com',
      password: 'secret123',
      clubId: 2,
    });
    expect(navigate).toHaveBeenCalledWith('/tabs/availability');
  });

  it('sends the phone when given', async () => {
    const { page } = render();
    page['form'].setValue({ ...valid, phone: ' 600000000 ' });

    await page['submit']();

    expect(register).toHaveBeenCalledWith({
      name: 'Ana López',
      email: 'ana@example.com',
      password: 'secret123',
      phone: '600000000',
      clubId: 2,
    });
  });

  it('does not submit an invalid form', async () => {
    const { page, navigate } = render();
    page['form'].setValue({ ...valid, password: 'short' });

    await page['submit']();

    expect(register).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the error (e.g. duplicate email) and stays on the page', async () => {
    register.mockRejectedValue(new Error('Ya existe una cuenta con ese email'));
    const { fixture, page, navigate, element } = render();
    page['form'].setValue(valid);

    await page['submit']();
    await fixture.whenStable();

    expect(element.querySelector('[data-testid="register-error"]')?.textContent?.trim()).toBe(
      'Ya existe una cuenta con ese email',
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(page['submitting']()).toBe(false);
  });

  it('reloads the clubs after a failure and drops a chosen club that is gone (closed meanwhile)', async () => {
    register.mockRejectedValue(new Error('Ese club ya no está disponible. Elige otro.'));
    const { page } = render();
    page['form'].setValue(valid);
    clubs.listPublicClubs.mockImplementation(async () => clubs.publicClubs.set([clubFixture({ id: 1 })]));

    await page['submit']();

    expect(clubs.listPublicClubs).toHaveBeenCalledTimes(2);
    expect(page['form'].controls.clubId.value).toBeNull();
  });
});
