package com.g02.padel.stats;

import static org.assertj.core.api.Assertions.assertThat;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.BookingSlot;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.enums.CourtType;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

/** The one grouped query behind the occupancy statistics: booked slots per date. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class BookedSlotsRepositoryTest {

    /** Far in the future, so no other data shares these dates. */
    private static final LocalDate DAY_1 = LocalDate.of(2031, 3, 3);
    private static final LocalDate DAY_2 = LocalDate.of(2031, 3, 4);

    @Autowired
    private BookedSlotsRepository repository;
    @Autowired
    private BookingRepository bookings;
    @Autowired
    private CourtRepository courts;
    @Autowired
    private UserRepository users;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private ClubMembershipRepository memberships;

    private Court active;
    private Court other;
    private Court inactive;
    private User client;

    @BeforeEach
    void setUp() {
        active = court(true);
        other = court(true);
        inactive = court(false);
        client = new User();
        client.setEmail(UUID.randomUUID() + "@padel.test");
        client.setPasswordHash("x");
        client.setName("Stats Client");
        client.setRole(Role.CLIENT);
        client = users.save(client);
        memberships.save(ClubMembership.of(client, clubs.defaultClub()));

        book(active, DAY_1, BookingStatus.CONFIRMED, 8, 9);
        book(active, DAY_1, BookingStatus.COMPLETED, 10);
        book(active, DAY_1, BookingStatus.CANCELLED, 11, 12);
        book(other, DAY_1, BookingStatus.CONFIRMED, 8);
        book(active, DAY_2, BookingStatus.CONFIRMED, 18);
        book(inactive, DAY_2, BookingStatus.CONFIRMED, 18, 19);
        book(active, DAY_2.plusDays(1), BookingStatus.CONFIRMED, 8);
        bookings.flush();
    }

    @Test
    void countsNonCancelledBookingSlotsPerDateOfActiveCourts() {
        assertThat(repository.countActiveCourtsPerDate(clubs.defaultClub().getId(), DAY_1, DAY_2)).containsExactly(
                new DailyBookedSlots(DAY_1, 4), new DailyBookedSlots(DAY_2, 1));
    }

    @Test
    void countsOneCourtWhateverItsState() {
        assertThat(repository.countCourtPerDate(active.getId(), DAY_1, DAY_2)).containsExactly(
                new DailyBookedSlots(DAY_1, 3), new DailyBookedSlots(DAY_2, 1));
        assertThat(repository.countCourtPerDate(inactive.getId(), DAY_1, DAY_2)).containsExactly(
                new DailyBookedSlots(DAY_2, 2));
    }

    @Test
    void returnsNothingForAnEmptyRange() {
        assertThat(repository.countActiveCourtsPerDate(clubs.defaultClub().getId(), DAY_1.minusDays(10), DAY_1.minusDays(1))).isEmpty();
    }

    private Court court(boolean isActive) {
        Court court = new Court();
        court.setClub(clubs.defaultClub());
        court.setName("Stats court " + UUID.randomUUID());
        court.setType(CourtType.GLASS);
        court.setActive(isActive);
        return courts.save(court);
    }

    private void book(Court court, LocalDate date, BookingStatus status, int... hours) {
        Booking booking = new Booking();
        booking.setCourt(court);
        booking.setUser(client);
        booking.setDate(date);
        booking.setStatus(status);
        for (int hour : hours) {
            booking.addSlot(BookingSlot.of(LocalTime.of(hour, 0), LocalTime.of(hour + 1, 0), new BigDecimal("16.00")));
        }
        bookings.save(booking);
    }
}
