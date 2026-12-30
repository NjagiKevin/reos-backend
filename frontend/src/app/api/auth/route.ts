import { NextRequest, NextResponse } from 'next/server';
import { sessionInfo, authAction, failure, identity, organization } from '@/lib/identity';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const info = await sessionInfo(req);
    let members: unknown[] = [];
    if (req.headers.get('x-organization-id')) {
      const org = await organization(req);
      if (['owner', 'admin'].includes(String(org.role))) {
        const db = await identity();
        members = (
          await db.execute({
            sql: 'SELECT u.id,u.name,u.email,m.role FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.organization_id=?',
            args: [org.id],
          })
        ).rows;
      }
    }
    return NextResponse.json({ ...info, members }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return failure(e, 'account');
  }
}
export async function POST(req: NextRequest) {
  try {
    return await authAction(req);
  } catch (e) {
    return failure(e, 'account');
  }
}
