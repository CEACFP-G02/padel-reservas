package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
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
import com.g02.padel.user.User;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Each club manages its own members; the account behind them is shared. */
@WithMockUser(username = ClubIntegrationSupport.OWNER, roles = "OWNER")
class ClientClubIsolationIntegrationTest extends ClubIntegrationSupport {

    @Autowired
    private BookingRepository bookings;

    private Club ours;
    private Club theirs;

    @BeforeEach
    void setUp() {
        ours = newClub(true);
        theirs = newClub(true);
    }

    @Test
    void aClientOfAnotherClubIsNotFoundAndStaysAsTheyWere() throws Exception {
        User ana = newClient(CLIENT, theirs);
        String url = "/api/v1/users/" + ana.getId();

        in(ours, get(url)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Client " + ana.getId() + " not found"));
        in(ours, json(patch(url), "{ \"name\": \"Robada\", \"active\": false }")).andExpect(status().isNotFound());
        in(ours, delete(url)).andExpect(status().isNotFound());
        in(ours, get(url + "/bookings")).andExpect(status().isNotFound());

        assertThat(ana.getName()).isEqualTo("Club Client");
        assertThat(ana.isActive()).isTrue();
        in(theirs, get(url)).andExpect(status().isOk());
    }

    @Test
    void theListOnlyHasTheMembersOfTheActiveClub() throws Exception {
        User ana = newClient(CLIENT, theirs);
        User both = newClient("club-it-both@padel.test", ours, theirs);

        in(ours, get("/api/v1/users")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id").value(contains(both.getId().intValue())));
        in(theirs, get("/api/v1/users")).andExpect(jsonPath("$.content[*].id")
                .value(containsInAnyOrder(ana.getId().intValue(), both.getId().intValue())));
        in(ours, get("/api/v1/users").param("search", CLIENT)).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void aNewClientJoinsTheActiveClubOnly() throws Exception {
        in(ours, create("new-club-it@padel.test")).andExpect(status().isCreated());

        User created = users.findByEmail("new-club-it@padel.test").orElseThrow();
        assertThat(clubsOf(created)).containsExactly(ours.getId());
    }

    @Test
    void creatingAClientOfAnotherClubAddsThemWithTheSameAccount() throws Exception {
        User ana = newClient(CLIENT, theirs);

        in(ours, create(CLIENT)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(ana.getId()))
                .andExpect(jsonPath("$.name").value("Club Client"));

        assertThat(clubsOf(ana)).containsExactlyInAnyOrder(ours.getId(), theirs.getId());
        assertThat(ana.getPasswordHash()).isEqualTo("x");
        in(ours, get("/api/v1/users/" + ana.getId())).andExpect(status().isOk());
    }

    @Test
    void anUpdateIsSeenInEveryClubOfTheClient() throws Exception {
        User ana = newClient(CLIENT, ours, theirs);
        String url = "/api/v1/users/" + ana.getId();

        in(ours, json(patch(url), "{ \"name\": \"Ana Nueva\", \"active\": false }")).andExpect(status().isOk());

        in(theirs, get(url)).andExpect(jsonPath("$.name").value("Ana Nueva"))
                .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void removingAMemberOfSeveralClubsOnlyRemovesThemFromTheActiveOne() throws Exception {
        User ana = newClient(CLIENT, ours, theirs);
        book(openCourt(theirs, "0.00"), ana, LocalDate.now().plusDays(10));
        String url = "/api/v1/users/" + ana.getId();

        in(ours, delete(url)).andExpect(status().isNoContent());

        in(ours, get(url)).andExpect(status().isNotFound());
        in(theirs, get(url)).andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true));
        assertThat(clubsOf(ana)).containsExactly(theirs.getId());
    }

    @Test
    void upcomingBookingsInTheActiveClubPreventRemovingTheClient() throws Exception {
        User ana = newClient(CLIENT, ours, theirs);
        Booking booking = book(openCourt(ours, "0.00"), ana, LocalDate.now().plusDays(10));
        String url = "/api/v1/users/" + ana.getId();

        in(ours, delete(url)).andExpect(status().isConflict()).andExpect(jsonPath("$.message")
                .value("Client " + ana.getId() + " has upcoming bookings in this club: cancel them first"));
        assertThat(clubsOf(ana)).hasSize(2);

        booking.cancel(LocalDateTime.now());
        in(ours, delete(url)).andExpect(status().isNoContent());
        assertThat(clubsOf(ana)).containsExactly(theirs.getId());
    }

    @Test
    void inTheirLastClubHistoryOfAnyClubKeepsTheAccount() throws Exception {
        User ana = newClient(CLIENT, ours);
        book(openCourt(theirs, "0.00"), ana, LocalDate.now().minusDays(10));

        in(ours, delete("/api/v1/users/" + ana.getId())).andExpect(status().isNoContent());

        assertThat(ana.isActive()).isFalse();
        assertThat(clubsOf(ana)).containsExactly(ours.getId());
    }

    private static MockHttpServletRequestBuilder create(String email) {
        return json(post("/api/v1/users"), """
                { "name": "Other Name", "email": "%s", "password": "s3cret-pass" }
                """.formatted(email));
    }

    private List<Long> clubsOf(User client) {
        return memberships.findByUserId(client.getId()).stream().map(m -> m.getClub().getId()).toList();
    }

    private Booking book(Court court, User client, LocalDate date) {
        Booking booking = new Booking();
        booking.setCourt(court);
        booking.setUser(client);
        booking.setDate(date);
        booking.addSlot(BookingSlot.of(LocalTime.of(8, 0), LocalTime.of(9, 0), new BigDecimal("0.00")));
        return bookings.save(booking);
    }
}
