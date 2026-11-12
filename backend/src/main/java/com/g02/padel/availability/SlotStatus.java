package com.g02.padel.availability;

/** State of a schedule slot regardless of the clock: blocked wins over booked. */
public enum SlotStatus {
    FREE,
    BOOKED,
    BLOCKED
}
