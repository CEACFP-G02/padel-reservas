package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.BookingSlot;
import com.g02.padel.court.Court;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.user.User;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** A booking belongs to the club of its court: no one sees, makes or moves one from another club. */
@WithMockUser(username = ClubIntegrationSupport.OWNER, roles = "OWNER")
class BookingClubIsolationIntegrationTest extends ClubIntegrationSupport {

    private static final LocalDate DATE = LocalDate.now().plusDays(10);

    @Autowired
    private BookingRepository bookings;

    private Club ours;
    private Club theirs;
    private Court ourCourt;
    private Court theirCourt;
    private User ana;

    @BeforeEach
    void setUp() {
        newOwner();
        ours = newClub(true);
        theirs = newClub(true);
        ourCourt = openCourt(ours, "0.00");
        theirCourt = openCourt(theirs, "0.00");
        ana = newClient(CLIENT, ours);
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClientCannotBookACourtOfAnotherClub() throws Exception {
        in(theirs, book(theirCourt, null)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Club " + theirs.getId() + " not found"));
        in(ours, book(theirCourt, null)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Court " + theirCourt.getId() + " not found"));
        assertThat(bookings.existsByUserId(ana.getId())).isFalse();

        in(ours, book(ourCourt, null)).andExpect(status().isCreated());
    }

    @Test
    void theOwnerCannotBookForAClientOfAnotherClubNorItsCourts() throws Exception {
        in(theirs, book(theirCourt, ana)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Client " + ana.getId() + " not found"));
        in(ours, book(theirCourt, ana)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Court " + theirCourt.getId() + " not found"));
        assertThat(bookings.existsByUserId(ana.getId())).isFalse();

        in(ours, book(ourCourt, ana)).andExpect(status().isCreated());
    }

    @Test
    void aBookingOfAnotherClubIsNotFoundForTheOwnerAndStaysAsItWas() throws Exception {
        Booking booking = booked(ourCourt);
        String url = "/api/v1/bookings/" + booking.getId();

        in(theirs, get(url)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Booking " + booking.getId() + " not found"));
        in(theirs, delete(url)).andExpect(status().isNotFound());
        in(theirs, json(patch(url), moveTo(theirCourt))).andExpect(status().isNotFound());

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
        assertThat(booking.getDate()).isEqualTo(DATE);
        in(ours, get(url)).andExpect(status().isOk());
        in(ours, delete(url)).andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aMemberOfBothClubsOnlyReachesTheBookingsOfTheActiveOne() throws Exception {
        memberships.save(ClubMembership.of(ana, theirs));
        Booking here = booked(ourCourt);
        Booking there = booked(theirCourt);

        in(ours, get("/api/v1/me/bookings")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id").value(contains(here.getId().intValue())));
        in(theirs, get("/api/v1/me/bookings"))
                .andExpect(jsonPath("$.content[*].id").value(contains(there.getId().intValue())));
        in(ours, get("/api/v1/bookings/" + there.getId())).andExpect(status().isNotFound());
        in(ours, delete("/api/v1/bookings/" + there.getId())).andExpect(status().isNotFound());
        assertThat(there.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
    }

    @Test
    void aBookingCannotMoveToACourtOfAnotherClub() throws Exception {
        memberships.save(ClubMembership.of(ana, theirs));
        Booking booking = booked(ourCourt);

        in(ours, json(patch("/api/v1/bookings/" + booking.getId()), moveTo(theirCourt)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Court " + theirCourt.getId() + " not found"));

        assertThat(booking.getCourt().getId()).isEqualTo(ourCourt.getId());
        assertThat(booking.getDate()).isEqualTo(DATE);
    }

    @Test
    void theOwnersListsOnlyShowTheActiveClub() throws Exception {
        memberships.save(ClubMembership.of(ana, theirs));
        Booking here = booked(ourCourt);
        booked(theirCourt);
        String ofAna = "/api/v1/users/" + ana.getId() + "/bookings";

        in(ours, get("/api/v1/bookings")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id").value(contains(here.getId().intValue())));
        in(ours, get("/api/v1/bookings").param("courtId", theirCourt.getId().toString()))
                .andExpect(jsonPath("$.totalElements").value(0));
        in(ours, get(ofAna)).andExpect(jsonPath("$.content[*].id").value(contains(here.getId().intValue())));
    }

    private static MockHttpServletRequestBuilder book(Court court, User client) {
        return json(post("/api/v1/bookings"), """
                { "courtId": %d, "date": "%s", "slots": [ { "start": "08:00", "end": "09:00" } ], "clientId": %s }
                """.formatted(court.getId(), DATE, client == null ? null : client.getId()));
    }

    private static String moveTo(Court court) {
        return """
                { "courtId": %d, "date": "%s", "slots": [ { "start": "10:00", "end": "11:00" } ] }
                """.formatted(court.getId(), DATE.plusDays(1));
    }

    private Booking booked(Court court) {
        Booking booking = new Booking();
        booking.setCourt(court);
        booking.setUser(ana);
        booking.setDate(DATE);
        booking.addSlot(BookingSlot.of(LocalTime.of(8, 0), LocalTime.of(9, 0), new BigDecimal("0.00")));
        return bookings.save(booking);
    }
}
