package com.g02.padel.demo;

import com.g02.padel.availability.SlotState;
import com.g02.padel.availability.SlotStatus;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Random;

/**
 * Picks which slots of a court's day the demo history books: only {@code FREE} slots (so blocks and existing
 * bookings are respected), each at most once, each with the {@link DemoOccupancyModel} probability.
 */
public class DemoBookingPlanner {

    private final DemoOccupancyModel model;
    private final Random random;

    public DemoBookingPlanner(DemoOccupancyModel model, Random random) {
        this.model = model;
        this.random = random;
    }

    public List<SlotState> pick(LocalDate date, List<SlotState> states) {
        return states.stream()
                .filter(state -> state.status() == SlotStatus.FREE)
                .filter(state -> random.nextDouble() < model.probability(date, state.start()))
                .toList();
    }

    /** When the demo booking was made: up to two weeks before the day, never after it. */
    public LocalDateTime bookedAt(LocalDate date) {
        return date.minusDays(random.nextInt(15)).atTime(8 + random.nextInt(12), random.nextInt(60));
    }
}
