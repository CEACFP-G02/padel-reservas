package com.g02.padel.availability;

import java.time.LocalTime;

/** One schedule slot {@code [start, end)} of a court's day and its {@link SlotStatus}. */
public record SlotState(LocalTime start, LocalTime end, SlotStatus status) {
}
