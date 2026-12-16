package com.g02.padel.demo;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * How likely a demo slot is booked: a seasonal factor (quiet in July–August and December, busy in spring and
 * autumn) × a time-of-day factor (peak 18:00–22:00) × a weekend factor, clamped to {@link #MIN}–{@link #MAX}.
 */
public class DemoOccupancyModel {

    public static final double MIN = 0.03;
    public static final double MAX = 0.95;

    private static final double[] MONTH = {
        0.55, 0.60, 0.70, 0.75, 0.75, 0.60, 0.35, 0.30, 0.65, 0.75, 0.65, 0.40
    };

    public double probability(LocalDate date, LocalTime start) {
        double month = MONTH[date.getMonthValue() - 1];
        double weekend = date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY
                ? 1.2 : 1.0;
        return Math.max(MIN, Math.min(MAX, month * hourFactor(start.getHour()) * weekend));
    }

    private static double hourFactor(int hour) {
        if (hour >= 18 && hour < 22) {
            return 1.0;
        }
        if (hour >= 22) {
            return 0.5;
        }
        if (hour >= 14) {
            return 0.55;
        }
        return hour >= 10 ? 0.6 : 0.45;
    }
}
