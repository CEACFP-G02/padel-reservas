# Capturas automáticas para la memoria

Screenshots of the owner panel (`web/`, Playwright) and the client app (`mobile/`, Maestro), regenerated with
two commands. Output:

- `docs/screenshots/web/CAP-01…08-<slug>.png` — 1440×900 viewport, device scale factor 2 (2880×1800 px), light
  theme, `es-ES` locale, `Europe/Madrid` time zone.
- `docs/screenshots/mobile/CAP-09…15-<slug>.png` — the emulator's native resolution.

## Prerequisites

The scripts do not start anything; they expect:

| What | Where |
|---|---|
| Backend with the demo history seeded (`APP_SEED_DEMO=true`, see `backend/README.md`) | http://localhost:8080 |
| Owner panel (`cd web && npm start`) | http://localhost:4200 |
| Android emulator with the app installed (`com.g02.padelreservas`) | `adb devices` |
| Playwright browser (once): `cd web && npx playwright install chromium` | |
| Maestro CLI: `curl -Ls "https://get.maestro.mobile.dev" \| bash` | `~/.maestro/bin` |

## Credentials

Never committed. Set them as env vars, or copy `scripts/screenshots/.env.example` to `scripts/screenshots/.env`
(gitignored). Env vars already set win over the file.

| Variable | Used by |
|---|---|
| `OWNER_EMAIL` / `OWNER_PASSWORD` | web (OWNER account) |
| `CLIENT_EMAIL` / `CLIENT_PASSWORD` | mobile (CLIENT account) |
| `API_URL` (optional, default `http://localhost:8080/api/v1`) | mobile, to choose the dates to search |

## Run

```bash
# Owner panel: logs in once through the UI, reuses the session, one spec per capture.
cd web && npm run screenshots

# Only if CAP-11 finds no full day (an empty calendar ahead): blocks the first two courts for a whole day
# 20 days ahead through the owner UI. Skips itself when those blocks already exist.
cd web && npm run screenshots:prepare

# Mobile app: runs mobile/maestro/CAP-*.yaml in order and moves the PNGs to docs/screenshots/mobile/.
mobile/maestro/run-all.sh
```

## Captures and the data they need

| # | Capture | Notes |
|---|---|---|
| CAP-01 | Login | Email filled, password masked, before submit. |
| CAP-02 | Dashboard | Waits for both occupancy charts. |
| CAP-03 | Pistas | Edit dialog of the first court. |
| CAP-04 | Horario y precio | Tuesday popover of the first court with a schedule. |
| CAP-05 | Calendario de ocupación | Today, or the latest of the previous 30 days with bookings; first booked slot expanded. |
| CAP-06 | Clientes | Edit dialog of the first client. |
| CAP-07 | Bloqueos | If there are no upcoming blocks, creates one through the UI (21+ days ahead, 10:00–12:00, "Mantenimiento del césped") and leaves it as demo data. |
| CAP-08 | Packs de crédito | |
| CAP-09 | Login | Clears the app state, fills the email, then logs in for the next flows. |
| CAP-10 | Disponibilidad | First day from tomorrow with free slots (asked to the API by `run-all.sh`). |
| CAP-11 | Días cercanos | First day/number of courts with no room that still proposes nearby days (found through the API). With an empty calendar ahead there is none (5 courts, the app asks for at most 4): run `npm run screenshots:prepare` first. |
| CAP-12 | Confirmación de reserva | Opens the confirm phase of the booking modal and cancels it. |
| CAP-13 | Mis reservas | If there are no upcoming bookings, books the first free slot of the CAP-10 day first. |
| CAP-14 | Monedero | Balance and pack list. |
| CAP-15 | Mis tarjetas | If there are no cards, adds the test card 4242 4242 4242 4242, 2030-12. |
