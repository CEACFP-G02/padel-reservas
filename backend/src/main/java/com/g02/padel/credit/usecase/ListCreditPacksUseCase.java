package com.g02.padel.credit.usecase;

import com.g02.padel.club.ClubRepository;
import com.g02.padel.credit.CreditPackMapper;
import com.g02.padel.credit.CreditPackRepository;
import com.g02.padel.credit.dto.CreditPackResponse;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC (owner): list the credit packs of the default club, by size. */
@Service
public class ListCreditPacksUseCase {

    private final CreditPackRepository creditPackRepository;
    private final ClubRepository clubRepository;

    public ListCreditPacksUseCase(CreditPackRepository creditPackRepository, ClubRepository clubRepository) {
        this.creditPackRepository = creditPackRepository;
        this.clubRepository = clubRepository;
    }

    @Transactional(readOnly = true)
    public List<CreditPackResponse> execute() {
        return creditPackRepository.findByClubIdOrderBySizeAsc(clubRepository.defaultClub().getId()).stream()
                .map(CreditPackMapper::toResponse)
                .toList();
    }
}
