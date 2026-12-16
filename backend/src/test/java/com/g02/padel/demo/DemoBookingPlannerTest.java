package com.g02.padel.demo;

import static org.assertj.core.api.Assertions.assertThat;

import com.g02.padel.availability.SlotState;
import com.g02.padel.availability.SlotStatus;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.Test;

/** Which slots of a court's day the demo history books. */
class DemoBookingPlannerTest {

    private static final LocalDate JULY_WEDNESDAY = LocalDate.of(2025, 7, 16);
    private static final LocalDate OCTOBER_WEDNESDAY = LocalDate.of(2025, 10, 15);

    /** 08:00–23:00 in 60-minute slots, with one booked and one blocked slot. */
    private static List<SlotState> day() {
        List<SlotState> states = new ArrayList<>();
        for (int hour = 8; hour < 23; hour++) {
            SlotStatus status = hour == 19 ? SlotStatus.BOOKED : hour == 20 ? SlotStatus.BLOCKED : SlotStatus.FREE;
            states.add(new SlotState(LocalTime.of(hour, 0), LocalTime.of(hour + 1, 0), status));
        }
        return states;
    }

    @Test
    void picksOnlyFreeSlotsAndEachAtMostOnce() {
        DemoBookingPlanner planner = new DemoBookingPlanner(new DemoOccupancyModel(), new Random(1));
        for (int run = 0; run < 500; run++) {
            List<SlotState> picked = planner.pick(OCTOBER_WEDNESDAY, day());

            assertThat(picked).allMatch(s -> s.status() == SlotStatus.FREE);
            assertThat(picked).doesNotHaveDuplicates();
            assertThat(picked).extracting(SlotState::start)
                    .doesNotContain(LocalTime.of(19, 0), LocalTime.of(20, 0));
        }
    }

    @Test
    void theShareBookedFollowsTheModelOverManyDays() {
        DemoBookingPlanner planner = new DemoBookingPlanner(new DemoOccupancyModel(), new Random(7));
        double july = share(planner, JULY_WEDNESDAY);
        double october = share(planner, OCTOBER_WEDNESDAY);

        assertThat(july).isBetween(DemoOccupancyModel.MIN, DemoOccupancyModel.MAX);
        assertThat(october).isBetween(DemoOccupancyModel.MIN, DemoOccupancyModel.MAX);
        assertThat(july).isLessThan(october);
    }

    @Test
    void isReproducibleWithTheSameSeed() {
        List<SlotState> first = new DemoBookingPlanner(new DemoOccupancyModel(), new Random(42))
                .pick(OCTOBER_WEDNESDAY, day());
        List<SlotState> second = new DemoBookingPlanner(new DemoOccupancyModel(), new Random(42))
                .pick(OCTOBER_WEDNESDAY, day());

        assertThat(first).isEqualTo(second);
    }

    @Test
    void aClosedDayBooksNothing() {
        DemoBookingPlanner planner = new DemoBookingPlanner(new DemoOccupancyModel(), new Random(1));

        assertThat(planner.pick(OCTOBER_WEDNESDAY, List.of())).isEmpty();
    }

    private static double share(DemoBookingPlanner planner, LocalDate date) {
        int picked = 0;
        int free = 0;
        for (int run = 0; run < 400; run++) {
            List<SlotState> states = day();
            free += (int) states.stream().filter(s -> s.status() == SlotStatus.FREE).count();
            picked += planner.pick(date, states).size();
        }
        return (double) picked / free;
    }
}
