import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourtSlotState } from '../../../shared/models';
import { CourtStatusChip } from './court-status-chip';

describe('CourtStatusChip', () => {
  let fixture: ComponentFixture<CourtStatusChip>;

  function render(court: CourtSlotState, bookable = false) {
    TestBed.configureTestingModule({ imports: [CourtStatusChip] });
    fixture = TestBed.createComponent(CourtStatusChip);
    fixture.componentRef.setInput('court', court);
    fixture.componentRef.setInput('bookable', bookable);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.chip') as HTMLElement;
  }

  it.each([
    ['BOOKED', 'booked', 'Ocupado'],
    ['FREE', 'free', 'Libre'],
    ['BLOCKED', 'blocked', 'Bloqueado'],
    ['CLOSED', 'closed', 'Cerrado'],
  ] as const)('shows %s with its colour class and Spanish label', (status, css, label) => {
    const chip = render({ courtId: 1, name: 'PC-01', status });

    expect(chip.classList).toContain(css);
    expect(chip.textContent?.replace(/\s+/g, ' ').trim()).toBe(`PC-01 · ${label}`);
    expect(chip.tagName).toBe('SPAN');
  });

  it('is a button that offers to book a free court when bookable', () => {
    const chip = render({ courtId: 1, name: 'PC-01', status: 'FREE' }, true);
    const picked: number[] = [];
    fixture.componentInstance.pick.subscribe((court) => picked.push(court.courtId));

    expect(chip.tagName).toBe('BUTTON');
    expect(chip.getAttribute('aria-label')).toBe('Reservar PC-01');
    chip.click();

    expect(picked).toEqual([1]);
  });

  it('is never bookable unless free', () => {
    expect(render({ courtId: 1, name: 'PC-01', status: 'BOOKED' }, true).tagName).toBe('SPAN');
  });
});
