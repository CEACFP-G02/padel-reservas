package com.g02.padel.court.usecase;

import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtMapper;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.court.dto.CourtRequest;
import com.g02.padel.court.dto.CourtResponse;
import com.g02.padel.shared.exception.ConflictException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC: owner creates a court, in a club. Names are unique within it, ignoring case. */
@Service
public class CreateCourtUseCase {

    private final CourtRepository courtRepository;
    private final ClubRepository clubRepository;

    public CreateCourtUseCase(CourtRepository courtRepository, ClubRepository clubRepository) {
        this.courtRepository = courtRepository;
        this.clubRepository = clubRepository;
    }

    @Transactional
    public CourtResponse execute(Long clubId, CourtRequest request) {
        String name = request.name().trim();
        if (courtRepository.existsByClubIdAndNameIgnoreCase(clubId, name)) {
            throw new ConflictException("Court name " + name + " is already in use");
        }
        var court = new Court();
        court.setClub(clubRepository.getReferenceById(clubId));
        court.setName(name);
        court.setType(request.type());
        court.setIndoor(request.indoor());
        court.setActive(request.active() == null || request.active());
        return CourtMapper.toResponse(courtRepository.save(court));
    }
}
