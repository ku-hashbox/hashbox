import type { MiddlewareHandler } from 'hono';
import type { Env } from '../env';
import { fail } from './errors';

/** 1분 고정 창. 창 안에서 limit번까지 허용하고 limit+1번째부터 429 */
export const RATE_WINDOW_MS = 60_000;
/** 이 시간이 지난 카운터 행은 cron이 지운다 */
export const RATE_RETENTION_MS = 60 * 60 * 1_000;

const DEFAULT_LIMITS = {
  create: 10,
  open: 30,
} as const;

type Scope = keyof typeof DEFAULT_LIMITS;

const LIMIT_VARS: Record<Scope, keyof Env> = {
  create: 'RATE_LIMIT_CREATE',
  open: 'RATE_LIMIT_OPEN',
};

/** 원자적 증가. 같은 창의 행이 있으면 +1, 없으면 1로 만든다 */
const HIT = `
INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
RETURNING count`;

/** 환경변수로 한도를 바꿀 수 있다 (로컬 E2E 등). 잘못된 값이면 기본값 */
function limitFor(env: Env, scope: Scope): number {
  const raw = env[LIMIT_VARS[scope]];
  const n = typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_LIMITS[scope];
}

/** IP 원문은 저장하지 않는다 */
async function hashIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  let bin = '';
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** IP 기준 요청 제한 (D1 카운터). 한도를 넘으면 핸들러까지 가지 않고 429로 응답 */
export function rateLimit(scope: Scope): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const now = Date.now();
    const windowStart = now - (now % RATE_WINDOW_MS);
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
    const key = `${scope}:${await hashIp(ip)}`;

    const row = await c.env.DB.prepare(HIT).bind(key, windowStart).first<{ count: number }>();
    if ((row?.count ?? 0) > limitFor(c.env, scope)) {
      const retryAfter = Math.ceil((windowStart + RATE_WINDOW_MS - now) / 1_000);
      c.header('Retry-After', String(Math.max(1, retryAfter)));
      return fail(c, 429, 'RATE_LIMITED', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
    }

    await next();
  };
}
