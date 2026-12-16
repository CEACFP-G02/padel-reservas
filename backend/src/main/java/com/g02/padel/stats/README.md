# stats

Owner occupancy statistics. Read-only; no own entity. Reuses `CourtDaySlotCalculator` (slot grid and
clock-independent slot states) and adds one grouped query, `BookedSlotsRepository` (booked slots per date of
non-cancelled bookings).

Base path: `/api/v1/stats` — role `OWNER`.

| Use case | Class | Endpoint |
|---|---|---|
| Get occupancy stats | `GetOccupancyStats` | `GET /occupancy?from=&to=&groupBy=day\|month[&courtId=]` |
| Get day occupancy | `GetDayOccupancy` | `GET /occupancy/day?date=` |

`occupancy = booked slots / available slots`, `available = schedule slots − blocked slots`. Available slots over a
range are computed arithmetically (slots per weekday × number of that weekday in the period, minus the slots of
blocked days), never slot by slot. Schedules are not versioned: past periods use the court's current schedule.

Contract details: `docs/api.md`.
