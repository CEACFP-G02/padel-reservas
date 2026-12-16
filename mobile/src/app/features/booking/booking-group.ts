import { formatPrice } from '../../shared/util/format';

/** A court of the group and the price of one of its slots. */
export interface GroupCourt {
  courtId: number;
  price: number;
}

/** What one booking of the group is expected to cost: `credits` slots by credit, `amount` EUR by card. */
export interface GroupLine {
  courtId: number;
  slots: number;
  total: number;
  credits: number;
  amount: number;
}

export interface GroupPlan {
  courts: number;
  /** Slots per court (every booking of the group has the same slots). */
  slots: number;
  total: number;
  credits: number;
  amount: number;
  lines: GroupLine[];
}

const round = (amount: number) => Math.round(amount * 100) / 100;
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const credits = (n: number) => plural(n, 'crédito', 'créditos');

/**
 * Expected split of a group booking, from the last known credit balance (docs/api.md, "Paying a client
 * booking"): the server pays each booking credit first, so the first bookings sent take the credits.
 */
export function planGroup(
  courts: GroupCourt[],
  slotCount: number,
  balance: number,
): GroupPlan {
  let left = Math.max(balance, 0);
  const lines = courts.map(({ courtId, price }) => {
    const used = Math.min(left, slotCount);
    left -= used;
    return {
      courtId,
      slots: slotCount,
      total: round(price * slotCount),
      credits: used,
      amount: round(price * (slotCount - used)),
    };
  });
  const sum = (key: 'total' | 'credits' | 'amount') =>
    round(lines.reduce((acc, line) => acc + line[key], 0));
  return {
    courts: courts.length,
    slots: slotCount,
    total: sum('total'),
    credits: sum('credits'),
    amount: sum('amount'),
    lines,
  };
}

/** `2 pistas · 1 turno · 28,00 €`. */
export function groupSummaryLabel(plan: GroupPlan): string {
  if (!plan.courts) {
    return 'Elige una o más pistas';
  }
  return `${plural(plan.courts, 'pista', 'pistas')} · ${plural(plan.slots, 'turno', 'turnos')} · ${formatPrice(plan.total)}`;
}

function splitLabel(used: number, amount: number): string {
  if (used && amount) {
    return `${credits(used)} + ${formatPrice(amount)} con tarjeta`;
  }
  return used
    ? credits(used)
    : amount
      ? `${formatPrice(amount)} con tarjeta`
      : 'Sin coste';
}

/** `Se usarán 2 créditos` / `1 crédito + 14,00 € con tarjeta` / `28,00 € con tarjeta`; empty with no court. */
export function groupPaymentLabel(plan: GroupPlan): string {
  if (!plan.courts) {
    return '';
  }
  if (plan.credits && !plan.amount) {
    return `${plan.credits === 1 ? 'Se usará' : 'Se usarán'} ${credits(plan.credits)}`;
  }
  return splitLabel(plan.credits, plan.amount);
}

/** How one booking of the group is paid: `1 crédito` / `14,00 € con tarjeta`. */
export function lineLabel(line: Pick<GroupLine, 'credits' | 'amount'>): string {
  return splitLabel(line.credits, line.amount);
}
