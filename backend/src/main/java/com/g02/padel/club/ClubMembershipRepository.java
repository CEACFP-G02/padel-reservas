package com.g02.padel.club;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClubMembershipRepository extends JpaRepository<ClubMembership, Long> {

    List<ClubMembership> findByUserId(Long userId);

    boolean existsByUserIdAndClubId(Long userId, Long clubId);

    /** Whether the user belongs to any other club. */
    boolean existsByUserIdAndClubIdNot(Long userId, Long clubId);

    boolean existsByUserEmailAndClubId(String email, Long clubId);

    void deleteByUserIdAndClubId(Long userId, Long clubId);
}
