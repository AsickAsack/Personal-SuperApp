-- 작업의 사진. 내용은 files에 있고 file에는 "superapp-file:<id>" 주소를 적는다.
-- update_id가 있으면 그 기록에, 없으면 작업의 설명에 붙은 사진이다.
-- 사진마다 한 행이라 두 기기에서 따로 넣어도 모두 남고, 이 표를 모르는 이전 버전 앱이 설명이나 기록을 고쳐도 그대로다.
CREATE TABLE project_images (
  id         TEXT    PRIMARY KEY NOT NULL,
  project_id TEXT    NOT NULL,
  item_id    TEXT    NOT NULL,
  update_id  TEXT,
  file       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_project_images ON project_images (item_id);
