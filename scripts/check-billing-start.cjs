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
        `UPDATE ${ns}tenants SET start=date('now','start of month','-2 months'),end=date('now','start of month','+1 month','-1 day')`,
        `UPDATE ${ns}mail_settings SET before_days=3,after_days=3`,
        `INSERT INTO ${ns}tenants VALUES('test-notices','Tenant','notices@example.com','',NULL,'2020-01-01','2099-01-01')`,
        `INSERT INTO ${ns}units SELECT 'notice-unit',id,'Test','Studio',0,'Occupied' FROM ${ns}properties LIMIT 1`,
        `UPDATE ${ns}tenants SET unit_id='notice-unit' WHERE id='test-notices'`,
        ...['before','after','paid','duplicate'].map(kind=>`INSERT INTO ${ns}invoices VALUES('${kind}','test-notices',1500,date('now','${kind==='before'?'+':'-'}3 days'),'Test charge')`),
        `INSERT INTO ${ns}payments VALUES('test-paid','paid',1500,'Cash',date('now'),'Paid')`,
        `INSERT INTO ${ns}deliveries(id,invoice_id,kind,recipient,dedupe,status) VALUES('prior','duplicate','Reminder','notices@example.com','duplicate/after','Sent')`,
        `UPDATE ${ns}billing SET enabled=1,starts=strftime('%Y-%m','now','start of month','-2 months'),last_run=date('now','start of month','-2 months')`,
      ],
      'write',
    );
    assert.equal((await db.execute('SELECT * FROM ' + ns + 'rent_runs')).rows.length, 1);
    const initial=(await db.execute('SELECT * FROM '+ns+'invoices')).rows.length;
    const secret = require('node:crypto').randomUUID();
    server = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3004'],
      {
        cwd: path.resolve('frontend'),
        windowsHide: true,
        env: {
          ...process.env,
          CRON_SECRET: secret,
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
        assert.equal((await db.execute('SELECT * FROM ' + ns + 'invoices')).rows.length, initial+2);
        const mailbox=path.join(dir,'mailbox.jsonl');
        if(!fs.existsSync(mailbox))continue;
        const notices=fs.readFileSync(mailbox,'utf8').trim().split('\n').map(line=>JSON.parse(line)).filter(m=>m.to==='notices@example.com');
        if(notices.length<2)continue;
        assert.equal(notices.length,2);
        for(const id of ['before','after'])assert.ok(notices.some(m=>m.text.includes('Invoice: '+id)));
        console.log('PASS reminder timing, paid invoice exclusion and duplicate suppression');
        console.log('PASS startup created two missed invoices and preserved the existing month');
        const url = 'http://127.0.0.1:3004/api/cron/billing';
        assert.equal((await fetch(url)).status, 401);
        const tick = async () => assert.equal((await fetch(url, {
          headers: { Authorization: 'Bearer ' + secret },
        })).status, 200);
        // Simulate the next eligible monthly due date and then its arrival.
        const due = new Date(Date.now() + 86400000);
        if (due.getUTCDate() > 28) due.setUTCMonth(due.getUTCMonth() + 1, 1);
        const lead = Math.round((due - Date.now()) / 86400000);
        await db.batch([
          `INSERT INTO ${ns}properties VALUES('auto','Automation','Test','USD',0)`,
          `INSERT INTO ${ns}units VALUES('auto-unit','auto','Unit','Studio',5000,'Occupied')`,
          `INSERT INTO ${ns}tenants VALUES('auto-tenant','Test','auto@example.com','','auto-unit',date('now'),'2099-01-01')`,
          `INSERT INTO ${ns}billing VALUES('auto',1,${due.getUTCDate()},strftime('%Y-%m','now'),NULL)`,
          `UPDATE ${ns}mail_settings SET scheduled=1,before_days=${lead}`,
        ], 'write');
        const messages = () => fs.readFileSync(mailbox,'utf8').trim().split('\n')
          .map(line => JSON.parse(line)).filter(m => m.to === 'auto@example.com');
        await tick();
        assert.equal(messages().length, 1);
        assert.match(messages()[0].subject, /Rent reminder/);
        await db.execute(`UPDATE ${ns}invoices SET due=date('now') WHERE tenant_id='auto-tenant'`);
        await tick();
        await tick();
        assert.equal(messages().length, 2);
        assert.match(messages()[1].subject, /Invoice/);
        console.log('PASS cron authorization, advance rent creation and one due-date invoice');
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
