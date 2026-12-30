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
            sql: 'SELECT u.id,u.name,u.email,COALESCE(ms.role,m.role) role,ms.property FROM users u JOIN memberships m ON m.user_id=u.id LEFT JOIN member_scopes ms ON ms.uid=u.id AND ms.org=m.organization_id WHERE m.organization_id=?',
            args: [org.id],
          })
        ).rows;
        if (org.role === 'owner')
          members.push(
            ...(
              await db.execute({
                sql: "SELECT digest AS id,'Invitation pending' name,email,role,property FROM invitations WHERE org=? AND expires>?",
                args: [org.id, Date.now()],
              })
            ).rows.map((r, i) => ({ ...r, id: 'invite-' + i })),
          );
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
