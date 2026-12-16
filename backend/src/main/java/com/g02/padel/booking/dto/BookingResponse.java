package com.g02.padel.booking.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.g02.padel.shared.enums.BookingStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record BookingResponse(
        Long id,
        Long courtId,
        String courtName,
        Long userId,
        String userName,
        LocalDate date,
        BookingStatus status,
        BigDecimal totalPrice,
        Instant createdAt,
        List<BookingSlotResponse> slots,
        /** Only on a cancelled booking that refunded something; absent from the JSON otherwise. */
        @JsonInclude(JsonInclude.Include.NON_NULL) BookingRefundResponse refund
) {

    /** A booking without a refund. */
    public BookingResponse(Long id, Long courtId, String courtName, Long userId, String userName, LocalDate date,
                           BookingStatus status, BigDecimal totalPrice, Instant createdAt,
                           List<BookingSlotResponse> slots) {
        this(id, courtId, courtName, userId, userName, date, status, totalPrice, createdAt, slots, null);
    }
}
