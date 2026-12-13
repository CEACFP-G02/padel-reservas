package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.BookingSlot;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.courtblock.CourtBlock;
import com.g02.padel.courtblock.CourtBlockRepository;
import com.g02.padel.schedule.OpeningHours;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.CourtType;
import com.g02.padel.user.User;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Nothing of one club is visible or changeable from another. Both clubs have a court "Pista 1" open every day
 * 08:00-12:00 and bookings today and tomorrow; "ours" has one a day at 14.00, "theirs" two at 20.00 and a block.
 * Covers courts, schedules, availability, blocks, dashboard and stats.
 */
@WithMockUser(username = ClubIntegrationSupport.OWNER, roles = "OWNER")
class ClubIsolationIntegrationTest extends ClubIntegrationSupport {

    private static final String SCHEDULE = """
            { "slotMinutes": 90, "price": 1.00, "weekdays": [ { "day": "MONDAY", "open": "10:00", "close": "13:00" } ] }
            """;

    @Autowired
    private CourtRepository courts;
    @Autowired
    private ScheduleRepository schedules;
    @Autowired
    private CourtBlockRepository blocks;
    @Autowired
    private BookingRepository bookings;
    @Autowired
    private Clock clock;

    private LocalDate today;
    private Club ours;
    private Club theirs;
    private Court ourCourt;
    private Court theirCourt;
    private CourtBlock theirBlock;

    @BeforeEach
    void setUp() {
        today = LocalDate.now(clock);
        ours = newClub(true);
        theirs = newClub(true);
        User client = newClient(CLIENT, ours);
        ourCourt = court(ours, "14.00");
        theirCourt = court(theirs, "20.00");
        for (LocalDate date : new LocalDate[] {today, today.plusDays(1)}) {
            book(ourCourt, client, date, 8);
            book(theirCourt, client, date, 8);
            book(theirCourt, client, date, 9);
        }
        theirBlock = new CourtBlock();
        theirBlock.setCourt(theirCourt);
        theirBlock.setDate(today.plusDays(10));
        theirBlock.setStartTime(LocalTime.of(8, 0));
        theirBlock.setEndTime(LocalTime.of(9, 0));
        theirBlock = blocks.save(theirBlock);
    }

    @Test
    void courtsOfAnotherClubAreNotListed() throws Exception {
        in(ours, get("/api/v1/courts")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id").value(contains(id(ourCourt))));
        in(theirs, get("/api/v1/courts")).andExpect(jsonPath("$.content[*].id").value(contains(id(theirCourt))));
        mvc.perform(get("/api/v1/courts").param("size", "1000"))
                .andExpect(jsonPath("$.content[*].id").value(not(hasItem(id(ourCourt)))))
                .andExpect(jsonPath("$.content[*].id").value(not(hasItem(id(theirCourt)))));
    }

    @Test
    void aCourtOfAnotherClubIsNotFoundAndStaysAsItWas() throws Exception {
        String url = "/api/v1/courts/" + theirCourt.getId();
        String notFound = "Court " + theirCourt.getId() + " not found";

        in(ours, get(url)).andExpect(status().isNotFound()).andExpect(jsonPath("$.message").value(notFound));
        in(ours, json(patch(url), "{ \"name\": \"Robada\", \"active\": false }")).andExpect(status().isNotFound());
        in(ours, delete(url)).andExpect(status().isNotFound());
        in(ours, get(url + "/schedule")).andExpect(status().isNotFound());
        in(ours, json(put(url + "/schedule"), SCHEDULE)).andExpect(status().isNotFound());
        in(ours, get(url + "/availability").param("date", today.toString())).andExpect(status().isNotFound());

        assertThat(theirCourt.getName()).isEqualTo("Pista 1");
        assertThat(theirCourt.isActive()).isTrue();
        assertThat(schedules.findByCourtId(theirCourt.getId()).orElseThrow().getSlotMinutes()).isEqualTo(60);
        in(theirs, get(url)).andExpect(status().isOk());
        in(theirs, get(url + "/schedule")).andExpect(status().isOk());
    }

    @Test
    void blocksOfAnotherClubAreNotFound() throws Exception {
        String url = "/api/v1/courts/" + theirCourt.getId() + "/blocks";
        String body = "{ \"date\": \"%s\", \"start\": \"10:00\", \"end\": \"11:00\" }".formatted(today.plusDays(10));

        in(ours, get(url)).andExpect(status().isNotFound());
        in(ours, json(post(url), body)).andExpect(status().isNotFound());
        in(ours, delete("/api/v1/court-blocks/" + theirBlock.getId())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Court block " + theirBlock.getId() + " not found"));

        in(theirs, get(url)).andExpect(jsonPath("$.length()").value(1));
        in(theirs, delete("/api/v1/court-blocks/" + theirBlock.getId())).andExpect(status().isNoContent());
    }

    @Test
    void aNewCourtBelongsToTheActiveClubAndItsNameIsUniqueThereOnly() throws Exception {
        String body = "{ \"name\": \"Pista 2\", \"type\": \"WALL\", \"indoor\": false }";

        in(theirs, json(post("/api/v1/courts"), body)).andExpect(status().isCreated());
        in(ours, json(post("/api/v1/courts"), body)).andExpect(status().isCreated());
        in(ours, json(post("/api/v1/courts"), body.replace("Pista", "PISTA"))).andExpect(status().isConflict());

        in(ours, get("/api/v1/courts")).andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void renamingOnlyClashesWithCourtsOfTheSameClub() throws Exception {
        in(theirs, json(post("/api/v1/courts"), "{ \"name\": \"Pista 2\", \"type\": \"WALL\", \"indoor\": false }"))
                .andExpect(status().isCreated());

        in(theirs, json(patch("/api/v1/courts/" + theirCourt.getId()), "{ \"name\": \"pista 2\" }"))
                .andExpect(status().isConflict());
        in(ours, json(patch("/api/v1/courts/" + ourCourt.getId()), "{ \"name\": \"pista 2\" }"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void availabilityNeverCombinesCourtsOfSeveralClubs() throws Exception {
        String date = today.plusDays(10).toString();

        in(ours, get("/api/v1/availability").param("date", date)).andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(4))
                .andExpect(jsonPath("$.slots[0].courtsFree").value(1))
                .andExpect(jsonPath("$.slots[0].courtIds").value(contains(id(ourCourt))));
        in(ours, get("/api/v1/availability").param("date", date).param("courts", "2"))
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.alternativeDays.length()").value(0));
        in(theirs, get("/api/v1/availability").param("date", date)).andExpect(status().isNotFound());
    }

    @Test
    void theDashboardOnlyCountsTheActiveClub() throws Exception {
        in(ours, get("/api/v1/dashboard/summary")).andExpect(status().isOk())
                .andExpect(jsonPath("$.activeCourts").value(1))
                .andExpect(jsonPath("$.bookingsToday").value(1))
                .andExpect(jsonPath("$.upcomingBookings").value(1))
                .andExpect(jsonPath("$.occupancyRate").value(25.0))
                .andExpect(jsonPath("$.revenueToday").value(14.00));
        in(theirs, get("/api/v1/dashboard/summary"))
                .andExpect(jsonPath("$.activeCourts").value(1))
                .andExpect(jsonPath("$.bookingsToday").value(2))
                .andExpect(jsonPath("$.upcomingBookings").value(2))
                .andExpect(jsonPath("$.occupancyRate").value(50.0))
                .andExpect(jsonPath("$.revenueToday").value(40.00));
    }

    @Test
    void occupancyOnlyCountsTheActiveClub() throws Exception {
        in(ours, occupancy()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].availableSlots").value(4))
                .andExpect(jsonPath("$.items[0].bookedSlots").value(1));
        in(theirs, occupancy())
                .andExpect(jsonPath("$.items[0].availableSlots").value(4))
                .andExpect(jsonPath("$.items[0].bookedSlots").value(2));
        in(ours, occupancy().param("courtId", theirCourt.getId().toString())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Court " + theirCourt.getId() + " not found"));
        in(theirs, occupancy().param("courtId", theirCourt.getId().toString()))
                .andExpect(jsonPath("$.items[0].bookedSlots").value(2));
    }

    @Test
    void theDayOccupancyOnlyShowsCourtsOfTheActiveClub() throws Exception {
        in(ours, get("/api/v1/stats/occupancy/day").param("date", today.toString())).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAvailable").value(4))
                .andExpect(jsonPath("$.totalBooked").value(1))
                .andExpect(jsonPath("$.slots[0].courts[*].courtId").value(contains(id(ourCourt))));
    }

    private MockHttpServletRequestBuilder occupancy() {
        return get("/api/v1/stats/occupancy").param("from", today.toString()).param("to", today.toString())
                .param("groupBy", "day");
    }

    private ResultActions in(Club club, MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header(HEADER, club.getId()));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static int id(Court court) {
        return court.getId().intValue();
    }

    private Court court(Club club, String price) {
        Court court = new Court();
        court.setClub(club);
        court.setName("Pista 1");
        court.setType(CourtType.GLASS);
        court = courts.save(court);
        Schedule schedule = new Schedule();
        schedule.setCourt(court);
        schedule.setSlotMinutes(60);
        schedule.setPrice(new BigDecimal(price));
        for (DayOfWeek day : DayOfWeek.values()) {
            OpeningHours hours = new OpeningHours();
            hours.setDayOfWeek(day);
            hours.setOpenTime(LocalTime.of(8, 0));
            hours.setCloseTime(LocalTime.of(12, 0));
            schedule.addOpeningHours(hours);
        }
        schedules.save(schedule);
        return court;
    }

    private void book(Court court, User client, LocalDate date, int hour) {
        Booking booking = new Booking();
        booking.setCourt(court);
        booking.setUser(client);
        booking.setDate(date);
        BigDecimal price = schedules.findByCourtId(court.getId()).orElseThrow().getPrice();
        booking.addSlot(BookingSlot.of(LocalTime.of(hour, 0), LocalTime.of(hour + 1, 0), price));
        bookings.save(booking);
    }
}
