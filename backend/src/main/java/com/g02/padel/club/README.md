# club

The clubs of this deployment and which clients belong to them. Owns the `Club` and `ClubMembership` entities and their
repositories.

| Use case | Class | Endpoint | Access |
|---|---|---|---|
| List clubs | `ListClubsUseCase` | `GET /api/v1/clubs` | OWNER (all), CLIENT (their own) |
| List public clubs | `ListPublicClubsUseCase` | `GET /api/v1/clubs/public` (active ones, id and name) | public |
| Join a club | `JoinClubUseCase` | `POST /api/v1/me/clubs/{clubId}` (201 joined, 200 already a member) | CLIENT |

**Active club.** A controller that declares an `ActiveClub` parameter gets the club of the request: `ActiveClubResolver`
reads the `X-Club-Id` header and `ResolveActiveClub` validates it (see `docs/api.md`, *Active club*). Use cases receive
its id as an explicit `Long clubId`, always their first parameter.

- Every court, credit pack and credit transaction belongs to one club; a booking belongs to the club of its court.
- A client may be a member of several clubs (`club_membership`). Owners have no membership: they administer every club.
- `V9__club` creates **Barcelona**, the default club (`is_default`), with everything that already existed, and
  **Valencia**, empty except for its credit packs.
- Courts, schedules, availability, blocks, bookings, clients, credit, dashboard and stats are scoped to the active club.
- Credit stays in its club: a purchase takes the club of the pack, a booking's payment and refund that of its court.
- Saved cards and the account itself (name, email, password, active) are shared by all the client's clubs.
- A client who signs up (`POST /auth/register`) joins the club they pick, or `ClubRepository.defaultClub()`. They join
  more clubs themselves (`JoinClubUseCase`, any active club) or an owner adds them.
- These endpoints take no `ActiveClub`: the public list is anonymous, and a client joining a club is not a member yet.
