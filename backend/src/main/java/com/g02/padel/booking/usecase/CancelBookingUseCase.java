package com.g02.padel.booking.usecase;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingAccess;
import com.g02.padel.booking.BookingMapper;
import com.g02.padel.booking.BookingRefund;
import com.g02.padel.booking.dto.BookingResponse;
import java.time.Clock;
import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC: cancel a booking of a club and refund what it paid, all or nothing. Clients must respect the minimum notice;
 * OWNER may cancel any time.
 */
@Service
public class CancelBookingUseCase {

    private final BookingAccess bookingAccess;
    private final BookingRefund bookingRefund;
    private final Clock clock;

    public CancelBookingUseCase(BookingAccess bookingAccess, BookingRefund bookingRefund, Clock clock) {
        this.bookingAccess = bookingAccess;
        this.bookingRefund = bookingRefund;
        this.clock = clock;
    }

    @Transactional
    public BookingResponse execute(Long clubId, Long id, String requesterEmail) {
        Booking booking = bookingAccess.changeable(clubId, id, requesterEmail).booking();
        booking.cancel(LocalDateTime.now(clock));
        bookingRefund.refund(booking);
        return BookingMapper.toResponse(booking);
    }
}
