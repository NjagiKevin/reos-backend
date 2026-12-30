import { senderMode } from '@/lib/mail';
export const dynamic = 'force-dynamic';
export function GET() {
  const configured = Boolean(
    process.env.TURSO_DATABASE_URL &&
    process.env.TURSO_AUTH_TOKEN &&
    process.env.EMAIL_FROM &&
    process.env.RESEND_API_KEY,
  );
  return Response.json(
    { status: configured ? 'ready' : 'unconfigured', tenantEmail: senderMode() },
    { status: configured ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
