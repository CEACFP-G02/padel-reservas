package com.g02.padel.club.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.CreateClubRequest;
import com.g02.padel.credit.CreditPack;
import com.g02.padel.credit.CreditPackRepository;
import com.g02.padel.shared.exception.ConflictException;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class CreateClubUseCaseTest {

    private final ClubRepository clubs = mock(ClubRepository.class);
    private final CreditPackRepository packs = mock(CreditPackRepository.class);
    private final CreateClubUseCase useCase = new CreateClubUseCase(clubs, packs);

    @BeforeEach
    void setUp() {
        when(clubs.save(any(Club.class))).thenAnswer(invocation -> {
            Club club = invocation.getArgument(0);
            club.setId(3L);
            return club;
        });
    }

    @Test
    void createsAnActiveNonDefaultClubWithTheTrimmedName() {
        ClubResponse response = useCase.execute(new CreateClubRequest("  Girona "));

        ArgumentCaptor<Club> saved = ArgumentCaptor.forClass(Club.class);
        verify(clubs).save(saved.capture());
        assertThat(saved.getValue().getName()).isEqualTo("Girona");
        assertThat(saved.getValue().isActive()).isTrue();
        assertThat(saved.getValue().isDefault()).isFalse();
        assertThat(response).isEqualTo(new ClubResponse(3L, "Girona", true));
    }

    @Test
    @SuppressWarnings("unchecked")
    void seedsTheFourDefaultPacksForTheNewClub() {
        useCase.execute(new CreateClubRequest("Girona"));

        ArgumentCaptor<List<CreditPack>> saved = ArgumentCaptor.forClass(List.class);
        verify(packs).saveAll(saved.capture());
        assertThat(saved.getValue()).extracting(CreditPack::getSize).containsExactly(5, 10, 15, 20);
        assertThat(saved.getValue()).extracting(CreditPack::getPrice).containsExactly(
                new BigDecimal("75.00"), new BigDecimal("140.00"), new BigDecimal("195.00"), new BigDecimal("240.00"));
        assertThat(saved.getValue()).allSatisfy(pack -> assertThat(pack.getClub().getId()).isEqualTo(3L));
    }

    @Test
    void aNameAnotherClubUsesIgnoringCaseIsAConflict() {
        when(clubs.existsByNameIgnoreCase("barcelona")).thenReturn(true);

        assertThatThrownBy(() -> useCase.execute(new CreateClubRequest(" barcelona ")))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Club name barcelona is already in use");
        verify(clubs, never()).save(any());
        verify(packs, never()).saveAll(anyList());
    }
}
