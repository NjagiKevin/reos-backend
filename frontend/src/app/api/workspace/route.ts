import { NextRequest, NextResponse } from 'next/server';
import { snapshot, mutate, inOrganization } from '@/lib/database';
import { organization, checkOrigin, HttpError, failure } from '@/lib/identity';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const org = await organization(req);
    return NextResponse.json(await inOrganization(String(org.database_file), snapshot), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: NextRequest) {
  try {
    checkOrigin(req);
    const org = await organization(req);
    const body = await req.json();
    if (org.role === 'viewer') throw new HttpError(403, 'Viewers cannot change records');
    if (body.action === 'fee' && !['owner', 'admin'].includes(String(org.role)))
      throw new HttpError(403, 'Only administrators can change fees');
    const result = await inOrganization(String(org.database_file), () => mutate(body, org));
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
