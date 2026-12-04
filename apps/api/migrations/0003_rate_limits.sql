-- IP당 요청 제한 카운터 (1분 고정 창). IP는 SHA-256 해시로만 저장하고 cron이 1시간 뒤 지운다.
CREATE TABLE rate_limits (
  key          TEXT    NOT NULL, -- '<scope>:<sha256(ip) base64url>'
  window_start INTEGER NOT NULL, -- 창 시작 시각 (ms, 1분 단위로 내림)
  count        INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
) WITHOUT ROWID;

CREATE INDEX idx_rate_limits_window ON rate_limits (window_start);
