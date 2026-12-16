const BRANDS: Record<string, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', AMEX: 'Amex' };

/** `Visa •••• 4242`; `null` without a card. */
export function cardLabel(method: { brand: string; last4: string } | null | undefined): string | null {
  return method ? `${BRANDS[method.brand] ?? 'Tarjeta'} •••• ${method.last4}` : null;
}
