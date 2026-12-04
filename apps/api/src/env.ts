export interface Env {
  DB: D1Database;
  BLOBS: R2Bucket;
  WEB_ORIGIN: string;
  /** 선택. 1분당 상자 생성 한도 (기본 10) */
  RATE_LIMIT_CREATE?: string;
  /** 선택. 1분당 열기 한도 (기본 30) */
  RATE_LIMIT_OPEN?: string;
}
