package com.g02.padel.user.usecase;

import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (owner): remove a client. Soft delete (inactive) if it has bookings, so they are kept; otherwise for good. */
@Service
public class DeleteClientUseCase {

    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final ClubMembershipRepository membershipRepository;

    public DeleteClientUseCase(UserRepository userRepository, BookingRepository bookingRepository,
                               ClubMembershipRepository membershipRepository) {
        this.userRepository = userRepository;
        this.bookingRepository = bookingRepository;
        this.membershipRepository = membershipRepository;
    }

    @Transactional
    public void execute(Long id) {
        var client = ClientLookup.clientOrThrow(userRepository, id);
        if (bookingRepository.existsByUserId(id)) {
            client.setActive(false);
        } else {
            membershipRepository.deleteByUserId(id);
            userRepository.delete(client);
        }
    }
}
