import { PaymentError } from '../shared/payment/payment-error';
import { PaymentRequest, PaymentResult } from '../shared/payment/payment-progress.service';

/**
 * A PaymentProgressService that runs the action at once, with no modal, and resolves like the real one when the
 * client accepts a success, changes card after a decline or closes a failure.
 */
export function fakePaymentProgress() {
  const run = vi.fn(async <T>(request: PaymentRequest<T>): Promise<PaymentResult<T>> => {
    try {
      return { status: 'success', value: await request.action() };
    } catch (error) {
      if (!(error instanceof PaymentError)) {
        return { status: 'error', message: 'No se pudo completar el pago.' };
      }
      const status = error.kind === 'declined' ? 'declined' : error.kind === 'rejected' ? 'rejected' : 'error';
      return { status, message: error.message };
    }
  });
  return { run };
}
