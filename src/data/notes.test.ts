import initSqlJs from "sql.js";
import { beforeEach, expect, test } from "vitest";
import { migrate, wrap } from "./browserDb";
import { createNotesRepository, type NotesRepository } from "./notes";
import type { SqlDb } from "./db";
import { DEFAULT_SPACE } from "./spaces";

let db: SqlDb;
let notes: NotesRepository;
let clock = 1000;

const text = (t: string) => JSON.stringify([{ type: "paragraph", content: [{ type: "text", text: t, styles: {} }], children: [] }]);
const titles = async (parentId: string | null = null) =>
  (await notes.list()).filter((n) => n.parentId === parentId && !n.trashedAt).map((n) => n.title);

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  migrate(raw);
  migrate(raw); // 두 번 실행해도 안전해야 한다
  db = wrap(raw, async () => {});
  notes = createNotesRepository(db, DEFAULT_SPACE, () => ++clock);
});

test("저장한 제목과 본문을 그대로 돌려준다", async () => {
  const { id } = await notes.create();
  await notes.save(id, "회의", '[{"text":"닭볶음탕 🍲 \'\\""}]');
  expect(await notes.get(id)).toMatchObject({ title: "회의", content: '[{"text":"닭볶음탕 🍲 \'\\""}]', fullWidth: false });
});

test("완전 삭제는 표시만 하고, 뒤늦은 저장이 되살리지 않는다", async () => {
  const { id } = await notes.create();
  await notes.create({ title: "하위", parentId: id });
  await notes.remove(id);
  await notes.save(id, "늦은 저장", "[]");
  expect(await notes.list()).toEqual([]);
  expect(await notes.get(id)).toBeUndefined();
  expect(await db.select("SELECT deleted FROM notes")).toEqual([{ deleted: 1 }, { deleted: 1 }]);
});

test("원하는 자리로 옮기고, 자기 하위로는 못 옮긴다", async () => {
  const [a, b, c] = [await notes.create({ title: "a" }), await notes.create({ title: "b" }), await notes.create({ title: "c" })];
  await notes.move(c.id, null, a.id);
  expect(await titles()).toEqual(["c", "a", "b"]);
  await notes.move(a.id, null);
  expect(await titles()).toEqual(["c", "b", "a"]);
  await notes.move(b.id, c.id);
  expect(await titles(c.id)).toEqual(["b"]);
  await expect(notes.move(c.id, b.id)).rejects.toThrow();
});

test("순서 값이 겹쳐도 그 앞에 넣을 수 있다", async () => {
  const [a, b, c] = [await notes.create({ title: "a" }), await notes.create({ title: "b" }), await notes.create({ title: "c" })];
  await db.execute("UPDATE notes SET sort_key = $1 WHERE id IN ($2, $3)", [a.sortKey, a.id, b.id]);
  await notes.move(c.id, null, b.id);
  expect((await titles())[0]).toBe("c");
});

test("휴지통: 하위까지 숨기고, 되살리면 돌아온다", async () => {
  const parent = await notes.create({ title: "상위", content: text("회의") });
  const child = await notes.create({ title: "하위 회의", parentId: parent.id });
  await notes.trash(parent.id);
  expect(await notes.search("회의")).toEqual([]);
  await notes.trash(child.id);
  await notes.restore(child.id); // 상위가 아직 휴지통에 있으면 최상위로
  expect(await titles()).toEqual(["하위 회의"]);
  await notes.move(child.id, parent.id);
  await notes.restore(parent.id);
  expect((await notes.search("회의")).length).toBe(2);
});

test("상위 페이지가 살아 있으면 제자리로 되살린다", async () => {
  const parent = await notes.create({ title: "상위" });
  const child = await notes.create({ title: "하위", parentId: parent.id });
  await notes.trash(child.id);
  await notes.restore(child.id);
  expect(await titles(parent.id)).toEqual(["하위"]);
});

test("검색: 두 글자 한글, 여러 단어, 특수 문자, 풀어쓴 한글", async () => {
  const a = await notes.create({ title: "주간 정리", content: text("다음 주 회의에서 100% 정하기") });
  await notes.create({ title: "회의록", content: text("Budget 검토") });
  await notes.create({ title: "장보기", content: text("우유") });
  expect((await notes.search("회의")).map((h) => h.title)).toEqual(["회의록", "주간 정리"]);
  expect((await notes.search("회의 정하기")).map((h) => h.id)).toEqual([a.id]);
  expect((await notes.search("0%")).map((h) => h.id)).toEqual([a.id]);
  expect(await notes.search("%")).toHaveLength(1);
  expect((await notes.search("budget")).map((h) => h.title)).toEqual(["회의록"]);
  expect(await notes.search("회의".normalize("NFD"))).toHaveLength(2);
  expect((await notes.search("회의"))[1].snippet).toContain("회의에서");
});

test("검색은 표와 하위 블록 안까지 찾는다", async () => {
  const cell = (t: string) => ({ type: "tableCell", content: [{ type: "text", text: t, styles: {} }] });
  await notes.create({
    title: "표",
    content: JSON.stringify([
      { type: "table", content: { type: "tableContent", rows: [{ cells: [cell("항목"), cell("금액")] }] }, children: [] },
      { type: "bulletListItem", content: [], children: JSON.parse(text("안쪽 글")) },
    ]),
  });
  expect(await notes.search("금액")).toHaveLength(1);
  expect(await notes.search("안쪽")).toHaveLength(1);
});

test("복제는 하위 페이지와 본문의 연결까지 새로 만든다", async () => {
  const parent = await notes.create({ title: "상위" });
  await notes.create({ title: "다음" });
  const child = await notes.create({ title: "하위", parentId: parent.id });
  await notes.save(parent.id, "상위", JSON.stringify([{ type: "page", props: { pageId: child.id } }]));
  const copy = await notes.duplicate(parent.id);
  expect(await titles()).toEqual(["상위", "상위 사본", "다음"]);
  const copied = (await notes.list()).find((n) => n.parentId === copy.id)!;
  expect(copied.id).not.toBe(child.id);
  expect((await notes.get(copy.id))!.content).toContain(copied.id);
});

test("언급한 페이지를 찾는다", async () => {
  const target = await notes.create({ title: "대상" });
  const link = [{ type: "paragraph", content: [{ type: "pageLink", props: { pageId: target.id } }], children: [] }];
  await notes.create({ title: "언급", content: JSON.stringify(link) });
  expect((await notes.backlinks(target.id)).map((n) => n.title)).toEqual(["언급"]);
});

test("이전 버전을 남기고 읽는다", async () => {
  const { id } = await notes.create({ title: "처음", content: text("하나") });
  await notes.snapshot(id, "auto");
  await notes.save(id, "나중", text("둘"));
  const [version] = await notes.versions(id);
  expect(await notes.versionContent(version.id)).toEqual({ title: "처음", content: text("하나") });
});

test("쓰기를 알린다", async () => {
  let count = 0;
  const stop = notes.subscribe(() => count++);
  const { id } = await notes.create();
  await notes.setFavorite(id, true);
  expect((await notes.list())[0].favoriteKey).not.toBeNull();
  stop();
  await notes.setFavorite(id, false);
  expect(count).toBe(2);
});

test("두 기기가 서로의 안으로 옮겨 돌고 도는 메모가 있어도 옮기기가 멈추지 않는다", async () => {
  const [a, b, c] = [await notes.create({ title: "A" }), await notes.create({ title: "B" }), await notes.create({ title: "C" })];
  await notes.move(a.id, b.id);
  await db.execute("UPDATE notes SET parent_id = $1 WHERE id = $2", [a.id, b.id]);
  await notes.move(c.id, a.id);
  expect((await notes.get(c.id))?.parentId).toBe(a.id);
});

test("그룹과 폴더: 담을 수 있는 곳에만 옮긴다", async () => {
  const group = await notes.create({ kind: "group", title: "일기", cover: "design:dots" });
  const folder = await notes.create({ kind: "folder", title: "2027", parentId: group.id });
  const page = await notes.create({ title: "1월 1일" });
  await notes.move(page.id, folder.id);
  expect(await titles(folder.id)).toEqual(["1월 1일"]);
  await expect(notes.move(folder.id, page.id)).rejects.toThrow();
  await expect(notes.move(group.id, folder.id)).rejects.toThrow();
  await expect(notes.duplicate(group.id)).rejects.toThrow();
  expect(await notes.get(group.id)).toMatchObject({ kind: "group", cover: "design:dots", hasLock: false });
});

test("잠긴 그룹 안의 것은 어떤 조회에도 나오지 않는다", async () => {
  const group = await notes.create({ kind: "group", title: "일기" });
  const folder = await notes.create({ kind: "folder", title: "비밀 폴더", parentId: group.id });
  const secret = await notes.create({ title: "비밀", parentId: folder.id, content: text("비밀 내용") });
  const trashed = await notes.create({ title: "버린 비밀", parentId: group.id });
  await notes.trash(trashed.id);
  await notes.setFavorite(secret.id, true);
  const link = (id: string) => JSON.stringify([{ type: "paragraph", content: [{ type: "pageLink", props: { pageId: id, title: "비밀" } }], children: [] }]);
  const open = await notes.create({ title: "바깥", content: link(secret.id) });
  await notes.save(secret.id, "비밀", link(open.id));
  await db.execute("UPDATE notes SET search_text = '비밀' WHERE id = $1", [open.id]); // 예전 판이 만든 검색용 글자

  const code = await notes.setPassword(group.id, "1234", "생일");
  expect(await notes.search("비밀")).toHaveLength(2); // 건 직후에는 풀려 있다
  notes.lock();
  expect((await notes.list()).map((n) => n.title)).toEqual(["일기", "바깥"]);
  expect((await notes.overview()).hidden.sort()).toEqual([folder.id, secret.id, trashed.id].sort());
  expect(await notes.search("비밀")).toEqual([]);
  expect(await notes.backlinks(open.id)).toEqual([]);
  expect(await notes.get(secret.id)).toBeUndefined();
  expect(await notes.lockedGroupOf(secret.id)).toBe(group.id);
  expect(await notes.get(group.id)).toMatchObject({ hasLock: true, locked: true });
  await expect(notes.move(open.id, folder.id)).rejects.toThrow("잠긴");
  await expect(notes.setPassword(group.id, "0000", "")).rejects.toThrow();
  await expect(notes.removePassword(group.id)).rejects.toThrow();

  expect(await notes.unlock(group.id, "틀림")).toBe(false);
  expect(await notes.lockHint(group.id)).toBe("생일");
  expect(await notes.unlock(group.id, code.toLowerCase())).toBe(true); // 복구 코드
  expect((await notes.get(secret.id))?.title).toBe("비밀");
  expect(await notes.backlinks(open.id)).toHaveLength(1);
  notes.lock(group.id);
  expect(await notes.unlock(group.id, "1234")).toBe(true);

  // 다시 켠 앱은 잠긴 채로 시작하고, 저장소에는 비밀번호 원문이 없다
  expect((await createNotesRepository(db, DEFAULT_SPACE).list()).map((n) => n.title)).toEqual(["일기", "바깥"]);
  const [row] = await db.select<{ lock: string }>("SELECT lock FROM notes WHERE id = $1", [group.id]);
  expect(row.lock).not.toContain("1234");
  await notes.removePassword(group.id);
  expect(await createNotesRepository(db, DEFAULT_SPACE).search("비밀")).toHaveLength(2);
});
