import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtType, DayOfWeek, Schedule } from '../../../shared/models';
import { DAYS } from '../../schedule/schedule-labels';
import { rangesOf } from '../schedule-matrix.utils';
import { MatrixRow } from '../schedules.facade';
import { CellPick, ScheduleMatrix } from './schedule-matrix';

describe('ScheduleMatrix', () => {
  const pc1: Court = { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true };
  const pc2: Court = { id: 2, name: 'PC-02', type: CourtType.WALL, indoor: false, active: true };
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'WEDNESDAY', open: '08:00', close: '14:00' },
      { day: 'WEDNESDAY', open: '17:00', close: '22:00' },
    ],
  };
  const row = (court: Court, s: Schedule | null): MatrixRow => ({
    court,
    schedule: s,
    missing: s === null,
    days: DAYS.map((day) => ({ day, ranges: rangesOf(s, day) })),
  });

  let fixture: ComponentFixture<ScheduleMatrix>;

  function render(rows: MatrixRow[], loading = false) {
    TestBed.configureTestingModule({
      imports: [ScheduleMatrix],
      providers: [provideSpanishLocale()],
    });
    fixture = TestBed.createComponent(ScheduleMatrix);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('loading', loading);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const courtRows = (element: HTMLElement) => [
    ...element.querySelectorAll<HTMLElement>('[data-testid="court-row"]'),
  ];
  /** The tooltip message bound to an element (MatTooltip keeps it in the directive). */
  const tooltipOf = (element: Element | null | undefined) =>
    fixture.debugElement
      .queryAll(By.directive(MatTooltip))
      .find((debug) => debug.nativeElement === element)
      ?.injector.get(MatTooltip).message;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();

  it('has a PISTA column, the 7 days with the 07h/15h/23h scale and an edit column', () => {
    const element = render([row(pc1, schedule)]);

    const headers = [...element.querySelectorAll('[data-testid="day-header"]')];
    expect(headers.map((h) => h.querySelector('.name')?.textContent?.trim())).toEqual([
      'LUN',
      'MAR',
      'MIÉ',
      'JUE',
      'VIE',
      'SÁB',
      'DOM',
    ]);
    const scale = [...headers[0].querySelectorAll('.scale span')].map((s) => s.textContent);
    expect(scale).toEqual(['07h', '15h', '23h']);
    expect(text(element.querySelector('[data-testid="court-header"]'))).toBe('PISTA');
  });

  it('renders one row per court with 7 cells', () => {
    const element = render([row(pc1, schedule), row(pc2, null)]);

    expect(courtRows(element)).toHaveLength(2);
    for (const court of courtRows(element)) {
      expect(court.querySelectorAll('app-schedule-cell')).toHaveLength(7);
    }
  });

  it('describes each court: name, type · indoor/outdoor and price · slot length', () => {
    const element = render([row(pc1, schedule)]);
    const info = courtRows(element)[0].querySelector('[data-testid="court-info"]');

    expect(text(info?.querySelector('.code'))).toBe('PC-01');
    expect(text(info?.querySelector('.kind'))).toBe('Cristal · Cubierta');
    expect(text(info?.querySelector('.price'))).toBe('14,00 €/turno · 60 min');
  });

  it('shows a court without schedule in amber, inviting to create it in the middle cell', () => {
    const element = render([row(pc2, null)]);
    const court = courtRows(element)[0];

    expect(court.classList).toContain('missing');
    expect(text(court.querySelector('.kind'))).toBe('Muro · Exterior');
    expect(text(court.querySelector('.price'))).toBe('— sin horario');
    const captions = [...court.querySelectorAll('[data-testid="caption"]')].map((c) =>
      c.textContent?.trim(),
    );
    expect(captions).toEqual(['', '', '', 'Sin horario · Crear', '', '', '']);
  });

  it('emits the court, the day and the cell when a cell is clicked', () => {
    const element = render([row(pc1, schedule)]);
    const picks: CellPick[] = [];
    fixture.componentInstance.cellClick.subscribe((pick) => picks.push(pick));

    const cell = courtRows(element)[0].querySelectorAll(
      'app-schedule-cell button',
    )[2] as HTMLButtonElement;
    cell.click();

    expect(picks).toEqual([
      { row: row(pc1, schedule), day: 'WEDNESDAY' satisfies DayOfWeek, anchor: cell },
    ]);
  });

  it('emits the court when its pencil is clicked', () => {
    const element = render([row(pc1, schedule)]);
    const edited: MatrixRow[] = [];
    fixture.componentInstance.editWeek.subscribe((r) => edited.push(r));

    const pencil = courtRows(element)[0].querySelector(
      '[data-testid="edit-week"]',
    ) as HTMLButtonElement;
    expect(pencil.getAttribute('aria-label')).toBe('Editar semana de PC-01');
    pencil.click();

    expect(edited).toEqual([row(pc1, schedule)]);
  });

  it('offers to apply each configured court to all the others, emitting its id', () => {
    const element = render([row(pc1, schedule), row(pc2, null)]);
    const copied: number[] = [];
    fixture.componentInstance.copyCourt.subscribe((id) => copied.push(id));

    const [configured, unconfigured] = courtRows(element).map(
      (court) => court.querySelector('[data-testid="copy-court"]') as HTMLButtonElement,
    );
    expect(configured.getAttribute('aria-label')).toBe('Aplicar PC-01 a todas las demás pistas');
    expect(configured.querySelector('mat-icon')?.textContent?.trim()).toBe('content_copy');
    expect(unconfigured.disabled).toBe(true);
    configured.click();
    unconfigured.click();

    expect(copied).toEqual([1]);
  });

  it('explains the copy button in its tooltip, and why it is disabled', () => {
    const element = render([row(pc1, schedule), row(pc2, null)]);
    const tips = courtRows(element).map((court) =>
      court.querySelector('[data-testid="copy-court-tip"]'),
    );

    expect(tooltipOf(tips[0])).toBe('Aplicar esta pista a todas las demás');
    expect(tooltipOf(tips[1])).toBe('Esta pista no tiene horario');
  });

  it('shows skeleton rows while loading the first time', () => {
    const element = render([], true);

    expect(element.querySelectorAll('[data-testid="skeleton-row"]').length).toBe(3);
    expect(element.textContent).not.toContain('No hay pistas todavía');
  });

  it('shows the empty state when there are no courts', () => {
    const element = render([]);

    expect(text(element.querySelector('[data-testid="empty"]'))).toBe('No hay pistas todavía');
  });
});
