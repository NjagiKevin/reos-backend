import { expenseTypes } from './expense-options';
export const fields = {
  properties: ['name', 'address'],
  units: ['name', 'type', 'rent'],
  tenants: ['name', 'email', 'phone', 'start', 'end'],
  leads: ['name', 'email', 'interest'],
  maintenance: ['title', 'priority'],
  invoices: ['description', 'amount', 'due'],
  drafts: ['description', 'amount', 'due'],
  expenses: ['category', 'expense_type', 'description', 'amount', 'date'],
  vouchers: ['payee', 'category', 'expense_type', 'description', 'amount', 'date'],
  payments: ['amount', 'date', 'reference'],
  leases: ['terms'],
};
export type Entity = keyof typeof fields;
export const choices: Record<string, readonly string[]> = {
  type: ['One bedroom', 'Two bedroom', 'Studio', 'Three bedroom', 'Other'],
  priority: ['Low', 'Normal', 'Urgent'],
  expense_type: expenseTypes,
};
export const financial = (entity: Entity) => ['payments', 'expenses', 'invoices'].includes(entity);
export function allowed(role: string, entity: Entity) {
  if (financial(entity)) return ['owner', 'admin', 'accountant'].includes(role);
  return (
    ['owner', 'admin', 'editor'].includes(role) ||
    (role === 'accountant' && ['drafts', 'vouchers'].includes(entity)) ||
    (role === 'caretaker' && entity === 'maintenance')
  );
}
export function editable(entity: Entity, row: Record<string, unknown>) {
  return fields[entity].filter(
    (k) =>
      !(entity === 'units' && k === 'rent' && row.status === 'Non-lettable') &&
      !(entity === 'vouchers' && k === 'payee' && row.supplier_id),
  );
}
