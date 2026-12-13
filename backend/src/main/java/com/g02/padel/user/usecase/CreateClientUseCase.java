package com.g02.padel.user.usecase;

import com.g02.padel.auth.usecase.Emails;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserMapper;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.CreateClientRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;

/**
 * UC (owner): add a client to a club, creating their account (always a CLIENT, active) on their behalf. If the email
 * already belongs to a client, that client joins the club with their account unchanged ({@code created} is false).
 */
@Service
public class CreateClientUseCase {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ClubRepository clubRepository;
    private final ClubMembershipRepository membershipRepository;

    public CreateClientUseCase(UserRepository userRepository, PasswordEncoder passwordEncoder,
                               ClubRepository clubRepository, ClubMembershipRepository membershipRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.clubRepository = clubRepository;
        this.membershipRepository = membershipRepository;
    }

    @Transactional
    public CreateClientResult execute(Long clubId, CreateClientRequest request) {
        String email = Emails.normalize(request.email());
        Optional<User> existing = userRepository.findByEmail(email);
        boolean created = existing.isEmpty();
        User client = existing
                .map(CreateClientUseCase::requireClient)
                .orElseGet(() -> newClient(email, request));
        if (!membershipRepository.existsByUserIdAndClubId(client.getId(), clubId)) {
            membershipRepository.save(ClubMembership.of(client, clubRepository.getReferenceById(clubId)));
        }
        return new CreateClientResult(UserMapper.toClientResponse(client), created);
    }

    private static User requireClient(User existing) {
        if (existing.getRole() != Role.CLIENT) {
            throw new ConflictException("Email " + existing.getEmail() + " is already registered");
        }
        return existing;
    }

    private User newClient(String email, CreateClientRequest request) {
        var user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPhone(ClientLookup.phoneOrNull(request.phone()));
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(Role.CLIENT);
        user.setActive(true);
        return userRepository.save(user);
    }
}
