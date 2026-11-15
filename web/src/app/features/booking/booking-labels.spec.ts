import { bookingTimeRange, cancelledMessage, refundSummary } from './booking-labels';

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

describe('refund wording', () => {
  const at = '2026-06-07T08:00:00Z';

  it('summarises credits and money, es-ES', () => {
    expect(refundSummary({ credits: 1, amount: 14, reference: 're_mock_1', refundedAt: at })).toBe(
      '1 crédito y 14,00\u00a0€',
    );
    expect(refundSummary({ credits: 2, amount: 0, reference: null, refundedAt: at })).toBe(
      '2 créditos',
    );
    expect(refundSummary({ credits: 0, amount: 14, reference: 're_mock_1', refundedAt: at })).toBe(
      '14,00\u00a0€',
    );
    expect(refundSummary({ credits: 0, amount: 0, reference: null, refundedAt: at })).toBe('');
    expect(refundSummary(undefined)).toBe('');
  });

  it('builds the cancel snackbar from the refund of the cancel response', () => {
    expect(
      cancelledMessage({ credits: 1, amount: 14, reference: 're_mock_1', refundedAt: at }),
    ).toBe('Reserva cancelada · devueltos 1 crédito y 14,00\u00a0€');
    expect(cancelledMessage({ credits: 2, amount: 0, reference: null, refundedAt: at })).toBe(
      'Reserva cancelada · devueltos 2 créditos',
    );
    expect(cancelledMessage(undefined)).toBe('Reserva cancelada');
  });
});
