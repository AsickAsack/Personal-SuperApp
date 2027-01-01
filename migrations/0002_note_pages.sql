-- 메모를 페이지 트리로 넓힌다. 메모 ID는 notes.id(UUID) 그대로다.
ALTER TABLE notes ADD COLUMN parent_id    TEXT;                        -- 상위 페이지 notes.id. NULL이면 최상위
ALTER TABLE notes ADD COLUMN sort_key     TEXT    NOT NULL DEFAULT ''; -- 형제 사이 순서 (fractional-indexing)
ALTER TABLE notes ADD COLUMN icon         TEXT    NOT NULL DEFAULT ''; -- 이모지
ALTER TABLE notes ADD COLUMN cover        TEXT    NOT NULL DEFAULT ''; -- '' | 'color:<태그 색>' | 'file:<files.id>'
ALTER TABLE notes ADD COLUMN full_width   INTEGER NOT NULL DEFAULT 0 CHECK (full_width IN (0, 1));
ALTER TABLE notes ADD COLUMN favorite_key TEXT;                        -- 즐겨찾기 안의 순서. NULL이면 즐겨찾기 아님
ALTER TABLE notes ADD COLUMN trashed_at   INTEGER;                     -- 휴지통에 넣은 시각. 완전 삭제는 deleted = 1
ALTER TABLE notes ADD COLUMN edited_at    INTEGER NOT NULL DEFAULT 0;  -- 제목이나 본문을 고친 시각 (updated_at은 이동 등도 포함)
ALTER TABLE notes ADD COLUMN search_text  TEXT    NOT NULL DEFAULT ''; -- 본문에서 뽑은 검색용 글자. 동기화하지 않고 기기에서 만든다

UPDATE notes SET
  edited_at = updated_at,
  sort_key  = 'e' || printf('%05d', (SELECT count(*) FROM notes AS o WHERE (o.created_at, o.id) < (notes.created_at, notes.id)));

CREATE INDEX idx_notes_parent ON notes (parent_id, sort_key);

-- 이전 버전. 편집 중 자동 저장분과 동기화 충돌에서 밀린 쪽을 함께 둔다.
CREATE TABLE note_versions (
  id         TEXT    PRIMARY KEY NOT NULL,
  note_id    TEXT    NOT NULL,
  title      TEXT    NOT NULL,
  content    TEXT    NOT NULL,
  reason     TEXT    NOT NULL CHECK (reason IN ('auto', 'restore', 'conflict')),
  created_at INTEGER NOT NULL, -- 이 내용이 마지막으로 고쳐진 시각
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_note_versions ON note_versions (note_id, created_at DESC);

-- 첨부 파일 정보. 내용은 DB 밖(앱 데이터 폴더, 나중에는 서버 디스크)에 id로 저장한다.
CREATE TABLE files (
  id         TEXT    PRIMARY KEY NOT NULL,
  name       TEXT    NOT NULL,
  mime       TEXT    NOT NULL,
  size       INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
