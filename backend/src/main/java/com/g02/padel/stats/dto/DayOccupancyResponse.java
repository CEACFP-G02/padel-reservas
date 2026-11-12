package com.g02.padel.stats.dto;

import java.time.LocalDate;
import java.util.List;

/** Occupancy of one day across the active courts, row by row. */
public record DayOccupancyResponse(LocalDate date, long totalAvailable, long totalBooked, List<SlotOccupancy> slots) {
}
