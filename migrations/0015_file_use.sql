-- 첨부 파일을 아직 쓰는지. 안 쓰게 된 지 오래된 파일을 지우는 데 쓴다(src/data/fileCleanup.ts).
--   NULL  모른다. 지우지 않는다. 이전 버전 앱이 넣은 것과, 주소가 이 DB에 남지 않는 테마 이미지가 여기에 든다.
--   0     쓰고 있다.
--   시각  이때부터 쓰는 곳이 없다.
ALTER TABLE files ADD COLUMN unused_since INTEGER;
