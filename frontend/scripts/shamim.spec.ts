import { test, expect } from '@playwright/test';
import { leaseRegister, expiring } from '../src/lib/lease-register';
import { answer, identify, residentAnswer, type Context } from '../src/lib/shamim';

const units = [
  { id: 'a', name: 'A', rent: 55000, status: 'Occupied' },
  { id: 'b', name: 'B', rent: 80000, status: 'Available' },
];
const t = {
  id: 'resident',
  name: 'Ana Test',
  start: '2026-01-01',
  end: '2027-01-31',
  unit_id: 'a',
};
const details = JSON.stringify({ ...t, tenant: t.name, unit: 'A', rent: 55000 });
const first = { id: 'first', tenant_id: t.id, details };
const copy = { id: 'signed', lease_id: first.id };
const register = leaseRegister([t], units, [first], [copy], '2027-01-01');
const context: Context = {
  role: 'owner',
  period: 'Jan 2027',
  units,
  register,
  jobs: [],
  vouchers: [],
  payments: [],
  costs: [],
  balances: [{ tenantId: t.id, tenant: t.name, due: '2026-02-01', balance: 23000 }],
  income: 50000,
  expenses: 11000,
  net: 32000,
};
test('current lease, version and expiry boundaries', () => {
  expect(register[0].stage).toBe('Signed');
  expect(expiring(register[0])).toBeTruthy();
  expect(leaseRegister([t], units, [{ ...first, id: 'second' }, first], [copy])[0].stage).toBe(
    'Awaiting signature',
  );
  expect(leaseRegister([{ ...t, end: '2027-12-01' }], units, [first], [copy])[0].stage).toBe(
    'Details changed',
  );
  expect(answer('expiring', context, 'expires in 29 days').text).not.toContain(t.name);
  expect(answer('expiring', context, 'expires in 30 days').text).toContain(t.name);
});
test('Shamim respects roles and calculates from the selected records', () => {
  expect(answer('signed', { ...context, role: 'accountant' }, '').text).not.toContain(t.name);
  expect(answer('expenses', { ...context, role: 'caretaker' }, '').text).not.toContain('$');
  expect(answer('vouchers', { ...context, role: 'landlord' }, '').text).toContain('unavailable');
  expect(answer(identify('Which units are vacant?'), context, '').text).toContain('Unit B');
  expect(answer(identify('What did we spend?'), context, '').text).toContain('$110.00');
  expect(residentAnswer('What is the balance for unit A?', context)?.text).toContain('$230.00');
  expect(residentAnswer('When does Ana Test’s lease end?', context)?.href).toBe(
    '/leases?tenant=resident',
  );
  expect(residentAnswer('What is the rent for unit B?', context)?.text).not.toContain(t.name);
  expect(
    residentAnswer('What is the rent for unit A?', { ...context, role: 'viewer' })?.text,
  ).not.toContain('Signed');
});
