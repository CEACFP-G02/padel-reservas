package com.g02.padel.club.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.PublicClubResponse;
import java.util.List;
import org.junit.jupiter.api.Test;

class ListPublicClubsUseCaseTest {

    private final ClubRepository clubs = mock(ClubRepository.class);
    private final ListPublicClubsUseCase useCase = new ListPublicClubsUseCase(clubs);

    @Test
    void listsTheActiveClubsByNameWithOnlyTheirIdAndName() {
        when(clubs.findByActiveTrueOrderByNameAsc()).thenReturn(List.of(club(1L, "Barcelona"), club(2L, "Valencia")));

        assertThat(useCase.execute()).containsExactly(
                new PublicClubResponse(1L, "Barcelona"), new PublicClubResponse(2L, "Valencia"));
    }

    static Club club(Long id, String name) {
        Club club = new Club();
        club.setId(id);
        club.setName(name);
        return club;
    }
}
