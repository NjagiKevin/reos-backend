import { NextRequest, NextResponse } from 'next/server';
import { finance } from '@/lib/collections';
import { signedLease, getProof, snapshot, mutate, inOrganization } from '@/lib/database';
import { organization, checkOrigin, HttpError, failure } from '@/lib/identity';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const org = await organization(req);
    const lease = req.nextUrl.searchParams.get('lease');
    if (lease) {
      if (!['owner', 'admin', 'editor'].includes(org.role))
        throw new HttpError(403, 'Lease access required');
      return NextResponse.json(
        await inOrganization(String(org.database_file), () => signedLease(lease)),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const documentId = req.nextUrl.searchParams.get('proof');
    if (documentId && !finance(org.role)) throw new HttpError(403, 'Finance access required');
    const result = await inOrganization(String(org.database_file), async () =>
      documentId
        ? getProof(documentId, req.nextUrl.searchParams.get('kind') || '')
        : snapshot(org.role, org.propertyId),
    );
    return NextResponse.json(result, {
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
    if (
      org.role === 'caretaker' &&
      !['payment', 'maintenance', 'resolve', 'revise'].includes(body.action)
    )
      throw new HttpError(403, 'Caretaker access only');
    if (
      org.role === 'accountant' &&
      ![
        'invoice',
        'payment',
        'cheque-status',
        'expense',
        'voucher',
        'supplier',
        'send-invoice',
        'send-receipt',
        'discard-draft',
        'revise',
      ].includes(body.action)
    )
      throw new HttpError(403, 'Accounting access only');
    if (['viewer', 'landlord'].includes(org.role))
      throw new HttpError(403, 'Viewers cannot change records');
    if (body.action === 'fee' && !['owner', 'admin'].includes(String(org.role)))
      throw new HttpError(403, 'Only administrators can change fees');
    const result = await inOrganization(String(org.database_file), () => mutate(body, org));
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
