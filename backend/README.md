# padel-backend — REST API

## Demo en línea

- **Panel del propietario:** https://padel-reservas-g02.web.app — `owner@padel.test` / `Owner1234!`
- **App móvil (APK Android):** https://padel-reservas-g02.web.app/padel-reservas.apk — `maria.cliente@padel.test` / `Owner1234!` (Android pedirá permitir la instalación de orígenes desconocidos)

Spring Boot 3.3 REST API (Java 21, Maven) for padel-reservas. It serves the admin panel
(`../web`, OWNER) and the client app (`../mobile`, CLIENT) under `/api/v1`. The contract is
specified in `../docs/api.md`, the single source of truth for every endpoint and DTO.

## Requirements

- JDK 21
- PostgreSQL 14+ (local install or Docker)
- Docker, to run the tests: `FlywayPostgresIntegrationTest` starts a throwaway PostgreSQL with
  Testcontainers

Maven itself is not required: use the bundled wrapper (`./mvnw`).

## Run

```bash
# 1. Start a local PostgreSQL (matches the defaults in application.yml)
docker run -d --name padel-db -p 5432:5432 \
  -e POSTGRES_DB=padel -e POSTGRES_USER=padel -e POSTGRES_PASSWORD=padel postgres:16-alpine

# 2. Run the API → http://localhost:8080 (Swagger UI at /swagger-ui.html)
./mvnw spring-boot:run

# Tests (JUnit 5 + Mockito)
./mvnw test

# Package
./mvnw package   # → target/padel-backend-0.0.1-SNAPSHOT.jar
```

Flyway applies the migrations on startup; Hibernate only validates the schema (`ddl-auto=validate`):

- `V1`–`V7` — SQL, in `src/main/resources/db/migration` (`V1__init.sql` … `V7__booking_payment.sql`: initial
  schema, API alignment, booking-slot price snapshot, credit packs, payment methods, credit ledger, booking payment).
- `V8`–`V9` — Java (`BaseJavaMigration`), in `src/main/java/db/migration`: `V8__booking_refund` (refunds on
  cancellation) and `V9__club` (clubs and memberships; seeds the clubs Barcelona, the default, and Valencia).

Never edit an applied migration — add a new `V<n>__<description>` (SQL, or Java when it must look up
constraint names) instead.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/padel` | JDBC URL |
| `DB_USER` / `DB_PASSWORD` | `padel` / `padel` | DB credentials |
| `JWT_SECRET` | dev-only key | Base64 HMAC key (≥ 256 bits) — always override outside local dev |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200,http://localhost:5173,http://localhost:3000` | Allowed browser origins |
| `APP_SEED_DEMO` | `false` | Demo history seeder (below) — never enable in production |

### Demo history (demos only)

To have 24 months of realistic occupancy for the statistics, start the API once with the seeder enabled:
`APP_SEED_DEMO=true ./mvnw spring-boot:run` (or `-Dspring-boot.run.arguments=--app.seed-demo=true`). On startup it
creates the client `demo@padel.test` if missing (random password, not meant to log in) and books, for every day
from 24 months ago to yesterday, free slots of every active court with a schedule as CONFIRMED one-slot bookings
at the schedule price — busier in spring and autumn, quieter in July–August and December, peaking 18:00–22:00 and
at weekends. Blocks and existing bookings are respected, so it never creates conflicts, and it is idempotent: if the
demo client already has bookings it does nothing. It logs how many bookings it created. It is off by default and
**must never be enabled in production** (it writes fake bookings into the real database); turn it off again after
the first run.

## Despliegue

El backend se despliega en **Cloud Run** (servicio `padel-api`, región `europe-west1`, proyecto `depistage`),
construido desde el código fuente (`gcloud run deploy --source`), y usa **Cloud SQL** (instancia `padel-db`,
PostgreSQL 16, base de datos `padel`) a través del Cloud SQL socket factory. Desde la raíz del repositorio, con
`deploy/config.sh` relleno (ver [`deploy/README.md`](../deploy/README.md)):

```bash
bash deploy/deploy-backend.sh
```

El script conecta la instancia (`--add-cloudsql-instances depistage:europe-west1:padel-db`), permite el acceso
público (`--allow-unauthenticated`) y fija estas variables de entorno, con valores tomados de `deploy/config.sh`:

| Variable | Valor |
|---|---|
| `DB_URL` | `jdbc:postgresql:///padel?cloudSqlInstance=depistage:europe-west1:padel-db&socketFactory=com.google.cloud.sql.postgres.SocketFactory` |
| `DB_USER` / `DB_PASSWORD` | usuario y contraseña de Cloud SQL (`DB_USER`, `DB_PASSWORD`) |
| `JWT_SECRET` | `JWT_SECRET` (clave HMAC en Base64, ≥ 256 bits) |
| `CORS_ALLOWED_ORIGINS` | `https://padel-reservas-g02.web.app,http://localhost` (panel + WebView de la APK) |

Al terminar imprime la URL del servicio: **https://padel-api-637962699210.europe-west1.run.app** (API en `/api/v1`). Flyway crea y migra el esquema en el
primer arranque.

## Structure

Package by feature, layered within, with an explicit use-case layer:
`Controller → usecase/<UseCase> → Repository`, DTOs (`dto/`) separate from JPA entities.

```
src/main/java/com/g02/padel/
├── PadelApplication.java
├── auth/          login, register, refresh, current user
├── user/          clients (OWNER management)
├── club/          clubs and client memberships
├── court/         courts
├── schedule/      per-court schedule + opening hours
├── availability/  computed free slots (schedule − bookings − blocks)
├── booking/       bookings + booking slots
├── courtblock/    maintenance blocks
├── stats/         owner occupancy statistics
├── demo/          demo history seeder (off by default)
├── dashboard/     OWNER summary
└── shared/        config/, security/, exception/, enums/, web/ (cross-cutting)
```

Each feature folder has its own `README.md` listing its use cases and endpoints.
