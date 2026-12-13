package com.g02.padel.auth.usecase;

import static com.g02.padel.auth.usecase.AuthFixtures.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.g02.padel.auth.dto.CurrentUserResponse;
import com.g02.padel.club.Club;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.PublicClubResponse;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class GetCurrentUserUseCaseTest {

    private final UserRepository userRepository = mock(UserRepository.class);
    private final ClubRepository clubRepository = mock(ClubRepository.class);
    private final GetCurrentUserUseCase getCurrentUser = new GetCurrentUserUseCase(userRepository, clubRepository);

    @Test
    void returnsTheProfileAndTheActiveClubsOfTheCaller() {
        when(userRepository.findByEmail("ana@padel.test")).thenReturn(Optional.of(user(Role.CLIENT, true)));
        when(clubRepository.findByMemberEmail("ana@padel.test"))
                .thenReturn(List.of(club(1L, "Barcelona", true), club(3L, "Girona", false), club(2L, "Valencia", true)));

        assertThat(getCurrentUser.execute("ana@padel.test")).isEqualTo(new CurrentUserResponse(42L, "Ana López",
                "ana@padel.test", "600000000", Role.CLIENT,
                List.of(new PublicClubResponse(1L, "Barcelona"), new PublicClubResponse(2L, "Valencia"))));
    }

    @Test
    void anOwnerHasNoClubs() {
        when(userRepository.findByEmail("ana@padel.test")).thenReturn(Optional.of(user(Role.OWNER, true)));
        when(clubRepository.findByMemberEmail("ana@padel.test")).thenReturn(List.of());

        assertThat(getCurrentUser.execute("ana@padel.test").clubs()).isEmpty();
    }

    @Test
    void throwsNotFoundWhenTheUserIsGone() {
        when(userRepository.findByEmail("gone@padel.test")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> getCurrentUser.execute("gone@padel.test")).isInstanceOf(NotFoundException.class);
    }

    static Club club(Long id, String name, boolean active) {
        Club club = new Club();
        club.setId(id);
        club.setName(name);
        club.setActive(active);
        return club;
    }
}
