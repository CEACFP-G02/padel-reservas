package com.g02.padel.auth.usecase;

import com.g02.padel.auth.dto.RegisterRequest;
import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserMapper;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.UserResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC: a visitor registers as a CLIENT of the active club they choose, or of the default club (then logs in to get
 * tokens). OWNER accounts are never self-registered.
 */
@Service
public class RegisterClientUseCase {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ClubRepository clubRepository;
    private final ClubMembershipRepository membershipRepository;

    public RegisterClientUseCase(UserRepository userRepository, PasswordEncoder passwordEncoder,
                                 ClubRepository clubRepository, ClubMembershipRepository membershipRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.clubRepository = clubRepository;
        this.membershipRepository = membershipRepository;
    }

    /**
     * @throws NotFoundException  the chosen club does not exist or is inactive (404)
     * @throws ConflictException  the email is already registered (409)
     */
    @Transactional
    public UserResponse execute(RegisterRequest request) {
        Club club = request.clubId() == null
                ? clubRepository.defaultClub()
                : clubRepository.findById(request.clubId())
                        .filter(Club::isActive)
                        .orElseThrow(() -> NotFoundException.of("Club", request.clubId()));
        String email = Emails.normalize(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("Email " + email + " is already registered");
        }
        var user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPhone(request.phone());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(Role.CLIENT);
        user.setActive(true);
        User saved = userRepository.save(user);
        membershipRepository.save(ClubMembership.of(saved, club));
        return UserMapper.toResponse(saved);
    }
}
