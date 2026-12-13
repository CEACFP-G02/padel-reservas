import { Booking, BookingStatus, Club, Court, CourtType, PageResponse, Schedule } from '../shared/models';

/** A booking as returned by the API (docs/api.md#bookings--apiv1bookings). */
export function bookingFixture(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 5001,
    courtId: 3,
    courtName: 'Court 3',
    userId: 42,
    userName: 'Demo Client',
    date: '2026-06-08',
    status: BookingStatus.CONFIRMED,
    totalPrice: 16,
    createdAt: '2026-05-30T10:15:00Z',
    slots: [{ start: '07:00', end: '08:00', price: 16 }],
    ...overrides,
  };
}

export function pageOf<T>(content: T[]): PageResponse<T> {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
}

/** An active court as returned by the API (docs/api.md#courts--apiv1courts). */
export function courtFixture(overrides: Partial<Court> = {}): Court {
  return { id: 3, name: 'Court 3', type: CourtType.GLASS, indoor: true, active: true, ...overrides };
}

/** A court schedule (docs/api.md#schedule--apiv1courtsidschedule): Mon 08–14 and 17–22, Sun 09–14. */
export function scheduleFixture(overrides: Partial<Schedule> = {}): Schedule {
  return {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'MONDAY', open: '17:00', close: '22:00' },
      { day: 'MONDAY', open: '08:00', close: '14:00' },
      { day: 'SUNDAY', open: '09:00', close: '14:00' },
    ],
    ...overrides,
  };
}

/** A club as the API returns it (`GET /clubs/public`, `clubs` of `GET /auth/me`). */
export function clubFixture(overrides: Partial<Club> = {}): Club {
  return { id: 1, name: 'Barcelona', ...overrides };
}
