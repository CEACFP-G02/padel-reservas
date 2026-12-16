package com.g02.padel.user.usecase;

import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;

/** The owner only manages the clients of a club: an owner or a client of other clubs is reported like an unknown id. */
final class ClientLookup {

    private ClientLookup() {
    }

    static User clientOrThrow(UserRepository userRepository, ClubMembershipRepository membershipRepository, Long clubId,
                              Long id) {
        return userRepository.findByIdAndRole(id, Role.CLIENT)
                .filter(client -> membershipRepository.existsByUserIdAndClubId(id, clubId))
                .orElseThrow(() -> NotFoundException.of("Client", id));
    }

    /** Trimmed; blank means no phone. */
    static String phoneOrNull(String phone) {
        return phone == null || phone.isBlank() ? null : phone.trim();
    }
}
