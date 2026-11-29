import type { MiddlewareHandler } from 'hono';
import type { Env } from '../env'; // ← Env가 정의된 파일 경로로 맞추기

type LimiterName = 'CREATE_LIMITER' | 'OPEN_LIMITER';

/** IP 기준 요청 제한. 한도를 넘으면 핸들러까지 가지 않고 429로 응답 */
export function rateLimit(
  limiter: LimiterName,
  scope: string,
): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
    const { success } = await c.env[limiter].limit({ key: `${scope}:${ip}` });

    if (!success) {
      c.header('Retry-After', '60');
      return c.json(
        { error: 'rate_limited', message: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.' },
        429,
      );
    }

    await next(); // 통과 → 원래 핸들러로
  };
}
