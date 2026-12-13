package com.g02.padel.club;

import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.usecase.ListClubsUseCase;
import com.g02.padel.shared.security.CurrentRole;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/clubs")
public class ClubController {

    private final ListClubsUseCase listClubs;

    public ClubController(ListClubsUseCase listClubs) {
        this.listClubs = listClubs;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'CLIENT')")
    public List<ClubResponse> list(Authentication authentication) {
        return listClubs.execute(authentication.getName(), CurrentRole.of(authentication));
    }
}
