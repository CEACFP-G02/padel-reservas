package com.g02.padel.demo;

import static com.g02.padel.availability.AvailabilityFixtures.court;
import static com.g02.padel.availability.AvailabilityFixtures.hours;
import static com.g02.padel.availability.AvailabilityFixtures.schedule;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static com.g02.padel.club.ClubFixtures.barcelona;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.availability.SlotState;
import com.g02.padel.availability.SlotStatus;
import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionOperations;

/** The demo history runner: who books, what, over which dates, and only once. */
class DemoHistorySeederTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 12);
    private static final Clock CLOCK = Clock.fixed(TODAY.atTime(9, 0).atZone(ZoneId.of("Europe/Madrid")).toInstant(),
            ZoneId.of("Europe/Madrid"));

    private final UserRepository users = mock(UserRepository.class);
    private final ClubRepository clubs = mock(ClubRepository.class);
    private final ClubMembershipRepository memberships = mock(ClubMembershipRepository.class);
    private final CourtRepository courts = mock(CourtRepository.class);
    private final ScheduleRepository schedules = mock(ScheduleRepository.class);
    private final BookingRepository bookings = mock(BookingRepository.class);
    private final CourtDaySlotCalculator calculator = mock(CourtDaySlotCalculator.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);

    private final Court court = court(1L, true);
    private final Schedule schedule = schedule(court, 60, "14.00", hours(DayOfWeek.MONDAY, "08:00", "11:00"));
    private final Club barcelona = barcelona();
    private final User demo = new User();
    private final List<Booking> saved = new ArrayList<>();

    private DemoHistorySeeder seeder;

    @BeforeEach
    void setUp() {
        demo.setId(77L);
        demo.setEmail(DemoHistorySeeder.DEMO_EMAIL);
        demo.setRole(Role.CLIENT);
        when(users.findByEmail(DemoHistorySeeder.DEMO_EMAIL)).thenReturn(Optional.of(demo));
        when(clubs.defaultClub()).thenReturn(barcelona);
        when(courts.findByClubIdAndActiveTrue(1L)).thenReturn(List.of(court));
        when(schedules.findByCourtId(1L)).thenReturn(Optional.of(schedule));
        // Every day: 08–09 free, 09–10 already booked by someone else, 10–11 blocked.
        when(calculator.statesOf(eq(schedule), any())).thenReturn(List.of(
                new SlotState(LocalTime.of(8, 0), LocalTime.of(9, 0), SlotStatus.FREE),
                new SlotState(LocalTime.of(9, 0), LocalTime.of(10, 0), SlotStatus.BOOKED),
                new SlotState(LocalTime.of(10, 0), LocalTime.of(11, 0), SlotStatus.BLOCKED)));
        when(bookings.saveAll(any())).thenAnswer(invocation -> {
            invocation.<Collection<Booking>>getArgument(0).forEach(saved::add);
            return List.of();
        });
        when(encoder.encode(anyString())).thenReturn("$2a$hash");
        seeder = new DemoHistorySeeder(users, clubs, memberships, courts, schedules, bookings, calculator, encoder, CLOCK,
                TransactionOperations.withoutTransaction(), new DemoBookingPlanner(new DemoOccupancyModel(), new Random(3)));
    }

    @Test
    void booksFreeSlotsOfTheLast24MonthsForTheDemoClientAtTheSchedulePrice() {
        int created = seeder.seed();

        assertThat(created).isPositive().isEqualTo(saved.size());
        assertThat(saved).allSatisfy(booking -> {
            assertThat(booking.getUser()).isSameAs(demo);
            assertThat(booking.getCourt()).isSameAs(court);
            assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
            assertThat(booking.getSlots()).hasSize(1);
            assertThat(booking.getSlots().get(0).getStartTime()).isEqualTo(LocalTime.of(8, 0));
            assertThat(booking.getTotalPrice()).isEqualByComparingTo(new BigDecimal("14.00"));
            assertThat(booking.getDate()).isBetween(TODAY.minusMonths(24), TODAY.minusDays(1));
            assertThat(booking.getCreatedAt().toLocalDate()).isBeforeOrEqualTo(booking.getDate());
        });
        verify(calculator).statesOf(schedule, TODAY.minusMonths(24));
        verify(calculator).statesOf(schedule, TODAY.minusDays(1));
        verify(calculator, never()).statesOf(schedule, TODAY);
    }

    @Test
    void neverBooksTheSameCourtSlotTwice() {
        seeder.seed();

        Set<String> keys = new HashSet<>();
        for (Booking booking : saved) {
            assertThat(keys.add(booking.getCourt().getId() + "/" + booking.getDate() + "/"
                    + booking.getSlots().get(0).getStartTime())).isTrue();
        }
    }

    @Test
    void createsTheDemoClientWhenMissing() {
        when(users.findByEmail(DemoHistorySeeder.DEMO_EMAIL)).thenReturn(Optional.empty());
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        seeder.seed();

        ArgumentCaptor<User> created = ArgumentCaptor.forClass(User.class);
        verify(users).save(created.capture());
        assertThat(created.getValue().getEmail()).isEqualTo("demo@padel.test");
        assertThat(created.getValue().getRole()).isEqualTo(Role.CLIENT);
        assertThat(created.getValue().getPasswordHash()).isEqualTo("$2a$hash");
        ArgumentCaptor<ClubMembership> membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(memberships).save(membership.capture());
        assertThat(membership.getValue().getUser()).isSameAs(created.getValue());
        assertThat(membership.getValue().getClub()).isSameAs(barcelona);
    }

    @Test
    void isIdempotentWhenTheDemoClientAlreadyHasBookings() {
        when(bookings.existsByUserId(77L)).thenReturn(true);

        assertThat(seeder.seed()).isZero();

        verify(bookings, never()).saveAll(any());
        verify(calculator, never()).statesOf(any(), any());
    }

    @Test
    void skipsCourtsWithoutSchedule() {
        when(schedules.findByCourtId(1L)).thenReturn(Optional.empty());

        assertThat(seeder.seed()).isZero();
        verify(courts, atLeastOnce()).findByClubIdAndActiveTrue(1L);
    }
}
