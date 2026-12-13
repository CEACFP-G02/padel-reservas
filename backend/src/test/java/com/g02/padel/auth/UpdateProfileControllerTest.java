package com.g02.padel.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** PATCH /api/v1/auth/me (docs/api.md, "Update own profile") through the real use case and database. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = UpdateProfileControllerTest.ANA, roles = "CLIENT")
class UpdateProfileControllerTest {

    static final String ANA = "profile-it-ana@padel.test";
    private static final String OWNER = "profile-it-owner@padel.test";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private UserRepository users;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private ClubMembershipRepository memberships;

    private User ana;

    @BeforeEach
    void setUp() {
        ana = newUser(ANA, "Ana López", "600000000", Role.CLIENT);
        newUser(OWNER, "Owner", null, Role.OWNER);
    }

    private ResultActions patchMe(String body) throws Exception {
        return mvc.perform(patch("/api/v1/auth/me").contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void returns200WithTheUpdatedUserInTheShapeOfGetMe() throws Exception {
        patchMe("{ \"name\": \"Ana López Ruiz\", \"phone\": \"+34600111222\" }")
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        { "id": %d, "name": "Ana López Ruiz", "email": "%s", "phone": "+34600111222", "role": "CLIENT" }
                        """.formatted(ana.getId(), ANA), true));

        User stored = users.findByEmail(ANA).orElseThrow();
        assertThat(stored.getName()).isEqualTo("Ana López Ruiz");
        assertThat(stored.getPhone()).isEqualTo("+34600111222");
    }

    @Test
    void aFieldLeftOutIsNotChangedAndANullPhoneClearsIt() throws Exception {
        patchMe("{ \"name\": \"  Ana Ruiz  \" }")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ana Ruiz"))
                .andExpect(jsonPath("$.phone").value("600000000"));

        patchMe("{ \"phone\": null }")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ana Ruiz"))
                .andExpect(jsonPath("$.phone").doesNotExist());
        assertThat(users.findByEmail(ANA).orElseThrow().getPhone()).isNull();
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void theOwnerUpdatesTheirOwnProfileToo() throws Exception {
        patchMe("{ \"phone\": \"912345678\" }")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(OWNER))
                .andExpect(jsonPath("$.role").value("OWNER"))
                .andExpect(jsonPath("$.phone").value("912345678"));
        assertThat(users.findByEmail(ANA).orElseThrow().getPhone()).isEqualTo("600000000");
    }

    @Test
    void anEmptyBodyIs400() throws Exception {
        patchMe("{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("At least one of name or phone is required"));
    }

    @Test
    void anInvalidNameOrPhoneIs400WithFieldErrors() throws Exception {
        patchMe("{ \"name\": \"A\" }")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors.name").exists());
        patchMe("{ \"name\": \"%s\" }".formatted("a".repeat(81)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists());
        patchMe("{ \"phone\": \"abc\" }")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.phone").exists());
        patchMe("{ \"phone\": \"60011\" }")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.phone").exists());

        assertThat(users.findByEmail(ANA).orElseThrow().getName()).isEqualTo("Ana López");
    }

    @Test
    void emailAndRoleInTheBodyAreRejectedAndNothingChanges() throws Exception {
        patchMe("{ \"name\": \"Ana Ruiz\", \"email\": \"hacker@padel.test\" }")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.onlyNameAndPhone")
                        .value("only name and phone can be updated here"));
        patchMe("{ \"role\": \"OWNER\" }")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.onlyNameAndPhone").exists());

        User stored = users.findByEmail(ANA).orElseThrow();
        assertThat(stored.getName()).isEqualTo("Ana López");
        assertThat(stored.getEmail()).isEqualTo(ANA);
        assertThat(stored.getRole()).isEqualTo(Role.CLIENT);
    }

    @Test
    void malformedJsonIs400() throws Exception {
        patchMe("{ \"name\": ").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Malformed request body"));
    }

    @Test
    @WithAnonymousUser
    void anAnonymousCallerIs401() throws Exception {
        patchMe("{ \"name\": \"Ana Ruiz\" }").andExpect(status().isUnauthorized());

        assertThat(users.findByEmail(ANA).orElseThrow().getName()).isEqualTo("Ana López");
    }

    private User newUser(String email, String name, String phone, Role role) {
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash("x");
        user.setName(name);
        user.setPhone(phone);
        user.setRole(role);
        user = users.save(user);
        if (role == Role.CLIENT) {
            memberships.save(ClubMembership.of(user, clubs.defaultClub()));
        }
        return user;
    }
}
