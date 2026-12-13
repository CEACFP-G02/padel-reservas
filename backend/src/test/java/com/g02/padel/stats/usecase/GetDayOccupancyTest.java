package com.g02.padel.stats.usecase;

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

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.courtblock.CourtBlockRepository;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.stats.dto.DayOccupancyResponse;
import com.g02.padel.stats.dto.SlotOccupancy;
import java.time.DayOfWeek;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** docs/api.md, "Stats": GET /stats/occupancy/day. The real slot calculator runs over mocked repositories. */
class GetDayOccupancyTest {

    /** The active club. */
    private static final Long CLUB = 10L;

    private final CourtRepository courts = mock(CourtRepository.class);
    private final ScheduleRepository schedules = mock(ScheduleRepository.class);
    private final BookingRepository bookings = mock(BookingRepository.class);
    private final CourtBlockRepository blocks = mock(CourtBlockRepository.class);
    private final GetDayOccupancy useCase = new GetDayOccupancy(courts, schedules,
            new CourtDaySlotCalculator(bookings, blocks, clockAt(MONDAY, "23:00")));

    private final Court a = named(court(1L, true), "PC-01");
    private final Court b = named(court(2L, true), "PC-02");
    private final Court c = named(court(3L, true), "PE-03");

    private static Court named(Court court, String name) {
        court.setName(name);
        return court;
    }

    @BeforeEach
    void setUp() {
        // PC-02 is listed first: courts are ordered by id in every row.
        when(courts.findByClubIdAndActiveTrue(CLUB)).thenReturn(List.of(b, a, c));
        // PC-01: 60-minute slots 08–10 and 12–13. PC-02: one 90-minute slot 08:30–10:00. PE-03: no schedule.
        when(schedules.findByCourtId(1L)).thenReturn(Optional.of(schedule(a, 60, "16.00",
                hours(DayOfWeek.MONDAY, "08:00", "10:00"), hours(DayOfWeek.MONDAY, "12:00", "13:00"))));
        when(schedules.findByCourtId(2L)).thenReturn(Optional.of(schedule(b, 90, "20.00",
                hours(DayOfWeek.MONDAY, "08:30", "10:00"))));
        when(schedules.findByCourtId(3L)).thenReturn(Optional.empty());
        when(bookings.findByCourtIdAndDate(1L, MONDAY)).thenReturn(List.of(
                booking(a, MONDAY, BookingStatus.CONFIRMED, "09:00-10:00"),
                booking(a, MONDAY, BookingStatus.CANCELLED, "12:00-13:00")));
        when(blocks.findByCourtIdAndDate(2L, MONDAY)).thenReturn(List.of(block(b, MONDAY, "09:00", "09:30")));
    }

    private static String render(SlotOccupancy slot) {
        return slot.start() + "-" + slot.end() + " open=" + slot.openCourts() + " booked=" + slot.bookedCourts() + " "
                + slot.courts().stream().map(c -> c.name() + ":" + c.status()).collect(Collectors.joining(","));
    }

    @Test
    void rowsAreTheUnionOfEveryCourtsSlotBoundariesWithoutRowsWhereEveryCourtIsClosed() {
        DayOccupancyResponse day = useCase.execute(CLUB, MONDAY);

        assertThat(day.date()).isEqualTo(MONDAY);
        assertThat(day.slots()).extracting(GetDayOccupancyTest::render).containsExactly(
                "08:00-08:30 open=1 booked=0 PC-01:FREE,PC-02:CLOSED,PE-03:CLOSED",
                "08:30-09:00 open=1 booked=0 PC-01:FREE,PC-02:BLOCKED,PE-03:CLOSED",
                "09:00-10:00 open=1 booked=1 PC-01:BOOKED,PC-02:BLOCKED,PE-03:CLOSED",
                "12:00-13:00 open=1 booked=0 PC-01:FREE,PC-02:CLOSED,PE-03:CLOSED");
        assertThat(day.slots().get(0).courts().get(0).courtId()).isEqualTo(1L);
    }

    @Test
    void totalsCountEachCourtsOwnSlotsOnceWithTheOccupancyRules() {
        DayOccupancyResponse day = useCase.execute(CLUB, MONDAY);

        // PC-01: 3 slots, 1 booked (the cancelled one is free); PC-02: its only slot is blocked.
        assertThat(day.totalAvailable()).isEqualTo(3);
        assertThat(day.totalBooked()).isEqualTo(1);
    }

    @Test
    void aDayWithoutCourtsHasNoRows() {
        when(courts.findByClubIdAndActiveTrue(CLUB)).thenReturn(List.of());

        DayOccupancyResponse day = useCase.execute(CLUB, MONDAY);

        assertThat(day.slots()).isEmpty();
        assertThat(day.totalAvailable()).isZero();
        assertThat(day.totalBooked()).isZero();
    }

    @Test
    void aClosedDayHasNoRows() {
        DayOccupancyResponse tuesday = useCase.execute(CLUB, MONDAY.plusDays(1));

        assertThat(tuesday.slots()).isEmpty();
    }
}
