package com.g02.padel.club;

import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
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
}
