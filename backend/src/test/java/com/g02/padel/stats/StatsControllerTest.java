package com.g02.padel.stats;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.club.ActiveClub;
import com.g02.padel.club.ResolveActiveClub;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.stats.dto.CourtSlot;
import com.g02.padel.stats.dto.CourtSlotStatus;
import com.g02.padel.stats.dto.DayOccupancyResponse;
import com.g02.padel.stats.dto.OccupancyItem;
import com.g02.padel.stats.dto.OccupancyStatsResponse;
import com.g02.padel.stats.dto.SlotOccupancy;
import com.g02.padel.stats.usecase.GetDayOccupancy;
import com.g02.padel.stats.usecase.GetOccupancyStats;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** HTTP contract of /api/v1/stats (docs/api.md#stats--apiv1stats), use cases mocked. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@WithMockUser(username = "owner@padel.test", roles = "OWNER")
class StatsControllerTest {

    /** The active club. */
    private static final Long CLUB = 10L;

    private static final LocalDate FROM = LocalDate.of(2026, 11, 1);
    private static final LocalDate TO = LocalDate.of(2026, 11, 2);

    @Autowired
    private MockMvc mvc;

    @MockBean
    private GetOccupancyStats getOccupancyStats;
    @MockBean
    private GetDayOccupancy getDayOccupancy;

    @MockBean
    private ResolveActiveClub resolveActiveClub;

    @BeforeEach
    void theActiveClub() {
        when(resolveActiveClub.execute(any(), any(), any())).thenReturn(new ActiveClub(CLUB));
    }

    @Test
    void ownerGetsOccupancyPerPeriodInTheDocsShape() throws Exception {
        when(getOccupancyStats.execute(CLUB, FROM, TO, "day", null)).thenReturn(new OccupancyStatsResponse("day", FROM, TO,
                List.of(new OccupancyItem("2026-11-01", 60, 23, 0.383), new OccupancyItem("2026-11-02", 0, 0, 0.0))));

        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("to", "2026-11-02")
                        .param("groupBy", "day"))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {
                          "groupBy": "day",
                          "from": "2026-11-01",
                          "to": "2026-11-02",
                          "items": [
                            { "period": "2026-11-01", "availableSlots": 60, "bookedSlots": 23, "occupancy": 0.383 },
                            { "period": "2026-11-02", "availableSlots": 0, "bookedSlots": 0, "occupancy": 0.0 }
                          ]
                        }
                        """, true));
    }

    @Test
    void passesTheCourtFilter() throws Exception {
        when(getOccupancyStats.execute(CLUB, FROM, TO, "month", 3L))
                .thenReturn(new OccupancyStatsResponse("month", FROM, TO, List.of()));

        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("to", "2026-11-02")
                        .param("groupBy", "month").param("courtId", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groupBy").value("month"));
        verify(getOccupancyStats).execute(CLUB, FROM, TO, "month", 3L);
    }

    @Test
    void ownerGetsTheDayOccupancyInTheDocsShape() throws Exception {
        LocalDate date = LocalDate.of(2026, 11, 2);
        when(getDayOccupancy.execute(CLUB, date)).thenReturn(new DayOccupancyResponse(date, 60, 23, List.of(
                new SlotOccupancy(LocalTime.of(8, 0), LocalTime.of(9, 0), 1, 1, List.of(
                        new CourtSlot(1L, "PC-01", CourtSlotStatus.BOOKED),
                        new CourtSlot(3L, "PE-03", CourtSlotStatus.BLOCKED),
                        new CourtSlot(4L, "PE-04", CourtSlotStatus.CLOSED))))));

        mvc.perform(get("/api/v1/stats/occupancy/day").param("date", "2026-11-02"))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {
                          "date": "2026-11-02",
                          "totalAvailable": 60,
                          "totalBooked": 23,
                          "slots": [
                            { "start": "08:00", "end": "09:00", "openCourts": 1, "bookedCourts": 1,
                              "courts": [
                                { "courtId": 1, "name": "PC-01", "status": "BOOKED" },
                                { "courtId": 3, "name": "PE-03", "status": "BLOCKED" },
                                { "courtId": 4, "name": "PE-04", "status": "CLOSED" }
                              ] }
                          ]
                        }
                        """, true));
    }

    @Test
    void rejectsInvalidParametersWith400() throws Exception {
        when(getOccupancyStats.execute(eq(CLUB), any(), any(), any(), any()))
                .thenThrow(new IllegalArgumentException("groupBy must be day or month"));

        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("to", "2026-11-02")
                        .param("groupBy", "week"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("groupBy must be day or month"));
    }

    @Test
    void rejectsMissingOrMalformedParametersWith400WithoutCallingTheUseCases() throws Exception {
        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("groupBy", "day"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/stats/occupancy").param("from", "01/11/2026").param("to", "2026-11-02")
                        .param("groupBy", "day"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/stats/occupancy/day"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/stats/occupancy/day").param("date", "tomorrow"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(getOccupancyStats, getDayOccupancy);
    }

    @Test
    void anUnknownCourtIs404() throws Exception {
        when(getOccupancyStats.execute(CLUB, FROM, TO, "day", 99L)).thenThrow(NotFoundException.of("Court", 99L));

        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("to", "2026-11-02")
                        .param("groupBy", "day").param("courtId", "99"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "ana@padel.test", roles = "CLIENT")
    void clientIsForbidden() throws Exception {
        mvc.perform(get("/api/v1/stats/occupancy").param("from", "2026-11-01").param("to", "2026-11-02")
                        .param("groupBy", "day"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/stats/occupancy/day").param("date", "2026-11-02"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(getOccupancyStats, getDayOccupancy);
    }

    @Test
    @WithAnonymousUser
    void anonymousIsUnauthorized() throws Exception {
        mvc.perform(get("/api/v1/stats/occupancy/day").param("date", "2026-11-02"))
                .andExpect(status().isUnauthorized());
    }
}
