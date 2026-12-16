package com.g02.padel.club.usecase;

import static com.g02.padel.club.usecase.JoinClubUseCaseTest.club;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.UpdateClubRequest;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class UpdateClubUseCaseTest {

    private final ClubRepository clubs = mock(ClubRepository.class);
    private final UpdateClubUseCase useCase = new UpdateClubUseCase(clubs);

    private final Club barcelona = club(1L, "Barcelona", true);
    private final Club valencia = club(2L, "Valencia", true);

    @BeforeEach
    void setUp() {
        barcelona.setDefault(true);
        when(clubs.findById(1L)).thenReturn(Optional.of(barcelona));
        when(clubs.findById(2L)).thenReturn(Optional.of(valencia));
    }

    @Test
    void renamesWithTheTrimmedName() {
        ClubResponse response = useCase.execute(2L, new UpdateClubRequest("  Valencia Centro ", null));

        assertThat(valencia.getName()).isEqualTo("Valencia Centro");
        assertThat(valencia.isActive()).isTrue();
        assertThat(response).isEqualTo(new ClubResponse(2L, "Valencia Centro", true));
    }

    @Test
    void aClubMayChangeTheCaseOfItsOwnName() {
        useCase.execute(2L, new UpdateClubRequest("VALENCIA", null));

        assertThat(valencia.getName()).isEqualTo("VALENCIA");
    }

    @Test
    void aNameAnotherClubUsesIsAConflict() {
        when(clubs.existsByNameIgnoreCaseAndIdNot("barcelona", 2L)).thenReturn(true);

        assertThatThrownBy(() -> useCase.execute(2L, new UpdateClubRequest(" barcelona", false)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Club name barcelona is already in use");
        assertThat(valencia.getName()).isEqualTo("Valencia");
        assertThat(valencia.isActive()).isTrue();
    }

    @Test
    void deactivatesAndReactivatesAClub() {
        assertThat(useCase.execute(2L, new UpdateClubRequest(null, false)))
                .isEqualTo(new ClubResponse(2L, "Valencia", false));
        assertThat(valencia.isActive()).isFalse();

        assertThat(useCase.execute(2L, new UpdateClubRequest(null, true)).active()).isTrue();
        assertThat(valencia.isActive()).isTrue();
    }

    @Test
    void emptyBodyChangesNothing() {
        assertThat(useCase.execute(2L, new UpdateClubRequest(null, null)))
                .isEqualTo(new ClubResponse(2L, "Valencia", true));
    }

    @Test
    void theDefaultClubCannotBeDeactivated() {
        assertThatThrownBy(() -> useCase.execute(1L, new UpdateClubRequest("Barcelona Centre", false)))
                .isInstanceOf(ConflictException.class)
                .hasMessage("The default club cannot be deactivated");
        assertThat(barcelona.isActive()).isTrue();
        assertThat(barcelona.getName()).isEqualTo("Barcelona");
    }

    @Test
    void theDefaultClubCanBeRenamedAndKeptActive() {
        useCase.execute(1L, new UpdateClubRequest("Barcelona Centre", true));

        assertThat(barcelona.getName()).isEqualTo("Barcelona Centre");
        assertThat(barcelona.isActive()).isTrue();
    }

    @Test
    void anUnknownClubIsNotFound() {
        when(clubs.findById(9L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> useCase.execute(9L, new UpdateClubRequest("Girona", null)))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Club 9 not found");
    }
}
