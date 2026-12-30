import { notifyDemo } from '@/lib/mail';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { identity, checkOrigin, failure, HttpError } from '@/lib/identity';
const requestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).toLowerCase(),
  organization: z.string().trim().min(1).max(120),
  units: z.enum(['1–10', '11–50', '51–200', '201+']),
});
export async function POST(req: NextRequest) {
  try {
    checkOrigin(req);
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      throw new HttpError(415, 'Expected JSON');
    if (Number(req.headers.get('content-length')) > 4096)
      throw new HttpError(413, 'Request too large');
    const { name, email, organization, units } = requestSchema.parse(
      await req.json().catch(() => null),
    );
    const db = await identity();
    await db.execute(`CREATE TABLE IF NOT EXISTS demo_requests(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL,email TEXT NOT NULL,organization TEXT NOT NULL,
 units TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(email,organization,created_at))`);
    await db.execute(
      'CREATE TABLE IF NOT EXISTS demo_delivery(request_id INTEGER PRIMARY KEY,status TEXT,updated_at TEXT)',
    );
    const saved = await db.execute({
      sql: `INSERT OR IGNORE INTO demo_requests(name,email,organization,units)
 SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM demo_requests WHERE email=? AND organization=? AND created_at>=datetime('now','-10 minutes'))`,
      args: [name, email, organization, units, email, organization],
    });
    if (saved.rowsAffected) {
      try {
        await notifyDemo(db, Number(saved.lastInsertRowid));
      } catch {
        console.warn('Demo request saved. Email notification pending.');
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
