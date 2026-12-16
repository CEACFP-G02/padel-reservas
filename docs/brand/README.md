# Pádel Reservas — brand

The brand mark is the logo already shown on the mobile login screen
(`mobile/src/app/features/auth/pages/login.page.ts`, `.app-brand-badge`): the **Ionicons `tennisball-outline`**
icon, white, centred in a teal rounded badge with an amber bar along its bottom edge. It was extracted as-is,
not redesigned.

| File | What |
|---|---|
| `logo-mark.svg` | The mark alone (tennis ball, no background), stroked in `currentColor`. |
| `logo.svg` | App icon / favicon: 512×512, rounded square (radius 112) in teal, amber bottom bar, white mark at the login ratio (34 px in 64 px). |

## Colours

| Role | Hex | Where |
|---|---|---|
| Teal (primary) | `#0F766E` | Badge, splash background, `--ion-color-primary`, web `--mat-sys-primary` |
| Dark teal | `#042F2E` | Dark splash background |
| Amber (accent) | `#F59E0B` | Bottom bar of the badge, `--ion-color-secondary`, web `--app-accent` |
| White | `#FFFFFF` | The mark on teal |

## Usage

- In the apps use the inline `BrandMarkComponent` (`<app-brand-mark [size]="24" />`, mobile and web): it draws the
  mark in `currentColor`, so put it on the teal badge for the logo, or use it alone tinted like any icon.
- Keep the mark on teal (white) or on a light surface (teal). Do not recolour the amber bar, stretch the mark or
  add a racket or other shapes to it.
- Raster assets are rendered from `logo.svg` / `logo-mark.svg` by `mobile/scripts/brand-assets.mjs`:
  - `node scripts/brand-assets.mjs` (from `mobile/`) → `mobile/resources/*.png` and the mobile favicon; then
    `npx @capacitor/assets generate --android` for the Android launcher icons and splash.
  - `node scripts/brand-assets.mjs --web ../web/public` → `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`.
