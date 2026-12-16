package com.g02.padel.club.usecase;

import com.g02.padel.club.Club;
import com.g02.padel.club.ClubMapper;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.CreateClubRequest;
import com.g02.padel.credit.CreditPackRepository;
import com.g02.padel.credit.DefaultCreditPacks;
import com.g02.padel.shared.exception.ConflictException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (owner): create an active, non-default club, with its four credit packs at the default prices. */
@Service
public class CreateClubUseCase {

    private final ClubRepository clubRepository;
    private final CreditPackRepository creditPackRepository;

    public CreateClubUseCase(ClubRepository clubRepository, CreditPackRepository creditPackRepository) {
        this.clubRepository = clubRepository;
        this.creditPackRepository = creditPackRepository;
    }

    /** @throws ConflictException another club has that name, ignoring case (409) */
    @Transactional
    public ClubResponse execute(CreateClubRequest request) {
        String name = request.name().trim();
        if (clubRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Club name " + name + " is already in use");
        }
        Club club = new Club();
        club.setName(name);
        Club saved = clubRepository.save(club);
        creditPackRepository.saveAll(DefaultCreditPacks.forClub(saved));
        return ClubMapper.toResponse(saved);
    }
}
