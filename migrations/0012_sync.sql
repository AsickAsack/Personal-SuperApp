-- 서버 동기화. 여기 있는 표는 이 기기에만 두고 서버로 보내지 않는다.
-- 서버에 연결하면 src/data/sync가 동기화하는 표마다 변경을 sync_outbox에 적는 트리거를 만들고, 연결을 끊으면 지운다.
CREATE TABLE sync_state (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  server     TEXT    NOT NULL,            -- 서버 주소
  device_id  TEXT    NOT NULL,
  token      TEXT    NOT NULL,
  secret     TEXT    NOT NULL,            -- 내용을 암호화하는 열쇠. 서버에는 보내지 않는다
  cursor     TEXT    NOT NULL DEFAULT '0', -- 서버에서 어디까지 받았는지
  schema     TEXT    NOT NULL DEFAULT '',  -- 마지막으로 맞춘 때의 표와 열. 앱이 새 버전이 되면 달라진다
  changes    INTEGER NOT NULL DEFAULT 0,   -- 이 기기에서 고칠 때마다 1씩 오른다
  applying   INTEGER NOT NULL DEFAULT 0,   -- 받은 변경을 적는 동안 1. 트리거가 이때의 쓰기를 건너뛴다
  clock      INTEGER NOT NULL DEFAULT 0,   -- 지금까지 본 가장 늦은 수정 시각
  synced_at  INTEGER NOT NULL DEFAULT 0
);

-- 아직 올리지 않은 행
CREATE TABLE sync_outbox (
  tbl     TEXT    NOT NULL,
  row_id  TEXT    NOT NULL,
  version INTEGER NOT NULL, -- 마지막으로 고친 때의 sync_state.changes
  base    TEXT,             -- 고치기 전, 서버와 같던 때의 행(JSON). 새로 만든 행이면 NULL
  PRIMARY KEY (tbl, row_id)
);

-- 새 버전 앱이 보낸, 이 버전이 모르는 열. 이 기기에서 고쳐 올릴 때 함께 돌려보내 잃어버리지 않게 한다.
CREATE TABLE sync_extra (
  tbl    TEXT NOT NULL,
  row_id TEXT NOT NULL,
  data   TEXT NOT NULL,
  PRIMARY KEY (tbl, row_id)
);

-- 예전 버전은 기본 캘린더를 만든 시각으로 적었다. 고친 적이 없으면 0으로 바꿔, 다른 기기에서 고친 것을 덮지 않게 한다.
UPDATE calendars SET created_at = 0, updated_at = 0 WHERE created_at = updated_at AND deleted = 0 AND id IN (
  'cfcbe8ac-99e1-8bd8-bf12-e3b8a7344ecc', '61b99926-c802-8886-bbc3-f72dbb9a6527', 'e8ab3846-c514-8017-9522-73cb171235bf');
