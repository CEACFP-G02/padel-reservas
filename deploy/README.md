# Deployment

Scripts to deploy Pádel-Reservas to Google Cloud and Firebase.

## Stack

| Part | Where it runs |
|---|---|
| Admin panel (`web/`, OWNER) | **Firebase Hosting**, site `WEB_SITE` — https://padel-reservas-g02.web.app |
| Backend (`backend/`) | **Cloud Run** (service `SERVICE` = `padel-api`, region `europe-west1`), built from source, talking to **Cloud SQL** (instance `padel-db`, PostgreSQL 16) through the Cloud SQL socket factory — https://padel-api-637962699210.europe-west1.run.app/api/v1 |
| Client app (`mobile/`, CLIENT) | A **signed release APK**, hosted on the same Firebase Hosting site — https://padel-reservas-g02.web.app/padel-reservas.apk. It is **not** published on Google Play: clients download and install it directly. |

The live deployment uses the GCP/Firebase project `depistage` (nº 637962699210).

The backend reads its settings from environment variables set by `deploy-backend.sh`: `DB_URL`, `DB_USER`,
`DB_PASSWORD`, `JWT_SECRET` and `CORS_ALLOWED_ORIGINS` (see `backend/src/main/resources/application.yml`).
`CORS_ALLOWED_ORIGINS` is `https://<WEB_SITE>.web.app` (the panel) plus `APP_ORIGIN` (`http://localhost`, the APK's
WebView).

## Run order

Run every script from the repository root (e.g. `bash deploy/deploy-backend.sh`).

1. **Configure.** `cp deploy/config.example.sh deploy/config.sh` and edit `deploy/config.sh`: project, region,
   database password, `JWT_SECRET` and `WEB_SITE` (the Firebase Hosting site; it must match `"site"` in
   `web/firebase.json`). `JWT_SECRET` is a **Base64-encoded** HMAC key of at least 256 bits, e.g.
   `openssl rand -base64 48`.
2. **One-time setup.** `bash deploy/00-setup-once.sh`: logs in to gcloud, enables the APIs, creates the Cloud SQL
   instance, database and user, installs and logs in to the Firebase CLI, and creates the release keystore
   `mobile/android/padel-release.keystore`. Then create `mobile/android/key.properties`:
   ```properties
   storeFile=padel-release.keystore
   storePassword=...
   keyAlias=padel
   keyPassword=...
   ```
   (`storeFile` is relative to `mobile/android/`.)
3. **Backend.** `bash deploy/deploy-backend.sh` deploys to Cloud Run and prints the service URL
   (https://padel-api-637962699210.europe-west1.run.app). Flyway creates the schema on the first start. That URL (with the `/api/v1` suffix) is already
   set as `apiBaseUrl` in `web/src/environments/environment.prod.ts` and
   `mobile/src/environments/environment.prod.ts`, and as `API_URL` in `deploy/config.sh`; a new deployment with a
   different service URL must update those three places before building the panel and the APK.
4. **Admin panel.** `bash deploy/deploy-web.sh` builds `web/` for production and deploys it to Firebase Hosting
   (https://padel-reservas-g02.web.app).
5. **Client app.** `bash deploy/deploy-apk.sh` builds `mobile/` for production, builds the signed release APK, copies
   it into the web build output and redeploys Hosting, which serves it as
   `application/vnd.android.package-archive` at https://padel-reservas-g02.web.app/padel-reservas.apk. Run it after
   `deploy-web.sh`, since it publishes into that build.

## Secrets

These files hold secrets and are **gitignored**. Never commit them:

- `deploy/config.sh` (database password, JWT secret);
- `mobile/android/key.properties` (keystore passwords);
- `*.keystore` (the release signing key). Keep a safe copy: an APK signed with another key cannot update an
  installed app.

`deploy/config.example.sh` is the committed template for `deploy/config.sh`.
