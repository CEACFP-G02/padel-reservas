# user

Client management by the owner. Owns the `User` entity (table `app_user`)
and `UserRepository` (also used by `auth`, `booking`).

Base path: `/api/v1/users` — all endpoints require role `OWNER` and are about the members of
the active club (`X-Club-Id`).

| Use case | Class | Endpoint |
|---|---|---|
| List clients | `ListClientsUseCase` | `GET /?search=` (paged) |
| Get client | `GetClientUseCase` | `GET /{id}` |
| Create client | `CreateClientUseCase` | `POST /` |
| Update client | `UpdateClientUseCase` | `PATCH /{id}` |
| Delete client | `DeleteClientUseCase` | `DELETE /{id}` |
| List a client's bookings | `ListClientBookingsUseCase` | `GET /{id}/bookings` (paged, most recent first) |

Rules (details in `docs/api.md`):
- Only `CLIENT` accounts are managed here; an owner or a client of other clubs is `404`, like an unknown id
  (`ClientLookup`).
- Emails are normalized (trimmed, lower-case, `auth.usecase.Emails`) and unique → `409`.
- Create adds a client to the active club: `201` for a new account. If the email already belongs to a client, they
  join with their account unchanged and the answer is `200`; `409` only for an owner's email.
- Update is account-wide: name, email, phone and active are shared by all the client's clubs.
- Delete: upcoming bookings in the club → `409`; a member of other clubs only leaves this one; in their last club, a
  client with history (bookings, cards or credit transactions) is deactivated (`active=false`) and stays a member,
  otherwise the account is really deleted.
- An inactive client cannot log in, in any club; `PATCH { "active": true }` reactivates it.

Contract details: `docs/api.md`.
