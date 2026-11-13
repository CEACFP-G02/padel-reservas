import {
  groupPaymentLabel,
  groupSummaryLabel,
  lineLabel,
  planGroup,
} from './booking-group';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('planGroup (credits first, in the order the bookings are sent)', () => {
  const two = [
    { courtId: 1, price: 14 },
    { courtId: 3, price: 14 },
  ];

  it('no courts: nothing to book or pay', () => {
    expect(planGroup([], 1, 5)).toEqual({
      courts: 0,
      slots: 1,
      total: 0,
      credits: 0,
      amount: 0,
      lines: [],
    });
  });

  it('one court covered by credit', () => {
    expect(planGroup([{ courtId: 3, price: 16 }], 1, 3)).toEqual({
      courts: 1,
      slots: 1,
      total: 16,
      credits: 1,
      amount: 0,
      lines: [{ courtId: 3, slots: 1, total: 16, credits: 1, amount: 0 }],
    });
  });

  it('balance greater than the total slots: everything by credit', () => {
    const plan = planGroup(two, 1, 5);
    expect(plan).toEqual(
      expect.objectContaining({ total: 28, credits: 2, amount: 0 }),
    );
  });

  it('balance equal to the total slots: everything by credit', () => {
    expect(planGroup(two, 2, 4)).toEqual(
      expect.objectContaining({ total: 56, credits: 4, amount: 0 }),
    );
  });

  it('balance lower than the total slots: the first bookings take the credits, the rest is charged', () => {
    const plan = planGroup(two, 1, 1);
    expect(plan.credits).toBe(1);
    expect(plan.amount).toBe(14);
    expect(plan.lines).toEqual([
      { courtId: 1, slots: 1, total: 14, credits: 1, amount: 0 },
      { courtId: 3, slots: 1, total: 14, credits: 0, amount: 14 },
    ]);
  });

  it('a booking can be split between credits and money, each court at its own price', () => {
    const plan = planGroup(
      [
        { courtId: 1, price: 14 },
        { courtId: 2, price: 20 },
      ],
      2,
      3,
    );
    expect(plan.lines).toEqual([
      { courtId: 1, slots: 2, total: 28, credits: 2, amount: 0 },
      { courtId: 2, slots: 2, total: 40, credits: 1, amount: 20 },
    ]);
    expect(plan).toEqual(
      expect.objectContaining({ total: 68, credits: 3, amount: 20 }),
    );
  });

  it('no credit (or a negative balance): everything is charged', () => {
    expect(planGroup(two, 1, 0)).toEqual(
      expect.objectContaining({ credits: 0, amount: 28 }),
    );
    expect(planGroup(two, 1, -2)).toEqual(
      expect.objectContaining({ credits: 0, amount: 28 }),
    );
  });
});

describe('group labels', () => {
  const two = [
    { courtId: 1, price: 14 },
    { courtId: 3, price: 14 },
  ];

  it('summary: courts · slots · total', () => {
    expect(plain(groupSummaryLabel(planGroup(two, 1, 0)))).toBe(
      '2 pistas · 1 turno · 28,00 €',
    );
    expect(
      plain(groupSummaryLabel(planGroup([{ courtId: 1, price: 14 }], 2, 0))),
    ).toBe('1 pista · 2 turnos · 28,00 €');
    expect(groupSummaryLabel(planGroup([], 1, 0))).toBe(
      'Elige una o más pistas',
    );
  });

  it('payment: all credits', () => {
    expect(groupPaymentLabel(planGroup(two, 1, 2))).toBe(
      'Se usarán 2 créditos',
    );
    expect(
      groupPaymentLabel(planGroup([{ courtId: 1, price: 14 }], 1, 9)),
    ).toBe('Se usará 1 crédito');
  });

  it('payment: credits and card', () => {
    expect(plain(groupPaymentLabel(planGroup(two, 1, 1)))).toBe(
      '1 crédito + 14,00 € con tarjeta',
    );
    expect(plain(groupPaymentLabel(planGroup(two, 2, 3)))).toBe(
      '3 créditos + 14,00 € con tarjeta',
    );
  });

  it('payment: card only', () => {
    expect(plain(groupPaymentLabel(planGroup(two, 1, 0)))).toBe(
      '28,00 € con tarjeta',
    );
  });

  it('payment: nothing chosen, or nothing to pay', () => {
    expect(groupPaymentLabel(planGroup([], 1, 3))).toBe('');
    expect(groupPaymentLabel(planGroup([{ courtId: 1, price: 0 }], 1, 0))).toBe(
      'Sin coste',
    );
  });

  it('one court line', () => {
    const [first, second] = planGroup(two, 1, 1).lines;
    expect(lineLabel(first)).toBe('1 crédito');
    expect(plain(lineLabel(second))).toBe('14,00 € con tarjeta');
    expect(
      plain(lineLabel(planGroup([{ courtId: 1, price: 14 }], 2, 1).lines[0])),
    ).toBe('1 crédito + 14,00 € con tarjeta');
  });
});
