package com.g02.padel.club;

import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.OpeningHours;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.CourtType;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** New clubs and clients for the tests that go through the real use cases and database. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
abstract class ClubIntegrationSupport {

    static final String HEADER = "X-Club-Id";
    static final String OWNER = "club-it-owner@padel.test";
    static final String CLIENT = "club-it-client@padel.test";

    @Autowired
    MockMvc mvc;
    @Autowired
    ClubRepository clubs;
    @Autowired
    ClubMembershipRepository memberships;
    @Autowired
    UserRepository users;
    @Autowired
    CourtRepository courts;
    @Autowired
    ScheduleRepository schedules;

    Club newClub(boolean active) {
        Club club = new Club();
        club.setName("Club " + UUID.randomUUID());
        club.setActive(active);
        return clubs.saveAndFlush(club);
    }

    /** A client who is a member of exactly these clubs. */
    User newClient(String email, Club... memberOf) {
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash("x");
        user.setName("Club Client");
        user.setRole(Role.CLIENT);
        user = users.save(user);
        for (Club club : memberOf) {
            memberships.save(ClubMembership.of(user, club));
        }
        return user;
    }

    /** An active court, "Pista 1", open every day 08:00-12:00 in slots of an hour at this price. */
    Court openCourt(Club club, String price) {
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

    /** Owners are members of no club. */
    User newOwner() {
        User owner = newClient(OWNER);
        owner.setRole(Role.OWNER);
        return users.save(owner);
    }

    ResultActions in(Club club, MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header(HEADER, club.getId()));
    }

    static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
