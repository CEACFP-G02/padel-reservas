package com.g02.padel.club;

import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.CreateClubRequest;
import com.g02.padel.club.dto.PublicClubResponse;
import com.g02.padel.club.dto.UpdateClubRequest;
import com.g02.padel.club.usecase.CreateClubUseCase;
import com.g02.padel.club.usecase.JoinClubUseCase;
import com.g02.padel.club.usecase.ListClubsUseCase;
import com.g02.padel.club.usecase.ListPublicClubsUseCase;
import com.g02.padel.club.usecase.UpdateClubUseCase;
import com.g02.padel.shared.security.CurrentRole;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class ClubController {

    private final ListClubsUseCase listClubs;
    private final ListPublicClubsUseCase listPublicClubs;
    private final JoinClubUseCase joinClub;
    private final CreateClubUseCase createClub;
    private final UpdateClubUseCase updateClub;

    public ClubController(ListClubsUseCase listClubs, ListPublicClubsUseCase listPublicClubs,
                          JoinClubUseCase joinClub, CreateClubUseCase createClub, UpdateClubUseCase updateClub) {
        this.listClubs = listClubs;
        this.listPublicClubs = listPublicClubs;
        this.joinClub = joinClub;
        this.createClub = createClub;
        this.updateClub = updateClub;
    }

    @GetMapping("/clubs")
    @PreAuthorize("hasAnyRole('OWNER', 'CLIENT')")
    public List<ClubResponse> list(Authentication authentication) {
        return listClubs.execute(authentication.getName(), CurrentRole.of(authentication));
    }

    /** No ActiveClub: the club comes from the body, and an inactive active club must not block this. */
    @PostMapping("/clubs")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<ClubResponse> create(@Valid @RequestBody CreateClubRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(createClub.execute(request));
    }

    /** No ActiveClub: the club comes from the path, and may itself be inactive. */
    @PatchMapping("/clubs/{id}")
    @PreAuthorize("hasRole('OWNER')")
    public ClubResponse update(@PathVariable Long id, @Valid @RequestBody UpdateClubRequest request) {
        return updateClub.execute(id, request);
    }

    /** Anonymous: the clubs to pick from when signing up. */
    @GetMapping("/clubs/public")
    public List<PublicClubResponse> listPublic() {
        return listPublicClubs.execute();
    }

    /** 201 when the caller joined, 200 when they were already a member. */
    @PostMapping("/me/clubs/{clubId}")
    @PreAuthorize("hasRole('CLIENT')")
    public ResponseEntity<List<PublicClubResponse>> join(Authentication authentication, @PathVariable Long clubId) {
        JoinClubUseCase.Result result = joinClub.execute(authentication.getName(), clubId);
        return ResponseEntity.status(result.joined() ? HttpStatus.CREATED : HttpStatus.OK).body(result.clubs());
    }
}
