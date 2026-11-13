import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';

import { PaymentError } from './payment-error';
import { PaymentProgressModalComponent } from './payment-progress.modal';
import { PaymentProgressService, PaymentSession } from './payment-progress.service';

describe('PaymentProgressService', () => {
  const visa = { brand: 'VISA', last4: '4242' };
  let create: ReturnType<typeof vi.fn>;
  let modal: { present: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn>; onDidDismiss: () => Promise<unknown> };
  let externalDismiss: () => void;
  let reducedMotion: boolean;

  beforeEach(() => {
    vi.useFakeTimers();
    reducedMotion = false;
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reducedMotion && query.includes('reduce') }));
    modal = {
      present: vi.fn().mockResolvedValue(undefined),
      dismiss: vi.fn().mockResolvedValue(true),
      onDidDismiss: () => new Promise((resolve) => (externalDismiss = () => resolve({}))),
    };
    create = vi.fn().mockResolvedValue(modal);
    TestBed.configureTestingModule({ providers: [{ provide: ModalController, useValue: { create } }] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** An action that settles after `ms`. */
  const after = <T>(ms: number, outcome: () => T) => vi.fn(() => new Promise<T>((resolve, reject) =>
    setTimeout(() => {
      try {
        resolve(outcome());
      } catch (error) {
        reject(error);
      }
    }, ms),
  ));

  async function start<T>(action: () => Promise<T>, amount = 14) {
    const service = TestBed.inject(PaymentProgressService);
    const result = service.run({ amount, method: visa, action });
    await vi.advanceTimersByTimeAsync(0);
    const options = create.mock.calls[0][0];
    const session = options.componentProps.session as PaymentSession<T>;
    return { result, options, session };
  }

  it('opens the progress modal with the amount and card, not dismissible by backdrop', async () => {
    const { options } = await start(after(200, () => 'ok'));

    expect(options.component).toBe(PaymentProgressModalComponent);
    expect(options.componentProps).toEqual(expect.objectContaining({ amount: 14, method: visa }));
    expect(options.backdropDismiss).toBe(false);
    expect(modal.present).toHaveBeenCalled();
  });

  it('keeps contacting for at least 2200 ms even when the API answers at 200 ms', async () => {
    const action = after(200, () => 'paid');
    const { result, session } = await start(action);
    expect(action).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2199);
    expect(session.phase()).toBe('contacting');
    await vi.advanceTimersByTimeAsync(1);
    expect(session.phase()).toBe('success');

    session.accept();
    await expect(result).resolves.toEqual({ status: 'success', value: 'paid' });
    expect(modal.dismiss).toHaveBeenCalled();
  });

  it('waits for a slow API (4 s) before showing success', async () => {
    const { session } = await start(after(4000, () => 'paid'));

    await vi.advanceTimersByTimeAsync(3999);
    expect(session.phase()).toBe('contacting');
    await vi.advanceTimersByTimeAsync(1);
    expect(session.phase()).toBe('success');
  });

  it('a declined card shows the declined phase with its message; Cambiar tarjeta resolves declined', async () => {
    const { result, session } = await start(
      after(200, () => {
        throw new PaymentError('declined', 'Pago rechazado: prueba con otra tarjeta.');
      }),
    );
    await vi.advanceTimersByTimeAsync(2200);

    expect(session.phase()).toBe('declined');
    expect(session.message()).toBe('Pago rechazado: prueba con otra tarjeta.');
    session.changeCard();
    await expect(result).resolves.toEqual({ status: 'declined', message: 'Pago rechazado: prueba con otra tarjeta.' });
  });

  it('closing a declined payment resolves dismissed', async () => {
    const { result, session } = await start(
      after(200, () => {
        throw new PaymentError('declined', 'Pago rechazado.');
      }),
    );
    await vi.advanceTimersByTimeAsync(2200);

    session.close();
    await expect(result).resolves.toEqual({ status: 'dismissed', message: 'Pago rechazado.' });
  });

  it('any other failure shows the error phase; Reintentar runs the action again from contacting', async () => {
    let calls = 0;
    const action = vi.fn(
      () =>
        new Promise<string>((resolve, reject) =>
          setTimeout(() => (++calls === 1 ? reject(new Error('network')) : resolve('paid')), 100),
        ),
    );
    const { result, session } = await start(action);
    await vi.advanceTimersByTimeAsync(2200);

    expect(session.phase()).toBe('error');
    expect(session.message()).toBe('No se pudo completar el pago.');

    session.retry();
    expect(session.phase()).toBe('contacting');
    expect(action).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2200);
    expect(session.phase()).toBe('success');
    session.accept();
    await expect(result).resolves.toEqual({ status: 'success', value: 'paid' });
  });

  it("a failed payment keeps the facade's Spanish message, and closing it resolves error", async () => {
    const { result, session } = await start(
      after(100, () => {
        throw new PaymentError('failed', 'No se pudo completar la compra.');
      }),
    );
    await vi.advanceTimersByTimeAsync(2200);

    expect(session.message()).toBe('No se pudo completar la compra.');
    session.close();
    await expect(result).resolves.toEqual({ status: 'error', message: 'No se pudo completar la compra.' });
  });

  it('a request refused before charging (e.g. slot taken) closes the modal and resolves rejected', async () => {
    const { result } = await start(
      after(100, () => {
        throw new PaymentError('rejected', 'Ese turno ya no está libre.');
      }),
    );
    await vi.advanceTimersByTimeAsync(2200);

    await expect(result).resolves.toEqual({ status: 'rejected', message: 'Ese turno ya no está libre.' });
    expect(modal.dismiss).toHaveBeenCalled();
  });

  it('cannot be dismissed (backdrop or hardware back) while contacting', async () => {
    const { options } = await start(after(200, () => 'paid'));

    await expect(options.canDismiss()).resolves.toBe(false);
    await vi.advanceTimersByTimeAsync(2200);
    await expect(options.canDismiss()).resolves.toBe(true);
  });

  it('dismissed from outside after success still resolves success', async () => {
    const { result } = await start(after(100, () => 'paid'));
    await vi.advanceTimersByTimeAsync(2200);

    externalDismiss();
    await expect(result).resolves.toEqual({ status: 'success', value: 'paid' });
  });

  it('with reduced motion the minimum delay is 600 ms', async () => {
    reducedMotion = true;
    const { session } = await start(after(100, () => 'paid'));

    await vi.advanceTimersByTimeAsync(599);
    expect(session.phase()).toBe('contacting');
    await vi.advanceTimersByTimeAsync(1);
    expect(session.phase()).toBe('success');
  });
});
