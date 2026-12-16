package com.g02.padel.club.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.PublicClubResponse;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class JoinClubUseCaseTest {

    private static final String ANA = "ana@padel.test";

    private final ClubRepository clubs = mock(ClubRepository.class);
    private final ClubMembershipRepository memberships = mock(ClubMembershipRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final JoinClubUseCase useCase = new JoinClubUseCase(clubs, memberships, users);

    private final User ana = new User();
    private final Club barcelona = club(1L, "Barcelona", true);
    private final Club valencia = club(2L, "Valencia", true);

    @BeforeEach
    void setUp() {
        ana.setId(42L);
        ana.setEmail(ANA);
        ana.setRole(Role.CLIENT);
        when(users.findByEmail(ANA)).thenReturn(Optional.of(ana));
        when(clubs.findById(2L)).thenReturn(Optional.of(valencia));
        when(clubs.findByMemberEmail(ANA)).thenReturn(List.of(barcelona, club(3L, "Girona", false), valencia));
    }

    @Test
    void aClientJoinsAnActiveClubAndGetsTheirActiveClubs() {
        JoinClubUseCase.Result result = useCase.execute(ANA, 2L);

        ArgumentCaptor<ClubMembership> saved = ArgumentCaptor.forClass(ClubMembership.class);
        verify(memberships).save(saved.capture());
        assertThat(saved.getValue().getUser()).isSameAs(ana);
        assertThat(saved.getValue().getClub()).isSameAs(valencia);
        assertThat(result.joined()).isTrue();
        assertThat(result.clubs()).containsExactly(
                new PublicClubResponse(1L, "Barcelona"), new PublicClubResponse(2L, "Valencia"));
    }

    @Test
    void joiningAClubTheyAlreadyBelongToChangesNothing() {
        when(memberships.existsByUserIdAndClubId(42L, 2L)).thenReturn(true);

        JoinClubUseCase.Result result = useCase.execute(ANA, 2L);

        verify(memberships, never()).save(any());
        assertThat(result.joined()).isFalse();
        assertThat(result.clubs()).hasSize(2);
    }

    @Test
    void anUnknownOrInactiveClubIsNotFound() {
        when(clubs.findById(9L)).thenReturn(Optional.empty());
        when(clubs.findById(3L)).thenReturn(Optional.of(club(3L, "Girona", false)));

        for (Long id : List.of(9L, 3L)) {
            assertThatThrownBy(() -> useCase.execute(ANA, id))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessage("Club " + id + " not found");
        }
        verify(memberships, never()).save(any());
    }

    static Club club(Long id, String name, boolean active) {
        Club club = new Club();
        club.setId(id);
        club.setName(name);
        club.setActive(active);
        return club;
    }
}
