package com.g02.padel.court;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CourtRepository extends JpaRepository<Court, Long>, JpaSpecificationExecutor<Court> {

    List<Court> findByClubIdAndActiveTrue(Long clubId);

    Optional<Court> findByIdAndClubId(Long id, Long clubId);

    boolean existsByIdAndClubId(Long id, Long clubId);

    /** Locks the court row for the rest of the transaction, serializing bookings on that court. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Court c WHERE c.id = :id AND c.club.id = :clubId")
    Optional<Court> findByIdAndClubIdForUpdate(@Param("id") Long id, @Param("clubId") Long clubId);

    /** The same lock on a court of any club. */
    // TODO(phase-2b): BookableSlots is the last caller; scope it with findByIdAndClubIdForUpdate and remove this.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Court c WHERE c.id = :id")
    Optional<Court> findByIdForUpdate(@Param("id") Long id);

    boolean existsByClubIdAndNameIgnoreCase(Long clubId, String name);

    boolean existsByClubIdAndNameIgnoreCaseAndIdNot(Long clubId, String name, Long id);
}
