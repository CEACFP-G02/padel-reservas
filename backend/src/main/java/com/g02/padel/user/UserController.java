package com.g02.padel.user;

import com.g02.padel.booking.dto.BookingResponse;
import com.g02.padel.club.ActiveClub;
import com.g02.padel.user.dto.ClientResponse;
import com.g02.padel.user.dto.CreateClientRequest;
import com.g02.padel.user.dto.UpdateClientRequest;
import com.g02.padel.user.usecase.CreateClientUseCase;
import com.g02.padel.user.usecase.DeleteClientUseCase;
import com.g02.padel.user.usecase.GetClientUseCase;
import com.g02.padel.user.usecase.ListClientBookingsUseCase;
import com.g02.padel.user.usecase.ListClientsUseCase;
import com.g02.padel.user.usecase.UpdateClientUseCase;
import com.g02.padel.shared.web.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("hasRole('OWNER')")
public class UserController {

    private final ListClientsUseCase listClients;
    private final GetClientUseCase getClient;
    private final CreateClientUseCase createClient;
    private final UpdateClientUseCase updateClient;
    private final DeleteClientUseCase deleteClient;
    private final ListClientBookingsUseCase listClientBookings;

    public UserController(ListClientsUseCase listClients, GetClientUseCase getClient, CreateClientUseCase createClient,
                          UpdateClientUseCase updateClient, DeleteClientUseCase deleteClient,
                          ListClientBookingsUseCase listClientBookings) {
        this.listClients = listClients;
        this.getClient = getClient;
        this.createClient = createClient;
        this.updateClient = updateClient;
        this.deleteClient = deleteClient;
        this.listClientBookings = listClientBookings;
    }

    @GetMapping
    public PageResponse<ClientResponse> list(ActiveClub club,
                                           @RequestParam(required = false) String search,
                                           @PageableDefault(size = 20, sort = "name") Pageable pageable) {
        return PageResponse.of(listClients.execute(club.id(), search, pageable));
    }

    @GetMapping("/{id}")
    public ClientResponse get(ActiveClub club, @PathVariable Long id) {
        return getClient.execute(club.id(), id);
    }

    /** 201 for a new account; 200 when an existing account was added to the club, or was already a member. */
    @PostMapping
    public ResponseEntity<ClientResponse> create(ActiveClub club, @Valid @RequestBody CreateClientRequest request) {
        var result = createClient.execute(club.id(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.client());
    }

    @PatchMapping("/{id}")
    public ClientResponse update(ActiveClub club, @PathVariable Long id,
                                 @Valid @RequestBody UpdateClientRequest request) {
        return updateClient.execute(club.id(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(ActiveClub club, @PathVariable Long id) {
        deleteClient.execute(club.id(), id);
    }

    @GetMapping("/{id}/bookings")
    public PageResponse<BookingResponse> bookings(ActiveClub club, @PathVariable Long id,
                                                  @PageableDefault(size = 20) Pageable pageable) {
        return PageResponse.of(listClientBookings.execute(club.id(), id, pageable));
    }
}
