package com.g02.padel.club.usecase;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.UpdateClubRequest;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (owner): rename, activate or deactivate a club. The default club always stays active. */
@Service
public class UpdateClubUseCase {

    private final ClubRepository clubRepository;

    public UpdateClubUseCase(ClubRepository clubRepository) {
        this.clubRepository = clubRepository;
    }

    /**
     * @throws NotFoundException the club does not exist (404)
     * @throws ConflictException another club has the name, or the default club would be deactivated (409)
     */
    @Transactional
    public ClubResponse execute(Long id, UpdateClubRequest request) {
        Club club = clubRepository.findById(id).orElseThrow(() -> NotFoundException.of("Club", id));
        String name = request.name() == null ? null : request.name().trim();
        if (name != null && clubRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("Club name " + name + " is already in use");
        }
        if (Boolean.FALSE.equals(request.active()) && club.isDefault()) {
            throw new ConflictException("The default club cannot be deactivated");
        }
        if (name != null) {
            club.setName(name);
        }
        if (request.active() != null) {
            club.setActive(request.active());
        }
        return ClubMapper.toResponse(club);
    }
}
