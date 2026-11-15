import { BookingRefund } from '../../shared/models';
import { formatPrice } from '../../shared/util/format';

const NOTHING_TO_REFUND = 'No había importe que devolver.';

/** "Te hemos devuelto 1 crédito y 14,00 € a tu tarjeta", or that nothing was paid. */
export function refundMessage(refund: BookingRefund | null | undefined): string {
  const parts: string[] = [];
  if (refund?.credits) {
    parts.push(`${refund.credits} ${refund.credits === 1 ? 'crédito' : 'créditos'}`);
  }
  if (refund?.amount) {
    parts.push(`${formatPrice(refund.amount)} a tu tarjeta`);
  }
  return parts.length ? `Te hemos devuelto ${parts.join(' y ')}` : NOTHING_TO_REFUND;
}
