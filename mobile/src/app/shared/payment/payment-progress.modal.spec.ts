import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';

import { textOf } from '../../testing/text';
import { PaymentProgressModalComponent } from './payment-progress.modal';
import { PaymentPhase } from './payment-progress.service';

describe('PaymentProgressModalComponent', () => {
  let session: {
    phase: WritableSignal<PaymentPhase>;
    message: WritableSignal<string | null>;
    accept: ReturnType<typeof vi.fn>;
    changeCard: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    retry: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function render(method: { brand: string; last4: string } | null = { brand: 'VISA', last4: '4242' }) {
    session = {
      phase: signal<PaymentPhase>('contacting'),
      message: signal<string | null>(null),
      accept: vi.fn(),
      changeCard: vi.fn(),
      close: vi.fn(),
      retry: vi.fn(),
    };
    TestBed.configureTestingModule({ imports: [PaymentProgressModalComponent], providers: [provideIonicAngular()] });
    const fixture = TestBed.createComponent(PaymentProgressModalComponent);
    fixture.componentRef.setInput('session', session);
    fixture.componentRef.setInput('amount', 14);
    fixture.componentRef.setInput('method', method);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const q = (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const show = (phase: PaymentPhase, message: string | null = null) => {
      session.phase.set(phase);
      session.message.set(message);
      fixture.detectChanges();
    };
    return { fixture, element, q, show };
  }

  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('contacting: the bank animation, the card and the amount, and no buttons', () => {
    const { element, q } = render();

    expect(q('bank-animation')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Contactando con tu banco…');
    expect(textOf(q('card'))).toBe('Visa •••• 4242');
    expect(plain(textOf(q('amount')))).toBe('14,00 €');
    expect(element.querySelectorAll('ion-button')).toHaveLength(0);
  });

  it('contacting: the step text changes every 1.2 s', async () => {
    const { fixture, q } = render();
    expect(textOf(q('step'))).toBe('Verificando tarjeta…');

    await vi.advanceTimersByTimeAsync(1200);
    fixture.detectChanges();
    expect(textOf(q('step'))).toBe('Autorizando el pago…');

    await vi.advanceTimersByTimeAsync(1200);
    fixture.detectChanges();
    expect(textOf(q('step'))).toBe('Verificando tarjeta…');
  });

  it('names every card brand in Spanish UI style, and shows only the amount without a card', () => {
    const { q } = render({ brand: 'MASTERCARD', last4: '4444' });
    expect(textOf(q('card'))).toBe('Mastercard •••• 4444');

    TestBed.resetTestingModule();
    const noCard = render(null);
    expect(noCard.q('card')).toBeNull();
    expect(plain(textOf(noCard.q('amount')))).toBe('14,00 €');
  });

  it('success: a drawn check, "Pago realizado", the amount and Aceptar', () => {
    const { q, show } = render();
    show('success');

    expect(q('check')).not.toBeNull();
    expect(q('bank-animation')).toBeNull();
    expect(textOf(q('title'))).toBe('Pago realizado');
    expect(plain(textOf(q('amount')))).toBe('14,00 €');
    q('accept')!.click();
    expect(session.accept).toHaveBeenCalled();
  });

  it('declined: a cross, "Pago rechazado", the reason, Cambiar tarjeta and Cerrar', () => {
    const { q, show } = render();
    show('declined', 'Pago rechazado: prueba con otra tarjeta.');

    expect(q('cross')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Pago rechazado');
    expect(textOf(q('message'))).toBe('Pago rechazado: prueba con otra tarjeta.');
    q('change-card')!.click();
    expect(session.changeCard).toHaveBeenCalled();
    q('close')!.click();
    expect(session.close).toHaveBeenCalled();
  });

  it('error: a warning, "No se pudo completar el pago", Reintentar and Cerrar', () => {
    const { q, show } = render();
    show('error', 'No se pudo completar el pago.');

    expect(q('warning')).not.toBeNull();
    expect(textOf(q('title'))).toBe('No se pudo completar el pago');
    q('retry')!.click();
    expect(session.retry).toHaveBeenCalled();
    q('close')!.click();
    expect(session.close).toHaveBeenCalled();
  });

  it('announces each phase politely to screen readers', () => {
    const { element } = render();
    expect(element.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});
