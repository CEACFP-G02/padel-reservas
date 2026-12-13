package com.g02.padel.booking;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.LocalDate;
import java.util.List;
import com.g02.padel.shared.enums.BookingStatus;
import java.util.Optional;

public interface BookingRepository extends JpaRepository<Booking, Long>, JpaSpecificationExecutor<Booking> {

    List<Booking> findByCourtIdAndDate(Long courtId, LocalDate date);

    List<Booking> findByUserId(Long userId);

    Optional<Booking> findByIdAndCourtClubId(Long id, Long clubId);

    List<Booking> findByUserIdAndCourtClubIdAndStatusAndDateGreaterThanEqual(Long userId, Long clubId,
                                                                             BookingStatus status, LocalDate from);

    boolean existsByUserId(Long userId);

    List<Booking> findByCourtClubIdAndDateBetween(Long clubId, LocalDate from, LocalDate to);
}
