import { cardLabel } from './card-label';

describe('cardLabel', () => {
  it('names the brand in UI style with the last 4 digits', () => {
    expect(cardLabel({ brand: 'VISA', last4: '4242' })).toBe('Visa •••• 4242');
    expect(cardLabel({ brand: 'MASTERCARD', last4: '4444' })).toBe('Mastercard •••• 4444');
    expect(cardLabel({ brand: 'AMEX', last4: '0005' })).toBe('Amex •••• 0005');
    expect(cardLabel({ brand: 'OTHER', last4: '1111' })).toBe('Tarjeta •••• 1111');
  });

  it('is null without a card', () => {
    expect(cardLabel(null)).toBeNull();
  });
});
