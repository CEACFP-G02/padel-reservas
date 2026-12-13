package com.g02.padel.club.usecase;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.PublicClubResponse;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (client): join another active club. Joining one they already belong to changes nothing. */
@Service
public class JoinClubUseCase {

    private final ClubRepository clubRepository;
    private final ClubMembershipRepository membershipRepository;
    private final UserRepository userRepository;

    public JoinClubUseCase(ClubRepository clubRepository, ClubMembershipRepository membershipRepository,
                           UserRepository userRepository) {
        this.clubRepository = clubRepository;
        this.membershipRepository = membershipRepository;
        this.userRepository = userRepository;
    }

    /** {@code joined} is false when they were already a member; {@code clubs} are their active clubs afterwards. */
    public record Result(boolean joined, List<PublicClubResponse> clubs) {
    }

    /** @throws NotFoundException the club does not exist or is inactive (404) */
    @Transactional
    public Result execute(String requesterEmail, Long clubId) {
        User client = userRepository.findByEmail(requesterEmail)
                .orElseThrow(() -> NotFoundException.of("User", requesterEmail));
        Club club = clubRepository.findById(clubId)
                .filter(Club::isActive)
                .orElseThrow(() -> NotFoundException.of("Club", clubId));
        boolean joined = !membershipRepository.existsByUserIdAndClubId(client.getId(), clubId);
        if (joined) {
            membershipRepository.save(ClubMembership.of(client, club));
        }
        return new Result(joined, ClubMapper.activeClubsOf(clubRepository, requesterEmail));
    }
}
