package com.g02.padel.user.usecase;

import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.user.UserMapper;
import com.g02.padel.user.UserRepository;
import com.g02.padel.user.dto.ClientResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (owner): get one client of a club by id. */
@Service
public class GetClientUseCase {

    private final UserRepository userRepository;
    private final ClubMembershipRepository membershipRepository;

    public GetClientUseCase(UserRepository userRepository, ClubMembershipRepository membershipRepository) {
        this.userRepository = userRepository;
        this.membershipRepository = membershipRepository;
    }

    @Transactional(readOnly = true)
    public ClientResponse execute(Long clubId, Long id) {
        return UserMapper.toClientResponse(
                ClientLookup.clientOrThrow(userRepository, membershipRepository, clubId, id));
    }
}
