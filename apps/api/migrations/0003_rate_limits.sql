-- IP당 요청 제한 카운터. IP는 SHA-256 해시로만 저장하고 1시간 뒤 cron이 삭제
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);
