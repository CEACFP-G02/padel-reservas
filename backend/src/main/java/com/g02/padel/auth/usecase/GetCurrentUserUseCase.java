package com.g02.padel.auth.usecase;

import com.g02.padel.auth.dto.CurrentUserResponse;
import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserMapper;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.UserResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC: return the profile of the authenticated user, with the active clubs they belong to. */
@Service
public class GetCurrentUserUseCase {

    private final UserRepository userRepository;
    private final ClubRepository clubRepository;

    public GetCurrentUserUseCase(UserRepository userRepository, ClubRepository clubRepository) {
        this.userRepository = userRepository;
        this.clubRepository = clubRepository;
    }

    @Transactional(readOnly = true)
    public CurrentUserResponse execute(String email) {
        User user = userRepository.findByEmail(email).orElseThrow(() -> NotFoundException.of("User", email));
        return new CurrentUserResponse(user.getId(), user.getName(), user.getEmail(), user.getPhone(), user.getRole(),
                ClubMapper.activeClubsOf(clubRepository, email));
    }
}
