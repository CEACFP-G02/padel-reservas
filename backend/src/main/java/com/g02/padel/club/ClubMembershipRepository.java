package com.g02.padel.club;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClubMembershipRepository extends JpaRepository<ClubMembership, Long> {

    List<ClubMembership> findByUserId(Long userId);

    void deleteByUserId(Long userId);
}
