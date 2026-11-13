/**
 * Why a money payment did not go through, with a Spanish message for the UI:
 * - `declined`: the gateway refused the card (402), another card may work;
 * - `rejected`: the request was refused before charging anything (e.g. slot taken, pack gone);
 * - `failed`: anything else (network, server), worth retrying.
 */
export type PaymentFailureKind = 'declined' | 'rejected' | 'failed';

export class PaymentError extends Error {
  constructor(
    readonly kind: PaymentFailureKind,
    message: string,
  ) {
    super(message);
  }
}
