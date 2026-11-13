import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { Role, User } from '../../../shared/models';
import { textOf } from '../../../testing/text';
import { ProfileFacade } from '../profile.facade';
import { ProfilePage } from './profile.page';

describe('ProfilePage', () => {
  const user: User = { id: 42, name: 'Ana López', email: 'ana@padel.test', phone: '600000000', role: Role.CLIENT };
  let facade: {
    profile: WritableSignal<User | null>;
    loading: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    getCurrentUser: ReturnType<typeof vi.fn>;
  };
  let logout: ReturnType<typeof vi.fn>;

  function render(state: Partial<{ profile: User | null; error: string }> = {}) {
    facade = {
      profile: signal('profile' in state ? state.profile! : user),
      loading: signal(false),
      error: signal(state.error ?? null),
      getCurrentUser: vi.fn().mockResolvedValue(undefined),
    };
    logout = vi.fn();
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: ProfileFacade, useValue: facade },
        { provide: AuthFacade, useValue: { logout } },
      ],
    });
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { element, q: (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null };
  }

  it('loads the profile and shows name, email and phone', () => {
    const { q } = render();

    expect(facade.getCurrentUser).toHaveBeenCalled();
    expect(textOf(q('name'))).toBe('Ana López');
    expect(textOf(q('email'))).toBe('ana@padel.test');
    expect(textOf(q('phone'))).toBe('600000000');
  });

  it('says when there is no phone', () => {
    const { q } = render({ profile: { ...user, phone: null } });
    expect(textOf(q('phone'))).toBe('Sin teléfono');
  });

  it('shows the error with Reintentar', () => {
    const { q } = render({ profile: null, error: 'No se pudo cargar tu perfil.' });
    facade.getCurrentUser.mockClear();

    expect(textOf(q('load-error'))).toContain('No se pudo cargar tu perfil.');
    q('retry')!.click();
    expect(facade.getCurrentUser).toHaveBeenCalled();
  });

  it('signs out', () => {
    const { q } = render();
    q('logout')!.click();
    expect(logout).toHaveBeenCalled();
  });
});
