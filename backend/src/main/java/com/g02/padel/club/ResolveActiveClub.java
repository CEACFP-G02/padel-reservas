package com.g02.padel.club;

import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.NotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The club a request may act on: the requested one or, when none is requested, the default one (never all of them).
 * An OWNER may use any active club, a CLIENT only those they are a member of; any other club does not exist for them.
 */
@Component
public class ResolveActiveClub {

    private final ClubRepository clubRepository;
    private final ClubMembershipRepository membershipRepository;

    public ResolveActiveClub(ClubRepository clubRepository, ClubMembershipRepository membershipRepository) {
        this.clubRepository = clubRepository;
        this.membershipRepository = membershipRepository;
    }

    /**
     * @param requestedId null when the request names no club
     * @throws NotFoundException the club is unknown, inactive or hidden from the requester (404)
     */
    @Transactional(readOnly = true)
    public ActiveClub execute(Long requestedId, String requesterEmail, Role role) {
        Long id = requestedId != null ? requestedId : clubRepository.defaultClub().getId();
        return clubRepository.findById(id)
                .filter(Club::isActive)
                .filter(club -> role == Role.OWNER
                        || membershipRepository.existsByUserEmailAndClubId(requesterEmail, id))
                .map(club -> new ActiveClub(club.getId()))
                .orElseThrow(() -> NotFoundException.of("Club", id));
    }
}
