package com.g02.padel.booking.usecase;

import static com.g02.padel.availability.AvailabilityFixtures.MONDAY;
import static com.g02.padel.availability.AvailabilityFixtures.clockAt;
import static com.g02.padel.availability.AvailabilityFixtures.court;
import static com.g02.padel.booking.usecase.BookingFixtures.booking;
import static com.g02.padel.booking.usecase.BookingFixtures.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static com.g02.padel.club.ClubFixtures.barcelona;

import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingAccess;
import com.g02.padel.booking.BookingRefund;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.dto.BookingResponse;
import com.g02.padel.club.Club;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.credit.CreditTransaction;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.gateway.PaymentGateway;
import com.g02.padel.credit.gateway.RefundResult;
import com.g02.padel.shared.enums.CreditTransactionType;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.shared.exception.PaymentGatewayException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;

/** The booking starts Tuesday 10:00, so the 24-hour notice ends Monday 10:00. */
class CancelBookingUseCaseTest {

    private static final String TOO_LATE =
            "Bookings can only be cancelled or changed at least 24 hours before they start";

    private final BookingRepository bookings = mock(BookingRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final CreditTransactionRepository transactions = mock(CreditTransactionRepository.class);
    private final ClubRepository clubs = mock(ClubRepository.class);
    private final PaymentGateway gateway = mock(PaymentGateway.class);

    private final Club barcelona = barcelona();
    private final User ana = user(42L, "ana@padel.test", "Ana", Role.CLIENT);
    private final User bob = user(43L, "bob@padel.test", "Bob", Role.CLIENT);
    private final User owner = user(1L, "owner@padel.test", "Owner", Role.OWNER);
    private final Booking booking = booking(5001L, court(3L, true), ana, MONDAY.plusDays(1), 10, 2);

    @BeforeEach
    void setUp() {
        when(clubs.defaultClub()).thenReturn(barcelona);
        when(users.findByEmail("ana@padel.test")).thenReturn(Optional.of(ana));
        when(users.findByEmail("bob@padel.test")).thenReturn(Optional.of(bob));
        when(users.findByEmail("owner@padel.test")).thenReturn(Optional.of(owner));
        when(bookings.findById(5001L)).thenReturn(Optional.of(booking));
    }

    @Test
    void aClientCancelsTheirBookingWellAheadAndItIsKeptAsCancelled() {
        Clock clock = clockAt(MONDAY, "08:00");

        useCaseAt(clock).execute(5001L, "ana@padel.test");

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CANCELLED);
        assertThat(booking.getCancelledAt()).isEqualTo(MONDAY.atTime(8, 0));
    }

    @Test
    void exactlyTheMinimumNoticeIsStillAllowed() {
        useCaseAt(clockAt(MONDAY, "10:00")).execute(5001L, "ana@padel.test");

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CANCELLED);
    }

    @Test
    void aClientCannotCancelWithinTheMinimumNotice() {
        assertThatThrownBy(() -> useCaseAt(clockAt(MONDAY, "10:01")).execute(5001L, "ana@padel.test"))
                .isInstanceOf(ConflictException.class).hasMessage(TOO_LATE);
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
    }

    @Test
    void theOwnerMayCancelAtAnyTime() {
        useCaseAt(clockAt(MONDAY.plusDays(1), "09:59")).execute(5001L, "owner@padel.test");

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CANCELLED);
    }

    @Test
    void aClientCannotCancelSomeoneElsesBooking() {
        assertThatThrownBy(() -> useCaseAt(clockAt(MONDAY, "08:00")).execute(5001L, "bob@padel.test"))
                .isInstanceOf(NotFoundException.class).hasMessage("Booking 5001 not found");
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
    }

    @Test
    void aMissingBookingIsNotFound() {
        when(bookings.findById(9L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> useCaseAt(clockAt(MONDAY, "08:00")).execute(9L, "owner@padel.test"))
                .isInstanceOf(NotFoundException.class).hasMessage("Booking 9 not found");
    }

    @Test
    void anAlreadyCancelledBookingIsAConflict() {
        booking.cancel(MONDAY.atTime(7, 0));

        assertThatThrownBy(() -> useCaseAt(clockAt(MONDAY, "08:00")).execute(5001L, "ana@padel.test"))
                .isInstanceOf(ConflictException.class).hasMessage("Booking 5001 is CANCELLED");
    }

    private CancelBookingUseCase useCaseAt(Clock clock) {
        return new CancelBookingUseCase(new BookingAccess(bookings, users, clock, 24),
                new BookingRefund(transactions, clubs, gateway, clock), clock);
    }

    /** Ana's booking is two slots of 16.00 (32.00); the payment split is set per test. */
    @Nested
    class Refunds {

        private final Clock clock = clockAt(MONDAY, "08:00");
        private final LocalDateTime refundedAt = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);

        private void paidWith(int credits, String amount, String chargeReference) {
            booking.setCreditsUsed(credits);
            booking.setAmountCharged(new BigDecimal(amount));
            booking.setChargeReference(chargeReference);
        }

        private CreditTransaction savedRefund() {
            ArgumentCaptor<CreditTransaction> saved = ArgumentCaptor.forClass(CreditTransaction.class);
            verify(transactions).save(saved.capture());
            return saved.getValue();
        }

        @Test
        void creditsOnlyAreGivenBackWithOneRefundTransaction() {
            paidWith(2, "0.00", null);

            BookingResponse response = useCaseAt(clock).execute(5001L, "ana@padel.test");

            CreditTransaction refund = savedRefund();
            assertThat(refund.getType()).isEqualTo(CreditTransactionType.REFUND);
            assertThat(refund.getCredits()).isEqualTo(2);
            assertThat(refund.getUser()).isSameAs(ana);
            assertThat(refund.getClub()).isSameAs(barcelona);
            assertThat(refund.getBookingId()).isEqualTo(5001L);
            assertThat(refund.getCreatedAt()).isEqualTo(refundedAt);
            verifyNoInteractions(gateway);
            assertThat(response.status()).isEqualTo(BookingStatus.CANCELLED);
            assertThat(response.refund().credits()).isEqualTo(2);
            assertThat(response.refund().amount()).isEqualByComparingTo("0.00");
            assertThat(response.refund().reference()).isNull();
            assertThat(response.refund().refundedAt()).isEqualTo(refundedAt.toInstant(ZoneOffset.UTC));
        }

        @Test
        void mixedPaymentRefundsTheCreditsAndExactlyTheMoneyCharged() {
            paidWith(1, "16.00", "ch_mock_1");
            when(gateway.refund("ch_mock_1", new BigDecimal("16.00"))).thenReturn(new RefundResult("re_mock_1"));

            BookingResponse response = useCaseAt(clock).execute(5001L, "ana@padel.test");

            assertThat(savedRefund().getCredits()).isEqualTo(1);
            verify(gateway).refund("ch_mock_1", new BigDecimal("16.00"));
            assertThat(booking.getRefundedCredits()).isEqualTo(1);
            assertThat(booking.getRefundedAmount()).isEqualByComparingTo("16.00");
            assertThat(booking.getRefundReference()).isEqualTo("re_mock_1");
            assertThat(booking.getRefundedAt()).isEqualTo(refundedAt);
            assertThat(response.refund().credits()).isEqualTo(1);
            assertThat(response.refund().amount()).isEqualByComparingTo("16.00");
            assertThat(response.refund().reference()).isEqualTo("re_mock_1");
        }

        @Test
        void moneyOnlyIsRefundedToTheCardWithoutALedgerEntry() {
            paidWith(0, "32.00", "ch_mock_2");
            when(gateway.refund("ch_mock_2", new BigDecimal("32.00"))).thenReturn(new RefundResult("re_mock_2"));

            BookingResponse response = useCaseAt(clock).execute(5001L, "ana@padel.test");

            verify(transactions, never()).save(any());
            verify(gateway).refund("ch_mock_2", new BigDecimal("32.00"));
            assertThat(response.refund().credits()).isZero();
            assertThat(response.refund().amount()).isEqualByComparingTo("32.00");
            assertThat(response.refund().reference()).isEqualTo("re_mock_2");
        }

        @Test
        void aBookingThatPaidNothingRefundsNothing() {
            BookingResponse response = useCaseAt(clock).execute(5001L, "owner@padel.test");

            verify(transactions, never()).save(any());
            verifyNoInteractions(gateway);
            assertThat(response.status()).isEqualTo(BookingStatus.CANCELLED);
            assertThat(response.refund()).isNull();
            assertThat(booking.getRefundedAt()).isNull();
        }

        @Test
        void freeSlotsPaidInTheAppRefundNothing() {
            paidWith(0, "0.00", null);

            BookingResponse response = useCaseAt(clock).execute(5001L, "ana@padel.test");

            verify(transactions, never()).save(any());
            verifyNoInteractions(gateway);
            assertThat(response.refund()).isNull();
        }

        @Test
        void theLedgerIsWrittenAndFlushedBeforeTheGatewayIsCalled() {
            paidWith(1, "16.00", "ch_mock_1");
            when(gateway.refund(any(), any())).thenReturn(new RefundResult("re_mock_1"));

            useCaseAt(clock).execute(5001L, "ana@padel.test");

            InOrder order = inOrder(transactions, gateway);
            order.verify(transactions).save(any());
            order.verify(transactions).flush();
            order.verify(gateway).refund(any(), any());
        }

        @Test
        void aGatewayFailureFailsTheCancellationSoTheTransactionRollsBack() {
            paidWith(1, "16.00", "ch_mock_1");
            when(gateway.refund(any(), any())).thenThrow(new IllegalStateException("gateway down"));

            assertThatThrownBy(() -> useCaseAt(clock).execute(5001L, "ana@padel.test"))
                    .isInstanceOf(PaymentGatewayException.class)
                    .hasMessage("Refund failed: the booking was not cancelled");
            assertThat(booking.getRefundReference()).isNull();
        }

        @Test
        void aClientWithinTheMinimumNoticeGetsAConflictAndNoRefund() {
            paidWith(1, "16.00", "ch_mock_1");

            assertThatThrownBy(() -> useCaseAt(clockAt(MONDAY, "10:01")).execute(5001L, "ana@padel.test"))
                    .isInstanceOf(ConflictException.class).hasMessage(TOO_LATE);
            verify(transactions, never()).save(any());
            verifyNoInteractions(gateway);
            assertThat(booking.getRefundedAt()).isNull();
        }

        @Test
        void theOwnerCancellingAtAnyTimeRefundsTheClient() {
            paidWith(2, "0.00", null);

            BookingResponse response = useCaseAt(clockAt(MONDAY.plusDays(1), "09:59"))
                    .execute(5001L, "owner@padel.test");

            CreditTransaction refund = savedRefund();
            assertThat(refund.getUser()).isSameAs(ana);
            assertThat(refund.getClub()).isSameAs(barcelona);
            assertThat(refund.getCredits()).isEqualTo(2);
            assertThat(response.refund().credits()).isEqualTo(2);
        }

        @Test
        void cancellingTwiceRefundsOnceAndTheSecondIsAConflict() {
            paidWith(1, "16.00", "ch_mock_1");
            when(gateway.refund(any(), any())).thenReturn(new RefundResult("re_mock_1"));
            useCaseAt(clock).execute(5001L, "ana@padel.test");

            assertThatThrownBy(() -> useCaseAt(clock).execute(5001L, "ana@padel.test"))
                    .isInstanceOf(ConflictException.class).hasMessage("Booking 5001 is CANCELLED");
            verify(transactions).save(any());
            verify(gateway).refund(any(), any());
        }
    }
}
