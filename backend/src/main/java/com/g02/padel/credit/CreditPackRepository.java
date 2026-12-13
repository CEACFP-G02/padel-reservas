package com.g02.padel.credit;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CreditPackRepository extends JpaRepository<CreditPack, Long> {

    List<CreditPack> findByClubIdOrderBySizeAsc(Long clubId);

    Optional<CreditPack> findByIdAndClubId(Long id, Long clubId);
}
