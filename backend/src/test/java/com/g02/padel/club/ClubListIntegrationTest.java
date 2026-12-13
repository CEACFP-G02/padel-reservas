package com.g02.padel.club;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;

/** GET /clubs (docs/api.md#clubs--apiv1clubs). */
class ClubListIntegrationTest extends ClubIntegrationSupport {

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anOwnerListsEveryClubByName() throws Exception {
        Club inactive = newClub(false);

        mvc.perform(get("/api/v1/clubs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name").value(hasItems("Barcelona", inactive.getName(), "Valencia")))
                .andExpect(jsonPath("$[0].name").value("Barcelona"))
                .andExpect(jsonPath("$[?(@.id == " + inactive.getId() + ")].active").value(contains(false)));
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClientListsOnlyTheirClubs() throws Exception {
        Club inactive = newClub(false);
        Club barcelona = clubs.defaultClub();
        newClub(true);
        newClient(CLIENT, inactive, barcelona);
        newClient("club-it-other@padel.test", newClub(true));

        mvc.perform(get("/api/v1/clubs"))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        [ { "id": %d, "name": "Barcelona", "active": true },
                          { "id": %d, "name": "%s", "active": false } ]
                        """.formatted(barcelona.getId(), inactive.getId(), inactive.getName()), true));
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClientWithoutClubsGetsAnEmptyList() throws Exception {
        newClient(CLIENT);

        mvc.perform(get("/api/v1/clubs")).andExpect(status().isOk()).andExpect(content().json("[]", true));
    }

    @Test
    @WithAnonymousUser
    void anonymousIsUnauthorized() throws Exception {
        mvc.perform(get("/api/v1/clubs")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "someone@padel.test", roles = "GUEST")
    void anotherRoleIsForbidden() throws Exception {
        mvc.perform(get("/api/v1/clubs")).andExpect(status().isForbidden());
    }
}
