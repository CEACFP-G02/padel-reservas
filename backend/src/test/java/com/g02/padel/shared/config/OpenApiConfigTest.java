package com.g02.padel.shared.config;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OpenApiConfigTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void documentsTheActiveClubAsAnOptionalHeaderWhereItApplies() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/v1/dashboard/summary'].get.parameters[*].name")
                        .value(contains("X-Club-Id")))
                .andExpect(jsonPath("$.paths['/api/v1/dashboard/summary'].get.parameters[0].in").value("header"))
                .andExpect(jsonPath("$.paths['/api/v1/dashboard/summary'].get.parameters[0].required").value(false))
                .andExpect(jsonPath("$.paths['/api/v1/bookings'].get.parameters[*].name")
                        .value(hasItem("X-Club-Id")))
                .andExpect(jsonPath("$.paths['/api/v1/payment-methods/{id}'].delete.parameters[*].name")
                        .value(not(hasItem("X-Club-Id"))));
    }
}
