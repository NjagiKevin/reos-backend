import { sendMail } from './mail';
import { randomInt } from 'node:crypto';
import { connectStorage, StorageConfigError } from './storage';
import type { Client } from '@libsql/client';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
const globalAuth = globalThis as unknown as { identity?: Client; identityReady?: Promise<void> };
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function identity() {
  globalAuth.identity ??= connectStorage('identity.db');
  const db = globalAuth.identity;
  globalAuth.identityReady ??= db
    .executeMultiple(
      `CREATE TABLE IF NOT EXISTS challenges(email TEXT PRIMARY KEY,challenge TEXT,digest TEXT,expires INTEGER,tries INTEGER,sent INTEGER);
CREATE TABLE IF NOT EXISTS invitations(digest TEXT PRIMARY KEY,email TEXT NOT NULL,org TEXT NOT NULL,role TEXT NOT NULL,property TEXT,expires INTEGER NOT NULL,UNIQUE(email,org));
CREATE TABLE IF NOT EXISTS member_scopes(uid TEXT,org TEXT,role TEXT NOT NULL,property TEXT,PRIMARY KEY(uid,org));
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL);CREATE TABLE IF NOT EXISTS organizations(id TEXT PRIMARY KEY,name TEXT NOT NULL,database_file TEXT UNIQUE NOT NULL);CREATE TABLE IF NOT EXISTS memberships(user_id TEXT NOT NULL REFERENCES users(id),organization_id TEXT NOT NULL REFERENCES organizations(id),role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),PRIMARY KEY(user_id,organization_id));CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS login_attempts(email TEXT PRIMARY KEY,attempts INTEGER NOT NULL,reset INTEGER NOT NULL);`,
    )
    .catch((error) => {
      // A temporary outage must not poison subsequent requests on a warm instance.
      globalAuth.identityReady = undefined;
      throw error;
    });
  await globalAuth.identityReady;
  return db;
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const passwordHash = (s: string) => {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(s, salt, 64).toString('hex');
};
const verify = (s: string, stored: string) => {
  const [salt, key] = stored.split(':');
  return timingSafeEqual(scryptSync(s, salt, 64), Buffer.from(key, 'hex'));
};
export function checkOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host'))
    throw new HttpError(403, 'Origin not allowed');
}
export async function user(req: NextRequest) {
  const token = req.cookies.get('reos_session')?.value;
  if (!token) throw new HttpError(401, 'Sign in to continue');
  const db = await identity();
  const row = (
    await db.execute({
      sql: 'SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?',
      args: [hash(token), Date.now()],
    })
  ).rows[0];
  if (!row) throw new HttpError(401, 'Your session has expired');
  return row;
}
// One database request authenticates the session and resolves its memberships.
// Only the server uses database_file. Never serialize these rows directly.
export async function sessionAccess(req: NextRequest) {
  const token = req.cookies.get('reos_session')?.value;
  if (!token) throw new HttpError(401, 'Sign in to continue');
  const db = await identity();
  const { rows } = await db.execute({
    sql: `SELECT u.id,u.name,u.email,o.id AS org_id,o.name AS org_name,o.database_file,COALESCE(ms.role,m.role) role,ms.property
 FROM sessions s JOIN users u ON u.id=s.user_id
 LEFT JOIN memberships m ON m.user_id=u.id LEFT JOIN organizations o ON o.id=m.organization_id
 LEFT JOIN member_scopes ms ON ms.uid=u.id AND ms.org=o.id
 WHERE s.token=? AND s.expires>? ORDER BY lower(trim(o.name)),m.role='owner',o.id`,
    args: [hash(token), Date.now()],
  });
  const first = rows[0];
  if (!first) throw new HttpError(401, 'Your session has expired');
  return {
    user: { id: String(first.id), name: String(first.name), email: String(first.email) },
    organizations: rows
      .filter((r) => r.org_id)
      .map((r) => ({
        id: String(r.org_id),
        name: String(r.org_name),
        role: String(r.role),
        propertyId: r.property ? String(r.property) : undefined,
        database_file: String(r.database_file),
      })),
  };
}
export async function organization(req: NextRequest) {
  const access = await sessionAccess(req);
  const id = req.headers.get('x-organization-id');
  if (!id) throw new HttpError(400, 'Select an organization');
  const org = access.organizations.find((o) => o.id === id);
  if (!org) throw new HttpError(403, 'Organization access denied');
  return { ...org, userId: access.user.id, userName: access.user.name };
}
export async function sessionInfo(req: NextRequest) {
  const { user, organizations } = await sessionAccess(req);
  return { user, organizations: organizations.map(({ id, name, role }) => ({ id, name, role })) };
}
const credentials = z.object({
  email: z
    .string()
    .email()
    .transform((s) => s.toLowerCase().trim()),
  password: z.string().min(12).max(128),
});
async function challengeEmail(
  db: Client,
  email: string,
  purpose: string,
  body: Record<string, unknown>,
) {
  const now = Date.now();
  if (body.challenge) {
    const challenge = z.string().uuid().parse(body.challenge);
    const code = z
      .string()
      .regex(/^[0-9]{6}$/)
      .parse(body.code);
    const result = await db.execute({
      sql: 'DELETE FROM challenges WHERE email=? AND challenge=? AND expires>? AND tries<5 AND digest=?',
      args: [email, challenge, now, hash(challenge + purpose + code)],
    });
    if (!result.rowsAffected) {
      await db.execute({
        sql: 'UPDATE challenges SET tries=tries+1 WHERE email=? AND challenge=? AND tries<5',
        args: [email, challenge],
      });
      throw new HttpError(401, 'Invalid or expired code. Request a new code after five attempts.');
    }
    return;
  }
  const challenge = randomUUID(),
    code = randomInt(1000000).toString().padStart(6, '0');
  const issued = await db.execute({
    sql: 'INSERT INTO challenges VALUES(?,?,?,?,0,?) ON CONFLICT(email) DO UPDATE SET challenge=excluded.challenge,digest=excluded.digest,expires=excluded.expires,tries=0,sent=excluded.sent WHERE challenges.sent<=?',
    args: [email, challenge, hash(challenge + purpose + code), now + 600000, now, now - 60000],
  });
  if (!issued.rowsAffected) throw new HttpError(429, 'Please wait one minute between codes.');
  try {
    const delivery = await sendMail(
      email,
      'Your Lanai verification code',
      'Your ' +
        (purpose === 'login' ? 'sign-in' : 'registration') +
        ' code is ' +
        code +
        '. This code expires in 10 minutes. Do not share it.',
    );
    return NextResponse.json(
      { challenge, delivery, email },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    await db.execute({ sql: 'DELETE FROM challenges WHERE challenge=?', args: [challenge] });
    throw new HttpError(503, 'Unable to send verification email. Please try again later.');
  }
}
const staffRoles = z.enum(['admin', 'editor', 'accountant', 'caretaker', 'landlord', 'viewer']);
async function assign(
  tx: import('@libsql/client').Transaction,
  uid: string,
  org: string,
  role: string,
  property: string | null,
) {
  const scoped = ['accountant', 'caretaker', 'landlord'].includes(role);
  await tx.execute({
    sql: 'INSERT INTO memberships VALUES (?,?,?) ON CONFLICT(user_id,organization_id) DO UPDATE SET role=excluded.role',
    args: [uid, org, scoped ? 'viewer' : role],
  });
  await tx.execute({ sql: 'DELETE FROM member_scopes WHERE uid=? AND org=?', args: [uid, org] });
  if (scoped)
    await tx.execute({
      sql: 'INSERT INTO member_scopes VALUES(?,?,?,?)',
      args: [uid, org, role, property],
    });
}
async function uniqueOrg(db: Client, name: string) {
  if (
    (
      await db.execute({
        sql: 'SELECT 1 FROM organizations WHERE lower(trim(name))=lower(?) LIMIT 1',
        args: [name],
      })
    ).rows.length
  )
    throw new HttpError(
      409,
      'That organization name is in use. Ask the company owner for an invitation or choose another name.',
    );
}
export async function authAction(req: NextRequest) {
  checkOrigin(req);
  let body;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, 'Invalid request body');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid request body');
  const db = await identity().catch((error) => {
    throw new AccountStorageError(error);
  });
  if (body.action === 'signup' || body.action === 'login') {
    const c = credentials.parse(body);
    const attempt = (
      await db.execute({ sql: 'SELECT * FROM login_attempts WHERE email=?', args: [c.email] })
    ).rows[0];
    if (attempt && Number(attempt.reset) > Date.now() && Number(attempt.attempts) >= 10)
      throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const token = randomBytes(32).toString('hex');
    const session = (id: string) => ({
      sql: 'INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)',
      args: [hash(token), id, Date.now() + 86400000],
    });
    if (body.action === 'signup') {
      const name = z.string().trim().min(1).max(100).parse(body.name);
      const invite = body.invite ? hash(z.string().trim().min(20).max(100).parse(body.invite)) : '';
      const orgName = invite ? '' : z.string().trim().min(1).max(100).parse(body.organization);
      if (!invite) await uniqueOrg(db, orgName);
      const claim = Boolean(body.setupCode);
      if (claim && (process.env.LANAI_TEST_MODE !== '1' || process.env.TURSO_DATABASE_URL))
        throw new HttpError(400, 'Invalid signup request');
      if (claim) {
        const secret = process.env.REOS_DEMO_SETUP_CODE;
        if (
          !secret ||
          secret.length < 20 ||
          typeof body.setupCode !== 'string' ||
          !timingSafeEqual(Buffer.from(hash(secret)), Buffer.from(hash(body.setupCode)))
        )
          throw new HttpError(403, 'Invalid setup code');
        if (
          (await db.execute("SELECT 1 FROM organizations WHERE database_file='reos-demo.db'")).rows
            .length
        )
          throw new HttpError(409, 'Demo workspace already assigned');
      }
      if (
        (await db.execute({ sql: 'SELECT id FROM users WHERE email=?', args: [c.email] })).rows
          .length
      )
        throw new HttpError(400, 'Unable to create account with that email');
      if (
        invite &&
        !(
          await db.execute({
            sql: 'SELECT 1 FROM invitations WHERE digest=? AND email=? AND expires>?',
            args: [invite, c.email, Date.now()],
          })
        ).rows.length
      )
        throw new HttpError(
          400,
          'Check the invitation code and email or ask for a new invitation.',
        );
      const pending =
        process.env.LANAI_OTP_ENABLED === 'true' &&
        (await challengeEmail(db, c.email, 'signup', body));
      if (pending) return pending;
      const encoded = passwordHash(c.password);
      const id = randomUUID();
      const org = randomUUID();
      if (invite) {
        const tx = await db.transaction('write');
        try {
          const row = (
            await tx.execute({
              sql: 'DELETE FROM invitations WHERE digest=? AND email=? AND expires>? RETURNING *',
              args: [invite, c.email, Date.now()],
            })
          ).rows[0];
          if (!row) throw new HttpError(409, 'Invitation already used or expired');
          await tx.execute({
            sql: 'INSERT INTO users VALUES (?,?,?,?)',
            args: [id, name, c.email, encoded],
          });
          await assign(
            tx,
            id,
            String(row.org),
            staffRoles.parse(row.role),
            row.property ? String(row.property) : null,
          );
          await tx.execute(session(id));
          await tx.commit();
        } finally {
          tx.close();
        }
      } else
        // Commit signup and the initial session together in one Turso request.
        try {
          await db.batch(
            [
              {
                sql: 'INSERT INTO users (id,name,email,password) VALUES (?,?,?,?)',
                args: [id, name, c.email, encoded],
              },
              {
                sql: 'INSERT INTO organizations (id,name,database_file) VALUES (?,?,?)',
                args: [org, orgName, claim ? 'reos-demo.db' : `org-${org}.db`],
              },
              {
                sql: 'INSERT INTO memberships (user_id,organization_id,role) VALUES (?,?,?)',
                args: [id, org, 'owner'],
              },
              session(id),
            ],
            'write',
          );
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.includes('UNIQUE constraint failed: users.email')
          )
            throw new HttpError(400, 'Unable to create account with that email');
          throw error;
        }
    } else {
      await db.execute({
        sql: 'INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(email) DO UPDATE SET attempts=CASE WHEN reset<? THEN 1 ELSE attempts+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END',
        args: [c.email, Date.now() + 900000, Date.now(), Date.now()],
      });
      const found = (
        await db.execute({ sql: 'SELECT * FROM users WHERE email=?', args: [c.email] })
      ).rows[0];
      if (!found || !verify(c.password, String(found.password)))
        throw new HttpError(401, 'Invalid email or password');
      const pending =
        process.env.LANAI_OTP_ENABLED === 'true' &&
        (await challengeEmail(db, c.email, 'login', body));
      if (pending) return pending;
      await db.batch(
        [
          { sql: 'DELETE FROM login_attempts WHERE email=?', args: [c.email] },
          session(String(found.id)),
        ],
        'write',
      );
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set('reos_session', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.nextUrl.protocol === 'https:',
      path: '/',
      maxAge: 86400,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  if (body.action === 'logout') {
    const token = req.cookies.get('reos_session')?.value;
    if (token) await db.execute({ sql: 'DELETE FROM sessions WHERE token=?', args: [hash(token)] });
    const res = NextResponse.json({ ok: true });
    res.cookies.set('reos_session', '', {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 0,
    });
    return res;
  }
  const u = await user(req);
  if (body.action === 'organization') {
    const name = z.string().trim().min(1).max(100).parse(body.name),
      id = randomUUID();
    await uniqueOrg(db, name);
    await db.batch(
      [
        { sql: 'INSERT INTO organizations VALUES (?,?,?)', args: [id, name, `org-${id}.db`] },
        { sql: 'INSERT INTO memberships VALUES (?,?,?)', args: [u.id, id, 'owner'] },
      ],
      'write',
    );
    return NextResponse.json({ id });
  }
  if (body.action === 'member' || body.action === 'remove') {
    const org = await organization(req);
    const email = z.string().trim().email().toLowerCase().parse(body.email);
    const role = body.action === 'remove' ? null : staffRoles.parse(body.role);
    const property = role === 'landlord' ? z.string().min(1).max(200).parse(body.property) : null;
    let inviteCode = '';
    const tx = await db.transaction('write');
    try {
      // Recheck the caller and target under the same write lock as the change.
      const membership = async (id: string) =>
        (
          await tx.execute({
            sql: 'SELECT role FROM memberships WHERE user_id=? AND organization_id=?',
            args: [id, org.id],
          })
        ).rows[0]?.role;
      const caller = await membership(org.userId);
      if (caller !== 'owner')
        throw new HttpError(403, 'Only the company owner can change team access');
      const member = (
        await tx.execute({ sql: 'SELECT id FROM users WHERE email=?', args: [email] })
      ).rows[0];
      await tx.execute({
        sql: 'DELETE FROM invitations WHERE org=? AND email=?',
        args: [org.id, email],
      });
      if (member) {
        const uid = String(member.id);
        if ((await membership(uid)) === 'owner')
          throw new HttpError(403, 'Cannot change the company owner');
        if (role) await assign(tx, uid, String(org.id), role, property);
        else {
          await tx.execute({
            sql: 'DELETE FROM member_scopes WHERE uid=? AND org=?',
            args: [uid, org.id],
          });
          await tx.execute({
            sql: 'DELETE FROM memberships WHERE user_id=? AND organization_id=?',
            args: [uid, org.id],
          });
        }
      } else if (role) {
        inviteCode = randomBytes(18).toString('hex');
        await tx.execute({
          sql: 'INSERT INTO invitations VALUES (?,?,?,?,?,?)',
          args: [hash(inviteCode), email, org.id, role, property, Date.now() + 7 * 86400000],
        });
      }
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      throw e;
    } finally {
      tx.close();
    }
    if (inviteCode) {
      let sent = false;
      if (body.sendInvite === 'yes') {
        try {
          await sendMail(
            email,
            'Lanai invitation from ' + org.name,
            'Join ' +
              org.name +
              ' as ' +
              role +
              '. Open Lanai, choose Create account, then Join by invitation. Use this email address and your one-time code ' +
              inviteCode +
              '. It expires in seven days.',
          );
          sent = true;
        } catch {
          /* The owner can share the code privately instead. */
        }
      }
      return NextResponse.json({ inviteCode, sent }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ ok: true });
  }
  throw new HttpError(400, 'Unknown action');
}
class AccountStorageError extends Error {
  constructor(cause: unknown) {
    super('Account database initialization failed', { cause });
  }
}

// Some fetch and header errors include credentials in the message. Only log
// allowlisted categories, never the underlying message, stack or request body.
function storageReason(error: unknown) {
  let reason = 'UNKNOWN';
  for (let i = 0; i < 5 && error instanceof Error; i++, error = error.cause) {
    if (error instanceof StorageConfigError) return 'CONFIG';
    if ('status' in error) {
      if (error.status === 401 || error.status === 403) return 'ACCESS';
      if (error.status === 404) return 'ENDPOINT';
      if (error.status === 429) return 'LIMIT';
    }
    if ('code' in error) {
      const code = String(error.code);
      if (['ENOTFOUND', 'EAI_AGAIN', 'ERR_INVALID_URL', 'URL_INVALID'].includes(code))
        return 'ENDPOINT';
      if (['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT'].includes(code))
        return 'NETWORK';
      if (code.startsWith('SQLITE_')) return 'SQL';
    }
    if (/header value|ByteString|invalid character in header/i.test(error.message)) return 'HEADER';
    if (/fetch failed/i.test(error.message)) reason = 'NETWORK';
    else if (error instanceof TypeError && reason === 'UNKNOWN') reason = 'TYPE';
  }
  return reason;
}

export function failure(e: unknown, operation = 'request') {
  if (!(e instanceof HttpError || e instanceof z.ZodError)) {
    const init = e instanceof AccountStorageError;
    const category = storageReason(e);
    const reference = (init ? 'DB-' + category + '-' : '') + randomUUID().slice(0, 8);
    if (e instanceof AccountStorageError) e = e.cause;
    const code = e instanceof Error && 'code' in e ? String(e.code) : '';
    const reason =
      e instanceof StorageConfigError
        ? 'DATABASE_CONFIGURATION'
        : /^[A-Z_0-9]{2,48}$/.test(code)
          ? code
          : 'UNEXPECTED';
    console.error('Lanai request failed', { operation, reference, reason, category });
    if (operation === 'account' || operation === 'workspace') {
      const message =
        reason === 'DATABASE_CONFIGURATION'
          ? 'The account database is not configured. Contact the administrator.'
          : operation === 'workspace'
            ? 'Signed in, but the workspace could not load. Refresh to try again.'
            : 'Account service unavailable. Please try again shortly.';
      return NextResponse.json(
        { error: message + ' Reference ' + reference },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }
  return NextResponse.json(
    {
      error:
        e instanceof HttpError
          ? e.message
          : e instanceof z.ZodError
            ? e.issues.map((i) => i.message).join('; ')
            : 'Request failed',
    },
    {
      status: e instanceof HttpError ? e.status : e instanceof z.ZodError ? 400 : 500,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
