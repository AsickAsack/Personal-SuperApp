-- 시각은 모두 UTC epoch 밀리초. 삭제는 deleted 표시만 한다.
CREATE TABLE notes (
  id         TEXT    PRIMARY KEY NOT NULL,
  title      TEXT    NOT NULL DEFAULT '',
  content    TEXT    NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_notes_list ON notes (deleted, updated_at DESC);
