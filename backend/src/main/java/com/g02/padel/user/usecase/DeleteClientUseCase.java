package com.g02.padel.user.usecase;

import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.PaymentMethodRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC (owner): remove a client from a club. A member of other clubs only leaves this one. In their last club the account
 * is deactivated if it has any history, so that is kept and they can be reactivated; otherwise it is deleted for good.
 */
@Service
public class DeleteClientUseCase {

    private final UserRepository userRepository;
    private final ClubMembershipRepository membershipRepository;
    private final BookingRepository bookingRepository;
    private final PaymentMethodRepository paymentMethodRepository;
    private final CreditTransactionRepository creditTransactionRepository;
    private final Clock clock;

    public DeleteClientUseCase(UserRepository userRepository, ClubMembershipRepository membershipRepository,
                               BookingRepository bookingRepository, PaymentMethodRepository paymentMethodRepository,
                               CreditTransactionRepository creditTransactionRepository, Clock clock) {
        this.userRepository = userRepository;
        this.membershipRepository = membershipRepository;
        this.bookingRepository = bookingRepository;
        this.paymentMethodRepository = paymentMethodRepository;
        this.creditTransactionRepository = creditTransactionRepository;
        this.clock = clock;
    }

    /**
     * @throws NotFoundException not a client of the club (404)
     * @throws ConflictException they have upcoming bookings in the club (409)
     */
    @Transactional
    public void execute(Long clubId, Long id) {
        User client = ClientLookup.clientOrThrow(userRepository, membershipRepository, clubId, id);
        if (hasUpcomingBookings(clubId, id)) {
            throw new ConflictException("Client " + id + " has upcoming bookings in this club: cancel them first");
        }
        if (membershipRepository.existsByUserIdAndClubIdNot(id, clubId)) {
            membershipRepository.deleteByUserIdAndClubId(id, clubId);
        } else if (hasHistory(id)) {
            client.setActive(false);
        } else {
            membershipRepository.deleteByUserIdAndClubId(id, clubId);
            userRepository.delete(client);
        }
    }

    private boolean hasUpcomingBookings(Long clubId, Long id) {
        LocalDateTime now = LocalDateTime.now(clock);
        return bookingRepository.findByUserIdAndCourtClubIdAndStatusAndDateGreaterThanEqual(id, clubId,
                        BookingStatus.CONFIRMED, now.toLocalDate()).stream()
                .anyMatch(booking -> booking.startsAt().isAfter(now));
    }

    /** Rows of any club that reference the account. */
    private boolean hasHistory(Long id) {
        return bookingRepository.existsByUserId(id)
                || paymentMethodRepository.existsByUserId(id)
                || creditTransactionRepository.existsByUserId(id);
    }
}
