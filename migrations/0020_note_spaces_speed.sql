-- 메모가 많아지면 공간을 찾는 조회가 메모 수의 제곱으로 느려졌다.
-- 하위 페이지를 상위 페이지(idx_notes_parent)가 아니라 지우지 않은 메모 전체(idx_notes_list)에서 찾았기 때문이다.
-- deleted 앞의 +는 그 인덱스를 고르지 못하게 한다. 결과는 0011의 보기와 같다.
DROP VIEW note_spaces;
CREATE VIEW note_spaces AS
WITH RECURSIVE tree(id, space_id) AS (
  SELECT id, space_id FROM notes WHERE parent_id IS NULL AND deleted = 0
  UNION SELECT n.id, t.space_id FROM notes n JOIN tree t ON n.parent_id = t.id WHERE +n.deleted = 0
)
SELECT n.id, COALESCE(t.space_id, '00000000-0000-8000-8000-000000000001') AS space_id
FROM notes n LEFT JOIN tree t ON t.id = n.id WHERE n.deleted = 0;
