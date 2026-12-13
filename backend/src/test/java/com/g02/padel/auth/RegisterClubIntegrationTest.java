package com.g02.padel.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.user.UserRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** POST /auth/register with the club the visitor picked (docs/api.md, "Register"). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RegisterClubIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private ClubMembershipRepository memberships;
    @Autowired
    private UserRepository users;

    private final String email = "register-" + UUID.randomUUID() + "@padel.test";

    @Test
    void theClientJoinsTheChosenClubOnly() throws Exception {
        Club club = club(true);

        register(club.getId()).andExpect(status().isCreated()).andExpect(jsonPath("$.clubs").doesNotExist());

        assertThat(clubsOfTheNewClient()).containsExactly(club.getId());
    }

    @Test
    void withoutAClubTheClientJoinsTheDefaultClub() throws Exception {
        register(null).andExpect(status().isCreated());

        assertThat(clubsOfTheNewClient()).containsExactly(clubs.defaultClub().getId());
    }

    @Test
    void anUnknownOrInactiveClubIs404AndNothingIsCreated() throws Exception {
        Long inactive = club(false).getId();

        register(987654L).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Club 987654 not found"));
        register(inactive).andExpect(status().isNotFound());

        assertThat(users.findByEmail(email)).isEmpty();
    }

    @Test
    void aTakenEmailIsStillAConflictWhateverTheClub() throws Exception {
        register(null).andExpect(status().isCreated());

        register(club(true).getId()).andExpect(status().isConflict());

        assertThat(clubsOfTheNewClient()).containsExactly(clubs.defaultClub().getId());
    }

    private ResultActions register(Long clubId) throws Exception {
        return mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON).content("""
                { "name": "Ana López", "email": "%s", "password": "s3cret-pass", "clubId": %s }
                """.formatted(email, clubId)));
    }

    private java.util.List<Long> clubsOfTheNewClient() {
        Long id = users.findByEmail(email).orElseThrow().getId();
        return memberships.findByUserId(id).stream().map(ClubMembership::getClub).map(Club::getId).toList();
    }

    private Club club(boolean active) {
        Club club = new Club();
        club.setName("Club " + UUID.randomUUID());
        club.setActive(active);
        return clubs.saveAndFlush(club);
    }
}
