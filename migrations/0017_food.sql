-- 맛집 기록. 가게 하나에 먹은 기록이 여러 번 쌓이고, 사진은 기록에 붙는다. 가계부처럼 공간과 상관없이 하나다.
CREATE TABLE food_places (
  id         TEXT    PRIMARY KEY NOT NULL,
  name       TEXT    NOT NULL,
  kind       TEXT    NOT NULL DEFAULT '', -- 한식, 치킨처럼 화면에 보이는 글자 그대로
  address    TEXT    NOT NULL DEFAULT '',
  lat        REAL,                        -- 지도에 직접 찍은 핀(WGS84). 없으면 둘 다 NULL
  lng        REAL,
  map_url    TEXT    NOT NULL DEFAULT '', -- 네이버 지도 같은 곳의 링크
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE TABLE food_visits (
  id         TEXT    PRIMARY KEY NOT NULL,
  place_id   TEXT    NOT NULL,
  date       TEXT    NOT NULL,            -- 'YYYY-MM-DD'
  way        TEXT    NOT NULL DEFAULT 'dine', -- dine 매장, delivery 배달, takeout 포장
  menu       TEXT    NOT NULL DEFAULT '',
  rating     INTEGER,                     -- 반 개 단위의 별점 1~10. NULL이면 매기지 않음
  comment    TEXT    NOT NULL DEFAULT '',
  amount     INTEGER,                     -- 원
  again      INTEGER,                     -- 또 갈지. 1 또 간다, 0 안 간다, NULL 정하지 않음
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_food_visits ON food_visits (place_id);
-- 사진마다 한 행이라 두 기기에서 따로 넣어도 모두 남는다. file은 "superapp-file:<id>" 주소
CREATE TABLE food_photos (
  id         TEXT    PRIMARY KEY NOT NULL,
  visit_id   TEXT    NOT NULL,
  file       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_food_photos ON food_photos (visit_id);
