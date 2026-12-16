import { Booking, BookingStatus, Client, Club, Court, CourtType } from '../shared/models';

export const bookingFixture: Booking = {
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
};

/** The client of {@link bookingFixture}. */
export const clientFixture: Client = {
  id: 42,
  name: 'Demo Client',
  email: 'demo@padel.test',
  phone: '600000000',
  active: true,
};

/** The court of {@link bookingFixture}. */
export const courtFixture: Court = {
  id: 3,
  name: 'Court 3',
  type: CourtType.GLASS,
  indoor: true,
  active: true,
};

/** A club as the owner sees it (`GET /clubs`); active unless overridden. */
export function clubFixture(overrides: Partial<Club> = {}): Club {
  return { id: 1, name: 'Barcelona', active: true, ...overrides };
}
