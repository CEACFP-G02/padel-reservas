package com.g02.padel.booking;

import com.g02.padel.club.ClubRepository;
import com.g02.padel.credit.CreditTransaction;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.gateway.PaymentGateway;
import com.g02.padel.shared.enums.CreditTransactionType;
import com.g02.padel.shared.exception.PaymentGatewayException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Component;

/**
 * Gives back what a cancelled booking paid (the reverse of {@link BookingCheckout}): its credits as one REFUND
 * transaction and its card charge through the payment gateway. Runs inside the cancellation's transaction and
 * calls the gateway last, so a gateway failure rolls the whole cancellation back.
 */
@Component
public class BookingRefund {

    private static final BigDecimal NONE = new BigDecimal("0.00");

    private final CreditTransactionRepository creditTransactionRepository;
    private final ClubRepository clubRepository;
    private final PaymentGateway paymentGateway;
    private final Clock clock;

    public BookingRefund(CreditTransactionRepository creditTransactionRepository, ClubRepository clubRepository,
                         PaymentGateway paymentGateway, Clock clock) {
        this.creditTransactionRepository = creditTransactionRepository;
        this.clubRepository = clubRepository;
        this.paymentGateway = paymentGateway;
        this.clock = clock;
    }

    /**
     * Records and makes the refund of a booking just cancelled; nothing when it paid nothing.
     *
     * @throws PaymentGatewayException the gateway failed to refund the card (502)
     */
    public void refund(Booking booking) {
        int credits = booking.getCreditsUsed() == null ? 0 : booking.getCreditsUsed();
        BigDecimal amount = booking.getChargeReference() == null || booking.getAmountCharged() == null
                ? NONE : booking.getAmountCharged();
        if (credits == 0 && amount.signum() == 0) {
            return;
        }

        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        if (credits > 0) {
            CreditTransaction refund = new CreditTransaction();
            refund.setUser(booking.getUser());
            refund.setClub(clubRepository.defaultClub());
            refund.setType(CreditTransactionType.REFUND);
            refund.setCredits(credits);
            refund.setBookingId(booking.getId());
            refund.setCreatedAt(now);
            creditTransactionRepository.save(refund);
        }
        booking.setRefundedCredits(credits);
        booking.setRefundedAmount(amount);
        booking.setRefundedAt(now);
        // Database errors surface here, before any money moves.
        creditTransactionRepository.flush();

        if (amount.signum() > 0) {
            try {
                booking.setRefundReference(paymentGateway.refund(booking.getChargeReference(), amount).reference());
            } catch (RuntimeException e) {
                throw new PaymentGatewayException("Refund failed: the booking was not cancelled", e);
            }
        }
    }
}
