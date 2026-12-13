# club

The clubs of this deployment and which clients belong to them. Owns the `Club` and `ClubMembership` entities and their
repositories. There are no use cases or endpoints yet.

- Every court, credit pack and credit transaction belongs to one club; a booking belongs to the club of its court.
- A client may be a member of several clubs (`club_membership`). Owners have no membership: they administer every club.
- `V9__club` creates **Barcelona**, the default club (`is_default`), with everything that already existed, and
  **Valencia**, empty except for its credit packs.
- For now everything new goes to `ClubRepository.defaultClub()`, and reads are not scoped by club, except the credit
  pack list: it shows the default club's packs, so each size is offered once.
