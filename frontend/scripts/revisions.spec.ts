import { test, expect } from '@playwright/test';
import { database, mutate, inOrganization, snapshot } from '../src/lib/database';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

test('edits are scoped, validated, audited and reversible in shared storage', async ({}, info) => {
  Object.assign(process.env, {
    TURSO_DATABASE_URL: '',
    TURSO_AUTH_TOKEN: '',
    LANAI_TEST_MODE: '1',
    REOS_SINGLE_FILE: 'file:' + path.resolve(info.outputPath('test.db')).replaceAll('\\', '/'),
  });
  const actor = { name: 'Test', userName: 'Taylor', userId: 'user1', role: 'owner' };
  const org = () => 'org-' + randomUUID() + '.db';
  await inOrganization(org(), async () => {
    const db = await database();
    try {
      const { id: property_id } = await mutate(
        { action: 'property', name: 'Oak', address: 'Lane' },
        actor,
      );
      const original = { name: 'Oak', address: 'Lane' };
      const edit = {
        action: 'revise',
        entity: 'properties',
        id: property_id,
        original,
        values: { ...original, address: 'Road' },
      };
      for (const role of ['viewer', 'landlord', 'accountant', 'caretaker'])
        await expect(mutate(edit, { ...actor, role })).rejects.toMatchObject({ status: 403 });
      await inOrganization(org(), async () => {
        await expect(mutate(edit, actor)).rejects.toMatchObject({ status: 409 });
      });
      await mutate(edit, { ...actor, role: 'editor' });
      await expect(mutate(edit, actor)).rejects.toMatchObject({ status: 409 });
      const date = '2026-02-01';
      const values = {
        category: 'Cleaning',
        amount: '10',
        description: 'Windows',
        date,
        expense_type: 'Operating',
      };
      const { id } = await mutate({ action: 'expense', property_id, ...values }, actor);
      const change = {
        action: 'revise',
        entity: 'expenses',
        id,
        original: { ...values, amount: 1000 },
        values: { ...values, amount: '15.50' },
        reason: 'Receipt',
      };
      await expect(mutate(change, { ...actor, role: 'editor' })).rejects.toMatchObject({
        status: 403,
      });
      await expect(mutate({ ...change, reason: '' }, actor)).rejects.toMatchObject({ status: 409 });
      await mutate(change, { ...actor, role: 'accountant' });
      await mutate({ ...change, reverse: true, original: { ...values, amount: 1550 } }, actor);
      const data = await snapshot('owner');
      expect(data.expenses).toHaveLength(0);
      expect(data.revisions[0]).toMatchObject({
        operation: 'Reverse',
        previous_amount: 1550,
        new_amount: 0,
      });
      expect(data.revisions[1]).toMatchObject({
        operation: 'Edit',
        reason: 'Receipt',
        previous_amount: 1000,
        new_amount: 1550,
      });
      expect((await snapshot('editor')).revisions).toHaveLength(0);
      const voucher = await mutate(
        { action: 'voucher', property_id, payee: 'Service', ...values },
        actor,
      );
      const review = {
        action: 'review',
        id: voucher.id,
        decision: 'Approved',
        signature: actor.userName,
      };
      const update = {
        ...change,
        entity: 'vouchers',
        id: voucher.id,
        original: { ...change.original, payee: 'Service' },
        values: { ...change.values, payee: 'Service' },
      };
      await mutate(update, actor);
      await expect(mutate(review, actor)).rejects.toMatchObject({ status: 409 });
      await mutate(
        { ...review, revision_id: (await snapshot('owner')).vouchers[0].revision_id },
        actor,
      );
      await expect(
        mutate({ ...update, original: { ...update.original, amount: 1550 } }, actor),
      ).rejects.toMatchObject({ status: 409 });
    } finally {
      db.close();
    }
  });
});
