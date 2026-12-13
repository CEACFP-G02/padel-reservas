package com.g02.padel.auth.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static com.g02.padel.club.ClubFixtures.barcelona;

import com.g02.padel.auth.dto.RegisterRequest;
import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.UserResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class RegisterClientUseCaseTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private ClubRepository clubRepository;
    @Mock
    private ClubMembershipRepository membershipRepository;

    @InjectMocks
    private RegisterClientUseCase registerClient;

    private final Club barcelona = barcelona();

    @BeforeEach
    void theDefaultClubExists() {
        lenient().when(clubRepository.defaultClub()).thenReturn(barcelona);
    }

    @Test
    void registersAnActiveClientWithAHashedPassword() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(false);
        when(passwordEncoder.encode("s3cret-pass")).thenReturn("$2a$hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });

        UserResponse response = registerClient.execute(
                new RegisterRequest("Ana López", "ana@padel.test", "s3cret-pass", "600000000", null));

        var saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getRole()).isEqualTo(Role.CLIENT);
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("$2a$hash");
        assertThat(saved.getValue().isActive()).isTrue();
        assertThat(response).isEqualTo(new UserResponse(42L, "Ana López", "ana@padel.test", "600000000", Role.CLIENT));
    }

    @Test
    void normalizesTheEmailToTrimmedLowerCase() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = registerClient.execute(new RegisterRequest("Ana", "  Ana@Padel.TEST ", "s3cret-pass", null, null));

        assertThat(response.email()).isEqualTo("ana@padel.test");
    }

    @Test
    void withoutAClubTheClientJoinsTheDefaultClub() {
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        registerClient.execute(new RegisterRequest("Ana", "ana@padel.test", "s3cret-pass", null, null));

        var user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        var membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getUser()).isSameAs(user.getValue());
        assertThat(membership.getValue().getClub()).isSameAs(barcelona);
    }

    @Test
    void theClientJoinsTheChosenClub() {
        Club valencia = club(2L, true);
        when(clubRepository.findById(2L)).thenReturn(Optional.of(valencia));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        registerClient.execute(new RegisterRequest("Ana", "ana@padel.test", "s3cret-pass", null, 2L));

        var membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getClub()).isSameAs(valencia);
        verify(clubRepository, never()).defaultClub();
    }

    @Test
    void anUnknownOrInactiveClubIsNotFoundBeforeTheEmailIsChecked() {
        when(clubRepository.findById(9L)).thenReturn(Optional.empty());
        when(clubRepository.findById(3L)).thenReturn(Optional.of(club(3L, false)));

        for (Long clubId : new Long[] {9L, 3L}) {
            assertThatThrownBy(() -> registerClient.execute(
                    new RegisterRequest("Ana", "ana@padel.test", "s3cret-pass", null, clubId)))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessage("Club " + clubId + " not found");
        }
        verify(userRepository, never()).existsByEmail(any());
        verify(userRepository, never()).save(any());
        verify(membershipRepository, never()).save(any());
    }

    private static Club club(Long id, boolean active) {
        Club club = new Club();
        club.setId(id);
        club.setName("Club " + id);
        club.setActive(active);
        return club;
    }

    @Test
    void rejectsADuplicateEmailWithConflict() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(true);

        assertThatThrownBy(() -> registerClient.execute(
                new RegisterRequest("Ana", "ana@padel.test", "s3cret-pass", null, null)))
                .isInstanceOf(ConflictException.class);
        verify(userRepository, never()).save(any());
        verify(membershipRepository, never()).save(any());
    }
}
