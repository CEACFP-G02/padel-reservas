import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { MatPaginatorModule } from '@angular/material/paginator';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { ProfileDialog } from './profile.dialog';
import { ACTIVE_CLUB_KEY, ActiveClubStore } from '../../../core/club/active-club.store';
import { Club, Role } from '../../models';
import { clubFixture } from '../../../testing/fixtures';
import { API } from '../../../testing/http';
import { Shell } from './shell';

@Component({
  imports: [MatPaginatorModule],
  template: `<mat-paginator [length]="45" [pageSize]="20" [pageSizeOptions]="[10, 20]" />`,
})
class TablePage {
  static created = 0;
  readonly dialog = inject(MatDialog);

  constructor() {
    TablePage.created++;
  }
}

@Component({ template: `<p>Dashboard</p>` })
class DashboardPage {}

const CLUBS: Club[] = [
  clubFixture({ id: 1, name: 'Barcelona' }),
  clubFixture({ id: 3, name: 'Girona', active: false }),
  clubFixture({ id: 2, name: 'Valencia' }),
];

@Component({ template: `<p>Modal</p>` })
class SomeDialog {}

describe('Shell', () => {
  let page: TablePage;
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TablePage.created = 0;
  });
  afterEach(() => localStorage.clear());

  /** Opens the shell at `url`; it asks for the clubs, which are answered unless `answerClubs` is false. */
  async function renderInShell(url = '/table', answerClubs = true): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: Shell,
            children: [
              { path: 'table', component: TablePage },
              { path: 'table/:id', component: TablePage },
              { path: 'dashboard', component: DashboardPage },
            ],
          },
        ]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    if (answerClubs) {
      backend.expectOne(`${API}/clubs`).flush(CLUBS);
    }
    await settle();
    page = harness.fixture.debugElement.query(By.directive(TablePage))?.componentInstance;
    return harness.fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    harness.fixture.detectChanges();
    await TestBed.inject(ApplicationRef).whenStable();
    harness.fixture.detectChanges();
  }

  async function chooseClub(element: HTMLElement, id: number): Promise<void> {
    (element.querySelector('[data-testid="club-menu"]') as HTMLElement).click();
    await settle();
    (document.querySelector(`[data-testid="club-${id}"]`) as HTMLElement).click();
    await settle();
  }

  it('shows the brand mark in the top bar wordmark', async () => {
    const element = await renderInShell();
    const wordmark = element.querySelector('.wordmark');

    expect(wordmark?.querySelector('.wordmark-badge app-brand-mark svg')).not.toBeNull();
    expect(wordmark?.querySelector('mat-icon')).toBeNull();
    expect(wordmark?.getAttribute('aria-label')).toBe('Pádel Reservas');
  });

  it('shows every paginator of its pages in Spanish', async () => {
    const element = await renderInShell();
    const paginator = element.querySelector('mat-paginator');

    expect(paginator?.textContent).toContain('Elementos por página');
    expect(paginator?.textContent).toContain('1–20 de 45');
    expect(paginator?.querySelector('button[aria-label="Página siguiente"]')).not.toBeNull();
    expect(paginator?.querySelector('button[aria-label="Página anterior"]')).not.toBeNull();
  });

  it('opens every dialog of its pages with the shared fade animation', async () => {
    await renderInShell();

    const ref = page.dialog.open(SomeDialog);
    await TestBed.inject(ApplicationRef).whenStable();

    const pane = document.querySelector('.cdk-overlay-pane.mat-mdc-dialog-panel');
    expect(pane?.classList).toContain('app-dialog');
    expect(ref.componentInstance).toBeInstanceOf(SomeDialog);
    ref.close();
  });

  describe('Mi perfil', () => {
    async function openProfileFromTheUserMenu(result: unknown) {
      const element = await renderInShell();
      // The shell provides its own MatDialog (dialog defaults); its pages, like this one, share it.
      const open = vi
        .spyOn(page.dialog, 'open')
        .mockReturnValue({ afterClosed: () => of(result) } as ReturnType<MatDialog['open']>);
      const snack = vi
        .spyOn(TestBed.inject(MatSnackBar), 'open')
        .mockReturnValue(undefined as never);

      (element.querySelector('[data-testid="user-menu"]') as HTMLElement).click();
      await TestBed.inject(ApplicationRef).whenStable();
      const item = document.querySelector('[data-testid="profile"]') as HTMLElement;
      expect(item.textContent).toContain('Mi perfil');
      item.click();
      return { open, snack };
    }

    it('opens the profile dialog from the user menu and confirms the save', async () => {
      const { open, snack } = await openProfileFromTheUserMenu({
        id: 1,
        name: 'Dueño Pistas',
        email: 'owner@padel.test',
        phone: null,
        role: Role.OWNER,
      });

      expect(open).toHaveBeenCalledWith(ProfileDialog);
      expect(snack).toHaveBeenCalledWith('Perfil actualizado', 'OK', { duration: 4000 });
    });

    it('says nothing when the dialog is cancelled', async () => {
      const { snack } = await openProfileFromTheUserMenu(undefined);

      expect(snack).not.toHaveBeenCalled();
    });
  });

  describe('active club', () => {
    it('shows the active club in the top bar and lists every club, marking the inactive ones', async () => {
      const element = await renderInShell();

      const trigger = element.querySelector('[data-testid="club-menu"]') as HTMLElement;
      expect(trigger.textContent).toContain('Barcelona');
      trigger.click();
      await settle();

      expect(document.querySelector('[data-testid="club-1"]')?.textContent).toContain('Barcelona');
      expect(document.querySelector('[data-testid="club-2"]')?.textContent).toContain('Valencia');
      const girona = document.querySelector('[data-testid="club-3"]') as HTMLButtonElement;
      expect(girona.textContent).toContain('Girona');
      expect(girona.textContent).toContain('Inactivo');
      expect(girona.disabled).toBe(true);
      expect(document.querySelector('[data-testid="manage-clubs"]')?.getAttribute('href')).toBe(
        '/clubs',
      );
    });

    it('makes the chosen club the active one and reloads the page on screen', async () => {
      const element = await renderInShell();
      const before = page;

      await chooseClub(element, 2);

      expect(TestBed.inject(ActiveClubStore).activeClubId()).toBe(2);
      expect(element.querySelector('[data-testid="club-menu"]')?.textContent).toContain('Valencia');
      expect(TablePage.created).toBe(2);
      expect(
        harness.fixture.debugElement.query(By.directive(TablePage)).componentInstance,
      ).not.toBe(before);
    });

    it('goes to the dashboard when the page shows something of the previous club', async () => {
      const element = await renderInShell('/table/7');

      await chooseClub(element, 2);

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('shows the page at once with the saved club, and does not reload it when the club list confirms it', async () => {
      localStorage.setItem(ACTIVE_CLUB_KEY, '2');
      await renderInShell('/table', false);
      expect(TablePage.created).toBe(1);

      backend.expectOne(`${API}/clubs`).flush(CLUBS);
      await settle();

      expect(TestBed.inject(ActiveClubStore).activeClubId()).toBe(2);
      expect(TablePage.created).toBe(1);
    });

    it('waits for the clubs before showing a page when no club was saved', async () => {
      await renderInShell('/table', false);
      expect(TablePage.created).toBe(0);

      backend.expectOne(`${API}/clubs`).flush(CLUBS);
      await settle();

      expect(TestBed.inject(ActiveClubStore).activeClubId()).toBe(1);
      expect(TablePage.created).toBe(1);
    });

    it('still shows the page when the clubs cannot be loaded', async () => {
      await renderInShell('/table', false);

      backend.expectOne(`${API}/clubs`).flush(null, { status: 500, statusText: 'Error' });
      await settle();

      expect(TablePage.created).toBe(1);
    });
  });
});
