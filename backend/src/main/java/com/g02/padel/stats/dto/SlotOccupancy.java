package com.g02.padel.stats.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalTime;
import java.util.List;

/** One row of the day: courts available ({@code FREE} or {@code BOOKED}) and booked, then every court's state. */
public record SlotOccupancy(
        @JsonFormat(pattern = "HH:mm") LocalTime start,
        @JsonFormat(pattern = "HH:mm") LocalTime end,
        int openCourts,
        int bookedCourts,
        List<CourtSlot> courts) {
}
