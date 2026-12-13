package com.g02.padel.club;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.availability.usecase.GetAvailabilityUseCase;
import com.g02.padel.court.usecase.DeactivateCourtUseCase;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.ResultActions;

/** Which club a request is about, from X-Club-Id (docs/api.md, "Active club"); seen through two endpoints. */
class ActiveClubResolverTest extends ClubIntegrationSupport {

    private static final LocalDate DATE = LocalDate.of(2999, 1, 1);

    @MockBean
    private GetAvailabilityUseCase getAvailability;
    @MockBean
    private DeactivateCourtUseCase deactivateCourt;

    private ResultActions request(Object header) throws Exception {
        var request = get("/api/v1/availability").param("date", DATE.toString());
        return mvc.perform(header == null ? request : request.header(HEADER, header));
    }

    private void isAbout(Club club) {
        verify(getAvailability).execute(club.getId(), DATE, 1);
    }

    private void isNotFound(ResultActions result, Object clubId) throws Exception {
        result.andExpect(status().isNotFound()).andExpect(jsonPath("$.message").value("Club " + clubId + " not found"));
        verifyNoInteractions(getAvailability);
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anOwnerMayUseAnyActiveClub() throws Exception {
        Club club = newClub(true);

        request(club.getId()).andExpect(status().isOk());

        isAbout(club);
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClientMayUseAClubTheyBelongTo() throws Exception {
        Club club = newClub(true);
        newClient(CLIENT, clubs.defaultClub(), club);

        request(club.getId()).andExpect(status().isOk());

        isAbout(club);
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void aClubTheClientDoesNotBelongToIsNotFound() throws Exception {
        Club club = newClub(true);
        newClient(CLIENT, clubs.defaultClub());
        newClient("club-it-other@padel.test", club);

        isNotFound(request(club.getId()), club.getId());
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anInactiveClubIsNotFoundForTheOwner() throws Exception {
        Club club = newClub(false);

        isNotFound(request(club.getId()), club.getId());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void anInactiveClubIsNotFoundForItsMembers() throws Exception {
        Club club = newClub(false);
        newClient(CLIENT, club);

        isNotFound(request(club.getId()), club.getId());
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void anUnknownClubIsNotFound() throws Exception {
        isNotFound(request(987654L), 987654L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"abc", "", " ", "1.5", "1,2", "99999999999999999999"})
    @WithMockUser(username = OWNER, roles = "OWNER")
    void aMalformedHeaderIsABadRequestAndNeverTheDefaultClub(String header) throws Exception {
        request(header)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid value '" + header + "' for X-Club-Id"));
        verifyNoInteractions(getAvailability);
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void withoutHeaderAnOwnerUsesTheDefaultClub() throws Exception {
        request(null).andExpect(status().isOk());

        isAbout(clubs.defaultClub());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void withoutHeaderAMemberOfTheDefaultClubUsesIt() throws Exception {
        newClient(CLIENT, clubs.defaultClub());

        request(null).andExpect(status().isOk());

        isAbout(clubs.defaultClub());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void withoutHeaderAClientOfAnotherClubOnlyGetsNotFound() throws Exception {
        newClient(CLIENT, newClub(true));

        isNotFound(request(null), clubs.defaultClub().getId());
    }

    @Test
    @WithMockUser(username = CLIENT, roles = "CLIENT")
    void theClubIsCheckedBeforeTheRole() throws Exception {
        newClient(CLIENT, clubs.defaultClub());

        mvc.perform(delete("/api/v1/courts/3").header(HEADER, 987654L)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/courts/3")).andExpect(status().isForbidden());
        verifyNoInteractions(deactivateCourt);
    }

    @Test
    @WithAnonymousUser
    void anAnonymousRequestIsUnauthorizedWhateverTheClub() throws Exception {
        request(987654L).andExpect(status().isUnauthorized());
        request(null).andExpect(status().isUnauthorized());
    }
}
