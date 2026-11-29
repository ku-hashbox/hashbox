export interface Env {
  DB: D1Database;
  BLOBS: R2Bucket;
  WEB_ORIGIN: string;
  CREATE_LIMITER: RateLimit;
  OPEN_LIMITER: RateLimit;
}
