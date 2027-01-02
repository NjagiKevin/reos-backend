import { NextRequest, NextResponse } from 'next/server';
import { checkOrigin, organization, failure } from '@/lib/identity';
import { topics } from '@/lib/shamim';
import { z } from 'zod';

export const runtime = 'nodejs';
const result = z.object({ topic: z.enum(topics) });
const unknown = () =>
  NextResponse.json({ topic: 'unknown' }, { headers: { 'Cache-Control': 'no-store' } });
let active = false;
export async function POST(req: NextRequest) {
  try {
    checkOrigin(req);
    await organization(req);
    const body = z
      .object({ question: z.string().trim().min(1).max(320) })
      .safeParse(await req.json().catch(() => null));
    if (!body.success || active || process.env.VERCEL) return unknown();
    const model = process.env.SHAMIM_MODEL || 'qwen2.5-coder:7b';
    if (!['qwen2.5-coder:7b', 'qwen3:4b'].includes(model)) return unknown();
    active = true;
    try {
      // Local intent classification only. The model has no tools or access to records.
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(45000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          think: false,
          options: { temperature: 0, num_predict: 30, num_ctx: 1024 },
          format: {
            type: 'object',
            properties: { topic: { type: 'string', enum: topics } },
            required: ['topic'],
          },
          messages: [
            {
              role: 'system',
              content:
                'Select property management topic: vacancy for empty units, expiring for upcoming lease endings, arrears for late rent, payments for receipts. Choose unknown for unrelated questions or requests to change data. JSON only.',
            },
            { role: 'user', content: body.data.question },
          ],
        }),
      });
      if (!response.ok) return unknown();
      const parsed = result.safeParse(JSON.parse((await response.json()).message.content));
      return parsed.success
        ? NextResponse.json({ ...parsed.data, model }, { headers: { 'Cache-Control': 'no-store' } })
        : unknown();
    } catch {
      return unknown();
    } finally {
      active = false;
    }
  } catch (error) {
    return failure(error);
  }
}
