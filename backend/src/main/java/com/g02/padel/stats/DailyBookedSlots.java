package com.g02.padel.stats;

import java.time.LocalDate;

/** Booked slots (of non-cancelled bookings) on one date. */
public record DailyBookedSlots(LocalDate date, long slots) {
}
