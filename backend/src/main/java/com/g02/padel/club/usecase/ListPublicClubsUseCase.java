package com.g02.padel.club.usecase;

import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.PublicClubResponse;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (visitor): list the active clubs by name, to pick one when signing up. */
@Service
public class ListPublicClubsUseCase {

    private final ClubRepository clubRepository;

    public ListPublicClubsUseCase(ClubRepository clubRepository) {
        this.clubRepository = clubRepository;
    }

    @Transactional(readOnly = true)
    public List<PublicClubResponse> execute() {
        return clubRepository.findByActiveTrueOrderByNameAsc().stream().map(ClubMapper::toPublicResponse).toList();
    }
}
