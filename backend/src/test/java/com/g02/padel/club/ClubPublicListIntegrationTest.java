package com.g02.padel.club;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

/** GET /clubs/public (docs/api.md#clubs--apiv1clubs), anonymous. */
class ClubPublicListIntegrationTest extends ClubIntegrationSupport {

    @Test
    void aVisitorSeesTheActiveClubsByNameWithoutTheActiveFlag() throws Exception {
        Club open = newClub(true);
        Club closed = newClub(false);

        mvc.perform(get("/api/v1/clubs/public"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Barcelona"))
                .andExpect(jsonPath("$[*].name").value(hasItems("Barcelona", "Valencia", open.getName())))
                .andExpect(jsonPath("$[*].id").value(not(hasItem(closed.getId().intValue()))))
                .andExpect(jsonPath("$[*].active").isEmpty());
    }

    @Test
    void theActiveClubHeaderIsIgnored() throws Exception {
        mvc.perform(get("/api/v1/clubs/public").header(HEADER, "abc")).andExpect(status().isOk());
    }
}
