package com.g02.padel.stats.dto;

/** One period: {@code YYYY-MM-DD} (day) or {@code YYYY-MM} (month); occupancy rounded to 3 decimals. */
public record OccupancyItem(String period, long availableSlots, long bookedSlots, double occupancy) {
}
