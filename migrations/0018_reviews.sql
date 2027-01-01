-- 게임, 영화·드라마, 책의 리뷰. 작품 하나가 한 행이다. 맛집(0017)과 함께 "리뷰" 화면에 나오고, 공간과 상관없이 하나다.
-- 종류마다 쓰는 열이 다르다. 어느 열을 무슨 이름으로 보이는지는 src/features/reviews/works/kinds.ts에 있다.
CREATE TABLE reviews (
  id         TEXT    PRIMARY KEY NOT NULL,
  kind       TEXT    NOT NULL,            -- game, watch(영화·드라마), book
  title      TEXT    NOT NULL,
  creator    TEXT    NOT NULL DEFAULT '', -- 지은이
  source     TEXT    NOT NULL DEFAULT '', -- 스팀, 넷플릭스처럼 화면에 보이는 글자 그대로
  category   TEXT    NOT NULL DEFAULT '', -- 장르나 분야. 보이는 글자 그대로
  status     TEXT    NOT NULL DEFAULT 'done', -- doing 하는 중, done 끝냄, dropped 그만둠
  started_on TEXT,                        -- 'YYYY-MM-DD'
  ended_on   TEXT,
  rating     INTEGER,                     -- 반 개 단위의 별점 1~10. NULL이면 매기지 않음
  body       TEXT    NOT NULL DEFAULT '', -- 어떻게 플레이했는지, 감상, 독후감
  good       TEXT    NOT NULL DEFAULT '',
  bad        TEXT    NOT NULL DEFAULT '',
  insight    TEXT    NOT NULL DEFAULT '',
  quotes     TEXT    NOT NULL DEFAULT '', -- 기억에 남는 문장
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
-- 사진마다 한 행이라 두 기기에서 따로 넣어도 모두 남는다. file은 "superapp-file:<id>" 주소
CREATE TABLE review_photos (
  id         TEXT    PRIMARY KEY NOT NULL,
  review_id  TEXT    NOT NULL,
  file       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
);
CREATE INDEX idx_review_photos ON review_photos (review_id);
