package com.g02.padel.booking.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.BookingSlot;
import com.g02.padel.booking.dto.BookingResponse;
import com.g02.padel.club.Club;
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
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;

/** Persistence slice: the filters run as real queries, in a club of its own. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
@Import(ListBookingsUseCase.class)
class ListBookingsUseCaseTest {

    private static final LocalDate DAY = LocalDate.of(2026, 6, 8);
    private static final PageRequest PAGE = PageRequest.of(0, 20);

    @Autowired
    private ListBookingsUseCase useCase;
    @Autowired
    private BookingRepository bookings;
    @Autowired
    private CourtRepository courts;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private UserRepository users;

    private Court court;
    private Court otherCourt;
    private Court courtOfAnotherClub;
    private User ana;
    private User bob;

    @BeforeEach
    void setUp() {
        Club club = club();
        court = court(club, "Pista 1");
        otherCourt = court(club, "Pista 2");
        courtOfAnotherClub = court(club(), "Pista 1");
        ana = client("Ana");
        bob = client("Bob");
    }

    @Test
    void listsEveryClientsBookingsOfTheClubOnlyMostRecentFirst() {
        Long older = booked(court, ana, DAY, BookingStatus.CONFIRMED);
        Long newer = booked(otherCourt, bob, DAY.plusDays(1), BookingStatus.CANCELLED);
        Long elsewhere = booked(courtOfAnotherClub, ana, DAY, BookingStatus.CONFIRMED);

        assertThat(useCase.execute(clubId(court), null, null, null, null, PAGE).map(BookingResponse::id))
                .containsExactly(newer, older);
        assertThat(useCase.execute(clubId(courtOfAnotherClub), null, null, null, null, PAGE).map(BookingResponse::id))
                .containsExactly(elsewhere);
    }

    @Test
    void filtersByDateCourtClientAndStatus() {
        Long wanted = booked(court, ana, DAY, BookingStatus.CONFIRMED);
        booked(court, ana, DAY.plusDays(1), BookingStatus.CONFIRMED);
        booked(otherCourt, ana, DAY, BookingStatus.CONFIRMED);
        booked(court, bob, DAY, BookingStatus.CONFIRMED);
        booked(court, ana, DAY, BookingStatus.CANCELLED);

        assertThat(useCase.execute(clubId(court), DAY, court.getId(), ana.getId(), BookingStatus.CONFIRMED, PAGE)
                .map(BookingResponse::id)).containsExactly(wanted);
    }

    @Test
    void aFilterNeverReachesAnotherClub() {
        booked(courtOfAnotherClub, ana, DAY, BookingStatus.CONFIRMED);

        assertThat(useCase.execute(clubId(court), null, courtOfAnotherClub.getId(), null, null, PAGE)).isEmpty();
        assertThat(useCase.execute(clubId(court), null, null, ana.getId(), null, PAGE)).isEmpty();
    }

    @Test
    void keepsAnExplicitSort() {
        Long newer = booked(court, ana, DAY.plusDays(1), BookingStatus.CONFIRMED);
        Long older = booked(court, ana, DAY, BookingStatus.CONFIRMED);

        assertThat(useCase.execute(clubId(court), null, null, null, null, PageRequest.of(0, 20, Sort.by("date")))
                .map(BookingResponse::id)).containsExactly(older, newer);
    }

    private static Long clubId(Court court) {
        return court.getClub().getId();
    }

    private Club club() {
        Club club = new Club();
        club.setName("Club " + UUID.randomUUID());
        return clubs.save(club);
    }

    private Court court(Club club, String name) {
        Court court = new Court();
        court.setClub(club);
        court.setName(name);
        court.setType(CourtType.GLASS);
        return courts.save(court);
    }

    private User client(String name) {
        User user = new User();
        user.setName(name);
        user.setEmail(UUID.randomUUID() + "@padel.test");
        user.setPasswordHash("x");
        user.setRole(Role.CLIENT);
        return users.save(user);
    }

    private Long booked(Court court, User client, LocalDate date, BookingStatus status) {
        Booking booking = new Booking();
        booking.setCourt(court);
        booking.setUser(client);
        booking.setDate(date);
        booking.setStatus(status);
        booking.addSlot(BookingSlot.of(LocalTime.of(8, 0), LocalTime.of(9, 0), new BigDecimal("16.00")));
        return bookings.save(booking).getId();
    }
}
