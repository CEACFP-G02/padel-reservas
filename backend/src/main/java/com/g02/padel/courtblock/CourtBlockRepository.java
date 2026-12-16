package com.g02.padel.courtblock;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface CourtBlockRepository extends JpaRepository<CourtBlock, Long>, JpaSpecificationExecutor<CourtBlock> {

    Optional<CourtBlock> findByIdAndCourtClubId(Long id, Long clubId);

    List<CourtBlock> findByCourtIdAndDate(Long courtId, LocalDate date);

    List<CourtBlock> findByCourtIdOrderByDateAscStartTimeAsc(Long courtId);

    List<CourtBlock> findByCourtIdAndDateBetween(Long courtId, LocalDate from, LocalDate to);
}
