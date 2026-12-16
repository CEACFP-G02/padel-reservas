package com.g02.padel.auth.usecase;

import static com.g02.padel.auth.usecase.AuthFixtures.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.g02.padel.auth.dto.UpdateProfileRequest;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.UserResponse;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Ana starts as "Ana López", phone 600000000. */
class UpdateProfileUseCaseTest {

    private final UserRepository users = mock(UserRepository.class);
    private final UpdateProfileUseCase useCase = new UpdateProfileUseCase(users);
    private final User ana = user(Role.CLIENT, true);

    @BeforeEach
    void setUp() {
        when(users.findByEmail("ana@padel.test")).thenReturn(Optional.of(ana));
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private static UpdateProfileRequest body(String json) throws Exception {
        return new com.fasterxml.jackson.databind.ObjectMapper().readValue(json, UpdateProfileRequest.class);
    }

    @Test
    void updatesTheNameOnlyAndKeepsThePhone() {
        UserResponse response = useCase.execute("ana@padel.test", new UpdateProfileRequest("Ana López Ruiz", null));

        assertThat(response.name()).isEqualTo("Ana López Ruiz");
        assertThat(response.phone()).isEqualTo("600000000");
        assertThat(response.email()).isEqualTo("ana@padel.test");
        assertThat(response.role()).isEqualTo(Role.CLIENT);
        verify(users).save(ana);
    }

    @Test
    void updatesThePhoneOnlyAndKeepsTheName() {
        UserResponse response = useCase.execute("ana@padel.test", new UpdateProfileRequest(null, "+34600111222"));

        assertThat(response.phone()).isEqualTo("+34600111222");
        assertThat(response.name()).isEqualTo("Ana López");
    }

    @Test
    void updatesBoth() {
        UserResponse response = useCase.execute("ana@padel.test", new UpdateProfileRequest("Ana Ruiz", "700111222"));

        assertThat(response.name()).isEqualTo("Ana Ruiz");
        assertThat(response.phone()).isEqualTo("700111222");
        assertThat(ana.getName()).isEqualTo("Ana Ruiz");
        assertThat(ana.getPhone()).isEqualTo("700111222");
    }

    @Test
    void anExplicitNullPhoneClearsIt() throws Exception {
        UserResponse response = useCase.execute("ana@padel.test", body("{ \"phone\": null }"));

        assertThat(response.phone()).isNull();
        assertThat(ana.getPhone()).isNull();
        assertThat(ana.getName()).isEqualTo("Ana López");
    }

    @Test
    void anEmptyBodyIsRejectedAndNothingIsSaved() throws Exception {
        assertThatThrownBy(() -> useCase.execute("ana@padel.test", body("{}")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("At least one of name or phone is required");
        verify(users, never()).save(any());
    }

    @Test
    void anUnknownUserIsNotFound() {
        when(users.findByEmail("ghost@padel.test")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> useCase.execute("ghost@padel.test", new UpdateProfileRequest("Ghost", null)))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("User ghost@padel.test not found");
        verify(users, never()).save(any());
    }
}
