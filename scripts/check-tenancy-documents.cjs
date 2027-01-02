const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { request, expect } = require('../frontend/node_modules/@playwright/test');

module.exports = async function verify({
  page,
  baseURL,
  orgB,
  headers,
  write,
  b,
  read,
  send,
  password,
  otp,
}) {
  const date = new Date().toISOString().slice(0, 10);
  const dir = process.env.REOS_DATA_DIR;
  const staff = await request.newContext({ baseURL });
  const invite = async (role) =>
    b.post('/api/auth', {
      headers: headers(orgB),
      data: {
        action: 'member',
        role,
        email: 'team@example.com',
        property: (await (await read(b, orgB)).json()).properties[0].id,
      },
    });
  const code = (await (await invite('caretaker')).json()).inviteCode;
  assert.ok(code);
  const signup = {
    action: 'signup',
    name: 'Team',
    password,
    email: 'team@example.com',
    invite: code,
  };
  const res = await staff.post('/api/auth', { data: signup });
  assert.equal(res.status(), 200, await res.text());
  if (process.env.QA_OTP) {
    assert.equal(
      (
        await staff.post('/api/auth', {
          data: { ...signup, challenge: (await res.json()).challenge, code: otp(signup.email) },
        })
      ).status(),
      200,
    );
  }
  const teams = (await (await staff.get('/api/auth')).json()).organizations;
  assert.equal(teams.length, 1);
  assert.equal(teams[0].id, orgB);
  assert.equal(teams[0].role, 'caretaker');
  const cheque = {
    action: 'payment',
    checked: 'yes',
    invoice_id: send.id,
    amount: 12,
    method: 'Cheque',
    date,
    receipt: 'CHK-50',
    cheque: {
      bank: 'Sample',
      branch: 'A',
      account: '000881',
      number: '000099',
      amount: 12,
      drawer: 'James',
      payee: 'Landlord',
      date,
      words: 'twelve',
    },
  };
  assert.equal((await write(b, orgB, { ...cheque, checked: undefined })).status(), 400);
  const before = (await (await read(b, orgB)).json()).payments.length;
  const received = await write(staff, orgB, cheque);
  assert.equal(received.status(), 201, await received.text());
  const { id } = await received.json();
  const move = (client, next, ref = id) =>
    write(client, orgB, { action: 'cheque-status', id: ref, next, date });
  assert.equal((await write(b, orgB, { ...cheque, receipt: 'Different' })).status(), 409);
  assert.equal((await move(staff, 'Deposited')).status(), 403);
  assert.equal((await move(b, 'Cleared')).status(), 409);
  assert.equal((await move(b, 'Deposited')).status(), 201);
  assert.equal((await (await read(b, orgB)).json()).payments.length, before);
  assert.equal((await move(b, 'Cleared')).status(), 201);
  assert.equal((await move(b, 'Cleared')).status(), 409);
  const bounce = await write(b, orgB, {
    ...cheque,
    receipt: 'CHK-51',
    cheque: { ...cheque.cheque, number: '0034' },
  });
  const bounceId = (await bounce.json()).id;
  assert.equal((await move(b, 'Deposited', bounceId)).status(), 201);
  assert.equal((await move(b, 'Bounced', bounceId)).status(), 201);
  assert.equal((await (await read(b, orgB)).json()).payments.length, before + 1);
  console.log('PASS invitation signup, role restrictions, duplicate cheques, clearing and bounce');
  await page.goto(baseURL + '/leases');
  await page.getByLabel('Landlord name').fill('Sample landlord');
  await page
    .getByLabel('Agreement terms')
    .fill('Sample test lease terms for checking the print layout.');
  await page.getByRole('button', { name: 'Save agreement' }).click();
  await expect(page.getByLabel('Saved version').locator('option:checked')).toContainText('Awaiting signature');
  await page.evaluate(() => {
    window.print = () => {
      window.printedLease = document.querySelector('.lease-print')?.textContent;
    };
  });
  await page.getByRole('button', { name: 'Print agreement' }).click();
  assert.match(await page.evaluate(() => window.printedLease), /Sample test lease terms/);
  const file = path.join(dir, 'printed.pdf');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByLabel('Saved version').locator('option:checked')).toContainText('Signed copy on file');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download signed copy/ }).click();
  assert.deepEqual(fs.readFileSync(await (await download).path()), fs.readFileSync(file));
  const signed = (await (await read(b, orgB)).json()).signed_leases[0];
  assert.ok(!signed.file);
  assert.equal(
    (await staff.get('/api/workspace?lease=' + signed.id, { headers: headers(orgB) })).status(),
    403,
  );
  console.log('PASS lease print, authenticated upload, original download and access checks');
  await page.goto(baseURL + '/payments');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  const photo = async (lines) =>
    Buffer.from(
      await page.evaluate((lines) => {
        const c = document.createElement('canvas');
        c.width = 1100;
        c.height = 110 + lines.length * 84;
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = 'black';
        ctx.font = '46px Arial';
        lines.forEach((s, i) => ctx.fillText(s, 50, 85 + i * 84));
        return c.toDataURL().split(',')[1];
      }, lines),
      'base64',
    );
  const img = await photo([
    'Receipt No: 785463',
    'Tenant: James',
    'Amount: 19.00',
    'Payment: Cash',
  ]);
  await page
    .locator('.capture-row input')
    .first()
    .setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: img });
  await expect(page.getByLabel('Receipt book number')).toHaveValue('785463', { timeout: 30000 });
  await expect(page.locator('input[name=amount]')).toHaveValue('19.00');
  await page
    .locator('.capture-row input')
    .nth(1)
    .setInputFiles({
      name: 'cheque.png',
      mimeType: 'image/png',
      buffer: await photo([
        'Cheque No: 872145',
        'Bank: Sample Bank',
        'Amount: 19.00',
        'Payee: Example',
        'Drawer: James',
      ]),
    });
  await expect(page.getByLabel('Cheque number', { exact: true })).toHaveValue('872145', {
    timeout: 30000,
  });
  await page.getByLabel('Drawer account number').fill('00112233');
  await page.getByLabel('Cheque date').fill(date);
  await page.locator('select[name=invoice_id]').selectOption(send.id);
  await page.getByLabel('I checked the original').check();
  await page.getByRole('button', { name: 'Confirm payment' }).click();
  await expect(page.locator('.capture-record').filter({ hasText: '785463' })).toBeVisible();
  const data = await (await read(b, orgB)).json();
  const record = data.collections.find((c) => c.receipt === '785463');
  const url = '/api/workspace?proof=' + record.id + '&kind=Receipt';
  const proof = await (await b.get(url, { headers: headers(orgB) })).json();
  assert.deepEqual(Buffer.from(proof.data.split(',')[1], 'base64'), img);
  assert.match(proof.ocr, /785463/);
  assert.equal((await staff.get(url, { headers: headers(orgB) })).status(), 403);
  assert.ok(!(await (await read(staff, orgB)).json()).collections.some((c) => c.cheque));
  await invite('landlord');
  const limited = await (await read(staff, orgB)).json();
  assert.equal(limited.properties.length, 1);
  assert.equal(limited.collections.length, 0);
  assert.equal(limited.tenants[0].email, '');
  assert.equal((await write(staff, orgB, cheque)).status(), 403);
  console.log(
    'PASS local receipt and cheque OCR, confirmation, archived image and restricted landlord access',
  );
  await staff.dispose();
};
