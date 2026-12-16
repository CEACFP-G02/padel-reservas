# padel-reservas

## Demo en línea

- **Panel del propietario:** https://padel-reservas-g02.web.app — `owner@padel.test` / `Owner1234!`
- **App móvil (APK Android):** https://padel-reservas-g02.web.app/padel-reservas.apk — `maria.cliente@padel.test` / `Owner1234!` (Android pedirá permitir la instalación de orígenes desconocidos)
Sistema de reserva de pistas de pádel: API REST, panel web y app móvil. Proyecto DAM · G02.

## Componentes

| Carpeta | Qué es | Stack | Cómo instalar y ejecutar |
|---|---|---|---|
| [`backend/`](backend/) | API REST | Java 21, Spring Boot 3.3, PostgreSQL, Flyway | [backend/README.md](backend/README.md) |
| [`web/`](web/) | Panel de administración (rol `OWNER`) | Angular (standalone, zoneless, signals), Angular Material | [web/README.md](web/README.md) |
| [`mobile/`](mobile/) | App de cliente (rol `CLIENT`) | Ionic + Angular, Capacitor | [mobile/README.md](mobile/README.md) |
| [`docs/`](docs/) | Documentación | — | [docs/api.md](docs/api.md) — contrato de la API (fuente de verdad) |

## Arranque rápido

```bash
# Backend (requiere JDK 21 y PostgreSQL; ver backend/README.md)
cd backend && ./mvnw spring-boot:run      # http://localhost:8080/api/v1

# Panel web
cd web && npm install && npm start        # http://localhost:4200

# App móvil
cd mobile && npm install && npm start     # http://localhost:4200
```

## Despliegue

Cada propietario tiene **su propio despliegue independiente** (single-tenant): un backend, una base de datos, un
panel y una APK propios. Dentro de ese despliegue el propietario gestiona **varios clubes** (multi-club: por defecto
Barcelona y Valencia, creados por la migración `V9`).

| Componente | Dónde se ejecuta | URL desplegada |
|---|---|---|
| Backend (`backend/`) | **Cloud Run**, servicio `padel-api` (región `europe-west1`), construido desde el código fuente | https://padel-api-637962699210.europe-west1.run.app/api/v1 |
| Base de datos | **Cloud SQL**, instancia `padel-db` (PostgreSQL 16), base de datos `padel` | — (privada, vía Cloud SQL socket factory) |
| Panel web (`web/`) | **Firebase Hosting**, sitio `padel-reservas-g02` | https://padel-reservas-g02.web.app |
| App móvil (`mobile/`) | **APK de release firmada**, publicada en el mismo sitio de Firebase Hosting (no está en Google Play) | https://padel-reservas-g02.web.app/padel-reservas.apk |

Proyecto de Google Cloud / Firebase: `depistage` (nº 637962699210).

Los scripts están en [`deploy/`](deploy/) y se lanzan desde la raíz del repositorio; la configuración (proyecto,
región, servicio, instancia SQL, credenciales, `JWT_SECRET`, sitio web) vive en `deploy/config.sh`, que no se sube
al repositorio (plantilla: [`deploy/config.example.sh`](deploy/config.example.sh)).

```bash
bash deploy/00-setup-once.sh     # una sola vez: APIs de GCP, Cloud SQL, Firebase CLI y keystore de firma
bash deploy/deploy-backend.sh    # backend → Cloud Run (Flyway crea el esquema al arrancar)
bash deploy/deploy-web.sh        # panel → Firebase Hosting
bash deploy/deploy-apk.sh        # APK firmada → Firebase Hosting (después de deploy-web.sh)
```

Detalles y orden completo en [`deploy/README.md`](deploy/README.md) y en la sección *Despliegue* de cada componente:
[backend](backend/README.md#despliegue), [web](web/README.md#despliegue),
[móvil](mobile/README.md#despliegue--distribución).

## Tests

```bash
cd backend && ./mvnw test
cd web && npm test
cd mobile && npm test
```

La integración continua ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) ejecuta estas tres suites en cada push y pull request.
