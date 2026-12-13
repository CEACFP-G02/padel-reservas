import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { ClubFacade } from '../../../core/club/club.facade';
import { Club } from '../../../shared/models';
import { clubFixture } from '../../../testing/fixtures';
import { ClubFormDialog } from './club-form.dialog';
import { ClubListPage } from './club-list.page';

describe('ClubListPage', () => {
  const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
  const girona = clubFixture({ id: 3, name: 'Girona', active: false });

  let facade: {
    clubs: ReturnType<typeof signal<Club[]>>;
    activeClubId: ReturnType<typeof signal<number | null>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    loadClubs: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };

  function render(): HTMLElement {
    facade = {
      clubs: signal([barcelona, girona]),
      activeClubId: signal<number | null>(1),
      loading: signal(false),
      error: signal<string | null>(null),
      loadClubs: vi.fn().mockResolvedValue(undefined),
    };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ClubListPage],
      providers: [
        { provide: ClubFacade, useValue: facade },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    const fixture = TestBed.createComponent(ClubListPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const dialogClosingWith = (value: unknown) =>
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(value) });
  const click = (element: Element | null) => (element as HTMLButtonElement).click();
  const flush = () => new Promise((resolve) => setTimeout(resolve));
  const rows = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-testid="club-row"]')].map((row) =>
      [...row.querySelectorAll('td')].slice(0, 2).map((cell) => cell.textContent?.trim()),
    );

  it('reloads the clubs and lists every club with its state, marking the one in use', () => {
    const element = render();

    expect(facade.loadClubs).toHaveBeenCalled();
    expect(element.querySelector('h1')?.textContent).toContain('Clubes');
    expect(rows(element)).toEqual([
      ['Barcelona En uso', 'Activo'],
      ['Girona', 'Inactivo'],
    ]);
  });

  it('shows a load error', () => {
    const element = render();
    facade.error.set('No se pudieron cargar los clubes.');
    TestBed.tick();

    expect(element.querySelector('[data-testid="list-error"]')?.textContent).toContain(
      'No se pudieron cargar los clubes.',
    );
  });

  it('opens the club modal empty to create, then confirms', async () => {
    const element = render();
    dialogClosingWith(clubFixture({ id: 4, name: 'Lleida' }));

    click(element.querySelector('[data-testid="create"]'));
    await flush();

    expect(dialog.open).toHaveBeenCalledWith(
      ClubFormDialog,
      expect.objectContaining({ data: null }),
    );
    expect(snackBar.open).toHaveBeenCalledWith('Club «Lleida» creado.', 'OK', expect.anything());
  });

  it('opens the same modal with the club to edit', async () => {
    const element = render();
    dialogClosingWith({ ...girona, active: true });

    click(element.querySelectorAll('[data-testid="edit"]')[1]);
    await flush();

    expect(dialog.open).toHaveBeenCalledWith(
      ClubFormDialog,
      expect.objectContaining({ data: girona }),
    );
    expect(snackBar.open).toHaveBeenCalledWith(
      'Club «Girona» actualizado.',
      'OK',
      expect.anything(),
    );
  });

  it('says nothing when the modal is cancelled', async () => {
    const element = render();
    dialogClosingWith(undefined);

    click(element.querySelector('[data-testid="create"]'));
    await flush();

    expect(snackBar.open).not.toHaveBeenCalled();
  });
});
