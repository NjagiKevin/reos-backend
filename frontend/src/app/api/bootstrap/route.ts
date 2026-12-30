import { NextRequest, NextResponse } from 'next/server';
import { failure, sessionAccess } from '@/lib/identity';
import { inOrganization, snapshot } from '@/lib/database';

export async function GET(req: NextRequest) {
  try {
    const { user, organizations } = await sessionAccess(req);
    const preferred = req.headers.get('x-organization-id');
    const current = organizations.find((o) => o.id === preferred) ?? organizations[0];
    const records = current
      ? await inOrganization(current.database_file, () =>
          snapshot(current.role, current.propertyId),
        )
      : null;
    return NextResponse.json(
      {
        user,
        organizations: organizations.map(({ id, name, role }) => ({ id, name, role })),
        selected: current?.id,
        records,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return failure(error, 'workspace');
  }
}
