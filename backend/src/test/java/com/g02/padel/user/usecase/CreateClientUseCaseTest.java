package com.g02.padel.user.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static com.g02.padel.user.usecase.UserFixtures.client;
import static com.g02.padel.user.usecase.UserFixtures.user;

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
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class CreateClientUseCaseTest {

    /** The active club. */
    private static final Long CLUB = 10L;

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
        when(userRepository.findByEmail("ana@padel.test")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("s3cret-pass")).thenReturn("$2a$hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });

        var result = createClient.execute(CLUB,
                new CreateClientRequest(" Ana López ", " Ana@Padel.TEST ", "s3cret-pass", "600000000"));

        var saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getRole()).isEqualTo(Role.CLIENT);
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("$2a$hash");
        assertThat(saved.getValue().isActive()).isTrue();
        assertThat(result).isEqualTo(new CreateClientResult(
                new ClientResponse(42L, "Ana López", "ana@padel.test", "600000000", true), true));
    }

    @Test
    void storesABlankPhoneAsNull() {
        when(userRepository.findByEmail("ana@padel.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        var result = createClient.execute(CLUB, new CreateClientRequest("Ana López", "ana@padel.test", "s3cret-pass", "  "));

        assertThat(result.client().phone()).isNull();
        assertThat(result.created()).isTrue();
    }

    @Test
    void theClientJoinsTheActiveClub() {
        Club club = new Club();
        when(clubRepository.getReferenceById(CLUB)).thenReturn(club);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        var result = createClient.execute(CLUB, new CreateClientRequest("Ana", "ana@padel.test", "s3cret-pass", null));

        assertThat(result.created()).isTrue();
        var user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        var membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getUser()).isSameAs(user.getValue());
        assertThat(membership.getValue().getClub()).isSameAs(club);
    }

    @Test
    void anExistingClientIsAddedToTheClubAndTheirAccountIsLeftUnchanged() {
        var ana = client(42L, "Ana López", "ana@padel.test", "600000000", false);
        Club club = new Club();
        when(userRepository.findByEmail("ana@padel.test")).thenReturn(Optional.of(ana));
        when(membershipRepository.existsByUserIdAndClubId(42L, CLUB)).thenReturn(false);
        when(clubRepository.getReferenceById(CLUB)).thenReturn(club);

        var result = createClient.execute(CLUB,
                new CreateClientRequest("Other name", "ANA@padel.test", "other-pass", "699999999"));

        var membership = ArgumentCaptor.forClass(ClubMembership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getUser()).isSameAs(ana);
        assertThat(membership.getValue().getClub()).isSameAs(club);
        assertThat(result).isEqualTo(new CreateClientResult(
                new ClientResponse(42L, "Ana López", "ana@padel.test", "600000000", false), false));
        assertThat(ana.getPasswordHash()).isEqualTo("$2a$hash");
        verify(userRepository, never()).save(any());
        verifyNoInteractions(passwordEncoder);
    }

    @Test
    void aClientWhoIsAlreadyAMemberIsReturnedWithoutASecondMembership() {
        when(userRepository.findByEmail("ana@padel.test"))
                .thenReturn(Optional.of(client(42L, "Ana López", "ana@padel.test", null, true)));
        when(membershipRepository.existsByUserIdAndClubId(42L, CLUB)).thenReturn(true);

        var result = createClient.execute(CLUB, new CreateClientRequest("Ana", "ana@padel.test", "s3cret-pass", null));

        assertThat(result.client().id()).isEqualTo(42L);
        assertThat(result.created()).isFalse();
        verify(membershipRepository, never()).save(any());
    }

    @Test
    void rejectsTheEmailOfAnOwner() {
        when(userRepository.findByEmail("olga@padel.test"))
                .thenReturn(Optional.of(user(1L, "Olga", "olga@padel.test", null, Role.OWNER, true)));

        assertThatThrownBy(() -> createClient.execute(CLUB,
                new CreateClientRequest("Olga", "OLGA@padel.test", "s3cret-pass", null)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Email olga@padel.test is already registered");
        verify(userRepository, never()).save(any());
        verify(membershipRepository, never()).save(any());
    }
}
