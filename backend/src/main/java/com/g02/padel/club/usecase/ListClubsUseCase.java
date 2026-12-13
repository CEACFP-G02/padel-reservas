package com.g02.padel.club.usecase;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.shared.enums.Role;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC: list the clubs by name, active or not: every club for an OWNER, their own for anyone else. */
@Service
public class ListClubsUseCase {

    private final ClubRepository clubRepository;

    public ListClubsUseCase(ClubRepository clubRepository) {
        this.clubRepository = clubRepository;
    }

    @Transactional(readOnly = true)
    public List<ClubResponse> execute(String requesterEmail, Role role) {
        List<Club> clubs = role == Role.OWNER
                ? clubRepository.findAllByOrderByNameAsc()
                : clubRepository.findByMemberEmail(requesterEmail);
        return clubs.stream().map(ClubMapper::toResponse).toList();
    }
}
