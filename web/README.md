# padel-web — admin panel

## Demo en línea

- **Panel del propietario:** https://padel-reservas-g02.web.app — `owner@padel.test` / `Owner1234!`
- **App móvil (APK Android):** https://padel-reservas-g02.web.app/padel-reservas.apk — `maria.cliente@padel.test` / `Owner1234!` (Android pedirá permitir la instalación de orígenes desconocidos)

Angular admin panel for the **OWNER** actor of padel-reservas. It talks to the REST API in
`../backend` (`/api/v1`). The API contract is specified in `docs/api.md`.

## Run

```bash
npm install
npm start          # ng serve → http://localhost:4200
npm test           # Vitest (ng test)
npm run test:ci    # single run, no watch (used by CI)
npm run build
```

The API base URL is set in `src/environments/environment*.ts` (`apiBaseUrl`): `npm start` uses
`environment.development.ts` (`http://localhost:8080/api/v1`); the production build (`npm run build`) uses
`environment.prod.ts` (`https://padel-api-637962699210.europe-west1.run.app/api/v1`).

## Despliegue

El panel se publica en **Firebase Hosting**, sitio `padel-reservas-g02` (proyecto `depistage`):
**https://padel-reservas-g02.web.app**. Desde la raíz del repositorio:

```bash
bash deploy/deploy-web.sh
```

El script ejecuta `npm ci`, `ng build --configuration production` y `firebase deploy --only hosting`. El sitio y la
carpeta publicada (`dist/padel-web/browser`, con reescritura de todas las rutas a `index.html`) se definen en
`firebase.json`. La build de producción sustituye `environment.ts` por `environment.prod.ts`, así que el panel
desplegado llama a la API de Cloud Run: `https://padel-api-637962699210.europe-west1.run.app/api/v1`.

## Stack

| Choice | How |
|---|---|
| Angular 22, 100 % standalone | No NgModules; `bootstrapApplication` + `app.config.ts`. |
| Zoneless | `provideZonelessChangeDetection()` in `app.config.ts`; `zone.js` is not installed or polyfilled. Change detection is driven by signals, inputs and events. Don't rely on zone-patched async APIs to refresh the view. |
| Signals for state | Facades keep private `signal()`s and expose read-only signals / `computed()`. Pages read them in templates. Route params come in as signal `input()`s (`withComponentInputBinding`) and `effect()`s react to them. |
| Angular Material (M3) | Added with `ng add @angular/material` (azure-blue theme, Roboto typography). Shell = `mat-sidenav` + `mat-toolbar`; lists use `mat-table`; forms use `mat-form-field`/`mat-datepicker`; create/edit uses `mat-dialog`; feedback uses `mat-snackbar`. |
| HTTP | `provideHttpClient(withInterceptors([jwtInterceptor, clubInterceptor]))`, typed `HttpClient` calls. |
| Tests | Vitest via `@angular/build:unit-test` (the Angular CLI default). |

## Structure

```
src/app/
├── app.config.ts / app.routes.ts   providers + top-level lazy routes
├── core/                           app-wide singletons
│   └── auth/
│       ├── auth.facade.ts          auth use cases (login, refreshToken, loadCurrentUser, logout) + session signals: accessToken, currentUser, role, isOwner
│       ├── jwt.interceptor.ts      functional interceptor: Authorization: Bearer <token>; on 401 refreshes once and retries
│       ├── owner.guard.ts          functional CanActivate: role OWNER, else /login?returnUrl=…
│       └── token-storage.ts        localStorage + JWT payload decoding
│   └── club/
│       ├── active-club.store.ts    the owner's clubs + the active one (localStorage padel.activeClubId; first active club as fallback)
│       ├── club.facade.ts          club use cases (loadClubs, select, createClub, updateClub); writes reload the list
│       ├── club.interceptor.ts     X-Club-Id: <active club> on API requests (registered after jwtInterceptor)
│       └── club-switch.ts          whenClubSwitches(reset): facades forget state cached for the previous club
├── shared/
│   ├── models/                     interfaces + enums mirroring the API DTOs (Role, CourtType, BookingStatus, …)
│   ├── ui/shell, ui/nav-list       authenticated layout and side navigation
│   └── util/                       todo() stub marker, toIsoDate(), toHttpParams()
├── testing/                        spec helpers (setUpHttp, pageOf, fixtures)
└── features/<feature>/
    ├── <feature>.api.ts            typed HttpClient calls to the REST endpoints
    ├── <feature>.facade.ts         ONE method per OWNER use case; state in signals
    ├── <feature>.facade.spec.ts    stub spec (it.todo per use case)
    ├── <feature>.routes.ts         lazy child routes (loadComponent)
    └── pages/                      standalone Material page/dialog components
```

**Dependency rule:** `page → facade → api → HttpClient`. Components never inject an `*Api`
service. Facades are the only place that changes feature state.

## Routes

`/login` is public. Everything else renders inside the shell, behind `ownerGuard`. `/`
redirects to `/dashboard`.

**Active club.** Every scoped request carries `X-Club-Id` (the club chosen in the top bar). The shell loads
`GET /clubs` (owners see every club) and shows pages once a club is known. Switching club re-creates the page
on screen, or goes to `/dashboard` when the url names an id of the previous club.

| Path | Feature |
|---|---|
| `/dashboard` | dashboard |
| `/availability` | availability (calendar + occupancy grid) |
| `/bookings`, `/bookings/:id` | booking |
| `/courts`, `/courts/:id` | court |
| `/courts/:courtId/schedule` | schedule |
| `/courts/:courtId/blocks` | courtblock |
| `/clients`, `/clients/:id` | user |
| `/clubs` | club (list, create, edit) |

## Use cases (OWNER) → facade methods

Each facade method maps 1:1 to a use case of the OWNER actor in the T3 use-case diagram.

| Feature | Facade | Methods | Endpoints |
|---|---|---|---|
| auth | `AuthFacade` (core, via `AuthApi`) | `login` (OWNER only), `refreshToken`, `loadCurrentUser`, `updateProfile`, `logout`; signals `currentUser`, `role`, `isOwner` | `POST /auth/login`, `POST /auth/refresh`, `GET`/`PATCH /auth/me` |
| court | `CourtFacade` | `listCourts`, `getCourt`, `createCourt`, `updateCourt`, `deactivateCourt` | `GET /courts` (paged), `GET /courts/{id}`, `POST /courts`, `PATCH /courts/{id}`, `DELETE /courts/{id}` |
| schedule | `ScheduleFacade` | `getSchedule`, `updateSchedule` | `GET`/`PUT /courts/{id}/schedule` |
| booking | `BookingFacade` | `listBookings`, `getBooking`, `createBooking` (manual), `cancelBooking`, `rescheduleBooking` | `GET /bookings` (paged), `GET /bookings/{id}`, `POST /bookings`, `DELETE /bookings/{id}`, `PATCH /bookings/{id}` |
| availability | `AvailabilityFacade` | `getCourtDayAvailability` | `GET /courts/{id}/availability` (`AvailabilityApi.search` wraps `GET /availability`) |
| courtblock | `CourtBlockFacade` | `listBlocks`, `createBlock`, `removeBlock` | `GET`/`POST /courts/{id}/blocks`, `DELETE /court-blocks/{id}` |
| user | `UserFacade` | `listClients`, `getClient`, `createClient`, `updateClient`, `deleteClient`, `listClientBookings` | `GET /users` (paged), `GET /users/{id}`, `POST /users`, `PATCH /users/{id}`, `DELETE /users/{id}`, `GET /users/{id}/bookings` (paged) |
| dashboard | `DashboardFacade` | `getDashboardSummary` | `GET /dashboard/summary` |
| club | `ClubFacade` (core, via `ClubApi`) | `loadClubs`, `select`, `createClub`, `updateClub`; signals `clubs`, `activeClubId`, `activeClub` | `GET /clubs`, `POST /clubs`, `PATCH /clubs/{id}` |

Paginated lists come back as `PageResponse<T>` (`content`, `page`, `size`, `totalElements`, `totalPages`) and
take `page`/`size`/`sort`; list facades keep the metadata in a `page` signal for `mat-paginator`. Times are `HH:mm`.
