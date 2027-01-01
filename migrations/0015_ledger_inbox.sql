-- 폰에서 읽은 결제 알림. 원문이 들어 있어 이 기기에만 두고 동기화하지 않는다(src/data/sync/tables.ts의 LOCAL_ONLY).
-- 금액과 가게는 볼 때마다 원문에서 읽는다. 읽는 방법이 나아지면 이미 온 알림에도 적용된다.
CREATE TABLE ledger_inbox (
  id        TEXT    PRIMARY KEY NOT NULL,
  app       TEXT    NOT NULL, -- 패키지 이름
  app_name  TEXT    NOT NULL,
  title     TEXT    NOT NULL,
  text      TEXT    NOT NULL,
  posted_at INTEGER NOT NULL,
  state     TEXT    NOT NULL DEFAULT 'new', -- new, done, skipped
  alone     INTEGER NOT NULL DEFAULT 0, -- 사용자가 따로 적기로 한 것. 다른 알림과 합치지 않는다
  tx_id     TEXT
);
