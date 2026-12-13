package com.g02.padel.user.usecase;

import static com.g02.padel.availability.AvailabilityFixtures.MONDAY;
import static com.g02.padel.availability.AvailabilityFixtures.booking;
import static com.g02.padel.availability.AvailabilityFixtures.clockAt;
import static com.g02.padel.availability.AvailabilityFixtures.court;
import static com.g02.padel.user.usecase.UserFixtures.client;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.PaymentMethodRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** The rules of docs/api.md, "Remove", in order. It is Monday 09:30. */
class DeleteClientUseCaseTest {

    /** The active club. */
    private static final Long CLUB = 10L;

    private final UserRepository users = mock(UserRepository.class);
    private final ClubMembershipRepository memberships = mock(ClubMembershipRepository.class);
    private final BookingRepository bookings = mock(BookingRepository.class);
    private final PaymentMethodRepository cards = mock(PaymentMethodRepository.class);
    private final CreditTransactionRepository transactions = mock(CreditTransactionRepository.class);
    private final DeleteClientUseCase deleteClient = new DeleteClientUseCase(users, memberships, bookings, cards,
            transactions, clockAt(MONDAY, "09:30"));

    private final User ana = client(42L, "Ana López", "ana@padel.test", null, true);

    @BeforeEach
    void anaIsAMember() {
        when(users.findByIdAndRole(42L, Role.CLIENT)).thenReturn(Optional.of(ana));
        when(memberships.existsByUserIdAndClubId(42L, CLUB)).thenReturn(true);
    }

    private void confirmedTodayAt(String slot) {
        when(bookings.findByUserIdAndCourtClubIdAndStatusAndDateGreaterThanEqual(42L, CLUB, BookingStatus.CONFIRMED, MONDAY))
                .thenReturn(List.of(booking(court(3L, true), MONDAY, BookingStatus.CONFIRMED, slot)));
        when(bookings.existsByUserId(42L)).thenReturn(true);
    }

    private void isKeptButInactive() {
        assertThat(ana.isActive()).isFalse();
        verify(users, never()).delete(any(User.class));
        verify(memberships, never()).deleteByUserIdAndClubId(any(), any());
    }

    @Test
    void aMissingIdAnOwnerOrAClientOfAnotherClubIsNotFound() {
        when(memberships.existsByUserIdAndClubId(42L, CLUB)).thenReturn(false);

        for (Long id : List.of(1L, 42L)) {
            assertThatThrownBy(() -> deleteClient.execute(CLUB, id))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessage("Client " + id + " not found");
        }
        verify(users, never()).delete(any(User.class));
        verify(memberships, never()).deleteByUserIdAndClubId(any(), any());
        assertThat(ana.isActive()).isTrue();
    }

    @Test
    void upcomingBookingsInTheClubAreAConflictAndNothingChangesEvenWithOtherClubs() {
        confirmedTodayAt("10:00-11:00");
        when(memberships.existsByUserIdAndClubIdNot(42L, CLUB)).thenReturn(true);

        assertThatThrownBy(() -> deleteClient.execute(CLUB, 42L))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Client 42 has upcoming bookings in this club: cancel them first");

        assertThat(ana.isActive()).isTrue();
        verify(users, never()).delete(any(User.class));
        verify(memberships, never()).deleteByUserIdAndClubId(any(), any());
    }

    @Test
    void aBookingThatHasAlreadyStartedIsHistoryNotUpcoming() {
        confirmedTodayAt("09:00-10:00");

        deleteClient.execute(CLUB, 42L);

        isKeptButInactive();
    }

    @Test
    void aMemberOfOtherClubsOnlyLeavesThisOne() {
        when(memberships.existsByUserIdAndClubIdNot(42L, CLUB)).thenReturn(true);
        when(bookings.existsByUserId(42L)).thenReturn(true);

        deleteClient.execute(CLUB, 42L);

        verify(memberships).deleteByUserIdAndClubId(42L, CLUB);
        verify(users, never()).delete(any(User.class));
        assertThat(ana.isActive()).isTrue();
    }

    @Test
    void inTheirLastClubAClientWithBookingsIsDeactivatedAndStaysAMember() {
        when(bookings.existsByUserId(42L)).thenReturn(true);

        deleteClient.execute(CLUB, 42L);

        isKeptButInactive();
    }

    @Test
    void inTheirLastClubAClientWithCardsIsDeactivatedAndStaysAMember() {
        when(cards.existsByUserId(42L)).thenReturn(true);

        deleteClient.execute(CLUB, 42L);

        isKeptButInactive();
    }

    @Test
    void inTheirLastClubAClientWithCreditTransactionsIsDeactivatedAndStaysAMember() {
        when(transactions.existsByUserId(42L)).thenReturn(true);

        deleteClient.execute(CLUB, 42L);

        isKeptButInactive();
    }

    @Test
    void inTheirLastClubAClientWithoutHistoryIsDeletedForGood() {
        deleteClient.execute(CLUB, 42L);

        var inOrder = inOrder(memberships, users);
        inOrder.verify(memberships).deleteByUserIdAndClubId(42L, CLUB);
        inOrder.verify(users).delete(ana);
    }
}
