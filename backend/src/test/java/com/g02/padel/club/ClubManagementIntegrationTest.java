package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;

/** POST /clubs and PATCH /clubs/{id} (docs/api.md#clubs--apiv1clubs). */
class ClubManagementIntegrationTest extends ClubIntegrationSupport {

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anOwnerCreatesAClubWithTheFourDefaultPacks() throws Exception {
        String body = mvc.perform(json(post("/api/v1/clubs"), """
                        { "name": "  Girona Test " }"""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Girona Test"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        Club created = clubs.findById(id).orElseThrow();
        assertThat(created.isDefault()).isFalse();
        mvc.perform(get("/api/v1/credit-packs").header(HEADER, id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].size").value(contains(5, 10, 15, 20)))
                .andExpect(jsonPath("$[*].price").value(contains(75.0, 140.0, 195.0, 240.0)));
        mvc.perform(get("/api/v1/clubs/public"))
                .andExpect(jsonPath("$[*].name").value(hasItem("Girona Test")));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void aBlankOrTooLongNameIsABadRequest() throws Exception {
        for (String body : new String[] {"{ \"name\": \"  \" }", "{}", "{ \"name\": \"" + "x".repeat(101) + "\" }"}) {
            mvc.perform(json(post("/api/v1/clubs"), body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.name").exists());
        }
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void aNameAnotherClubUsesIsAConflict() throws Exception {
        mvc.perform(json(post("/api/v1/clubs"), """
                        { "name": " valencia " }"""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Club name valencia is already in use"));
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClientCannotCreateOrUpdateClubs() throws Exception {
        Club club = newClub(true);
        newClient(CLIENT, club);

        mvc.perform(json(post("/api/v1/clubs"), "{ \"name\": \"Girona Test\" }")).andExpect(status().isForbidden());
        mvc.perform(json(patch("/api/v1/clubs/" + club.getId()), "{ \"active\": false }"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithAnonymousUser
    void anonymousIsUnauthorized() throws Exception {
        mvc.perform(json(post("/api/v1/clubs"), "{ \"name\": \"Girona Test\" }")).andExpect(status().isUnauthorized());
        mvc.perform(json(patch("/api/v1/clubs/1"), "{ \"active\": false }")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anOwnerRenamesAClub() throws Exception {
        Club club = newClub(true);

        mvc.perform(json(patch("/api/v1/clubs/" + club.getId()), "{ \"name\": \" Girona Centre \" }"))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        { "id": %d, "name": "Girona Centre", "active": true }""".formatted(club.getId()), true));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void renamingToAnotherClubsNameIsAConflict() throws Exception {
        Club club = newClub(true);

        mvc.perform(json(patch("/api/v1/clubs/" + club.getId()), "{ \"name\": \"BARCELONA\" }"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Club name BARCELONA is already in use"));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void aDeactivatedClubLeavesThePublicListAndCannotBeTheActiveClub() throws Exception {
        Club club = newClub(true);

        mvc.perform(json(patch("/api/v1/clubs/" + club.getId()), "{ \"active\": false }"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mvc.perform(get("/api/v1/clubs/public"))
                .andExpect(jsonPath("$[*].id").value(not(hasItem(club.getId().intValue()))));
        in(club, get("/api/v1/credit-packs")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/clubs"))
                .andExpect(jsonPath("$[?(@.id == " + club.getId() + ")].active").value(hasItem(false)));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void theDefaultClubCannotBeDeactivated() throws Exception {
        Club barcelona = clubs.defaultClub();

        mvc.perform(json(patch("/api/v1/clubs/" + barcelona.getId()), "{ \"active\": false }"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("The default club cannot be deactivated"));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anUnknownClubIsNotFound() throws Exception {
        mvc.perform(json(patch("/api/v1/clubs/999999"), "{ \"name\": \"Girona Test\" }"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Club 999999 not found"));
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void createAndUpdateDoNotDependOnTheActiveClub() throws Exception {
        Club inactive = newClub(false);
        Club barcelona = clubs.defaultClub();
        barcelona.setActive(false);
        clubs.saveAndFlush(barcelona);

        mvc.perform(json(post("/api/v1/clubs"), "{ \"name\": \"Girona Test\" }")).andExpect(status().isCreated());
        in(inactive, json(post("/api/v1/clubs"), "{ \"name\": \"Lleida Test\" }")).andExpect(status().isCreated());
        in(inactive, json(patch("/api/v1/clubs/" + inactive.getId()), "{ \"active\": true }"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));
    }
}
