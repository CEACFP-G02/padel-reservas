import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DayRange } from '../schedule-matrix.utils';
import { ScheduleCell } from './schedule-cell';

describe('ScheduleCell', () => {
  let fixture: ComponentFixture<ScheduleCell>;

  function render(ranges: DayRange[], options: { missing?: boolean; showCreate?: boolean } = {}) {
    TestBed.configureTestingModule({ imports: [ScheduleCell] });
    fixture = TestBed.createComponent(ScheduleCell);
    fixture.componentRef.setInput('courtName', 'PC-01');
    fixture.componentRef.setInput('day', 'WEDNESDAY');
    fixture.componentRef.setInput('ranges', ranges);
    fixture.componentRef.setInput('missing', options.missing ?? false);
    fixture.componentRef.setInput('showCreate', options.showCreate ?? false);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const button = (element: HTMLElement) => element.querySelector('button') as HTMLButtonElement;
  const segments = (element: HTMLElement) =>
    [...element.querySelectorAll<HTMLElement>('[data-testid="segment"]')].map((s) => [
      s.style.left,
      s.style.width,
    ]);
  const caption = (element: HTMLElement) =>
    element.querySelector('[data-testid="caption"]')?.textContent?.trim();

  it('draws one teal segment per opening range on the 07–23 scale, with a caption', () => {
    const element = render([
      { open: '08:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ]);

    expect(segments(element)).toEqual([
      ['6.25%', '37.5%'],
      ['62.5%', '31.25%'],
    ]);
    expect(caption(element)).toBe('08–14 · 17–22');
  });

  it('is a keyboard-accessible button with a spoken label', () => {
    const element = render([
      { open: '08:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ]);

    expect(button(element).type).toBe('button');
    expect(button(element).getAttribute('aria-label')).toBe(
      'PC-01, miércoles, 08:00–14:00 y 17:00–22:00',
    );
  });

  it('shows a closed day as a grey track captioned Cerrado', () => {
    const element = render([]);

    expect(segments(element)).toEqual([]);
    expect(caption(element)).toBe('Cerrado');
    expect(button(element).classList).not.toContain('missing');
    expect(button(element).getAttribute('aria-label')).toBe('PC-01, miércoles, cerrado');
  });

  it('shows a court without schedule as an amber dashed track, inviting to create it in one cell', () => {
    const element = render([], { missing: true, showCreate: true });

    expect(button(element).classList).toContain('missing');
    expect(caption(element)).toBe('Sin horario · Crear');
    expect(button(element).getAttribute('aria-label')).toBe(
      'PC-01, miércoles, sin horario. Crear horario',
    );
  });

  it('has no caption text in the other cells of a court without schedule', () => {
    expect(caption(render([], { missing: true }))).toBe('');
  });

  it('emits its button as the anchor when clicked', () => {
    const element = render([]);
    const picked: HTMLElement[] = [];
    fixture.componentInstance.pick.subscribe((anchor) => picked.push(anchor));

    button(element).click();

    expect(picked).toEqual([button(element)]);
  });
});
