package com.g02.padel.user.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static com.g02.padel.club.ClubFixtures.barcelona;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.ClientResponse;
import com.g02.padel.user.dto.CreateClientRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class CreateClientUseCaseTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private ClubRepository clubRepository;
    @Mock
    private ClubMembershipRepository membershipRepository;

    @InjectMocks
    private CreateClientUseCase createClient;

    @Test
    void createsAnActiveClientWithAHashedPassword() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(false);
        when(passwordEncoder.encode("s3cret-pass")).thenReturn("$2a$hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });

        var response = createClient.execute(
                new CreateClientRequest(" Ana López ", " Ana@Padel.TEST ", "s3cret-pass", "600000000"));

        var saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getRole()).isEqualTo(Role.CLIENT);
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("$2a$hash");
        assertThat(saved.getValue().isActive()).isTrue();
        assertThat(response).isEqualTo(new ClientResponse(42L, "Ana López", "ana@padel.test", "600000000", true));
    }

    @Test
    void storesABlankPhoneAsNull() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = createClient.execute(new CreateClientRequest("Ana López", "ana@padel.test", "s3cret-pass", "  "));

        assertThat(response.phone()).isNull();
    }

    @Test
    void theClientJoinsTheDefaultClub() {
        Club barcelona = barcelona();
        when(clubRepository.defaultClub()).thenReturn(barcelona);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        createClient.execute(new CreateClientRequest("Ana", "ana@padel.test", "s3cret-pass", null));

        var user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        var membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getUser()).isSameAs(user.getValue());
        assertThat(membership.getValue().getClub()).isSameAs(barcelona);
    }

    @Test
    void rejectsAnEmailAlreadyRegistered() {
        when(userRepository.existsByEmail("ana@padel.test")).thenReturn(true);

        assertThatThrownBy(() -> createClient.execute(
                new CreateClientRequest("Ana López", "ANA@padel.test", "s3cret-pass", null)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Email ana@padel.test is already registered");
        verify(userRepository, never()).save(any());
        verify(membershipRepository, never()).save(any());
    }
}
