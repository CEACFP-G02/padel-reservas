package com.g02.padel.stats.dto;

/** One court in one row of the day occupancy. */
public record CourtSlot(Long courtId, String name, CourtSlotStatus status) {
}
