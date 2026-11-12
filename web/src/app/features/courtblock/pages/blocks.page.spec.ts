import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtBlock, CourtType } from '../../../shared/models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import { CourtFacade } from '../../court/court.facade';
import { CourtBlockError, CourtBlockFacade } from '../courtblock.facade';
import { BlockFormDialog } from './block-form.dialog';
import { BlocksPage } from './blocks.page';

describe('BlocksPage', () => {
  const glass: Court = {
    id: 3,
    name: 'Pista 3',
    type: CourtType.GLASS,
    indoor: true,
    active: true,
  };
  const wall: Court = { id: 5, name: 'Pista 5', type: CourtType.WALL, indoor: false, active: true };
  const empty: Court = {
    id: 7,
    name: 'Pista 7',
    type: CourtType.WALL,
    indoor: false,
    active: true,
  };
  const morning: CourtBlock = {
    id: 9,
    courtId: 3,
    date: '2026-06-09',
    start: '07:00',
    end: '09:00',
    reason: 'Mantenimiento',
  };
  const tournament: CourtBlock = {
    id: 20,
    courtId: 5,
    date: '2026-06-10',
    start: '10:00',
    end: '14:00',
    reason: null,
  };
  const lastWeek: CourtBlock = {
    id: 2,
    courtId: 5,
    date: '2026-06-01',
    start: '18:00',
    end: '20:00',
    reason: 'Pintura',
  };

  let facade: {
    blocks: ReturnType<typeof signal<CourtBlock[]>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    listBlocksOfCourts: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
    removeBlock: ReturnType<typeof vi.fn>;
  };
  let courts: {
    activeCourts: ReturnType<typeof signal<Court[]>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    listCourts: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<BlocksPage>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 8, 12, 0));
  });

  afterEach(() => vi.useRealTimers());

  function render(blocks: CourtBlock[] = [morning, tournament]) {
    facade = {
      blocks: signal(blocks),
      loading: signal(false),
      error: signal<string | null>(null),
      listBlocksOfCourts: vi.fn().mockResolvedValue(undefined),
      refresh: vi.fn().mockResolvedValue(undefined),
      removeBlock: vi.fn().mockResolvedValue(undefined),
    };
    courts = {
      activeCourts: signal([glass, wall, empty]),
      loading: signal(false),
      error: signal<string | null>(null),
      listCourts: vi.fn().mockResolvedValue(undefined),
    };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BlocksPage],
      providers: [
        provideSpanishLocale(),
        { provide: CourtBlockFacade, useValue: facade },
        { provide: CourtFacade, useValue: courts },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    fixture = TestBed.createComponent(BlocksPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const rows = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-testid="block-row"]')].map((row) =>
      [...row.querySelectorAll('td')].slice(0, 4).map((cell) => cell.textContent?.trim()),
    );
  const click = (element: Element | null | undefined) => (element as HTMLElement).click();
  const removeButton = (element: HTMLElement, row: number) =>
    element
      .querySelectorAll('[data-testid="block-row"]')
      [row].querySelector('[data-testid="remove"]');
  const dialogClosingWith = (value: unknown) =>
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(value) });
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('is titled Bloqueos and offers "Nuevo bloqueo", not "Nueva pista"', () => {
    const element = render();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Bloqueos');
    expect(element.querySelector('[data-testid="create"]')?.textContent).toContain('Nuevo bloqueo');
    expect(element.textContent).not.toContain('Nueva pista');
  });

  it('loads the active courts and the upcoming blocks of all of them', () => {
    render();

    expect(courts.listCourts).toHaveBeenCalledWith(expect.objectContaining({ active: true }));
    expect(facade.listBlocksOfCourts).toHaveBeenCalledWith([3, 5, 7], { from: '2026-06-08' });
  });

  it('lists only the blocks, with court name, date, time range and reason in Spanish', () => {
    const element = render();

    expect(rows(element)).toEqual([
      ['Pista 3', 'martes, 9 de junio de 2026', '07:00 – 09:00', 'Mantenimiento'],
      ['Pista 5', 'miércoles, 10 de junio de 2026', '10:00 – 14:00', '—'],
    ]);
    expect(element.textContent).not.toContain('Pista 7');
  });

  it('can include past blocks, listed after the upcoming ones', () => {
    const element = render();

    click(element.querySelector('[data-testid="show-past"] input'));
    fixture.detectChanges();
    expect(facade.listBlocksOfCourts).toHaveBeenLastCalledWith([3, 5, 7], {});

    facade.blocks.set([lastWeek, morning, tournament]);
    fixture.detectChanges();
    expect(rows(element).map((row) => row[1])).toEqual([
      'martes, 9 de junio de 2026',
      'miércoles, 10 de junio de 2026',
      'lunes, 1 de junio de 2026',
    ]);
  });

  it('shows a clear empty state and the load error', () => {
    const element = render([]);
    facade.error.set('No se pudieron cargar los bloqueos.');
    fixture.detectChanges();

    expect(element.querySelectorAll('[data-testid="block-row"]').length).toBe(0);
    expect(element.textContent).toContain('No hay bloqueos próximos en ninguna pista.');
    expect(element.querySelector('[data-testid="list-error"]')?.textContent?.trim()).toBe(
      'No se pudieron cargar los bloqueos.',
    );
  });

  describe('Nuevo bloqueo', () => {
    it('opens the block modal with the active courts to choose from, then refreshes', async () => {
      const element = render();
      dialogClosingWith({ ...tournament, id: 21 });

      click(element.querySelector('[data-testid="create"]'));
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(
        BlockFormDialog,
        expect.objectContaining({ data: { courts: [glass, wall, empty] } }),
      );
      expect(snackBar.open).toHaveBeenCalledWith('Bloqueo creado.', 'OK', expect.anything());
      expect(facade.refresh).toHaveBeenCalled();
    });

    it('does nothing when the modal is cancelled', async () => {
      const element = render();
      dialogClosingWith(undefined);

      click(element.querySelector('[data-testid="create"]'));
      await flush();

      expect(facade.refresh).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('removes a block only after confirming, then refreshes', async () => {
      const element = render();
      dialogClosingWith(true);

      click(removeButton(element, 1));
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(
        ConfirmDialog,
        expect.objectContaining({
          data: expect.objectContaining({
            title: 'Quitar bloqueo',
            message: expect.stringMatching(/Pista 5.*10:00 – 14:00/),
            confirmLabel: 'Quitar',
          }),
        }),
      );
      expect(facade.removeBlock).toHaveBeenCalledWith(20);
      expect(snackBar.open).toHaveBeenCalledWith('Bloqueo quitado.', 'OK', expect.anything());
      expect(facade.refresh).toHaveBeenCalled();
    });

    it('does not remove when the confirmation is cancelled', async () => {
      const element = render();
      dialogClosingWith(false);

      click(removeButton(element, 0));
      await flush();

      expect(facade.removeBlock).not.toHaveBeenCalled();
    });

    it('shows the error and still refreshes', async () => {
      const element = render();
      dialogClosingWith(true);
      facade.removeBlock.mockRejectedValue(new CourtBlockError('El bloqueo ya no existe.'));

      click(removeButton(element, 0));
      await flush();

      expect(snackBar.open).toHaveBeenCalledWith(
        'El bloqueo ya no existe.',
        'OK',
        expect.anything(),
      );
      expect(facade.refresh).toHaveBeenCalled();
    });
  });
});
