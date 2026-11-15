package com.g02.padel.booking.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * What cancelling a booking gave back: {@code credits} to the ledger and {@code amount} to the card, whose gateway
 * refund is {@code reference} (null when no money was refunded).
 */
public record BookingRefundResponse(int credits, BigDecimal amount, String reference, Instant refundedAt) {
}
