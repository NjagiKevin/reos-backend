const mailbox = () =>
  require('fs')
    .readFileSync(require('path').join(process.env.REOS_DATA_DIR, 'mailbox.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const otp = (email) =>
  mailbox()
    .filter((m) => m.to === email)
    .at(-1)
    .text.match(/[0-9]{6}/)[0];
const { request, chromium, expect } = require('../frontend/node_modules/@playwright/test');
const assert = require('assert/strict');
(async () => {
  const baseURL = 'http://127.0.0.1:3003';
  const a = await request.newContext({ baseURL }),
    b = await request.newContext({ baseURL });
  const password = 'QA-local-passphrase-2026';
  const signup = async (c, email, name) => {
    const r = await c.post('/api/auth', {
      data: {
        action: 'signup',
        name,
        email,
        password,
        organization: name,
        setupCode: name === 'Organization A' ? process.env.REOS_DEMO_SETUP_CODE : undefined,
      },
    });
    assert.equal(r.status(), 200, await r.text());
    const { challenge } = await r.json();
    if (!process.env.QA_OTP) {
      assert.equal(challenge, undefined);
      return (await (await c.get('/api/auth')).json()).organizations[0].id;
    }
    assert.ok(challenge);
    assert.equal((await c.get('/api/auth')).status(), 401);
    const data = {
      action: 'signup',
      name,
      email,
      password,
      organization: name,
      setupCode: name === 'Organization A' ? process.env.REOS_DEMO_SETUP_CODE : undefined,
      challenge,
      code: otp(email),
    };
    assert.equal(
      (
        await c.post('/api/auth', {
          data: { ...data, code: data.code === '000000' ? '111111' : '000000' },
        })
      ).status(),
      401,
    );
    const verified = await c.post('/api/auth', { data });
    assert.equal(verified.status(), 200, await verified.text());
    return (await (await c.get('/api/auth')).json()).organizations[0].id;
  };
  assert.equal((await a.get('/api/workspace')).status(), 401);
  const orgB = await signup(b, 'owner-b@example.com', 'Organization B');
  const bootstrap = await b.get('/api/bootstrap');
  assert.equal(bootstrap.status(), 200);
  assert.equal((await bootstrap.json()).selected, orgB);
  const duplicate = await a.post('/api/auth', { data: {
    action: 'signup', name: 'Duplicate', organization: 'Duplicate',
    email: 'owner-b@example.com', password,
  }});
  assert.equal(duplicate.status(), 400);
  assert.equal((await a.get('/api/auth')).status(), 401);
  console.log('PASS signup, initial session, workspace bootstrap and duplicate rejection');
  assert.equal(
    (
      await a.post('/api/auth', {
        data: {
          action: 'signup',
          name: 'Test',
          organization: 'Test',
          email: 'test@example.com',
          password,
          setupCode: 'invalid',
        },
      })
    ).status(),
    403,
  );
  const orgA = await signup(a, 'owner-a@example.com', 'Organization A');
  const headers = (id) => ({ 'x-organization-id': id });
  const read = (c, id) => c.get('/api/workspace', { headers: headers(id) });
  const write = (c, id, data) => c.post('/api/workspace', { headers: headers(id), data });
  assert.equal((await read(b, orgA)).status(), 403);
  assert.equal((await read(a, orgB)).status(), 403);
  const sa = await (await read(a, orgA)).json();
  assert.equal(sa.properties[0].id, 'watifa');
  assert.equal((await (await read(b, orgB)).json()).properties.length, 0);
  for (const data of [
    { action: 'fee', property_id: 'watifa', fee: 0 },
    { action: 'unit', property_id: 'watifa', name: 'attack', type: 'Studio', rent: 50 },
    {
      action: 'invoice',
      tenant_id: 'tenant-003',
      amount: 1,
      due: '2026-12-30',
      description: 'foreign',
    },
    {
      action: 'payment',
      invoice_id: 'INV-2026-001',
      amount: 1,
      method: 'Cash',
      date: '2026-12-30',
      reference: 'foreign',
    },
    {
      action: 'tenant',
      unit_id: '001',
      name: 'foreign',
      email: 'foreign@example.com',
      phone: '',
      start: '2026-12-01',
      end: '2027-12-01',
    },
  ])
    assert.equal((await write(b, orgB, data)).status(), 400);
  assert.equal(
    (await write(b, orgA, { action: 'property', name: 'foreign', address: 'x' })).status(),
    403,
  );
  assert.equal(
    (
      await write(b, orgB, { action: 'property', name: 'B property', address: 'B address' })
    ).status(),
    201,
  );
  await Promise.all(
    Array.from({ length: 20 }, async (_, i) => {
      const data = await (await read(i % 2 ? a : b, i % 2 ? orgA : orgB)).json();
      assert.equal(data.properties[0].name, i % 2 ? 'Watifa Apartments' : 'B property');
    }),
  );
  assert.equal(
    (
      await a.post('/api/auth', {
        headers: headers(orgA),
        data: { action: 'member', email: 'owner-b@example.com', role: 'viewer' },
      })
    ).status(),
    200,
  );
  assert.equal((await read(b, orgA)).status(), 200);
  assert.equal(
    (await write(b, orgA, { action: 'property', name: 'forbidden', address: 'x' })).status(),
    403,
  );
  assert.equal(
    (
      await b.post('/api/auth', {
        headers: headers(orgA),
        data: { action: 'member', email: 'owner-a@example.com', role: 'viewer' },
      })
    ).status(),
    403,
  );
  await a.post('/api/auth', {
    headers: headers(orgA),
    data: { action: 'member', email: 'owner-b@example.com', role: 'editor' },
  });
  assert.equal(
    (await write(b, orgA, { action: 'fee', property_id: 'watifa', fee: 0 })).status(),
    403,
  );
  assert.equal(
    (
      await write(b, orgA, {
        action: 'lead',
        name: 'Editor allowed',
        email: 'lead@example.com',
        interest: 'Studio',
      })
    ).status(),
    201,
  );
  const property_id = (await (await read(b, orgB)).json()).properties[0].id;
  const billing = { action: 'billing', enabled: true, property_id, day: 1 };
  const off = {action:'unit',property_id,name:'Store',type:'Other',non_lettable:'yes'};
  assert.equal((await write(b,orgB,{...off,rent:100})).status(),400);
  assert.equal((await write(b,orgB,{...off,non_lettable:undefined})).status(),400);
  const store = await (await write(b,orgB,off)).json();
  const saved = (await (await read(b,orgB)).json()).units.find(u=>u.id===store.id);
  assert.equal(saved.status,'Non-lettable');
  assert.equal(saved.rent,0);
  assert.equal((await write(b,orgB,{action:'tenant',name:'Test',email:'test@example.com',phone:'',unit_id:store.id,start:'2026-01-01',end:'2099-01-01'})).status(),400);
  const unit = await (
    await write(b, orgB, {
      action: 'unit',
      property_id,
      name: 'Suite 1',
      type: 'Studio',
      rent: 495,
    })
  ).json();
  const month = new Date().toISOString().slice(0, 7);
  assert.equal(
    (
      await write(b, orgB, {
        action: 'tenant',
        unit_id: unit.id,
        name: 'James',
        email: 'test@example.com',
        phone: '',
        start: month + '-01',
        end: '2099-01-01',
      })
    ).status(),
    201,
  );
  assert.equal((await write(b, orgA, { ...billing, property_id: 'watifa' })).status(), 403);
  const run = await write(b, orgB, billing);
  assert.equal(run.status(), 201, await run.text());
  assert.equal((await write(b, orgB, { action: 'bill-now', property_id })).status(), 201);
  const result = await (await read(b, orgB)).json();
  assert.equal(result.invoices.length, 1);
  assert.equal(result.invoices[0].amount, 49500);
  assert.equal(result.rent_runs.length, 1);
  const settings={action:'mail-settings',scheduled:false,receipts:true,accent:'#116644',instructions:'Use account 123',before_days:0,after_days:0};
  assert.equal((await write(b,orgA,settings)).status(),403);
  assert.equal((await write(b,orgB,settings)).status(),201);
  const send={action:'send-invoice',id:result.invoices[0].id};
  assert.equal((await write(a,orgA,send)).status(),404);
  assert.equal((await (await write(b,orgB,send)).json()).mail,'Sent');
  const invoiceMail=mailbox().at(-1);
  assert.equal(invoiceMail.to,'test@example.com');
  assert.match(invoiceMail.text,/Organization B/);
  assert.match(invoiceMail.html,/Use account 123/);
  assert.equal(Buffer.from(invoiceMail.attachments[0].content,'base64').subarray(0,4).toString(),'%PDF');
  const receipt=await write(b,orgB,{action:'payment',checked:'yes',receipt:'00126',invoice_id:send.id,amount:10,method:'Cash',reference:'test-receipt',date:month+'-01'});
  assert.equal((await receipt.json()).mail,'Sent');
  assert.match(mailbox().at(-1).text,/Balance due: USD 485.00/);
  assert.match(mailbox().at(-1).text,/test-receipt/);
  assert.equal((await (await read(a,orgA)).json()).deliveries.length,0);
  console.log('PASS invoice attachment, organization branding, receipt balance and delivery isolation');
  const voucher = {
    action: 'voucher',
    property_id: 'watifa',
    payee: 'Night Watch', expense_type:'Capital',
    category: 'Security',
    description: 'Gate patrol',
    amount: 145.25,
    date: '2026-12-01',
  };
  const created = await write(b, orgA, voucher);
  assert.equal(created.status(), 201, await created.text());
  const { id } = await created.json();
  const settle = {
    action: 'settle',
    id,
    date: '2026-12-10',
    reference: 'SEC-200',
    method: 'Bank transfer',
  };
  assert.equal((await write(b, orgA, settle)).status(), 403);
  assert.equal((await write(b, orgB, settle)).status(), 404);
  assert.equal((await (await read(a, orgA)).json()).expenses.length, sa.expenses.length);
  assert.equal((await write(a, orgA, settle)).status(), 409);
  const review = { action: 'review', id, decision: 'Approved',signature:'Organization A' };
  assert.equal((await write(a,orgA,{...review,signature:undefined})).status(),400);
  assert.equal((await write(a,orgA,{...review,signature:'Someone else'})).status(),400);
  assert.equal((await write(a,orgA,{...review,ink:'[[[500,2],[1,1]]]'})).status(),400);
  assert.equal((await write(b,orgA,review)).status(),403);
  assert.equal((await a.post('/api/auth',{headers:headers(orgA),data:{action:'member',email:'owner-b@example.com',role:'admin'}})).status(),200);
  assert.equal((await write(b, orgA, review)).status(), 403);
  assert.equal((await write(b,orgA,{...review,signature:'Organization B'})).status(),403);
  assert.equal((await write(b,orgA,settle)).status(),409);
  assert.equal((await write(a, orgA, review)).status(), 201);
  assert.equal((await write(a, orgA, review)).status(), 409);
  assert.equal((await write(a, orgA, settle)).status(), 201);
  assert.equal((await write(a, orgA, settle)).status(), 409);
  const second = await (await write(a, orgA, voucher)).json();
  assert.equal((await write(a, orgA, { ...review, id: second.id })).status(), 201);
  assert.equal((await write(a, orgA, { ...settle, id: second.id })).status(), 409);
  assert.equal((await write(a, orgA, { action: 'cancel-voucher', id: second.id })).status(), 201);
  assert.equal(
    (await write(a, orgA, { ...settle, id: second.id, reference: 'other' })).status(),
    409,
  );
  const denied = await (await write(a, orgA, voucher)).json();
  assert.equal(
    (
      await write(a, orgA, {
        action: 'review',
        id: denied.id,
        decision: 'Rejected',
        note: 'Duplicate request',
      })
    ).status(),
    201,
  );
  assert.equal(
    (await write(a, orgA, { ...settle, id: denied.id, reference: 'SEC-202' })).status(),
    409,
  );
  const paid = await (await read(a, orgA)).json();
  assert.equal(paid.reviews.find(r=>r.id===id).signer,'Organization A');
  assert.equal(paid.expenses.find(e=>e.id===paid.vouchers.find(v=>v.id===id).expense_id).expense_type,'Capital');
  console.log('PASS owner-only approval, signature validation, expense type and non-lettable units');
  assert.equal(paid.expenses.length, sa.expenses.length + 1);
  assert.deepEqual(paid.payments, sa.payments);
  assert.equal(
    paid.expenses.find((e) => e.id === paid.vouchers.find((v) => v.id === id).expense_id).amount,
    14525,
  );
  const remove = (email) =>
    a.post('/api/auth', { headers: headers(orgA), data: { action: 'remove', email } });
  assert.equal((await remove('owner-a@example.com')).status(), 403);
  assert.equal((await remove('owner-b@example.com')).status(), 200);
  assert.equal((await read(b, orgA)).status(), 403);
  assert.equal(
    (
      await write(b, orgA, {
        action: 'lead',
        name: 'Denied',
        email: 'lead@example.com',
        interest: 'Studio',
      })
    ).status(),
    403,
  );
  assert.equal((await read(b, orgB)).status(), 200);
  assert.equal(
    (
      await a.post('/api/auth', {
        headers: headers(orgA),
        data: { action: 'member', email: 'owner-b@example.com', role: 'viewer' },
      })
    ).status(),
    200,
  );
  const csrf = await a.post('/api/auth', {
    headers: { Origin: 'https://outside.example' },
    data: { action: 'organization', name: 'bad' },
  });
  assert.equal(csrf.status(), 403);
  await a.post('/api/auth', { data: { action: 'logout' } });
  assert.equal((await read(a, orgA)).status(), 401);
  assert.equal(
    (
      await a.post('/api/auth', {
        data: { action: 'login', email: 'owner-a@example.com', password: 'wrong-passphrase' },
      })
    ).status(),
    401,
  );
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    headless: true,
  });
  const page = await browser.newPage();
  await page.goto(baseURL);
  await page.getByRole('button', { name: 'Request a demo' }).first().waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/landing.png' });
  await page.getByRole('button', { name: 'Rent collection' }).click();
  await expect(page.getByText('$350 outstanding')).toBeVisible();
  await page.getByRole('button', { name: 'Request a demo' }).first().click();
  await page.getByLabel('Your name').fill('Demo User');
  await page.getByLabel('Work email').fill('demo@example.com');
  await page.getByLabel('Organization', { exact: true }).fill('Demo Org');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Request received.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/landing-mobile.png' });
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('link', { name: 'Use cases', exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click();
  await page.screenshot({ path: 'artifacts/lanai-signin.png' });
  await page.getByLabel('Email', { exact: true }).fill('owner-b@example.com');
  const passwordField = page.locator('input[name=password]');
  await passwordField.fill(password);
  await page.getByRole('button',{name:'Show password'}).click();
  await expect(passwordField).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Hide password'}).click();
  await expect(passwordField).toHaveAttribute('type','password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  if (process.env.QA_OTP) {
    await page.getByLabel('Verification code').waitFor();
    await page.getByLabel('Verification code').fill(otp('owner-b@example.com'));
    await page.getByRole('button', { name: 'Verify code' }).click();
  }
  assert.ok(
    mailbox().some((m) => m.to === 'kamaunjagi97@gmail.com' && m.text.includes('Demo Org')),
  );
  await expect(page.getByRole('heading', { name: 'Portfolio overview' })).toBeVisible();
  await page.getByLabel('Organization', { exact: true }).selectOption(orgB);
  await expect(page.getByLabel('Property', { exact: true })).toContainText('B property');
  const reads = [];
  const watch = (req) => {
    if (req.method() === 'GET' && /\/api\/(auth|workspace|bootstrap)/.test(req.url()))
      reads.push(req.url());
  };
  page.on('request', watch);
  await page.getByRole('link', { name: 'Rent billing', exact: true }).click();
  await expect(page.getByText('Billing on day 1')).toBeVisible();
  await expect(page.getByText('Draft email', { exact: false })).toBeVisible();
  assert.equal(reads.length, 0, 'Rent billing should reuse the current workspace');
  page.off('request', watch);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByText('Schedule recurring invoices')).toBeVisible();
  await page.goto(baseURL+'/settings');
  await expect(page.getByLabel('Payment instructions')).toHaveValue('Use account 123');
  await page.goto(baseURL+'/invoices');
  const count=mailbox().length;
  for (const label of ['Save as Draft','Save & Send']){
    await page.getByRole('button',{name:'Create invoice',exact:true}).first().click({timeout:5000});
    const dialog=page.getByRole('dialog');
    await dialog.locator('[name=tenant_id]').selectOption(result.tenants[0].id);
    await dialog.locator('[name=amount]').fill('30');
    await dialog.getByRole('button',{name:label,exact:true}).click();
    await expect(dialog).toHaveCount(0);
    if(label==='Save as Draft'){
      const state=await (await read(b,orgB)).json();
      assert.equal(state.drafts.length,1);
      assert.equal(state.invoices.length,1);
      assert.equal(mailbox().length,count);
    }
  }
  assert.equal(mailbox().length,count+1);
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Send invoice',exact:true}).first().click();
  await expect(page.getByRole('button',{name:'Resend invoice',exact:true})).toHaveCount(3);
  assert.equal(mailbox().length,count+2);
  console.log('PASS draft isolation, Save & Send and issue draft');
  await page.getByRole('link', { name: 'Suppliers', exact: true }).click();
  await page.getByRole('button', { name: 'Add supplier' }).click();
  await page.getByLabel('Supplier name').fill('City security');
  await page.getByLabel('Service category').fill('Security');
  await page.getByRole('button', { name: 'Save supplier' }).click();
  await expect(page.getByText('City security')).toBeVisible();
  page.on('request', watch);
  await page.getByRole('link', { name: 'Payment vouchers', exact: true }).click();
  await expect(page).toHaveURL(baseURL + '/vouchers');
  await expect(page.getByLabel('Voucher status')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New voucher' })).toBeVisible();
  assert.deepEqual(reads, []);
  page.off('request', watch);
  console.log('PASS sidebar navigation reused workspace with no account or workspace requests');
  await page.getByRole('button', { name: 'New voucher' }).click();
  await page.getByLabel('Saved supplier').selectOption({ label: 'City security' });
  await expect(page.getByLabel('Expense category')).toHaveValue('Security');
  await page.getByLabel('Expense type').selectOption('Operating');
  for (const [label, value] of [
    ['Payment purpose', 'Night guard'],
    ['Amount (USD)', '250'],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Save voucher' }).click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.locator('input[name=signature]').fill('Organization B');
  const pad = await page.locator('.pv-pad').boundingBox();
  await page.mouse.move(pad.x+20,pad.y+40);
  await page.mouse.down();
  await page.mouse.move(pad.x+60,pad.y+10,{steps:5});
  await page.mouse.move(pad.x+80,pad.y+60,{steps:5});
  await page.mouse.up();
  await page.getByRole('button',{name:'Sign and approve'}).click();
  await page.getByRole('button', { name: 'Mark paid' }).click();
  await page.getByLabel('Payment method').selectOption('Cash');
  await page.getByRole('button', { name: 'Confirm payment' }).click();
  await expect(page.locator('tbody').getByText('Paid', { exact: true })).toBeVisible();
  const voucherDownload = page.waitForEvent('download', { timeout: 10000 });
  await page.getByRole('button', { name: 'Voucher PDF' }).click();
  await (
    await voucherDownload
  ).saveAs(require('path').join(process.env.REOS_DATA_DIR, 'voucher.pdf'));
  const other = await write(b, orgB, { ...voucher, property_id, payee:'Unrelated payee',date:new Date().toISOString().slice(0,10) });
  assert.equal(other.status(),201);
  await page.reload();
  await expect(page.getByText('Unrelated payee')).toBeVisible();
  await page.evaluate(()=>{window.print=()=>{window.didPrint=true}});
  await page.getByRole('row').filter({hasText:'City security'}).getByRole('button',{name:'Print voucher'}).click();
  assert.ok(await page.evaluate(()=>window.didPrint));
  await page.emulateMedia({media:'print'});
  await expect(page.locator('.app')).toBeHidden();
  await expect(page.locator('.pv-document')).toHaveCount(1);
  await expect(page.getByText('Unrelated payee')).toBeHidden();
  await expect(page.locator('.pv-document')).toContainText('Night guard');
  await expect(page.locator('.pv-signed polyline')).toBeVisible();
  await page.pdf({path:require('path').join(process.env.REOS_DATA_DIR,'printed.pdf'),format:'A4'});
  await page.emulateMedia({media:'screen'});
  await page.getByRole('button',{name:'Close dialog'}).click();
  console.log('PASS password visibility, signed voucher PDF and selected voucher printing');
  await page.getByText('View linked expenses').click();
  await expect(page.getByText(/PV-.*City security/)).toBeVisible();
  await page.getByRole('button',{name:'Record expense',exact:true}).click();
  await page.getByLabel('Expense category').selectOption('Maintenance');
  await page.getByLabel('Expense type').selectOption('Capital');
  await page.getByLabel('Description',{exact:true}).fill('New gate');
  await page.getByLabel('Amount (USD)',{exact:true}).fill('1200');
  await page.getByRole('button',{name:'Save expense'}).click();
  await expect(page.getByRole('row').filter({hasText:'New gate'})).toContainText('Capital');
  await page.goto(baseURL+'/properties');
  await page.getByRole('button',{name:'Add unit',exact:true}).first().click();
  await page.getByLabel('Unit number / name').fill('Pump room');
  await page.getByLabel('Unit type').selectOption('Other');
  await page.getByLabel('Non-lettable unit').check();
  await expect(page.locator('input[name=rent]')).toHaveCount(0);
  await page.getByRole('button',{name:'Save unit'}).click();
  await expect(page.getByRole('row').filter({hasText:'Pump room'})).toContainText('Non-lettable');
  console.log('PASS expense dropdowns and non-lettable unit creation without rent');
  const pump = page.getByRole('row').filter({ hasText: 'Pump room' });
  const unitEditor = page.getByRole('dialog', { name: 'Edit unit' });
  await expect(page.getByRole('button', { name: /^Make (non-)?lettable$/ })).toHaveCount(0);
  const letting = unitEditor.getByLabel('Letting status');
  await pump.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(letting).toHaveValue('Non-lettable');
  await letting.selectOption({ label: 'Lettable' });
  await unitEditor.getByLabel('Monthly rent (USD)').fill('125.50');
  await unitEditor.getByRole('button', { name: 'Save changes' }).click();
  await expect(pump).toContainText('Available');
  await expect(pump).toContainText('$125.50');
  await pump.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(letting).toHaveValue('Available');
  await letting.selectOption({ label: 'Non-lettable' });
  await expect(unitEditor.locator('[name=rent]')).toHaveCount(0);
  await unitEditor.getByRole('button', { name: 'Save changes' }).click();
  await expect(pump).toContainText('Non-lettable');
  await page.getByRole('row').filter({ hasText: 'Occupied' }).first()
    .getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(letting).toBeDisabled();
  await expect(letting.locator('option:checked')).toHaveText('Lettable');
  await expect(unitEditor).toContainText('locked while a tenant is assigned');
  await unitEditor.getByRole('button', { name: 'Save changes' }).click();
  await expect(unitEditor).toHaveCount(0);
  const updatedUnits = (await (await read(b, orgB)).json()).units;
  assert.equal(updatedUnits.find(u => u.name === 'Pump room').rent, 0);
  const occupied = updatedUnits.find(u => u.status === 'Occupied');
  assert.equal((await write(b, orgB, {
    action: 'revise', entity: 'units', id: occupied.id, original: occupied,
    values: { name: occupied.name, type: occupied.type, status: 'Non-lettable' },
  })).status(), 409);
  console.log('PASS letting status changes, rent reset and occupied unit protection');
  await require('./check-tenancy-documents.cjs')({page,baseURL,orgB,headers,write,b,read,send,password,otp});
  await page.goto(baseURL + '/');
  await page.getByLabel('Organization', { exact: true }).selectOption(orgA);
  await expect(page.getByLabel('Property', { exact: true })).toContainText('Watifa Apartments');
  await page.reload();
  await expect(page.getByLabel('Organization', { exact: true })).toHaveValue(orgA);
  await page.getByLabel('Reporting month').fill('2026-12');
  await page.screenshot({ path: 'artifacts/portfolio.png' });
  await page.getByRole('button', { name: 'Search workspace' }).click();
  await page.getByPlaceholder('Search names, units, references\u2026').fill('Watifa');
  await page.locator('.search-pop > button').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await page.locator('.unit-tiles button').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '12M', exact: true }).click();
  await expect(page.locator('.trend-bars button')).toHaveCount(12);
  await page.locator('.trend-bars button').first().click();
  await expect(page.locator('.portfolio-view')).toContainText('Watifa Apartments');
  await page.locator('.app main').screenshot({ path: 'artifacts/lanai-overview.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.cash-trend')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/lanai-mobile.png' });
  await page.getByRole('button', { name: 'Toggle menu' }).click();
  await expect(page.getByRole('link', { name: 'Suppliers', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close navigation' }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(baseURL + '/reports');
  await expect(page.locator('.report-wordmark').first()).toContainText('Organization A');
  await page.getByLabel('Reporting month').fill('2026-12');
  for (const [preset, expected] of [
    ['2', 'Nov 2026'],
    ['3', 'Oct 2026'],
    ['year', 'Jan 2026'],
    ['quarter', 'Oct 2026'],
  ]) {
    await page.getByLabel('Reporting range').selectOption(preset);
    await expect(page.locator('.period-label')).toContainText(expected);
  }
  await expect(page.locator('.period-label')).toContainText('Oct 2026');
  let netIncome;
  for (const [button, ext] of [
    ['Download reports XLSX', 'xlsx'],
    ['Download reports PDF', 'pdf'],
  ]) {
    const result = page.waitForEvent('download', { timeout: 15000 });
    await page.getByRole('button', { name: button, exact: true }).click();
    const download = await result;
    const file = require('path').join(process.env.REOS_DATA_DIR, 'quarter.' + ext);
    await download.saveAs(file);
    if (ext === 'xlsx') {
      const book = new (require('../frontend/node_modules/exceljs').Workbook)();
      await book.xlsx.readFile(file);
      assert.deepEqual(book.worksheets.map(s => s.name), ['Owner statement', 'Expenses', 'Payments']);
      assert.equal(book.getWorksheet('Expenses').getCell('I18').result, 2751.25);
      assert.equal(book.getWorksheet('Payments').rowCount, 12);
      netIncome = book.getWorksheet('Owner statement').getCell('B8').result;
    } else assert.equal(require('fs').readFileSync(file).slice(0, 4).toString(), '%PDF');
  }
  for (const [section, sheet] of [['overview', 'Overview'], ['vouchers', 'Payment vouchers']]) {
    await page.goto(baseURL + '/' + section);
    await expect(page.locator('.period-label')).toContainText('Oct 2026');
    const result = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download ' + section + ' XLSX', exact: true }).click();
    const book = new (require('../frontend/node_modules/exceljs').Workbook)();
    await book.xlsx.readFile(await (await result).path());
    assert.deepEqual(book.worksheets.map(s => s.name), [sheet]);
    if (section === 'overview') {
      assert.equal(book.worksheets[0].getCell('A7').value, '2026-12');
      assert.equal(book.worksheets[0].getCell('E8').result, netIncome);
    } else assert.equal(book.worksheets[0].getCell('A5').value, id);
  }
  await page.goto(baseURL + '/invoices');
  await page
    .getByRole('button', { name: /View invoice/ })
    .first()
    .click();
  const invoice = page.waitForEvent('download', { timeout: 10000 });
  await page.getByRole('button', { name: 'Download invoice PDF' }).click();
  assert.ok((await invoice).suggestedFilename().endsWith('.pdf'));
  await page.goto(baseURL + '/settings');
  await page.getByLabel('Organization name', { exact: true }).fill('Fresh workspace');
  await page.getByRole('button', { name: 'Create organization', exact: true }).click();
  await expect(page.getByLabel('Property', { exact: true })).toContainText('No properties yet');
  await expect(page.getByRole('heading', { name: 'Organization & access' })).toBeVisible();
  await page.goto(baseURL + '/');
  await expect(page.getByRole('heading', { name: 'Welcome to Lanai' })).toBeVisible();
  await page.screenshot({ path: 'artifacts/lanai-start.png' });
  await page.getByRole('button', { name: 'Quick create' }).click();
  await page.locator('.create-grid').getByText('Add property').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New organization', exact: true }).click();
  const orgDialog = page.getByRole('dialog', { name: 'New organization' });
  await orgDialog.getByLabel('Organization name').fill('Sidebar workspace');
  await orgDialog.getByRole('button', { name: 'Create organization' }).click();
  await expect(
    page.getByLabel('Organization', { exact: true }).locator('option:checked'),
  ).toHaveText('Sidebar workspace / owner');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Create account', exact: true }).first().click();
  await expect(page.getByLabel('Organization name')).toBeVisible();
  await expect(page.getByText(/local demo workspace/i)).toHaveCount(0);
  await browser.close();
  await a.dispose();
  await b.dispose();
  console.log(
    'PASS authentication, isolated databases, guessed IDs, concurrent requests, viewer/editor restrictions, CSRF, logout, organization switching, voucher settlement, PDF downloads and Excel reconciliation',
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
