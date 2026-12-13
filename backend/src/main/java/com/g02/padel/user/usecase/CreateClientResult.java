package com.g02.padel.user.usecase;

import com.g02.padel.user.dto.ClientResponse;

/** What {@link CreateClientUseCase} did: {@code created} is false when an existing account was added (or already a member). */
public record CreateClientResult(ClientResponse client, boolean created) {
}
