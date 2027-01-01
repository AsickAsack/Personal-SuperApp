-- 목록과 기록 맨 위에 보이는 썸네일. 그림은 자르지 않고 그대로 두고, 자리에 맞춘 위치와 크기만 적는다.
ALTER TABLE reviews ADD COLUMN cover      TEXT NOT NULL DEFAULT '';  -- "superapp-file:<id>" 주소. ''이면 첫 사진을 쓴다
ALTER TABLE reviews ADD COLUMN cover_x    REAL NOT NULL DEFAULT 0.5; -- 0(왼쪽 끝)~1(오른쪽 끝)
ALTER TABLE reviews ADD COLUMN cover_y    REAL NOT NULL DEFAULT 0.5; -- 0(위 끝)~1(아래 끝)
ALTER TABLE reviews ADD COLUMN cover_zoom REAL NOT NULL DEFAULT 1;   -- 1이면 자리를 꽉 채운 크기, 0이면 그림 전체를 보인다
