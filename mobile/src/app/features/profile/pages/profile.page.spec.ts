import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ModalController, provideIonicAngular, ToastController } from '@ionic/angular';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
import { Club, Role, User } from '../../../shared/models';
import { clubFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { EditProfileModalComponent } from '../edit/edit-profile.modal';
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
  const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
  const valencia = clubFixture({ id: 2, name: 'Valencia' });
  const girona = clubFixture({ id: 3, name: 'Girona' });
  let clubs: {
    clubs: WritableSignal<Club[]>;
    activeClubId: WritableSignal<number | null>;
    joinable: WritableSignal<Club[]>;
    error: WritableSignal<string | null>;
    listPublicClubs: ReturnType<typeof vi.fn>;
    joinClub: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    clubs = {
      clubs: signal([barcelona, valencia]),
      activeClubId: signal(1),
      joinable: signal([girona]),
      error: signal(null),
      listPublicClubs: vi.fn().mockResolvedValue(undefined),
      joinClub: vi.fn().mockResolvedValue(true),
      select: vi.fn(),
    };
  });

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
        { provide: ClubFacade, useValue: clubs },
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

  describe('Club', () => {
    let toastCreate: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      toastCreate = vi.fn().mockResolvedValue({ present: vi.fn() });
      TestBed.overrideProvider(ToastController, { useValue: { create: toastCreate } });
    });

    const change = (element: HTMLElement | null, value: number) =>
      element!.dispatchEvent(new CustomEvent('ionChange', { detail: { value } }));

    it('shows the active club among theirs', () => {
      const { q } = render();

      expect(q('club-select')!.getAttribute('label')).toBe('Club');
      expect((q('club-select') as HTMLIonSelectElement).value).toBe(1);
      const options = [...q('club-select')!.querySelectorAll('ion-select-option')].map((o) => textOf(o as HTMLElement));
      expect(options).toEqual(['Barcelona', 'Valencia']);
    });

    it('switches the active club', () => {
      const { q } = render();
      change(q('club-select'), 2);
      expect(clubs.select).toHaveBeenCalledWith(2);
    });

    it('does not switch to the club that is already active', () => {
      const { q } = render();
      change(q('club-select'), 1);
      expect(clubs.select).not.toHaveBeenCalled();
    });

    it('offers to join the public clubs they are not in yet, loaded when the page opens', () => {
      const { q } = render();

      expect(clubs.listPublicClubs).toHaveBeenCalled();
      expect(q('join-select')!.getAttribute('label')).toBe('Unirme a otro club');
      const options = [...q('join-select')!.querySelectorAll('ion-select-option')].map((o) => textOf(o as HTMLElement));
      expect(options).toEqual(['Girona']);
    });

    it('joins a club and says so', async () => {
      const { q } = render();
      change(q('join-select'), 3);

      expect(clubs.joinClub).toHaveBeenCalledWith(3);
      await vi.waitFor(() =>
        expect(toastCreate).toHaveBeenCalledWith(
          expect.objectContaining({ message: 'Te has unido a Girona', color: 'success' }),
        ),
      );
    });

    it('explains a failed join', async () => {
      clubs.joinClub.mockImplementation(async () => {
        clubs.error.set('Ese club ya no está disponible.');
        return false;
      });
      const { q } = render();
      change(q('join-select'), 3);

      await vi.waitFor(() =>
        expect(toastCreate).toHaveBeenCalledWith(
          expect.objectContaining({ message: 'Ese club ya no está disponible.', color: 'danger' }),
        ),
      );
    });

    it('hides the join option when there is no other club', () => {
      clubs.joinable.set([]);
      const { q } = render();
      expect(q('join-select')).toBeNull();
    });
  });

  describe('Editar perfil', () => {
    let modalCreate: ReturnType<typeof vi.fn>;
    let toastCreate: ReturnType<typeof vi.fn>;

    function closingWith(role: string): void {
      modalCreate = vi.fn().mockResolvedValue({ present: vi.fn(), onDidDismiss: vi.fn().mockResolvedValue({ role }) });
      toastCreate = vi.fn().mockResolvedValue({ present: vi.fn() });
      TestBed.overrideProvider(ModalController, { useValue: { create: modalCreate } });
      TestBed.overrideProvider(ToastController, { useValue: { create: toastCreate } });
    }

    it('opens the edit modal, and tells "Perfil actualizado" once saved', async () => {
      closingWith('saved');
      const { q } = render();

      expect(textOf(q('edit'))).toBe('Editar perfil');
      q('edit')!.click();
      await vi.waitFor(() => expect(toastCreate).toHaveBeenCalled());

      expect(modalCreate).toHaveBeenCalledWith(
        expect.objectContaining({ component: EditProfileModalComponent, cssClass: 'edit-profile-modal' }),
      );
      expect(toastCreate).toHaveBeenCalledWith(expect.objectContaining({ message: 'Perfil actualizado', color: 'success' }));
    });

    it('says nothing when the modal is cancelled', async () => {
      closingWith('cancel');
      const { q } = render();

      q('edit')!.click();
      await vi.waitFor(() => expect(modalCreate).toHaveBeenCalled());
      await Promise.resolve();

      expect(toastCreate).not.toHaveBeenCalled();
    });

    it('is not offered until the profile is loaded', () => {
      closingWith('cancel');
      const { q } = render({ profile: null, error: 'No se pudo cargar tu perfil.' });

      expect(q('edit')).toBeNull();
    });
  });
});
