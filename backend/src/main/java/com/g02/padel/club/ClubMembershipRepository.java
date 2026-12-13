package com.g02.padel.club;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClubMembershipRepository extends JpaRepository<ClubMembership, Long> {

    List<ClubMembership> findByUserId(Long userId);

    boolean existsByUserEmailAndClubId(String email, Long clubId);

    void deleteByUserId(Long userId);
}
