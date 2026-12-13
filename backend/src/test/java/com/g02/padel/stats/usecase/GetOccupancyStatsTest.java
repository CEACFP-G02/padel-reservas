package com.g02.padel.stats.usecase;

import static com.g02.padel.availability.AvailabilityFixtures.MONDAY;
import static com.g02.padel.availability.AvailabilityFixtures.block;
import static com.g02.padel.availability.AvailabilityFixtures.clockAt;
import static com.g02.padel.availability.AvailabilityFixtures.court;
import static com.g02.padel.availability.AvailabilityFixtures.hours;
import static com.g02.padel.availability.AvailabilityFixtures.schedule;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.courtblock.CourtBlockRepository;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.stats.BookedSlotsRepository;
import com.g02.padel.stats.DailyBookedSlots;
import com.g02.padel.stats.dto.OccupancyItem;
import com.g02.padel.stats.dto.OccupancyStatsResponse;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** docs/api.md, "Stats": GET /stats/occupancy. The real slot calculator runs over mocked repositories. */
class GetOccupancyStatsTest {

    /** The active club. */
    private static final Long CLUB = 10L;

    private static final LocalDate TUESDAY = MONDAY.plusDays(1);
    private static final LocalDate WEDNESDAY = MONDAY.plusDays(2);

    private final CourtRepository courts = mock(CourtRepository.class);
    private final ScheduleRepository schedules = mock(ScheduleRepository.class);
    private final CourtBlockRepository blocks = mock(CourtBlockRepository.class);
    private final BookingRepository bookings = mock(BookingRepository.class);
    private final BookedSlotsRepository booked = mock(BookedSlotsRepository.class);
    private final GetOccupancyStats useCase = new GetOccupancyStats(courts, schedules, blocks, booked,
            new CourtDaySlotCalculator(bookings, blocks, clockAt(MONDAY, "12:00")));

    private final Court central = court(1L, true);
    private final Court side = court(2L, true);
    /** Mondays 08:00–11:00 in 60-minute slots: 3 slots. */
    private final Schedule centralSchedule = schedule(central, 60, "16.00", hours(DayOfWeek.MONDAY, "08:00", "11:00"));
    /** Mondays and Tuesdays 18:00–21:00 in 90-minute slots: 2 slots each. */
    private final Schedule sideSchedule = schedule(side, 90, "20.00",
            hours(DayOfWeek.MONDAY, "18:00", "21:00"), hours(DayOfWeek.TUESDAY, "18:00", "21:00"));

    @BeforeEach
    void setUp() {
        when(courts.findByClubIdAndActiveTrue(CLUB)).thenReturn(List.of(central, side));
        when(courts.findByIdAndClubId(1L, CLUB)).thenReturn(Optional.of(central));
        when(schedules.findByCourtId(1L)).thenReturn(Optional.of(centralSchedule));
        when(schedules.findByCourtId(2L)).thenReturn(Optional.of(sideSchedule));
        when(blocks.findByCourtIdAndDateBetween(any(), any(), any())).thenReturn(List.of());
        when(booked.countActiveCourtsPerDate(any(), any(), any())).thenReturn(List.of());
        when(booked.countCourtPerDate(any(), any(), any())).thenReturn(List.of());
    }

    private static OccupancyItem item(String period, long available, long bookedSlots, double occupancy) {
        return new OccupancyItem(period, available, bookedSlots, occupancy);
    }

    @Test
    void groupsByDayWithEveryDayOfTheRangeZerosIncluded() {
        when(booked.countActiveCourtsPerDate(CLUB, MONDAY, WEDNESDAY)).thenReturn(List.of(new DailyBookedSlots(MONDAY, 2)));

        OccupancyStatsResponse stats = useCase.execute(CLUB, MONDAY, WEDNESDAY, "day", null);

        assertThat(stats.groupBy()).isEqualTo("day");
        assertThat(stats.from()).isEqualTo(MONDAY);
        assertThat(stats.to()).isEqualTo(WEDNESDAY);
        assertThat(stats.items()).containsExactly(
                item("2026-06-08", 5, 2, 0.4),
                item("2026-06-09", 2, 0, 0.0),
                item("2026-06-10", 0, 0, 0.0));
    }

    @Test
    void listsEveryDayOfAMonthInOrder() {
        List<OccupancyItem> items = useCase.execute(CLUB, LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 30), "day", null)
                .items();

        assertThat(items).hasSize(30);
        assertThat(items.get(0).period()).isEqualTo("2026-06-01");
        assertThat(items.get(29).period()).isEqualTo("2026-06-30");
    }

    @Test
    void groupsByMonthCountingWeekdaysArithmeticallyAndOnlyTheDaysInsideTheRange() {
        // 8–30 June: Mondays 8, 15, 22, 29 and Tuesdays 9, 16, 23, 30. July: 4 Mondays, 4 Tuesdays.
        LocalDate to = LocalDate.of(2026, 7, 31);
        when(booked.countActiveCourtsPerDate(CLUB, MONDAY, to)).thenReturn(List.of(
                new DailyBookedSlots(MONDAY, 2), new DailyBookedSlots(LocalDate.of(2026, 6, 15), 1),
                new DailyBookedSlots(LocalDate.of(2026, 7, 6), 3)));

        assertThat(useCase.execute(CLUB, MONDAY, to, "month", null).items()).containsExactly(
                item("2026-06", 4 * 5 + 4 * 2, 3, 0.107),
                item("2026-07", 4 * 5 + 4 * 2, 3, 0.107));
    }

    @Test
    void blocksRemoveTheSlotsTheyOverlap() {
        when(blocks.findByCourtIdAndDateBetween(1L, MONDAY, MONDAY))
                .thenReturn(List.of(block(central, MONDAY, "09:00", "10:30")));
        when(blocks.findByCourtIdAndDate(1L, MONDAY)).thenReturn(List.of(block(central, MONDAY, "09:00", "10:30")));

        assertThat(useCase.execute(CLUB, MONDAY, MONDAY, "day", null).items())
                .containsExactly(item("2026-06-08", 1 + 2, 0, 0.0));
    }

    @Test
    void zerosWhenNoCourtHasASchedule() {
        when(schedules.findByCourtId(1L)).thenReturn(Optional.empty());
        when(schedules.findByCourtId(2L)).thenReturn(Optional.empty());

        assertThat(useCase.execute(CLUB, MONDAY, TUESDAY, "month", null).items())
                .containsExactly(item("2026-06", 0, 0, 0.0));
    }

    @Test
    void oneCourtOnlyWithCourtIdEvenIfInactive() {
        Court inactive = court(1L, false);
        when(courts.findByIdAndClubId(1L, CLUB)).thenReturn(Optional.of(inactive));
        when(booked.countCourtPerDate(1L, MONDAY, TUESDAY)).thenReturn(List.of(new DailyBookedSlots(MONDAY, 1)));

        assertThat(useCase.execute(CLUB, MONDAY, TUESDAY, "day", 1L).items()).containsExactly(
                item("2026-06-08", 3, 1, 0.333),
                item("2026-06-09", 0, 0, 0.0));
        verify(booked, never()).countActiveCourtsPerDate(any(), any(), any());
    }

    @Test
    void roundsToThreeDecimalsAndCapsAtOne() {
        when(booked.countCourtPerDate(1L, MONDAY, MONDAY.plusDays(7))).thenReturn(List.of(
                new DailyBookedSlots(MONDAY, 2), new DailyBookedSlots(MONDAY.plusDays(7), 9)));

        assertThat(useCase.execute(CLUB, MONDAY, MONDAY.plusDays(7), "day", 1L).items())
                .filteredOn(i -> i.availableSlots() > 0)
                .containsExactly(item("2026-06-08", 3, 2, 0.667), item("2026-06-15", 3, 9, 1.0));
    }

    @Test
    void countsWeekdaysArithmeticallyExactlyAsIteratingDayByDay() {
        for (int length = 0; length < 40; length++) {
            for (int shift = 0; shift < 7; shift++) {
                LocalDate start = MONDAY.plusDays(shift);
                LocalDate end = start.plusDays(length);
                for (DayOfWeek day : DayOfWeek.values()) {
                    long iterated = start.datesUntil(end.plusDays(1)).filter(d -> d.getDayOfWeek() == day).count();
                    assertThat(GetOccupancyStats.countOf(day, start, end)).as("%s in %s..%s", day, start, end)
                            .isEqualTo(iterated);
                }
            }
        }
    }

    @Test
    void rejectsFromAfterTo() {
        assertThatThrownBy(() -> useCase.execute(CLUB, TUESDAY, MONDAY, "day", null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("from must not be after to");
    }

    @Test
    void acceptsUpTo24MonthsAndRejectsLongerRanges() {
        LocalDate from = LocalDate.of(2024, 11, 1);

        assertThat(useCase.execute(CLUB, from, LocalDate.of(2026, 10, 31), "month", null).items()).hasSize(24);
        assertThatThrownBy(() -> useCase.execute(CLUB, from, LocalDate.of(2026, 11, 1), "month", null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("The range must not exceed 24 months");
    }

    @Test
    void rejectsAnUnknownGroupBy() {
        assertThatThrownBy(() -> useCase.execute(CLUB, MONDAY, TUESDAY, "week", null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("groupBy must be day or month");
    }

    @Test
    void rejectsAnUnknownCourt() {
        when(courts.findByIdAndClubId(99L, CLUB)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> useCase.execute(CLUB, MONDAY, TUESDAY, "day", 99L))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Court 99 not found");
    }
}
