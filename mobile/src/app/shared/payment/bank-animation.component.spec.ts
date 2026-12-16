import { TestBed } from '@angular/core/testing';

import { textOf } from '../../testing/text';
import { BankAnimationComponent } from './bank-animation.component';

describe('BankAnimationComponent', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function render(card: string | null) {
    TestBed.configureTestingModule({ imports: [BankAnimationComponent] });
    const fixture = TestBed.createComponent(BankAnimationComponent);
    fixture.componentRef.setInput('amount', 14);
    fixture.componentRef.setInput('card', card);
    fixture.detectChanges();
    const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    return { fixture, q };
  }

  it('shows the bank visuals, "Contactando con tu banco…", the card and the amount', () => {
    const { q } = render('Visa •••• 4242');

    expect(q('bank-animation')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Contactando con tu banco…');
    expect(textOf(q('card'))).toBe('Visa •••• 4242');
    expect(textOf(q('amount')).replace(/\s/g, ' ')).toBe('14,00 €');
  });

  it('without a card shows only the amount', () => {
    expect(render(null).q('card')).toBeNull();
  });

  it('cycles the step text every 1.2 s', async () => {
    const { fixture, q } = render(null);
    expect(textOf(q('step'))).toBe('Verificando tarjeta…');

    await vi.advanceTimersByTimeAsync(1200);
    fixture.detectChanges();
    expect(textOf(q('step'))).toBe('Autorizando el pago…');
  });
});
