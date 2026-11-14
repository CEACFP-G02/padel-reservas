#!/usr/bin/env node
/**
 * Renders the brand raster assets from docs/brand/logo.svg and logo-mark.svg (the login logo, extracted as-is).
 *
 *   node scripts/brand-assets.mjs              → mobile/resources/*.png (input of `npx @capacitor/assets generate`)
 *                                                 and the mobile favicon
 *   node scripts/brand-assets.mjs --web <dir>  → <dir>/favicon.svg, favicon.ico, apple-touch-icon.png
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const TEAL = '#0F766E';
const DARK_TEAL = '#042F2E';

const mobile = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const brand = resolve(mobile, '../docs/brand');
const logo = await readFile(join(brand, 'logo.svg'));
const mark = (await readFile(join(brand, 'logo-mark.svg'), 'utf8')).replace('currentColor', '#FFFFFF');

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * Math.ceil(size / 512) * 2 }).resize(size, size).png();

/** A square of `size` filled with `background`, with `svg` rendered at `inner` px in the centre. */
async function centred(svg, size, inner, background) {
  const layer = await png(svg, inner).toBuffer();
  const base = sharp({
    create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  return base.composite([{ input: layer, gravity: 'centre' }]).png();
}

async function save(image, file) {
  await mkdir(dirname(file), { recursive: true });
  await image.toFile(file);
  console.log('wrote', file);
}

/** ICO container holding PNG images (supported by every current browser). */
async function ico(sizes) {
  const images = await Promise.all(sizes.map((size) => png(logo, size).toBuffer()));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(sizes[i] % 256, entry);
    header.writeUInt8(sizes[i] % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

const webFlag = process.argv.indexOf('--web');
if (webFlag !== -1) {
  const out = resolve(process.argv[webFlag + 1] ?? '../web/public');
  await copyFile(join(brand, 'logo.svg'), join(out, 'favicon.svg'));
  console.log('wrote', join(out, 'favicon.svg'));
  await writeFile(join(out, 'favicon.ico'), await ico([16, 32, 48]));
  console.log('wrote', join(out, 'favicon.ico'));
  // iOS rounds the corners itself: a full-bleed teal square.
  await save(await centred(logo, 180, 180, TEAL), join(out, 'apple-touch-icon.png'));
} else {
  const resources = join(mobile, 'resources');
  await save(png(logo, 1024), join(resources, 'icon-only.png'));
  // Adaptive icon: @capacitor/assets insets both layers to the visible 72 dp, so the mark keeps the login ratio
  // (34 px in 64 px); the background layer is flat teal.
  await save(await centred(mark, 1024, 544), join(resources, 'icon-foreground.png'));
  await save(sharp({ create: { width: 1024, height: 1024, channels: 4, background: TEAL } }).png(), join(resources, 'icon-background.png'));
  await save(await centred(logo, 2732, 640, TEAL), join(resources, 'splash.png'));
  await save(await centred(logo, 2732, 640, DARK_TEAL), join(resources, 'splash-dark.png'));
  await save(png(logo, 64), join(mobile, 'src/assets/icon/favicon.png'));
}
