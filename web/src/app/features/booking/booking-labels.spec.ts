import { bookingTimeRange } from './booking-labels';

describe('bookingTimeRange', () => {
  it('spans the first start to the last end, whatever the slot order', () => {
    expect(
      bookingTimeRange({
        slots: [
          { start: '19:00', end: '20:00', price: 16 },
          { start: '18:00', end: '19:00', price: 16 },
        ],
      }),
    ).toBe('18:00–20:00');
  });

  it('is empty without slots', () => {
    expect(bookingTimeRange({ slots: [] })).toBe('');
  });
});
