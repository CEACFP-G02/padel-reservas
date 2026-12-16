import { scheduleFixture } from '../../testing/fixtures';
import { courtKind, priceTag, weeklyHours } from './court-schedule';
import { CourtType } from '../../shared/models';

describe('court-schedule', () => {
  it('weeklyHours lists Monday to Sunday, ranges in time order, closed days as Cerrado', () => {
    expect(weeklyHours(scheduleFixture())).toEqual([
      { day: 'Lun', hours: '08:00–14:00 · 17:00–22:00', closed: false },
      { day: 'Mar', hours: 'Cerrado', closed: true },
      { day: 'Mié', hours: 'Cerrado', closed: true },
      { day: 'Jue', hours: 'Cerrado', closed: true },
      { day: 'Vie', hours: 'Cerrado', closed: true },
      { day: 'Sáb', hours: 'Cerrado', closed: true },
      { day: 'Dom', hours: '09:00–14:00', closed: false },
    ]);
  });

  it('weeklyHours of a court closed all week', () => {
    expect(weeklyHours(scheduleFixture({ weekdays: [] })).every((row) => row.closed)).toBe(true);
  });

  it('priceTag shows the price of one slot and its length', () => {
    // Intl puts a no-break space before the euro sign.
    const plain = (text: string) => text.replace(/\s/g, ' ');
    expect(plain(priceTag(scheduleFixture()))).toBe('14,00 €/turno · 60 min');
    expect(plain(priceTag(scheduleFixture({ price: 16.5, slotMinutes: 90 })))).toBe('16,50 €/turno · 90 min');
  });

  it('courtKind reads "Cristal · Cubierta" style', () => {
    expect(courtKind({ type: CourtType.GLASS, indoor: true })).toBe('Cristal · Cubierta');
    expect(courtKind({ type: CourtType.WALL, indoor: false })).toBe('Muro · Exterior');
  });
});
