package com.g02.padel.stats.dto;

import java.time.LocalDate;
import java.util.List;

/** Occupancy per period over {@code from}–{@code to}, every period included. */
public record OccupancyStatsResponse(String groupBy, LocalDate from, LocalDate to, List<OccupancyItem> items) {
}
