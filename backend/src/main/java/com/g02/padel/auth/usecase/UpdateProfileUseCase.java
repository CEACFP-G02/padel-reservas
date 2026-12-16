package com.g02.padel.auth.usecase;

import com.g02.padel.auth.dto.UpdateProfileRequest;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.user.User;
import com.g02.padel.user.UserMapper;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.UserResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC: the authenticated user (OWNER or CLIENT) edits their own profile — name and phone only; a field left out is
 * not changed and a null phone clears it. The fields themselves are validated in {@link UpdateProfileRequest}.
 */
@Service
public class UpdateProfileUseCase {

    private final UserRepository userRepository;

    public UpdateProfileUseCase(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * @param email the authenticated user's email (the token's subject)
     * @throws IllegalArgumentException neither name nor phone was sent (400)
     * @throws NotFoundException        no user with that email (404)
     */
    @Transactional
    public UserResponse execute(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(email).orElseThrow(() -> NotFoundException.of("User", email));
        if (!request.hasName() && !request.hasPhone()) {
            throw new IllegalArgumentException("At least one of name or phone is required");
        }
        if (request.hasName()) {
            user.setName(request.name());
        }
        if (request.hasPhone()) {
            user.setPhone(request.phone());
        }
        return UserMapper.toResponse(userRepository.save(user));
    }
}
