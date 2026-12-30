import { createClient, type Client } from '@libsql/client';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
const cache = globalThis as unknown as { reosShared?: Client };
export function sharedStorage() {
  const url = process.env.TURSO_DATABASE_URL,
    authToken = process.env.TURSO_AUTH_TOKEN;
  if (url || authToken) {
    if (!url?.startsWith('libsql://') || !authToken) throw Error('Incomplete Turso configuration');
    return (cache.reosShared ??= createClient({ url, authToken }));
  }
  if (process.env.LANAI_TEST_MODE !== '1') throw Error('Turso configuration required');
  if (process.env.REOS_SINGLE_FILE)
    return (cache.reosShared ??= createClient({ url: process.env.REOS_SINGLE_FILE }));
}
export function connectStorage(file: string) {
  const shared = sharedStorage();
  if (shared) return shared;
  const dir = process.env.REOS_DATA_DIR || path.join(process.cwd(), 'data');
  mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  return createClient({
    url: 'file:' + path.join(/* turbopackIgnore: true */ dir, file).replaceAll('\\', '/'),
  });
}
