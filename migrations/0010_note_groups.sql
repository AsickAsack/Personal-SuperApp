-- 메모를 그룹과 폴더로 묶는다. 그룹과 폴더도 notes의 한 행이라 트리, 순서, 휴지통, 동기화를 페이지와 함께 쓴다.
ALTER TABLE notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page', 'folder', 'group')); -- 그룹은 최상위에만
ALTER TABLE notes ADD COLUMN lock TEXT NOT NULL DEFAULT ''; -- 그룹 비밀번호의 해시(JSON). ''이면 잠그지 않음. 본문을 암호화하지는 않는다
