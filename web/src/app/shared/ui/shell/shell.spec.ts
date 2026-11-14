import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { MatPaginatorModule } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Shell } from './shell';

@Component({
  imports: [MatPaginatorModule],
  template: `<mat-paginator [length]="45" [pageSize]="20" [pageSizeOptions]="[10, 20]" />`,
})
class TablePage {
  readonly dialog = inject(MatDialog);
}

@Component({ template: `<p>Modal</p>` })
class SomeDialog {}

describe('Shell', () => {
  let page: TablePage;

  async function renderInShell(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: Shell, children: [{ path: 'table', component: TablePage }] },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/table');
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    page = harness.fixture.debugElement.query(By.directive(TablePage)).componentInstance;
    return harness.fixture.nativeElement as HTMLElement;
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
});
