import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@reosplatform.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
  const adminName = process.env.ADMIN_NAME || 'Super Admin';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existingAdmin) {
    console.log('Admin already exists, skipping seed');
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const [firstName, ...lastParts] = adminName.split(' ');
  const lastName = lastParts.join(' ') || 'Admin';

  await prisma.user.create({
    data: {
      email: adminEmail,
      firstName: firstName || 'Super',
      lastName: lastName,
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      status: 'ACTIVE',
      isEmailVerified: true,
    },
  });

  console.log(`Admin user created: ${adminEmail}`);

  const permissions = [
    { code: 'users:read', name: 'View Users', module: 'users' },
    { code: 'users:create', name: 'Create Users', module: 'users' },
    { code: 'users:update', name: 'Update Users', module: 'users' },
    { code: 'users:delete', name: 'Delete Users', module: 'users' },
    { code: 'properties:read', name: 'View Properties', module: 'properties' },
    { code: 'properties:create', name: 'Create Properties', module: 'properties' },
    { code: 'properties:update', name: 'Update Properties', module: 'properties' },
    { code: 'properties:delete', name: 'Delete Properties', module: 'properties' },
    { code: 'leads:read', name: 'View Leads', module: 'crm' },
    { code: 'leads:create', name: 'Create Leads', module: 'crm' },
    { code: 'leads:update', name: 'Update Leads', module: 'crm' },
    { code: 'leads:delete', name: 'Delete Leads', module: 'crm' },
    { code: 'tenants:read', name: 'View Tenants', module: 'tenants' },
    { code: 'tenants:create', name: 'Create Tenants', module: 'tenants' },
    { code: 'tenants:update', name: 'Update Tenants', module: 'tenants' },
    { code: 'leases:read', name: 'View Leases', module: 'leases' },
    { code: 'leases:create', name: 'Create Leases', module: 'leases' },
    { code: 'leases:update', name: 'Update Leases', module: 'leases' },
    { code: 'invoices:read', name: 'View Invoices', module: 'invoicing' },
    { code: 'invoices:create', name: 'Create Invoices', module: 'invoicing' },
    { code: 'invoices:update', name: 'Update Invoices', module: 'invoicing' },
    { code: 'payments:read', name: 'View Payments', module: 'payments' },
    { code: 'payments:create', name: 'Record Payments', module: 'payments' },
    { code: 'finance:read', name: 'View Finance', module: 'finance' },
    { code: 'reports:read', name: 'View Reports', module: 'reports' },
    { code: 'settings:read', name: 'View Settings', module: 'settings' },
    { code: 'settings:update', name: 'Update Settings', module: 'settings' },
    { code: 'admin:access', name: 'Admin Access', module: 'admin' },
  ];

  for (const perm of permissions) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: {},
      create: perm,
    });
  }

  console.log(`Seeded ${permissions.length} permissions`);

  const adminRole = await prisma.role.upsert({
    where: { name: 'Super Admin' },
    update: {},
    create: {
      name: 'Super Admin',
      description: 'Full system access',
      isSystem: true,
    },
  });

  const allPermissions = await prisma.permission.findMany();
  for (const perm of allPermissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  console.log('Assigned all permissions to Super Admin role');
  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
