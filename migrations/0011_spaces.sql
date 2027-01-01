-- 공간: 개인, 회사1, 회사2처럼 메모, 캘린더, 프로젝트를 완전히 나누는 단위. 가계부는 공간과 상관없이 하나다.
-- 공간은 가장 위의 행에만 적는다. 아래에 딸린 것(일정, 작업, 하위 페이지)은 위를 따라가므로,
-- 통째로 옮겨도 한 행만 바뀌고 다른 기기가 안쪽을 동시에 고쳐도 둘로 갈라지지 않는다.
CREATE TABLE spaces (
  id         TEXT    PRIMARY KEY NOT NULL,
  name       TEXT    NOT NULL,
  color      TEXT    NOT NULL,
  sort_key   TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);

-- 기본 공간. 모든 기기에서 id가 같아야 동기화 뒤에 하나로 합쳐진다(src/data/spaces.ts의 DEFAULT_SPACE). 지울 수 없다.
-- 시각이 0이라, 다른 기기에서 이름을 바꿨으면 언제나 그쪽이 이긴다.
INSERT INTO spaces (id, name, color, sort_key, created_at, updated_at)
VALUES ('00000000-0000-8000-8000-000000000001', '개인', 'blue', 'a0', 0, 0);

ALTER TABLE calendars ADD COLUMN space_id TEXT NOT NULL DEFAULT '00000000-0000-8000-8000-000000000001';
ALTER TABLE projects  ADD COLUMN space_id TEXT NOT NULL DEFAULT '00000000-0000-8000-8000-000000000001';
ALTER TABLE notes     ADD COLUMN space_id TEXT; -- 최상위(parent_id가 NULL)에만 적는다
UPDATE notes SET space_id = '00000000-0000-8000-8000-000000000001' WHERE parent_id IS NULL;

CREATE INDEX idx_calendars_space ON calendars (space_id);
CREATE INDEX idx_projects_space ON projects (space_id);

-- 메모마다 속한 공간. 상위 페이지를 잃었거나 고리에 갇힌 메모는 잃어버리지 않도록 기본 공간에 둔다.
CREATE VIEW note_spaces AS
WITH RECURSIVE tree(id, space_id) AS (
  SELECT id, space_id FROM notes WHERE parent_id IS NULL AND deleted = 0
  UNION SELECT n.id, t.space_id FROM notes n JOIN tree t ON n.parent_id = t.id WHERE n.deleted = 0
)
SELECT n.id, COALESCE(t.space_id, '00000000-0000-8000-8000-000000000001') AS space_id
FROM notes n LEFT JOIN tree t ON t.id = n.id WHERE n.deleted = 0;
