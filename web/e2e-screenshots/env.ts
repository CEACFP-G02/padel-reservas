import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(__dirname, '../../scripts/screenshots/.env');

export const OWNER_STATE = resolve(__dirname, '.auth/owner.json');

/** Loads scripts/screenshots/.env into process.env without overriding variables already set. */
export function loadEnvFile(): void {
  if (!existsSync(envFile)) return;
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name} (set it or add it to ${envFile})`);
  return value;
}
