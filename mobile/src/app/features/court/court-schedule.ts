import { Court, CourtType, DayOfWeek, Schedule } from '../../shared/models';
import { formatPrice } from '../../shared/util/format';

export const COURT_TYPE_LABELS: Record<CourtType, string> = {
  [CourtType.GLASS]: 'Cristal',
  [CourtType.WALL]: 'Muro',
};

const WEEK: readonly { day: DayOfWeek; label: string }[] = [
  { day: 'MONDAY', label: 'Lun' },
  { day: 'TUESDAY', label: 'Mar' },
  { day: 'WEDNESDAY', label: 'Mié' },
  { day: 'THURSDAY', label: 'Jue' },
  { day: 'FRIDAY', label: 'Vie' },
  { day: 'SATURDAY', label: 'Sáb' },
  { day: 'SUNDAY', label: 'Dom' },
];

export interface WeekdayHours {
  day: string;
  hours: string;
  closed: boolean;
}

/** Seven rows, Monday first: `Lun 08:00–14:00 · 17:00–22:00`, `Dom Cerrado`. */
export function weeklyHours(schedule: Schedule): WeekdayHours[] {
  return WEEK.map(({ day, label }) => {
    const ranges = schedule.weekdays
      .filter((range) => range.day === day)
      .sort((a, b) => a.open.localeCompare(b.open))
      .map((range) => `${range.open}–${range.close}`);
    return { day: label, hours: ranges.length ? ranges.join(' · ') : 'Cerrado', closed: !ranges.length };
  });
}

/** `14,00 €/turno · 60 min`. */
export function priceTag(schedule: Pick<Schedule, 'price' | 'slotMinutes'>): string {
  return `${formatPrice(schedule.price)}/turno · ${schedule.slotMinutes} min`;
}

/** `Cristal · Cubierta`. */
export function courtKind(court: Pick<Court, 'type' | 'indoor'>): string {
  return `${COURT_TYPE_LABELS[court.type]} · ${court.indoor ? 'Cubierta' : 'Exterior'}`;
}
