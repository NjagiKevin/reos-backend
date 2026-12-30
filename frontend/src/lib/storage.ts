import { createClient as createRemoteClient } from '@libsql/client/http';
import type { Client } from '@libsql/client';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
const cache = globalThis as unknown as { reosShared?: Client };
// Dashboard values can include quotes or a trailing newline when pasted from .env.
function setting(value?: string) {
  const raw = value?.trim() || '';
  return raw
    .replace(/\s+/g, '')
    .replace(/^(["'])(.*)\1$/, '$2')
    .trim();
}
export class StorageConfigError extends Error {}

// Native SQLite is needed only for offline test fixtures.
function localClient(url: string): Client {
  const { createClient } = require('@libsql/client') as typeof import('@libsql/client');
  return createClient({ url });
}

export function sharedStorage() {
  const url = setting(process.env.TURSO_DATABASE_URL),
    authToken = setting(process.env.TURSO_AUTH_TOKEN);
  if (url || authToken) {
    if (!/^(libsql|https):\/\//.test(url) || !authToken)
      throw new StorageConfigError('Incomplete Turso configuration');
    return (cache.reosShared ??= createRemoteClient({ url, authToken }));
  }
  if (process.env.LANAI_TEST_MODE !== '1')
    throw new StorageConfigError('Turso configuration required');
  if (process.env.REOS_SINGLE_FILE)
    return (cache.reosShared ??= localClient(process.env.REOS_SINGLE_FILE));
}
export function connectStorage(file: string) {
  const shared = sharedStorage();
  if (shared) return shared;
  const dir = process.env.REOS_DATA_DIR || path.join(process.cwd(), 'data');
  mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  return localClient(
    'file:' + path.join(/* turbopackIgnore: true */ dir, file).replaceAll('\\', '/'),
  );
}
