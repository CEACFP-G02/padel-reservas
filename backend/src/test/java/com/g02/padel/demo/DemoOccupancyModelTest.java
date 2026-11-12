package com.g02.padel.demo;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.Month;
import org.junit.jupiter.api.Test;

/** The probability that a demo slot is booked: realistic shape, always within bounds. */
class DemoOccupancyModelTest {

    /** A Wednesday and the Saturday of the same week. */
    private static final LocalDate WEDNESDAY = LocalDate.of(2025, 10, 15);
    private static final LocalDate SATURDAY = LocalDate.of(2025, 10, 18);

    private final DemoOccupancyModel model = new DemoOccupancyModel();

    @Test
    void staysWithinBoundsForEveryMonthDayAndHour() {
        for (LocalDate date = LocalDate.of(2025, 1, 1); date.getYear() == 2025; date = date.plusDays(1)) {
            for (int hour = 6; hour < 24; hour++) {
                double p = model.probability(date, LocalTime.of(hour, 0));
                assertThat(p).isBetween(DemoOccupancyModel.MIN, DemoOccupancyModel.MAX);
            }
        }
    }

    @Test
    void summerAndDecemberAreQuieterThanSpringAndAutumn() {
        LocalTime evening = LocalTime.of(19, 0);
        for (Month quiet : new Month[] {Month.JULY, Month.AUGUST, Month.DECEMBER}) {
            for (Month busy : new Month[] {Month.APRIL, Month.MAY, Month.OCTOBER}) {
                assertThat(model.probability(LocalDate.of(2025, quiet, 10), evening))
                        .as("%s vs %s", quiet, busy)
                        .isLessThan(model.probability(LocalDate.of(2025, busy, 10), evening));
            }
        }
    }

    @Test
    void eveningsFromSixToTenAreBusierThanMornings() {
        for (int hour = 18; hour < 22; hour++) {
            assertThat(model.probability(WEDNESDAY, LocalTime.of(hour, 0)))
                    .isGreaterThan(model.probability(WEDNESDAY, LocalTime.of(10, 0)));
        }
        assertThat(model.probability(WEDNESDAY, LocalTime.of(22, 0)))
                .isLessThan(model.probability(WEDNESDAY, LocalTime.of(21, 0)));
    }

    @Test
    void weekendsAreBusierThanWeekdays() {
        assertThat(model.probability(SATURDAY, LocalTime.of(11, 0)))
                .isGreaterThan(model.probability(WEDNESDAY, LocalTime.of(11, 0)));
    }
}
