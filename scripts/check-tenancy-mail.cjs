const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs'),
  path = require('node:path');
const { request } = require('../frontend/node_modules/@playwright/test');
fs.mkdirSync(path.resolve('artifacts'), { recursive: true });
const dir = fs.mkdtempSync(path.resolve('artifacts/mail-qa-'));
const mock = path.join(dir, 'mock.cjs');
fs.writeFileSync(
  mock,
  `global.fetch=async (url)=>{if(String(url)!=='https://api.resend.com/emails')throw Error('offline');return Response.json({message:'You can only send testing emails to your own email address (private@example.invalid)'},{status:403})}`,
);
const server = spawn(
  process.execPath,
  [
    '--require',
    mock,
    'node_modules/next/dist/bin/next',
    'start',
    '--hostname',
    '127.0.0.1',
    '--port',
    '3025',
  ],
  {
    cwd: path.resolve('frontend'),
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      VERCEL: '1',
      REOS_DATA_DIR: dir,
      LANAI_TEST_MODE: '1',
      REOS_SINGLE_FILE: require('node:url').pathToFileURL(path.join(dir, 'test.db')).href,
      TURSO_DATABASE_URL: '',
      TURSO_AUTH_TOKEN: '',
      RESEND_API_KEY: 'mock',
      EMAIL_FROM: 'Lanai <onboarding@resend.dev>',
      LANAI_OTP_ENABLED: 'false',
    },
  },
);
(async () => {
  const client = await request.newContext({ baseURL: 'http://127.0.0.1:3025' });
  try {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 300));
      if (await client.get('/api/health').catch(() => null)) break;
    }
    assert.equal((await (await client.get('/api/health')).json()).tenantEmail, 'test-only');
    const r = await client.post('/api/auth', {
      data: {
        name: 'Test',
        organization: 'Sample',
        email: 'sample@example.invalid',
        password: require('node:crypto').randomUUID(),
        action: 'signup',
      },
    });
    assert.equal(r.status(), 200, await r.text());
    const headers = {
      'x-organization-id': (await (await client.get('/api/auth')).json()).organizations[0].id,
    };
    async function write(data) {
      const r = await client.post('/api/workspace', { headers, data });
      assert.equal(r.status(), 201, await r.text());
      return r.json();
    }
    const property = await write({ action: 'property', name: 'Sample', address: 'A' });
    const unit = await write({
      action: 'unit',
      property_id: property.id,
      name: 'One',
      type: 'Studio',
      rent: 12,
    });
    const tenant = await write({
      action: 'tenant',
      unit_id: unit.id,
      name: 'Test',
      email: 'test@example.invalid',
      phone: '',
      start: '2026-01-01',
      end: '2099-01-01',
    });
    const sent = await write({
      action: 'invoice',
      mode: 'send',
      tenant_id: tenant.id,
      amount: 12,
      due: '2027-01-31',
      description: 'Sample',
    });
    assert.equal(sent.mail, 'Failed');
    const state = await (await client.get('/api/workspace', { headers })).json();
    assert.equal(state.invoices.length, 1);
    assert.equal(state.deliveries.length, 1);
    assert.match(state.deliveries[0].reason, /test sender/);
    assert.doesNotMatch(JSON.stringify(state), /private@example/);
    console.log('PASS simulated 403, safe failure reason, invoice preserved, no outbound mail');
  } finally {
    await client.dispose();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
