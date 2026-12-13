import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
import { provideSpanishPaginator } from '../../../core/locale/spanish-paginator-intl';
import { provideDialogDefaults } from '../dialog/dialog-defaults';
import { navItems } from '../nav-list/nav-items';
import { BrandMarkComponent } from '../brand-mark/brand-mark';
import { NavList } from '../nav-list/nav-list';
import { ProfileDialog } from './profile.dialog';

/** A url that names a court, booking, client… by id: after a club switch it would point into the previous club. */
const ID_IN_URL = /\/\d+(\/|$)/;

/**
 * Authenticated layout: top bar with wordmark, active-club selector and user menu, side navigation, routed
 * content. It loads the owner's clubs; switching club re-creates the page on screen so it loads the new club.
 */
@Component({
  selector: 'app-shell',
  providers: [provideSpanishPaginator(), provideDialogDefaults()],
  imports: [
    MatSidenavModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDividerModule,
    RouterLink,
    RouterOutlet,
    NavList,
    BrandMarkComponent,
  ],
  template: `
    <mat-toolbar class="topbar">
      <button matIconButton (click)="sidenav.toggle()" aria-label="Abrir menú">
        <mat-icon>menu</mat-icon>
      </button>
      <a class="wordmark" routerLink="/dashboard" aria-label="Pádel Reservas">
        <span class="wordmark-badge"><app-brand-mark [size]="20" /></span>
        <span class="wordmark-text">Pádel <strong>Reservas</strong></span>
      </a>
      <span class="spacer"></span>
      <button
        matButton
        class="club"
        [matMenuTriggerFor]="clubMenu"
        aria-label="Club activo"
        data-testid="club-menu"
      >
        <mat-icon>apartment</mat-icon>
        <span class="club-name">{{ clubs.activeClub()?.name ?? 'Club' }}</span>
        <mat-icon iconPositionEnd>expand_more</mat-icon>
      </button>
      <mat-menu #clubMenu="matMenu" xPosition="before">
        @for (club of clubs.clubs(); track club.id) {
          <button
            mat-menu-item
            [disabled]="!club.active"
            [attr.data-testid]="'club-' + club.id"
            (click)="clubs.select(club.id)"
          >
            <mat-icon>{{ club.id === clubs.activeClubId() ? 'check' : 'apartment' }}</mat-icon>
            <span>{{ club.name }}</span>
            @if (!club.active) {
              <span class="inactive-tag">Inactivo</span>
            }
          </button>
        }
        <mat-divider />
        <a mat-menu-item routerLink="/clubs" data-testid="manage-clubs">
          <mat-icon>settings</mat-icon>
          <span>Gestionar clubes</span>
        </a>
      </mat-menu>
      <button
        matButton
        class="user"
        [matMenuTriggerFor]="userMenu"
        aria-label="Menú de usuario"
        data-testid="user-menu"
      >
        <span class="avatar" aria-hidden="true">
          @if (initial()) {
            {{ initial() }}
          } @else {
            <mat-icon>person</mat-icon>
          }
        </span>
        <span class="user-name">{{ userName() }}</span>
        <mat-icon iconPositionEnd>expand_more</mat-icon>
      </button>
      <mat-menu #userMenu="matMenu" xPosition="before">
        <div class="menu-header">
          <strong>{{ userName() }}</strong>
          <span>{{ userEmail() }}</span>
        </div>
        <mat-divider />
        <button mat-menu-item data-testid="profile" (click)="openProfile()">
          <mat-icon>person</mat-icon>
          <span>Mi perfil</span>
        </button>
        <button mat-menu-item (click)="auth.logout()">
          <mat-icon>logout</mat-icon>
          <span>Cerrar sesión</span>
        </button>
      </mat-menu>
    </mat-toolbar>

    <mat-sidenav-container class="shell">
      <mat-sidenav #sidenav [mode]="isHandset() ? 'over' : 'side'" [opened]="!isHandset()">
        <app-nav-list [items]="navItems()" (click)="isHandset() && sidenav.close()" />
      </mat-sidenav>

      <mat-sidenav-content>
        <main class="content">
          @if (ready()) {
            <!-- A new generation re-creates the outlet, and with it the page, for the new club. -->
            @for (generation of [generation()]; track generation) {
              <router-outlet />
            }
          }
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .topbar {
      position: relative;
      z-index: 3;
      gap: 8px;
      padding: 0 16px 0 8px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      box-shadow: var(--app-shadow-sm);
    }
    .wordmark {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }
    .wordmark-badge {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: var(--app-radius-sm);
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      box-shadow: inset 0 -3px 0 var(--app-accent);
    }
    .wordmark-text {
      font: var(--mat-sys-title-large);
      letter-spacing: -0.01em;
    }
    .wordmark-text strong {
      color: var(--mat-sys-primary);
      font-weight: 700;
    }
    .spacer {
      flex: 1;
    }
    .user,
    .club {
      --mat-button-text-label-text-color: var(--mat-sys-on-surface);
    }
    .club-name {
      display: inline-block;
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: middle;
    }
    .inactive-tag {
      margin-left: 8px;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-small);
    }
    .avatar {
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin-right: 8px;
      border-radius: 50%;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font-weight: 600;
    }
    .avatar mat-icon {
      width: 20px;
      height: 20px;
      font-size: 20px;
      margin: 0;
    }
    .menu-header {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 12px 16px;
      font: var(--mat-sys-body-medium);
    }
    .menu-header span {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .shell {
      flex: 1;
    }
    mat-sidenav {
      width: 248px;
      border-right: 1px solid var(--mat-sys-outline-variant);
    }
    .content {
      max-width: 1280px;
      margin: 0 auto;
      padding: 32px;
    }
    @media (max-width: 599.98px) {
      .user-name,
      .wordmark-text {
        display: none;
      }
      .club-name {
        max-width: 96px;
      }
      .content {
        padding: 16px;
      }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthFacade);
  protected readonly clubs = inject(ClubFacade);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly navItems = computed(() => navItems(this.url()));
  protected readonly userEmail = computed(() => this.auth.currentUser()?.email ?? '');
  protected readonly userName = computed(() => this.auth.currentUser()?.name || this.userEmail());
  protected readonly initial = computed(() => this.userName().charAt(0).toUpperCase());
  protected readonly isHandset = toSignal(
    inject(BreakpointObserver)
      .observe(Breakpoints.Handset)
      .pipe(map((result) => result.matches)),
    { initialValue: false },
  );

  /**
   * Pages render once a club is known, so they never load one club and then show another: at once with the
   * saved club, otherwise after the club list (or its failure: the backend then uses its default club).
   */
  protected readonly ready = computed(
    () => this.clubs.activeClubId() !== null || this.clubs.loaded(),
  );
  protected readonly generation = signal(0);

  constructor() {
    void this.clubs.loadClubs();
    // Only a change from one club to another reloads: the list confirming the saved club, or giving the first
    // club before any page was shown, does not.
    let last = this.clubs.activeClubId();
    effect(() => {
      const id = this.clubs.activeClubId();
      const previous = last;
      last = id;
      if (previous !== null && id !== null && id !== previous) {
        untracked(() => this.reloadPage());
      }
    });
  }

  private reloadPage(): void {
    if (ID_IN_URL.test(this.router.url.split(/[?#]/)[0])) {
      void this.router.navigateByUrl('/dashboard');
    } else {
      this.generation.update((n) => n + 1);
    }
  }

  /** The facade makes the saved user the current one, so the top bar shows the new name at once. */
  protected openProfile(): void {
    this.dialog
      .open(ProfileDialog)
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snackBar.open('Perfil actualizado', 'OK', { duration: 4000 });
        }
      });
  }
}
