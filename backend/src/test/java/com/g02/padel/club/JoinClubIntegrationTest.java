package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.shared.security.JwtService;
import com.g02.padel.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;

/** POST /me/clubs/{clubId}: a client joins another club and can use it straight away. */
class JoinClubIntegrationTest extends ClubIntegrationSupport {

    @Autowired
    private JwtService jwtService;

    private Club barcelona;
    private Club girona;
    private User ana;

    @BeforeEach
    void setUp() {
        barcelona = clubs.defaultClub();
        girona = newClub(true);
        ana = newClient(CLIENT, barcelona);
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void joiningANewClubIs201AndListsTheActiveClubs() throws Exception {
        mvc.perform(post("/api/v1/me/clubs/" + girona.getId()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[*].id").value(contains(barcelona.getId().intValue(), girona.getId().intValue())))
                .andExpect(jsonPath("$[1].name").value(girona.getName()));

        assertThat(memberships.existsByUserIdAndClubId(ana.getId(), girona.getId())).isTrue();
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void joiningTwiceIs200AndChangesNothing() throws Exception {
        mvc.perform(post("/api/v1/me/clubs/" + girona.getId())).andExpect(status().isCreated());

        mvc.perform(post("/api/v1/me/clubs/" + girona.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
        assertThat(memberships.findByUserId(ana.getId())).hasSize(2);
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void anUnknownInactiveOrMalformedClubIsRejected() throws Exception {
        Club closed = newClub(false);

        mvc.perform(post("/api/v1/me/clubs/987654")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Club 987654 not found"));
        mvc.perform(post("/api/v1/me/clubs/" + closed.getId())).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/me/clubs/abc")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid value 'abc' for clubId"));
        assertThat(memberships.findByUserId(ana.getId())).hasSize(1);
    }

    @Test
    void aTokenIssuedBeforeJoiningWorksInTheNewClubAtOnce() throws Exception {
        String bearer = "Bearer " + jwtService.generateAccessToken(ana);
        mvc.perform(get("/api/v1/courts").header("Authorization", bearer).header(HEADER, girona.getId()))
                .andExpect(status().isNotFound());

        mvc.perform(post("/api/v1/me/clubs/" + girona.getId()).header("Authorization", bearer))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/v1/courts").header("Authorization", bearer).header(HEADER, girona.getId()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/credit/balance").header("Authorization", bearer).header(HEADER, girona.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(0));
        mvc.perform(get("/api/v1/auth/me").header("Authorization", bearer))
                .andExpect(jsonPath("$.clubs[*].id").value(contains(barcelona.getId().intValue(), girona.getId().intValue())));
    }
}
