package com.g02.padel.stats;

import com.g02.padel.booking.BookingSlot;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Grouped counts of booking slots for the occupancy statistics: one query per call, one row per date that has
 * bookings (dates without bookings are absent). Cancelled bookings never count.
 */
public interface BookedSlotsRepository extends Repository<BookingSlot, Long> {

    @Query("""
            SELECT new com.g02.padel.stats.DailyBookedSlots(b.date, COUNT(s))
            FROM BookingSlot s JOIN s.booking b
            WHERE b.status <> com.g02.padel.shared.enums.BookingStatus.CANCELLED
              AND b.court.club.id = :clubId
              AND b.court.active = true
              AND b.date BETWEEN :from AND :to
            GROUP BY b.date
            ORDER BY b.date""")
    List<DailyBookedSlots> countActiveCourtsPerDate(@Param("clubId") Long clubId, @Param("from") LocalDate from,
                                                    @Param("to") LocalDate to);

    @Query("""
            SELECT new com.g02.padel.stats.DailyBookedSlots(b.date, COUNT(s))
            FROM BookingSlot s JOIN s.booking b
            WHERE b.status <> com.g02.padel.shared.enums.BookingStatus.CANCELLED
              AND b.court.id = :courtId
              AND b.date BETWEEN :from AND :to
            GROUP BY b.date
            ORDER BY b.date""")
    List<DailyBookedSlots> countCourtPerDate(@Param("courtId") Long courtId, @Param("from") LocalDate from,
                                             @Param("to") LocalDate to);
}
