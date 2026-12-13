# API Contract — Pádel-Reservas

REST API consumed by the admin web panel and the mobile app. This document is the shared contract between the backend and frontend teams; keep it updated when endpoints change.

## Conventions

- **Base path:** `/api/v1`
- **Resources:** plural nouns, kebab-case (`/courts`, `/bookings`, `/court-blocks`).
- **HTTP verbs:** `GET` (read/list), `POST` (create), `PATCH` (partial update), `PUT` (full replace), `DELETE` (remove).
- **Auth:** JWT in `Authorization: Bearer <token>`. Roles: `OWNER`, `CLIENT`.
- **Active club:** every court belongs to a club. The optional `X-Club-Id: <club id>` header says which club a request
  is about; see *Active club* below.
- **Content type:** `application/json` (UTF-8).
- **Dates/times:** ISO 8601 — date `YYYY-MM-DD`, time `HH:mm`, timestamp `YYYY-MM-DDTHH:mm:ssZ`.
- **Money:** decimal with 2 places, EUR.
- **Pagination (list endpoints):** `?page=0&size=20&sort=field,asc` (`page` is 0-based). Paginated responses are a `PageResponse<T>`:
  ```jsonc
  { "content": [ /* items of type T */ ], "page": 0, "size": 20, "totalElements": 42, "totalPages": 3 }
  ```
- **Errors:** uniform body
  ```json
  { "timestamp": "2026-06-08T07:00:00Z", "status": 404, "error": "Not Found", "message": "Court 12 not found", "path": "/api/v1/courts/12" }
  ```
- **Status codes:** 200 OK, 201 Created, 204 No Content, 400 Bad Request, 401 Unauthorized, 402 Payment Required (card charge declined), 403 Forbidden, 404 Not Found, 409 Conflict (e.g. slot already booked), 502 Bad Gateway (the payment gateway failed, e.g. a refund).

### Active club — the `X-Club-Id` header

`X-Club-Id` carries the id of one of the clubs of `GET /clubs`. The endpoints that take it only read and write that
club: a court, block, booking, client or credit pack of another club answers `404`, as if it did not exist, and lists
and totals leave the other clubs out. There is no "all clubs" value.

- **Without the header** the request is about the **default club** — never about all of them.
- An **OWNER** may use any active club; a **CLIENT** only those they are a member of. This also applies to the default
  club when the header is missing.
- `400` if the value is not a number (`"Invalid value 'abc' for X-Club-Id"`). `404` (`"Club 9 not found"`) if the club
  does not exist, is inactive or, for a CLIENT, is not one of theirs. The club is checked before the role, so a request
  with both a wrong club and a wrong role is a `404`, not a `403`.
- **Endpoints that take it:** Courts, Schedule, Availability, Court blocks, Bookings, Users, Dashboard, Stats, Credit
  packs and Credits. The others are not about one club and ignore it: Auth (a client who signs up chooses their
  club in the body), Clubs (joining and updating take the club from the path) and Payment methods (a saved card works
  in every club).

Schema: owned by Flyway (`db/migration`). `V8` adds the `REFUND` credit transaction type and the refund
recorded on a booking (`refunded_credits`, `refunded_amount`, `refund_reference`, `refunded_at`, all null until a
paid booking is cancelled); the charge to refund was already stored on the booking (`charge_reference`, `V7`).

Availability model: **computed** (option B). Only opening hours (schedule) and bookings are stored; free slots are derived on the fly by subtracting bookings and blocks from the court schedule.

---

## Auth — `/api/v1/auth`

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Client self sign-up. Body: `{ name, email, password, phone?, clubId? }` → `201` + user |
| POST | `/auth/login` | public | `{ email, password }` → `{ accessToken, refreshToken, user }` |
| POST | `/auth/refresh` | public | `{ refreshToken }` → new `{ accessToken }` |
| GET | `/auth/me` | OWNER, CLIENT | Current authenticated user and their clubs |
| PATCH | `/auth/me` | OWNER, CLIENT | Update own profile. Body: any of `{ name, phone }` → `200` + user |

User (the `user` of login, `PATCH /auth/me`, and the `201` of register; `GET /auth/me` adds `clubs`, below):
```json
{ "id": 42, "name": "Ana López", "email": "ana@padel.test", "phone": "600111222", "role": "CLIENT" }
```
`phone` is `null` when the user has none; `role` is `OWNER` or `CLIENT`.

Register — `POST /auth/register` → `201` + the user:
```json
{ "name": "Ana López", "email": "ana@padel.test", "password": "s3cret-pass", "phone": "600111222", "clubId": 2 }
```
- The account is always a `CLIENT` (a `role` in the body, or any other unknown field, is ignored), active, and a
  member of one club: `clubId`, one of `GET /clubs/public`. Without `clubId` (or `null`) it is the default club.
- `clubId` that does not exist or is inactive → `404` (`"Club 9 not found"`); nothing is created. It is checked before
  the email.
- An email any user already has → `409` (`"Email ana@padel.test is already registered"`). A client who wants another
  club logs in and joins it (`POST /me/clubs/{clubId}`, see *Clubs*).

Current user — `GET /auth/me` → `200` + the user and their clubs:
```json
{ "id": 42, "name": "Ana López", "email": "ana@padel.test", "phone": "600111222", "role": "CLIENT",
  "clubs": [ { "id": 1, "name": "Barcelona" }, { "id": 2, "name": "Valencia" } ] }
```
`clubs`: the **active** clubs the caller is a member of, by name — the ones they can use as the active club. `[]` for
an OWNER (owners are members of no club and use `GET /clubs`).

Update own profile — `PATCH /auth/me` → `200` + the user, updated (the same object `GET /auth/me` returns).
Any authenticated user (OWNER or CLIENT) edits **their own** profile; the user is the one of the token.
```json
{ "name": "Ana López Ruiz", "phone": "+34600111222" }
```
- Every field is optional, but the body must contain **at least one** of them. A field left out is not
  changed.
- `name` (string): 2–80 characters once leading/trailing spaces are removed (it is stored trimmed). It
  cannot be cleared: `"name": null` → `400`.
- `phone` (string or `null`): an E.164 number (`+` and 8–15 digits, e.g. `+34600111222`) or a Spanish
  9-digit number starting with 6, 7, 8 or 9 (e.g. `600111222`), without spaces. `"phone": null` clears it.
- Only `name` and `phone` can be changed here. **Email and role are not editable** (the OWNER edits a
  client's email with `PATCH /users/{id}`; roles never change), and **changing the password is out of
  scope** of this endpoint. A body with any other field (e.g. `email`, `role`, `password`) is rejected
  with `400`; nothing is changed.

| Status | When | Example `message` / `fieldErrors` |
|---|---|---|
| `200` | Updated | the user |
| `400` | Empty body `{}` | `"At least one of name or phone is required"` |
| `400` | `name` shorter than 2 or longer than 80, or `null` | `"Validation failed"`, `fieldErrors.name` |
| `400` | `phone` not E.164 nor a Spanish 9-digit number | `"Validation failed"`, `fieldErrors.phone` |
| `400` | Any other field (`email`, `role`, `password`, …) | `"Validation failed"`, `fieldErrors.onlyNameAndPhone`: `"only name and phone can be updated here"` |
| `400` | Malformed JSON | `"Malformed request body"` |
| `401` | No or invalid token | — |

---

## Clubs — `/api/v1/clubs`

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/clubs` | OWNER, CLIENT | List clubs, by name. OWNER: every club. CLIENT: only the clubs they are a member of |
| GET | `/clubs/public` | public | The active clubs to choose from when signing up |
| POST | `/clubs` | OWNER | Create a club, with its four credit packs. Body: `{ name }` |
| PATCH | `/clubs/{id}` | OWNER | Rename, activate or deactivate a club. Body: `{ name?, active? }` |
| POST | `/me/clubs/{clubId}` | CLIENT | Join another club |

List — `GET /clubs` → `200`, not paginated:
```json
[ { "id": 1, "name": "Barcelona", "active": true }, { "id": 2, "name": "Valencia", "active": true } ]
```
Inactive clubs are listed with `active: false`, but cannot be used as the active club (`X-Club-Id` → `404`). A CLIENT
without clubs gets `[]`.

Public list — `GET /clubs/public` → `200`, no token needed (a token, valid or not, is ignored), not paginated. Only
**active** clubs, by name, without their `active` flag — the clubs a visitor can pick at `POST /auth/register`:
```json
[ { "id": 1, "name": "Barcelona" }, { "id": 2, "name": "Valencia" } ]
```

Create — `POST /clubs` → `201` + the club, in the shape of `GET /clubs`:
```json
{ "name": "Girona" }
```
```json
{ "id": 3, "name": "Girona", "active": true }
```
- The new club is active and is not the default club; the body takes only `name` (trimmed).
- It starts with its four credit packs (5, 10, 15 and 20 reservations) at the default prices: 75.00, 140.00, 195.00 and
  240.00. Their prices are then changed with `PATCH /credit-packs/{id}` in that club. It has no courts or clients yet.
- `400` if `name` is missing, blank or longer than 100 characters.
- `409` (`"Club name Girona is already in use"`) if another club has that name, compared trimmed and ignoring case.

Update — `PATCH /clubs/3` → `200` + the club. Partial: a field left out (or `null`) does not change.
```json
{ "name": "Girona Centre", "active": false }
```
- `name` is trimmed; `400` if blank or longer than 100 characters. `409` (`"Club name X is already in use"`) if
  another club has it, ignoring case; a club may change the case of its own name.
- `active: false` deactivates the club: it can no longer be used as the active club (`X-Club-Id` → `404`, for an OWNER
  too), it leaves `GET /clubs/public`, the `clubs` of `GET /auth/me` and the join response, and no one can join or sign
  up to it. `GET /clubs` still lists it. Its members, courts, bookings, credit and packs are kept and come back with
  `active: true`.
- `409` (`"The default club cannot be deactivated"`) for `active: false` on the default club.
- `404` (`"Club 9 not found"`) if the club does not exist (inactive ones can be updated); `400` if `id` is not a number.

Create and update are not about the active club and ignore `X-Club-Id`. A CLIENT gets `403`; no token → `401`.

Join — `POST /me/clubs/{clubId}` (no body) → the caller's active clubs after joining, by name, the same list as `clubs`
in `GET /auth/me`:
```json
[ { "id": 1, "name": "Barcelona" }, { "id": 2, "name": "Valencia" } ]
```
- Any client may join any active club; it can then be used as the active club (`X-Club-Id`) at once, with the same
  token.
- `201` when they joined; `200` when they were already a member — nothing changes, so retrying is safe.
- `404` (`"Club 9 not found"`) if the club does not exist or is inactive; `400` if `clubId` is not a number.
- An OWNER gets `403` (owners manage every club and are members of none); no token → `401`.

---

## Courts — `/api/v1/courts`

These endpoints are about the active club (`X-Club-Id`); `POST` creates the court in it.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/courts` | OWNER, CLIENT | List courts. Query: `type`, `active`, pagination. CLIENT: active courts only |
| GET | `/courts/{id}` | OWNER, CLIENT | Single court. CLIENT: `404` if the court is inactive |
| POST | `/courts` | OWNER | Create. Body: `{ name, type, indoor, active }` |
| PATCH | `/courts/{id}` | OWNER | Update fields |
| DELETE | `/courts/{id}` | OWNER | Deactivate / remove |

`type` examples: `GLASS`, `WALL`. `indoor`: boolean.

**Visibility by role** (decided from the caller's token, never from a request parameter):

- **OWNER** sees active and inactive courts. `GET /courts` returns both unless filtered with
  `active=true|false`; `GET /courts/{id}` returns the court whatever its state.
- **CLIENT** sees active courts only. `GET /courts` never includes inactive courts — an
  `active=false` filter returns an empty page — and `GET /courts/{id}` of an inactive court
  returns `404`, the same as a court that does not exist.

**Rules and errors** (OWNER writes):

- `POST` body: `name` required, not blank, max 100 characters; `type` and `indoor` required;
  `active` optional (default `true`). `PATCH` body: any subset of those fields — only the fields
  present change, and `name` must not be blank when present. Otherwise `400` with `fieldErrors`:
  ```json
  { "status": 400, "error": "Bad Request", "message": "Validation failed", "path": "/api/v1/courts",
    "fieldErrors": { "name": "must not be blank", "type": "must not be null" } }
  ```
- Court names are unique within a club, compared trimmed and ignoring case (`"Pista 1"` and `" pista 1 "`
  clash). `POST`/`PATCH` with a name another court of the club already uses → `409`
  (`"Court name Pista 1 is already in use"`). Renaming a court to its own name is fine.
- `PATCH`/`DELETE` of an unknown id → `404`.
- `DELETE` is a soft delete: the court becomes inactive (`active: false`) and its bookings and
  schedule are kept → `204`. Deleting an already inactive court is also `204`. An inactive court
  can be reactivated with `PATCH { "active": true }`.

---

## Schedule — `/api/v1/courts/{id}/schedule`

Weekly opening hours + slot length + price per court. The source for availability.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/courts/{id}/schedule` | OWNER, CLIENT | Current schedule config |
| PUT | `/courts/{id}/schedule` | OWNER | Replace schedule |

Schedule body:
```json
{
  "slotMinutes": 60,
  "price": 16.00,
  "weekdays": [
    { "day": "MONDAY", "open": "08:00", "close": "22:00" },
    { "day": "SUNDAY", "open": "09:00", "close": "14:00" }
  ]
}
```

- `price`: price of one slot of `slotMinutes`, EUR, `>= 0` with at most 2 decimals (`DECIMAL(8,2)`).
- `slotMinutes`: `30`–`240`.
- `weekdays`: opening ranges; a day may have several (e.g. morning and evening), days not listed are
  closed. Each range needs `open < close` and must fit at least one slot; ranges of the same day
  must not overlap (one may end when the next starts, e.g. `10:00–14:00` and `14:00–20:00`).
  `[]` closes the court all week.
- `PUT` replaces the whole schedule (creates it the first time). Invalid values → `400` with the
  uniform error body.
- `404` if the court does not exist, if it has no schedule yet (`GET`), or — for a CLIENT — if the
  court is inactive (see *Visibility by role* above).

---

## Availability — `/api/v1/availability` ⭐

Core feature. Computed from schedule − bookings − blocks.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/availability?date=&courts=` | OWNER, CLIENT | Free slots for `date` that fit `courts` courts; if none, nearby days |
| GET | `/courts/{id}/availability?date=` | OWNER, CLIENT | Day grid for one court (admin calendar) |

`GET /availability?date=2026-06-08&courts=2`
```json
{
  "requestedDate": "2026-06-08",
  "courtsRequested": 2,
  "available": true,
  "slots": [
    { "start": "07:00", "end": "08:00", "courtsFree": 3, "courtIds": [1, 2, 3], "price": 16.00 },
    { "start": "08:00", "end": "09:00", "courtsFree": 2, "courtIds": [1, 3], "price": 16.00 }
  ],
  "alternativeDays": []
}
```

Query parameters:
- `date` (required, `YYYY-MM-DD`): today or later. Missing, malformed or past → `400`.
- `courts` (optional, default `1`): how many courts the client needs at the same time, `>= 1`, else `400`.

Each slot lists `courtIds`, the ids of the courts free in that slot (`courtsFree` is its length). To book, the client picks one of those ids and sends it as `courtId` to `POST /bookings` — the server does not auto-assign a court.

How slots are computed (never stored):
- Only **active** courts with a schedule take part, for every role.
- A court's slots for a date are that weekday's opening ranges split into `slotMinutes` slots (a trailing remainder shorter than one slot is not a slot). A slot `[start, end)` is **taken** if it overlaps — by any amount — a booking slot of a non-`CANCELLED` booking or a court block; back-to-back ranges (one ends when the other starts) do not overlap. On today, a slot that has already started is taken.
- A slot is listed when at least `courts` courts are free in that exact `start`–`end`. `slots` are ordered by `start`, `courtIds` ascending, and `price` is the lowest slot price among those courts.

When `available` is `false`, `slots` is empty and `alternativeDays` lists nearby days that have room, searched in a **±7-day window clamped to today** — i.e. from `max(today, date−7)` to `date+7`, never in the past:
```json
{
  "requestedDate": "2026-06-08",
  "courtsRequested": 2,
  "available": false,
  "slots": [],
  "alternativeDays": [
    { "date": "2026-06-09", "freeSlotCount": 5 },
    { "date": "2026-06-10", "freeSlotCount": 8 }
  ]
}
```

`alternativeDays` excludes the requested date, is in date order, and `freeSlotCount` is the number of slots that day with at least `courts` free courts. If the requested date is today the window is today…today+7; if it is 3 days ahead, today…date+7. It is `[]` when no day in the window has room.

`GET /courts/3/availability?date=2026-06-08` — every slot of one court's day, flagged free or not:
```json
{
  "courtId": 3,
  "courtName": "Court 3",
  "date": "2026-06-08",
  "slots": [
    { "start": "07:00", "end": "08:00", "available": false },
    { "start": "08:00", "end": "09:00", "available": true }
  ]
}
```
Same slot rules as above, for this court only (any date, so the admin calendar can show past days — all their slots are unavailable). `slots` is `[]` if the court has no schedule or is closed that weekday. `date` is required (missing or malformed → `400`). `404` if the court does not exist or — for a CLIENT — is inactive.

---

## Bookings — `/api/v1/bookings`

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/bookings` | OWNER | All bookings of the active club. Query: `date`, `courtId`, `userId`, `status`, pagination |
| GET | `/me/bookings` | CLIENT | Own bookings in the active club (upcoming + history), paginated. Query: `status`, `from`, `to`, pagination |
| GET | `/bookings/{id}` | OWNER, CLIENT* | Single booking (*client: only own) |
| POST | `/bookings` | OWNER, CLIENT | Create. Client books for self; owner books manually for any client of the club |
| PATCH | `/bookings/{id}` | OWNER, CLIENT* | Reschedule: new date, slots and optionally court |
| DELETE | `/bookings/{id}` | OWNER, CLIENT* | Cancel and refund what it paid (min-notice rule applies to clients) |

A booking belongs to the club of its court, and these endpoints only work on the active club (`X-Club-Id`): a booking
or court of another club is `404`, for an OWNER too.

Create body:
```json
{
  "courtId": 3,
  "date": "2026-06-08",
  "slots": [ { "start": "07:00", "end": "08:00" } ],
  "clientId": 42,
  "paymentMethodId": 7
}
```
`courtId` is required: it is one of the `courtIds` the availability endpoint reported free for those slots. `clientId` is optional/ignored for CLIENT (taken from token) and required for OWNER manual booking. `paymentMethodId` is optional: one of the CLIENT's saved cards (see *Payment methods*), needed only when credits do not cover every slot (see *Paying a client booking* below); it is ignored for the OWNER. One booking covers one court with one or more consecutive slots. Returns `409` if any slot is no longer free on that court.

Create rules (`201` + the booking response below):
- Each slot must be one of the court's schedule slots for that weekday (same `start`/`end` as `GET /courts/{id}/availability` lists), and the slots must be consecutive (any order in the body). Otherwise `400` (e.g. `"12:00-13:00 is outside the schedule of court 3"`, `"Slots must be consecutive"`), also when the court has no schedule.
- A slot that has already started (or a past `date`) → `400`.
- A slot taken by a non-cancelled booking or a court block → `409` (`"07:00-08:00 is not available on court 3"`). Free/taken is the same computation as availability.
- Each slot's `price` is the schedule price at this moment (snapshot); `totalPrice` is their sum.
- `404` if the court does not exist in the active club — or, for a CLIENT, is inactive (an OWNER gets `400 "Court 3 is inactive"`) — or if an OWNER's `clientId` is not a client of the active club (`"Client 42 not found"`; checked before the inactive rule below). An OWNER without `clientId` → `400`.
- An OWNER booking for an **inactive** client (one removed with `DELETE /users/{id}`, see Users) → `400` (`"Client 42 is inactive"`); nothing is booked. Reactivate the client first with `PATCH /users/{id} { "active": true }`. This rule is checked before the slots, so it wins over a `409`.

Paying a client booking (CLIENT only) — **credit first, then money**:
- With `N` requested slots and a credit balance `B` in the court's club (see *Credits*; credits of another club never
  count), `k = min(B, N)` slots are paid with credits:
  **one** `CONSUMPTION` transaction of `-k` is written to the client's ledger (none when `k = 0`). Credits cover
  the earliest `k` slots.
- The other `N - k` slots are paid in money: the sum of their slot price snapshots (`slots[].price`) is charged to
  `paymentMethodId` through the payment gateway (test cards in *Payment methods*). A remainder priced `0.00` is
  not charged.
- Credits cover every slot → nothing is charged and `paymentMethodId` is not needed (if sent, it is ignored).
- A money remainder without `paymentMethodId` → `400` (`"paymentMethodId is required to pay the 2 slots not covered by credits"`).
- `paymentMethodId` that does not exist, was removed or belongs to another client → `404` (`"Payment method 7 not found"`).
- Charge declined → `402` (`"Payment declined: the booking was not made"`).
- **All or nothing:** on any error (`400`, `402`, `404`, `409`) nothing happens — no booking, no slot taken, no
  credit consumed, no money charged. The slot rules (`400`/`409`) are checked before the payment. Only on full
  success are the booking (with its per-slot price snapshots), the `CONSUMPTION` and the charge all made.
- The create response is the booking response below plus a `payment` object:
  ```json
  "payment": { "creditsUsed": 1, "slotsChargedInMoney": 1, "amountCharged": 16.00, "paymentMethodId": 7,
               "chargeReference": "ch_mock_3f1c…" }
  ```
  `creditsUsed` (integer, `k`), `slotsChargedInMoney` (integer, `N - k`), `amountCharged` (money, `0.00` when
  nothing was charged), `paymentMethodId` and `chargeReference` (the gateway's charge id) are `null` when nothing
  was charged. `payment` appears only in the `201` of a CLIENT's `POST /bookings`.
- **OWNER manual booking is unaffected:** a booking the OWNER makes for a `clientId` does not use the client's
  credits nor charge any card, and its response has no `payment`.

Booking response (also returned by `GET /bookings/{id}`, and as the items of the paginated lists):
```json
{
  "id": 5001,
  "courtId": 3,
  "courtName": "Court 3",
  "userId": 42,
  "userName": "Demo Client",
  "date": "2026-06-08",
  "status": "CONFIRMED",
  "totalPrice": 16.00,
  "createdAt": "2026-05-30T10:15:00Z",
  "slots": [ { "start": "07:00", "end": "08:00", "price": 16.00 } ]
}
```

`status`: `CONFIRMED`, `CANCELLED`, `COMPLETED`.

`refund` appears only on a booking whose cancellation refunded something (see *Cancel* below); it is absent
otherwise — on a confirmed booking, and on a cancelled one that had paid nothing:
```json
"refund": { "credits": 1, "amount": 16.00, "reference": "re_mock_9b2e…", "refundedAt": "2026-06-07T08:00:00Z" }
```
`credits` (integer, `0` when no credits were refunded), `amount` (money, `0.00` when no money was refunded),
`reference` (the gateway's refund id; `null` when no money was refunded), `refundedAt` (timestamp).

Each `slots[].price` is a snapshot of the court's slot price taken when the slot was booked; later schedule price changes never alter an existing booking. `totalPrice` is the sum of the slot prices. A cancelled booking is kept with status `CANCELLED`; only a `CONFIRMED` booking can be cancelled or rescheduled.

Listing and reading:
- `GET /bookings` (OWNER only; a CLIENT gets `403`): every client's bookings in the active club, filtered by any of `date`, `courtId`, `userId`, `status`.
- `GET /me/bookings` (CLIENT only; an OWNER gets `403`): only the caller's bookings **in the active club**, filtered by `status` and the inclusive date range `from`–`to`. A client of several clubs asks for each one.
- Both are paginated and sorted by `date` descending (most recent first) unless `sort` is given.
- `GET /bookings/{id}`: the OWNER reads any booking of the active club; a CLIENT reads only their own there — someone else's or another club's is `404`, the same as a missing one.

Cancel — `DELETE /bookings/{id}` → `200` + the booking response, now `CANCELLED` and with its `refund` when one
was made. The booking is kept with status `CANCELLED` and its slots become free again.
- **Refund:** cancelling gives back everything the booking paid (see *Paying a client booking*), whoever cancels:
  - credits it consumed → one `REFUND` transaction of `+creditsUsed` in the client's ledger, referencing the
    booking, so the balance goes back up (see *Credits*) in the club of the booking's court;
  - money it charged → the same amount is refunded to the card through the payment gateway, using the
    booking's charge reference;
  - a booking that paid nothing (an OWNER manual booking, or one whose slots were all priced `0.00` and had no
    credits) → nothing is refunded and the response has no `refund`.
- **All or nothing:** the status change, the `REFUND` transaction and the refund stored on the booking are
  written first and the gateway is called last, in one transaction. If the gateway fails → `502`
  (`"Refund failed: the booking was not cancelled"`) and nothing changes: the booking stays `CONFIRMED` and no
  credits are given back.
- **Minimum notice (CLIENT):** a client may cancel only until **24 hours** before the booking starts (its first slot; configurable as `app.booking.cancel-min-notice-hours`). Exactly 24 hours before is still allowed. Later → `409`:
  ```json
  { "timestamp": "2026-06-07T08:00:00Z", "status": 409, "error": "Conflict", "message": "Bookings can only be cancelled or changed at least 24 hours before they start", "path": "/api/v1/bookings/5001" }
  ```
- The OWNER may cancel at any time.
- Only a `CONFIRMED` booking can be cancelled → otherwise `409` (`"Booking 5001 is CANCELLED"`).
- `404` if the booking does not exist in the active club or — for a CLIENT — is not theirs.

Reschedule — `PATCH /bookings/{id}` → `200` + the booking response. Body (replaces date and slots; `courtId` optional, omitted keeps the current court):
```json
{
  "courtId": 3,
  "date": "2026-06-09",
  "slots": [ { "start": "18:00", "end": "19:00" } ]
}
```
- Same slot rules and errors as create (`400` past / outside the schedule / not consecutive, `409` taken). The booking's own current slots count as free, so it can be shifted onto times that overlap itself.
- A booking never changes club: a `courtId` of another club is `404` (`"Court 3 not found"`).
- The new slots are priced at the current schedule price (a new snapshot).
- Same minimum-notice rule as cancel for a CLIENT, measured on the booking's current start; same `CONFIRMED`-only and `404` rules.
- **Rescheduling never moves money.** For a booking paid in the app (a CLIENT's booking, see *Paying a client
  booking*), the new slots' `totalPrice` must equal what was originally paid — the booking's current
  `totalPrice`, covered by its credits plus its card charge. Otherwise → `400`
  (`"The new slots cost 33.00 but the booking paid 16.50: rescheduling cannot charge or refund money"`) and
  nothing changes; cancel and book again instead. An OWNER manual booking paid nothing, so this rule does not
  apply to it. The slot rules (`400`/`409`) are checked first.
- Status changes are not made with `PATCH`: cancel with `DELETE`.

---

## Court blocks (maintenance) — `/api/v1/courts/{id}/blocks`

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/courts/{id}/blocks` | OWNER | Blocks for a court. Query: `from`, `to` (optional) |
| POST | `/courts/{id}/blocks` | OWNER | Create. Body: `{ date, start, end, reason? }` |
| DELETE | `/court-blocks/{id}` | OWNER | Remove block |

Blocks remove the covered slots from availability: a slot that overlaps a block (even partly) is not
free. Every endpoint here is OWNER-only (a CLIENT gets `403`); clients only see the effect on availability.

A block covers one time range of one day on one court (`start`/`end` are local times on `date`):
```json
{ "id": 9, "courtId": 3, "date": "2026-06-08", "start": "07:00", "end": "09:00", "reason": "Mantenimiento" }
```
`reason` is optional (`null` when not given).

List — `GET /courts/3/blocks?from=2026-06-01&to=2026-06-30` → `200` + an array of blocks (not paginated):
- Sorted by `date`, then `start`. `from`/`to` are optional and inclusive; without them every block of the
  court is returned, past ones included. `from` after `to` → `400`.
- `404` if the court does not exist (active or inactive courts can both be blocked).

Create — `POST /courts/3/blocks` → `201` + the block:
```json
{ "date": "2026-06-08", "start": "07:00", "end": "09:00", "reason": "Mantenimiento" }
```
- `date`, `start` and `end` are required (`HH:mm`); `reason` max 255. Otherwise `400` with `fieldErrors`.
- `end` must be after `start` → otherwise `400` (`"Block end must be after its start"`).
- Not in the past: the block must end after now (server clock) → otherwise `400`
  (`"Block 07:00-09:00 on 2026-06-08 is in the past"`). A block that has already started but not ended
  is fine (it blocks the rest of the range).
- **Overlap policy:** a block may not cover a `CONFIRMED` booking of that court — cancel or reschedule the
  booking first. Otherwise `409` (`"Block 07:00-09:00 overlaps booking 5001 (08:00-09:00) on court 3"`).
  Overlapping another block is allowed. Cancelled bookings do not count.
- `404` if the court does not exist.

Remove — `DELETE /court-blocks/{id}` → `204`; the covered slots become free again (unless booked or
covered by another block). `404` if the block does not exist.

---

## Users / clients — `/api/v1/users`

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/users` | OWNER | List the clients of the active club. Query: `search`, pagination |
| GET | `/users/{id}` | OWNER | Single client |
| POST | `/users` | OWNER | Create client, or add an existing one to the active club. Body: `{ name, email, password, phone? }` |
| PATCH | `/users/{id}` | OWNER | Update client. Body: any of `{ name, email, phone, active }` |
| DELETE | `/users/{id}` | OWNER | Remove client from the active club |
| GET | `/users/{id}/bookings` | OWNER | A client's bookings in the active club |

Self profile edits go through `PATCH /auth/me` (see *Auth*) rather than `/users/{id}`.

Every endpoint here is OWNER-only (a CLIENT gets `403`) and works on **clients only**: an OWNER account
is never listed, and `GET`/`PATCH`/`DELETE /users/{id}` of an owner id is `404`, the same as an
unknown id.

A client has **one account** and is a member of one or more clubs. These endpoints only see the members of the active
club (`X-Club-Id`): a client of other clubs only is `404` (`"Client 42 not found"`).

Client response (`GET /users/{id}`, `POST`, `PATCH`, and the items of `GET /users`):
```json
{ "id": 42, "name": "Ana López", "email": "ana@padel.test", "phone": "600000000", "active": true }
```
`phone` is `null` when not given. `active: false` means the client was deactivated (see *Update*) or removed but kept
because it has history (see *Remove*); an inactive client cannot log in, in any club.

List — `GET /users?search=ana&page=0&size=20` → `200` + `PageResponse<Client>`:
- Active and inactive clients of the active club, sorted by `name` ascending unless `sort` is given.
- `search` (optional) matches clients whose name, email or phone contains it, ignoring case.

Create — `POST /users` → `201` + the client (new account) / `200` + the client (existing account added, or already a
member):
```json
{ "name": "Ana López", "email": "ana@padel.test", "password": "s3cret-pass", "phone": "600000000" }
```
- Same body and rules as `POST /auth/register`: `name` required, not blank, max 200; `email` required,
  a valid email; `password` required, 8–72 characters (the owner hands it to the client); `phone`
  optional, max 30. Otherwise `400` with `fieldErrors`.
- The account is always a `CLIENT` and starts active, whatever else the body contains. It is a member of the active
  club only.
- Emails are stored trimmed and lower-cased.
- **The email already belongs to a client** → that client is added to the active club and returned (`200`). The account
  is left **unchanged**: the `name`, `password` and `phone` sent are ignored, and an inactive account stays inactive
  (check `active` in the response). If they are already a member, nothing changes.
- The email belongs to an OWNER → `409` (`"Email owner@padel.test is already registered"`).

Update — `PATCH /users/{id}` → `200` + the client. Only the fields present change:
```json
{ "phone": "611111111" }
```
- `name` must not be blank (max 200), `email` must be a valid email, `phone` max 30 (`""` clears it),
  `active: true` reactivates a removed client. Otherwise `400` with `fieldErrors`.
- **The change is account-wide:** `name`, `email`, `phone` and `active` are shared by all the client's clubs, so
  `active: false` stops them logging in everywhere. Only the lookup is about the active club.
- Changing `email` to one another user already has → `409` (`"Email ana@padel.test is already registered"`). Keeping the
  client's own email is fine.
- The password and the role cannot be changed here.

Remove — `DELETE /users/{id}` → `204`. It removes the client from the active club; the first rule that applies wins:
1. Not a client of the active club → `404`.
2. Has upcoming bookings in this club (`CONFIRMED` and not started yet) → `409`
   (`"Client 42 has upcoming bookings in this club: cancel them first"`) and nothing changes.
3. Also a member of other clubs → only the membership of this club is removed. The account stays as it was, with its
   past bookings and any credits here, which count again if they are added back.
4. This is their last club and they have any history in any club (bookings of any status, saved cards — removed ones
   too — or credit transactions) → **soft-deleted**, like courts: the account becomes `active: false`, everything is
   kept and they stay a member, so `PATCH { "active": true }` reactivates them. Removing an already inactive client is
   also `204`.
5. Otherwise the account is deleted for good.

A client's bookings — `GET /users/{id}/bookings?page=0&size=20` → `200` + `PageResponse<Booking>` (items are
the booking response of *Bookings*):
- Every booking of that client in the active club, any status (`CONFIRMED`, `CANCELLED`, `COMPLETED`), also for an inactive client.
- Most recent first (`date` desc, then `id` desc) unless `sort` is given — the same order as `GET /bookings`.
- `404` if the id is not a client of the active club (`"Client 7 not found"`); a CLIENT gets `403`.

---

## Dashboard — `/api/v1/dashboard`

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/dashboard/summary` | OWNER | Today's snapshot: active courts, bookings today and in the next 7 days, today's occupancy and revenue |

Summary — `GET /dashboard/summary` → `200`. Every figure is about the active club (`X-Club-Id`). No query parameters; a CLIENT gets `403`.
```json
{
  "date": "2026-06-08",
  "activeCourts": 4,
  "bookingsToday": 12,
  "upcomingBookings": 37,
  "occupancyRate": 41.7,
  "revenueToday": 192.00
}
```
- `date` (date): today by the server clock — the day the "today" figures refer to.
- `activeCourts` (integer): courts of the active club with `active = true`.
- `bookingsToday` (integer): `CONFIRMED` bookings dated today, on any court of the club, whether their slots have started or not.
- `upcomingBookings` (integer): `CONFIRMED` bookings dated in the next 7 days — tomorrow through today + 7
  (today is `bookingsToday`).
- `occupancyRate` (number, percentage `0`–`100`, one decimal): share of today's bookable slots on active courts
  taken by a booking. Bookable slots are the court's schedule slots for today (the grid of
  `GET /courts/{id}/availability`) minus those covered by a court block; a court without a schedule adds none.
  A slot is taken by a non-cancelled booking, the same rule as availability. `0` when nothing is bookable today.
- `revenueToday` (money): sum of the slot price snapshots (`slots[].price`) of today's `CONFIRMED` bookings.

---

## Stats — `/api/v1/stats`

Aggregated occupancy for the OWNER panel. OWNER only (a CLIENT gets `403`).

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/stats/occupancy?from=&to=&groupBy=day\|month[&courtId=]` | OWNER | Occupancy per day or month over a date range |
| GET | `/stats/occupancy/day?date=` | OWNER | Occupancy of one day, slot by slot, court by court |

**Occupancy** = booked slots / available slots, where **available slots** = schedule slots − slots covered by a
court block (the same slot rules as *Availability*: each weekday's opening ranges split into `slotMinutes` slots,
a trailing remainder is not a slot, a slot is blocked if a block overlaps it by any amount). **Booked slots**
are the booking slots of non-`CANCELLED` bookings; cancelled bookings never count. Unlike availability, stats do
not depend on the clock: a past slot still counts as available.

> **Limitation — schedules are not versioned.** Availability of past (and future) dates is always computed with
> each court's **current** schedule. After a schedule change, historical availability is recalculated with the
> new opening hours, so `bookedSlots` can exceed `availableSlots` for an old period; `occupancy` is then capped at
> `1.0`. A court without a schedule has `0` available slots.

`GET /stats/occupancy?from=2026-11-01&to=2026-11-03&groupBy=day`
```json
{
  "groupBy": "day",
  "from": "2026-11-01",
  "to": "2026-11-03",
  "items": [
    { "period": "2026-11-01", "availableSlots": 60, "bookedSlots": 23, "occupancy": 0.383 },
    { "period": "2026-11-02", "availableSlots": 56, "bookedSlots": 0, "occupancy": 0.0 },
    { "period": "2026-11-03", "availableSlots": 0, "bookedSlots": 0, "occupancy": 0.0 }
  ]
}
```

- `from`, `to` (required, `YYYY-MM-DD`): inclusive range. `from > to` → `400`; a range longer than 24 months
  (`to` after `from + 24 months − 1 day`) → `400`.
- `groupBy` (required): `day` or `month`; anything else → `400`. `period` is `YYYY-MM-DD` for `day` and `YYYY-MM`
  for `month`. With `month`, the first and last months only count the days inside `from`–`to`.
- `courtId` (optional): that court only (active or inactive); unknown → `404`. Without it, every **active** court is
  aggregated (bookings of inactive courts are not counted).
- **Every period of the range appears, in order, zeros included.** `occupancy` = `bookedSlots / availableSlots`
  rounded to 3 decimals (half up), `0.0` when `availableSlots` is `0`, at most `1.0`.
- Missing or malformed parameters → `400`.

`GET /stats/occupancy/day?date=2026-11-02`
```json
{
  "date": "2026-11-02",
  "totalAvailable": 60,
  "totalBooked": 23,
  "slots": [
    {
      "start": "08:00", "end": "09:00", "openCourts": 2, "bookedCourts": 1,
      "courts": [
        { "courtId": 1, "name": "PC-01", "status": "BOOKED" },
        { "courtId": 2, "name": "PC-02", "status": "FREE" },
        { "courtId": 3, "name": "PE-03", "status": "BLOCKED" },
        { "courtId": 4, "name": "PE-04", "status": "CLOSED" }
      ]
    }
  ]
}
```

- Every **active** court is listed in every slot (by court id); a court without a schedule is `CLOSED` everywhere.
- `slots` are the **union of all courts' slot boundaries** that day: every start and end of every court's schedule
  slots, in order; each pair of consecutive boundaries is a row, and rows where no court has a slot are left out.
  Courts with different opening ranges or slot lengths are therefore comparable row by row.
- A court's `status` in a row is that of the schedule slot containing it: `CLOSED` (no slot there), `BLOCKED` (a
  block overlaps the slot), `BOOKED` (a non-cancelled booking overlaps it) or `FREE`.
- `openCourts` = courts `FREE` or `BOOKED` in that row (available); `bookedCourts` = courts `BOOKED`.
- `totalAvailable` / `totalBooked` count each court's **own** slots once (not rows), with the rules of
  `/stats/occupancy`, so a 90-minute slot split into two rows still counts as one.
- `date` is required (missing or malformed → `400`); any date, past or future.

---

## Credit packs — `/api/v1/credit-packs`

Prepaid packs of reservations each club offers; these endpoints are about the active club (`X-Club-Id`). Every club has
exactly four packs, one per size
(`5`, `10`, `15` and `20` reservations); the owner only sets their prices. Packs cannot be created or
deleted. Listing is open to OWNER and CLIENT (a client lists the packs to buy one, see *Credits*); changing a
price is OWNER-only (a CLIENT gets `403`).

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/credit-packs` | OWNER, CLIENT | The four packs of the active club, by size |
| PATCH | `/credit-packs/{id}` | OWNER | Update a pack's price. Body: `{ price }` |

CreditPack:
```json
{ "id": 2, "size": 10, "price": 140.00 }
```
- `size` (integer): number of reservations in the pack — one of `5`, `10`, `15`, `20`. Read-only.
- `price` (money): total price of the pack, EUR, `>= 0` with at most 2 decimals (`DECIMAL(8,2)`).

The packs start with these prices (the price per reservation goes down as the pack grows):

| size | price | per reservation |
|---|---|---|
| 5 | 75.00 | 15.00 |
| 10 | 140.00 | 14.00 |
| 15 | 195.00 | 13.00 |
| 20 | 240.00 | 12.00 |

List — `GET /credit-packs` → `200` + an array of the four packs (not paginated), sorted by `size`.

Update price — `PATCH /credit-packs/2` → `200` + the updated pack:
```json
{ "price": 130.00 }
```
- `price` is required, `>= 0`, at most 2 decimals and at most `999999.99`; otherwise `400` with `fieldErrors`.
- Only the price changes; any other field in the body (e.g. `size`) is ignored.
- `404` if the pack does not exist in the active club.

---

## Payment methods — `/api/v1/payment-methods`

Cards a client saves to pay later (e.g. for credit packs). Every endpoint is CLIENT-only and works on
the caller's own methods: an OWNER gets `403`, an anonymous caller `401`.

**Card data is never stored.** On create, the card goes to the payment gateway, which tokenises it; the
API stores only the brand, the last 4 digits, the expiry, the gateway token and the `default`/`active`
flags. The full card number (PAN) is never persisted, logged or returned, and neither is the token.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/payment-methods` | CLIENT | The caller's saved methods |
| POST | `/payment-methods` | CLIENT | Add a card. Body: `{ cardNumber, expiry, holder }` |
| PATCH | `/payment-methods/{id}` | CLIENT | Make it the default. Body: `{ "default": true }` |
| DELETE | `/payment-methods/{id}` | CLIENT | Remove it |

PaymentMethod:
```json
{ "id": 7, "brand": "VISA", "last4": "4242", "expiry": "2028-12", "default": true }
```
- `brand`: `VISA`, `MASTERCARD`, `AMEX` or `OTHER`, derived from the card number.
- `last4`: last 4 digits of the card number.
- `expiry`: expiry month, `YYYY-MM`.
- `default` (boolean): the method used unless another is chosen. A client has at most one default.

List — `GET /payment-methods` → `200` + an array of the caller's methods (not paginated), the default
first, then in the order they were added. Removed methods are not listed.

Add — `POST /payment-methods` → `201` + the new method:
```json
{ "cardNumber": "4242 4242 4242 4242", "expiry": "2028-12", "holder": "Ana López" }
```
- `cardNumber`: required, digits (spaces and dashes are ignored), 13–19 digits, valid Luhn checksum.
  Otherwise `400` (`"Invalid card number"`); the number is never echoed back in the error.
- `expiry`: required, `YYYY-MM`, not before the current month (`400` `"Card expired"`).
- `holder`: required, max 100 characters. It is passed to the gateway and not stored.
- Missing fields → `400` with `fieldErrors`; a malformed `expiry` → `400`.
- The client's first method becomes the default; later ones do not.

Make default — `PATCH /payment-methods/7` with `{ "default": true }` → `200` + the method. The
client's previous default stops being the default. Only `true` is accepted; `false` or a missing
`default` → `400` (`"Only {"default": true} is supported"`): to change the default, make another method
the default.

Remove — `DELETE /payment-methods/7` → `204`. The method is no longer listed or usable; if it was the
default, the client has no default until they choose one.

`404` (`"Payment method 7 not found"`) for an id that does not exist, belongs to another client or was
removed.

### Payment gateway (mocked)

The gateway is mocked: no network calls and no real money. It tokenises cards as above, charges a
token an amount (`APPROVED` or `DECLINED`) and refunds a previous charge (by its `ch_mock_…` reference) an
amount; a refund always succeeds and returns a `re_mock_…` reference. Test cards:

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | VISA, charges approved |
| `5555 5555 5555 4444` | MASTERCARD, charges approved |
| `4000 0000 0002 0000` | VISA; any card ending in `0000` is **declined** on charge |
| `4242 4242 4242 4241` | Rejected on add: fails the Luhn check |


---

## Credits — `/api/v1/credit`

A client buys a credit pack (see *Credit packs*) with one of their saved cards (see *Payment methods*)
and gets credits: **1 credit = 1 prepaid reservation**. Credits never expire.

**Credits belong to one club.** They are bought from a club's packs, only pay for courts of that club, and a refund goes
back to the club of the booking's court. A client of several clubs has a separate balance and history in each; these
endpoints are about the active one (`X-Club-Id`).

Credits are a ledger of transactions: a `PURCHASE` adds the pack's `size`; a `CONSUMPTION` subtracts the
credits a client's booking used (see *Paying a client booking* under Bookings); a `REFUND` gives them back when
that booking is cancelled (see *Cancel* under Bookings). The balance is the sum of the client's transactions in the club. Every endpoint here is CLIENT-only and works on the caller's own credits: an
OWNER gets `403`, an anonymous caller `401`.

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/credit/purchases` | CLIENT | Buy a pack. Body: `{ packId, paymentMethodId }` |
| GET | `/credit/balance` | CLIENT | The caller's current balance in the active club |
| GET | `/credit/transactions` | CLIENT | The caller's transactions in the active club, paginated |

CreditTransaction:
```json
{ "id": 31, "type": "PURCHASE", "credits": 10, "amount": 140.00, "packSize": 10, "paymentMethodId": 7,
  "createdAt": "2026-06-08T10:15:00Z" }
```
- `type`: `PURCHASE`, `CONSUMPTION` or `REFUND`.
- `credits` (integer): change in the balance, in reservations — positive for a purchase (`+packSize`) and a
  refund (`+` the credits the cancelled booking had consumed), negative for a consumption.
- `amount` (money): what was charged to the card for a purchase (the pack's price at that moment);
  `null` for a consumption or a refund.
- `packSize` (integer): the size of the pack bought; `null` for a consumption or a refund.
- `paymentMethodId`: the card charged for a purchase; `null` for a consumption or a refund.
- `createdAt` (timestamp): when it happened.

Buy — `POST /credit/purchases` → `201`:
```json
{ "packId": 2, "paymentMethodId": 7 }
```
```json
{ "balance": 15, "transaction": { "id": 31, "type": "PURCHASE", "credits": 10, "amount": 140.00,
  "packSize": 10, "paymentMethodId": 7, "createdAt": "2026-06-08T10:15:00Z" } }
```
- The pack's current price is charged to the card through the payment gateway. If the charge is
  approved, a `PURCHASE` transaction adds `packSize` credits and the response has the new `balance` and
  that transaction. A pack priced `0.00` is not charged; its credits are added directly.
- Charge declined → `402` (`"Payment declined: no credits were added"`) and nothing changes.
- `packId` and `paymentMethodId` are required → otherwise `400` with `fieldErrors`.
- `404` if the pack does not exist in the active club (`"Credit pack 2 not found"`) or the payment method does not exist, was
  removed or belongs to another client (`"Payment method 7 not found"`).

Balance — `GET /credit/balance` → `200`:
```json
{ "balance": 15 }
```
`0` for a client who never bought credits in that club.

Transactions — `GET /credit/transactions?page=0&size=20` → `200` + `PageResponse<CreditTransaction>`,
most recent first (`createdAt` then `id`, descending), refunds included. The order is fixed; `sort` is ignored.

---

## Out of MVP scope (future resources)

Optional features would add their own resources without changing the above: `/payments`, `/reviews`, `/notifications`. The contract is designed so these extend rather than break it.
