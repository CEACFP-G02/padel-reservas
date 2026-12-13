# club

The clubs of this deployment and which clients belong to them. Owns the `Club` and `ClubMembership` entities and their
repositories.

| Use case | Class | Endpoint | Access |
|---|---|---|---|
| List clubs | `ListClubsUseCase` | `GET /api/v1/clubs` | OWNER (all), CLIENT (their own) |

**Active club.** A controller that declares an `ActiveClub` parameter gets the club of the request: `ActiveClubResolver`
reads the `X-Club-Id` header and `ResolveActiveClub` validates it (see `docs/api.md`, *Active club*). Use cases receive
its id as an explicit `Long clubId`, always their first parameter.

- Every court, credit pack and credit transaction belongs to one club; a booking belongs to the club of its court.
- A client may be a member of several clubs (`club_membership`). Owners have no membership: they administer every club.
- `V9__club` creates **Barcelona**, the default club (`is_default`), with everything that already existed, and
  **Valencia**, empty except for its credit packs.
- Courts, schedules, availability, blocks, dashboard and stats are scoped to the active club.
- Not yet: bookings, clients and credit. New clients and credit transactions go to `ClubRepository.defaultClub()`, and
  the credit pack list shows the default club's packs.
