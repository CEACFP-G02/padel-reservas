import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourtSlotState, SlotOccupancy } from '../../../shared/models';
import { SlotRow } from './slot-row';

describe('SlotRow', () => {
  const slot: SlotOccupancy = {
    start: '08:00',
    end: '09:00',
    openCourts: 5,
    bookedCourts: 2,
    courts: [
      { courtId: 1, name: 'PC-01', status: 'BOOKED' },
      { courtId: 2, name: 'PC-02', status: 'BOOKED' },
      { courtId: 3, name: 'PC-03', status: 'FREE' },
      { courtId: 4, name: 'PC-04', status: 'FREE' },
      { courtId: 5, name: 'PC-05', status: 'FREE' },
      { courtId: 6, name: 'PE-06', status: 'BLOCKED' },
      { courtId: 7, name: 'PE-07', status: 'CLOSED' },
    ],
  };

  let fixture: ComponentFixture<SlotRow>;

  function render(expanded = false, bookable = true, value: SlotOccupancy = slot) {
    TestBed.configureTestingModule({ imports: [SlotRow] });
    fixture = TestBed.createComponent(SlotRow);
    fixture.componentRef.setInput('slot', value);
    fixture.componentRef.setInput('expanded', expanded);
    fixture.componentRef.setInput('bookable', bookable);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

  it('shows the time range and booked / open courts', () => {
    const element = render();

    expect(text(element.querySelector('[data-testid="time"]'))).toBe('08:00–09:00');
    expect(text(element.querySelector('[data-testid="count"]'))).toBe('2 / 5');
  });

  it('draws the booked and free shares of the open courts, plus a thin segment per blocked court', () => {
    const element = render();

    expect((element.querySelector('.segment.booked') as HTMLElement).style.width).toBe('40%');
    expect((element.querySelector('.segment.free') as HTMLElement).style.width).toBe('60%');
    const blocked = element.querySelector('.blocked-mark') as HTMLElement;
    expect(blocked.getAttribute('data-count')).toBe('1');
    expect(blocked.getAttribute('title')).toBe('1 pista bloqueada');
  });

  it('has no blocked segment when no court is blocked', () => {
    const element = render(false, true, {
      ...slot,
      courts: slot.courts.filter((c) => c.status !== 'BLOCKED'),
    });

    expect(element.querySelector('.blocked-mark')).toBeNull();
  });

  it('toggles when its header is clicked, telling assistive tech whether it is expanded', () => {
    const element = render();
    let toggles = 0;
    fixture.componentInstance.toggle.subscribe(() => toggles++);
    const header = element.querySelector('[data-testid="row-header"]') as HTMLButtonElement;

    expect(header.getAttribute('aria-expanded')).toBe('false');
    header.click();

    expect(toggles).toBe(1);
  });

  it('expands to one chip per court with its status class', () => {
    const element = render(true);

    expect(element.querySelector('[data-testid="detail"]')?.classList).toContain('open');
    expect(element.querySelector('[data-testid="row-header"]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    const chips = [...element.querySelectorAll('.chip')];
    expect(chips.map((chip) => chip.className.split(' ').find((c) => c !== 'chip'))).toEqual([
      'booked',
      'booked',
      'free',
      'free',
      'free',
      'blocked',
      'closed',
    ]);
  });

  it('keeps the detail collapsed and out of the tab order when not expanded', () => {
    const detail = render(false).querySelector('[data-testid="detail"]') as HTMLElement;

    expect(detail.classList).not.toContain('open');
    expect(detail.hasAttribute('inert')).toBe(true);
  });

  it('forwards a free court to book, only when the slot is bookable', () => {
    let element = render(true, true);
    const booked: CourtSlotState[] = [];
    fixture.componentInstance.book.subscribe((court) => booked.push(court));

    (element.querySelector('button.chip.free') as HTMLButtonElement).click();
    expect(booked.map((c) => c.name)).toEqual(['PC-03']);

    TestBed.resetTestingModule();
    element = render(true, false);
    expect(element.querySelector('button.chip')).toBeNull();
  });
});
