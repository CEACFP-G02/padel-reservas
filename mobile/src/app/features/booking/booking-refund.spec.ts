import { refundMessage } from './booking-refund';

describe('refundMessage', () => {
  const at = '2026-06-07T08:00:00Z';
  const nbsp = (text: string) => text.replace(/ /g, ' ');

  it('tells the credits given back', () => {
    expect(refundMessage({ credits: 1, amount: 0, reference: null, refundedAt: at })).toBe('Te hemos devuelto 1 crédito');
    expect(refundMessage({ credits: 2, amount: 0, reference: null, refundedAt: at })).toBe(
      'Te hemos devuelto 2 créditos',
    );
  });

  it('tells the money refunded to the card, formatted es-ES', () => {
    expect(nbsp(refundMessage({ credits: 0, amount: 14, reference: 're_mock_1', refundedAt: at }))).toBe(
      'Te hemos devuelto 14,00 € a tu tarjeta',
    );
  });

  it('tells both when the booking was paid with credits and card', () => {
    expect(nbsp(refundMessage({ credits: 1, amount: 14, reference: 're_mock_1', refundedAt: at }))).toBe(
      'Te hemos devuelto 1 crédito y 14,00 € a tu tarjeta',
    );
  });

  it('says there was nothing to give back without a refund', () => {
    expect(refundMessage(undefined)).toBe('No había importe que devolver.');
    expect(refundMessage(null)).toBe('No había importe que devolver.');
    expect(refundMessage({ credits: 0, amount: 0, reference: null, refundedAt: at })).toBe(
      'No había importe que devolver.',
    );
  });
});
