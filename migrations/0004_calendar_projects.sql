-- 시각은 모두 UTC epoch 밀리초, 날짜는 'YYYY-MM-DD'. 삭제는 deleted 표시만 한다.
-- sort_key는 메모와 같은 fractional-indexing 순서 값이다.

-- 개인 캘린더 ---------------------------------------------------------------
CREATE TABLE calendars (
  id         TEXT    PRIMARY KEY NOT NULL,
  name       TEXT    NOT NULL,
  color      TEXT    NOT NULL,
  sort_key   TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

-- 종일 일정은 start_date, end_date(마지막 날 포함)만 쓰고, 시간 일정은 start_at, end_at과 tz를 쓴다.
CREATE TABLE events (
  id          TEXT    PRIMARY KEY NOT NULL,
  calendar_id TEXT    NOT NULL,
  title       TEXT    NOT NULL DEFAULT '',
  location    TEXT    NOT NULL DEFAULT '',
  memo        TEXT    NOT NULL DEFAULT '',
  all_day     INTEGER NOT NULL CHECK (all_day IN (0, 1)),
  start_date  TEXT,
  end_date    TEXT,
  start_at    INTEGER,
  end_at      INTEGER,
  tz          TEXT,
  recurrence  TEXT,                          -- 반복 규칙 JSON. 없으면 한 번짜리
  reminders   TEXT    NOT NULL DEFAULT '[]', -- 시작 몇 분 전인지의 JSON 배열
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
  CHECK ((all_day = 1 AND start_date IS NOT NULL AND end_date IS NOT NULL)
      OR (all_day = 0 AND start_at IS NOT NULL AND end_at IS NOT NULL AND tz IS NOT NULL))
);
CREATE INDEX idx_events_at ON events (deleted, start_at);
CREATE INDEX idx_events_date ON events (deleted, start_date);

-- 반복 일정에서 빠진 날. "이 일정만" 고치면 그날을 빼고 별도 일정을 만든다.
CREATE TABLE event_exceptions (
  id         TEXT    PRIMARY KEY NOT NULL,
  event_id   TEXT    NOT NULL,
  date       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_event_exceptions ON event_exceptions (event_id);

-- 프로젝트 관리 --------------------------------------------------------------
CREATE TABLE projects (
  id          TEXT    PRIMARY KEY NOT NULL,
  name        TEXT    NOT NULL DEFAULT '',
  description TEXT    NOT NULL DEFAULT '',
  color       TEXT    NOT NULL,
  archived    INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  sort_key    TEXT    NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE project_groups (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  name       TEXT    NOT NULL DEFAULT '',
  color      TEXT    NOT NULL,
  sort_key   TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_groups ON project_groups (project_id);

CREATE TABLE project_statuses (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  name       TEXT    NOT NULL DEFAULT '',
  color      TEXT    NOT NULL,
  is_done    INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
  sort_key   TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_statuses ON project_statuses (project_id);

-- parent_id가 있으면 하위 작업이다.
CREATE TABLE project_items (
  id          TEXT    PRIMARY KEY NOT NULL,
  project_id  TEXT    NOT NULL,
  group_id    TEXT    NOT NULL,
  parent_id   TEXT,
  title       TEXT    NOT NULL DEFAULT '',
  description TEXT    NOT NULL DEFAULT '',
  status_id   TEXT,
  priority    INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 4),
  start_date  TEXT,
  due_date    TEXT,
  sort_key    TEXT    NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_items ON project_items (project_id, deleted);

-- 사용자가 추가하는 열
CREATE TABLE project_columns (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  type       TEXT    NOT NULL CHECK (type IN ('text', 'number', 'select', 'date', 'checkbox', 'link')),
  name       TEXT    NOT NULL DEFAULT '',
  options    TEXT    NOT NULL DEFAULT '[]', -- select의 선택지 [{id, name, color}]
  sort_key   TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_columns ON project_columns (project_id);

-- id는 작업과 열에서 계산한 UUID라, 두 기기가 같은 칸을 채워도 한 행이 된다.
CREATE TABLE project_values (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  item_id    TEXT    NOT NULL,
  column_id  TEXT    NOT NULL,
  value      TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_values ON project_values (project_id);

-- 작업에 남기는 기록
CREATE TABLE project_updates (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  item_id    TEXT    NOT NULL,
  body       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_updates ON project_updates (item_id);

-- 메모 연결. item_id가 비어 있으면 프로젝트 전체에 연결한 문서다. id는 연결 대상에서 계산한 UUID.
CREATE TABLE project_notes (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  item_id    TEXT,
  note_id    TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_notes ON project_notes (project_id);
CREATE INDEX idx_project_notes_note ON project_notes (note_id);
