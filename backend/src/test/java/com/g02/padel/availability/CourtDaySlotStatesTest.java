package com.g02.padel.availability;

import static com.g02.padel.availability.AvailabilityFixtures.MONDAY;
import static com.g02.padel.availability.AvailabilityFixtures.block;
import static com.g02.padel.availability.AvailabilityFixtures.booking;
import static com.g02.padel.availability.AvailabilityFixtures.clockAt;
import static com.g02.padel.availability.AvailabilityFixtures.court;
import static com.g02.padel.availability.AvailabilityFixtures.hours;
import static com.g02.padel.availability.AvailabilityFixtures.schedule;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.g02.padel.booking.BookingRepository;
import com.g02.padel.court.Court;
import com.g02.padel.courtblock.CourtBlockRepository;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.shared.enums.BookingStatus;
import java.time.DayOfWeek;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Clock-independent slot states and slot counts, used by the occupancy statistics. */
class CourtDaySlotStatesTest {

    private final BookingRepository bookings = mock(BookingRepository.class);
    private final CourtBlockRepository blocks = mock(CourtBlockRepository.class);
    private final Court court = court(1L, true);
    /** Late on the Monday: every slot has started, yet states ignore the clock. */
    private final CourtDaySlotCalculator calculator =
            new CourtDaySlotCalculator(bookings, blocks, clockAt(MONDAY, "23:30"));

    @Test
    void flagsEachScheduleSlotFreeBookedOrBlocked() {
        Schedule schedule = schedule(court, 60, "16.00", hours(DayOfWeek.MONDAY, "08:00", "13:00"));
        when(bookings.findByCourtIdAndDate(1L, MONDAY)).thenReturn(List.of(
                booking(court, MONDAY, BookingStatus.CONFIRMED, "09:00-10:00"),
                booking(court, MONDAY, BookingStatus.CANCELLED, "10:00-11:00"),
                booking(court, MONDAY, BookingStatus.COMPLETED, "11:00-12:00")));
        when(blocks.findByCourtIdAndDate(1L, MONDAY)).thenReturn(List.of(block(court, MONDAY, "12:30", "13:00")));

        assertThat(calculator.statesOf(schedule, MONDAY).stream()
                .map(s -> s.start() + "-" + s.end() + " " + s.status()))
                .containsExactly("08:00-09:00 FREE", "09:00-10:00 BOOKED", "10:00-11:00 FREE",
                        "11:00-12:00 BOOKED", "12:00-13:00 BLOCKED");
    }

    @Test
    void aBlockWinsOverABookingOfTheSameSlot() {
        Schedule schedule = schedule(court, 60, "16.00", hours(DayOfWeek.MONDAY, "08:00", "09:00"));
        when(bookings.findByCourtIdAndDate(1L, MONDAY))
                .thenReturn(List.of(booking(court, MONDAY, BookingStatus.CONFIRMED, "08:00-09:00")));
        when(blocks.findByCourtIdAndDate(1L, MONDAY)).thenReturn(List.of(block(court, MONDAY, "08:00", "09:00")));

        assertThat(calculator.statesOf(schedule, MONDAY)).extracting(SlotState::status)
                .containsExactly(SlotStatus.BLOCKED);
    }

    @Test
    void aClosedDayHasNoStatesAndQueriesNothing() {
        Schedule schedule = schedule(court, 60, "16.00", hours(DayOfWeek.TUESDAY, "08:00", "13:00"));

        assertThat(calculator.statesOf(schedule, MONDAY)).isEmpty();
    }

    @Test
    void countsTheScheduleSlotsOfAWeekdayWithoutQueryingAnything() {
        Schedule schedule = schedule(court, 90, "16.00",
                hours(DayOfWeek.MONDAY, "08:00", "11:00"),
                hours(DayOfWeek.MONDAY, "18:00", "22:00"),
                hours(DayOfWeek.FRIDAY, "09:00", "10:00"));

        assertThat(calculator.slotCount(schedule, DayOfWeek.MONDAY)).isEqualTo(4);
        assertThat(calculator.slotCount(schedule, DayOfWeek.FRIDAY)).isZero();
        assertThat(calculator.slotCount(schedule, DayOfWeek.SUNDAY)).isZero();
    }
}
