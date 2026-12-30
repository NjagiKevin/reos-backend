// Simulate a restart after two missed billing days in a disposable single-file workspace.
const { spawn } = require('node:child_process');
const fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createClient } = require('../frontend/node_modules/@libsql/client');
const assert = require('node:assert/strict');
async function check() {
  const input = path.resolve(process.argv[2]);
  if (
    !input.startsWith(path.resolve('artifacts/tenancy-qa-')) ||
    path.basename(input) !== 'test.db'
  )
    throw Error('Expected isolated test fixture');
  const dir = fs.mkdtempSync(path.resolve('artifacts/tenancy-qa-billing-'));
  const copy = path.join(dir, 'test.db');
  fs.copyFileSync(input, copy);
  const url = pathToFileURL(copy).href;
  const db = createClient({ url });
  let server;
  try {
    const tables = (
      await db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'ws_%_billing'",
      )
    ).rows;
    let ns;
    for (const { name } of tables) {
      if (!/^ws_[a-z0-9_]+_billing$/.test(name)) throw Error('Unexpected table');
      if ((await db.execute('SELECT * FROM ' + name)).rows.length) ns = name.slice(0, -7);
    }
    assert.ok(ns);
    await db.batch(
      [
        `UPDATE ${ns}tenants SET start=date('now','start of month','-2 months')`,
        `UPDATE ${ns}billing SET enabled=1,last_run=date('now','start of month','-2 months')`,
      ],
      'write',
    );
    assert.equal((await db.execute('SELECT * FROM ' + ns + 'rent_runs')).rows.length, 1);
    server = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3004'],
      {
        cwd: path.resolve('frontend'),
        windowsHide: true,
        env: {
          ...process.env,
          REOS_DATA_DIR: dir,
          REOS_SINGLE_FILE: url,
          TURSO_DATABASE_URL: '',
          TURSO_AUTH_TOKEN: '',
          RESEND_API_KEY: '',
          LANAI_TEST_MODE:'1',
        },
        stdio: 'inherit',
      },
    );
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const runs = (await db.execute('SELECT period FROM ' + ns + 'rent_runs')).rows;
      if (runs.length === 3) {
        assert.equal(new Set(runs.map((r) => r.period)).size, 3);
        assert.equal((await db.execute('SELECT * FROM ' + ns + 'invoices')).rows.length, 3);
        console.log('PASS startup created two missed invoices and preserved the existing month');
        return;
      }
    }
    throw Error('Scheduled billing did not catch up');
  } finally {
    server?.kill();
    db.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
