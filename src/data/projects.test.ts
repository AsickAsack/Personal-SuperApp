import { beforeEach, expect, test } from "vitest";
import type { SqlDb } from "./db";
import { createProjectsRepository, type ProjectsRepository } from "./projects";
import { openTestDb } from "./testDb";
import { DEFAULT_SPACE } from "./spaces";

let db: SqlDb;
let projects: ProjectsRepository;
let id: string;
const add = async (title: string, extra = {}) => {
  const { groups } = (await projects.get(id))!;
  const item = crypto.randomUUID();
  await projects.add(id, "item", item, { groupId: groups[0].id, title, ...extra });
  return item;
};

beforeEach(async () => {
  let clock = 1000;
  db = await openTestDb();
  projects = createProjectsRepository(db, DEFAULT_SPACE, () => ++clock);
  id = await projects.create("이사", "blue");
});

test("진행률과 마감 지난 작업을 센다. 하위 작업은 세지 않는다", async () => {
  const done = (await projects.get(id))!.statuses.find((s) => s.isDone)!;
  const a = await add("짐 싸기", { dueDate: "2020-01-01" });
  await add("상자 사기", { parentId: a, dueDate: "2020-01-01" });
  await add("청소", { statusId: done.id, dueDate: "2020-01-01" });
  expect((await projects.list())[0]).toMatchObject({ total: 2, done: 1, overdue: 1 });
  expect((await projects.upcoming("2020-01-02")).map((i) => i.title).sort()).toEqual(["상자 사기", "짐 싸기"]);
  expect((await projects.search("사기")).map((i) => i.title)).toEqual(["상자 사기"]);
  expect(await projects.search("%")).toEqual([]);
});

test("작업을 지우면 하위 작업도 사라지고 되돌릴 수 있다", async () => {
  const a = await add("부모");
  await add("자식", { parentId: a });
  await projects.removePart("item", a);
  expect((await projects.get(id))!.items).toEqual([]);
  await projects.restorePart("item", a);
  expect((await projects.get(id))!.items).toHaveLength(2);
  const [group] = (await projects.get(id))!.groups;
  await projects.removePart("group", group.id);
  expect((await projects.get(id))!.items).toEqual([]);
  await projects.restorePart("group", group.id);
  expect((await projects.get(id))!.items).toHaveLength(2);
});

test("사용자 열의 값은 칸마다 한 행이다", async () => {
  const item = await add("견적");
  await projects.add(id, "column", "c1", { type: "number", name: "비용", options: [], sortKey: 'a0' });
  await projects.setValue(id, item, "c1", "100");
  await projects.setValue(id, item, "c1", "200");
  expect((await projects.get(id))!.values).toEqual({ [`${item}:c1`]: "200" });
  expect(await db.select("SELECT id FROM project_values")).toHaveLength(1);
});

test("메모를 연결하고 끊고 다시 연결한다", async () => {
  await db.execute("INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n1', '회의록', 1, 1)");
  const item = await add("회의");
  await projects.linkNote(id, null, "n1");
  await projects.linkNote(id, item, "n1");
  await projects.linkNote(id, item, "n1");
  expect(await projects.linksOf("n1")).toMatchObject([{ itemId: null }, { itemTitle: "회의" }]);
  for (const l of (await projects.get(id))!.notes) await projects.unlinkNote(l.id);
  expect((await projects.get(id))!.notes).toEqual([]);
  await projects.linkNote(id, null, "n1");
  await db.execute("UPDATE notes SET deleted = 1");
  expect((await projects.get(id))!.notes).toEqual([]);
});

test("여러 단계 아래의 작업도 상위 작업과 묶음을 따른다", async () => {
  const a = await add("집 구하기");
  const b = await add("대출", { parentId: a });
  const c = await add("서류", { parentId: b, dueDate: "2020-01-01" });
  const d = await add("등본", { parentId: c, dueDate: "2020-01-01" });
  const titles = async () => (await projects.get(id))!.items.map((i) => i.title).sort();
  expect(await titles()).toEqual(["대출", "등본", "서류", "집 구하기"]);

  // 0.4.0 앱은 묶음을 옮길 때 바로 아래 작업까지만 고친다. 옛 묶음을 지워도 더 아래 작업이 남아야 한다.
  const [from, to] = (await projects.get(id))!.groups;
  for (const item of [a, b]) await projects.patch("item", item, { groupId: to.id });
  await projects.removePart("group", from.id);
  expect((await projects.get(id))!.items.map((i) => i.groupId)).toEqual([to.id, to.id, to.id, to.id]);

  await db.execute("INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n2', '등기', 1, 1)");
  await projects.linkNote(id, d, "n2");
  await projects.removePart("item", b);
  expect(await titles()).toEqual(["집 구하기"]);
  expect(await projects.upcoming("2020-01-02")).toEqual([]);
  expect(await projects.search("등본")).toEqual([]);
  expect(await projects.linksOf("n2")).toEqual([]);
  await projects.restorePart("item", b);
  expect(await titles()).toHaveLength(4);
  expect(await projects.linksOf("n2")).toHaveLength(1);

  // 다른 기기와 엇갈려 서로의 아래로 들어가도 읽기가 끝난다.
  await projects.patch("item", b, { parentId: d });
  expect(await titles()).toEqual(["집 구하기"]);
});

test("작업이 많고 깊어도 금방 읽는다", async () => {
  const { groups } = (await projects.get(id))!;
  const rows = Array.from({ length: 5000 }, (_, i) => `('i${i}', '${id}', '${groups[0].id}', ${i % 10 ? `'i${i - 1}'` : "NULL"}, '작업 ${i}', 1, 1)`);
  await db.execute(`INSERT INTO project_items (id, project_id, group_id, parent_id, title, created_at, updated_at) VALUES ${rows.join(",")}`);
  const start = performance.now();
  expect((await projects.get(id))!.items).toHaveLength(5000);
  expect(await projects.search("작업 4")).toHaveLength(30);
  expect(performance.now() - start).toBeLessThan(1500);
});

test("사진은 설명과 기록에 따로 붙고, 지웠다 되돌릴 수 있다", async () => {
  const item = await add("견적");
  await projects.addImages(id, item, ["superapp-file:1", "superapp-file:2"]);
  await projects.addUpdate(id, item, "현장", ["superapp-file:3"]);
  await projects.addUpdate(id, item, "", ["superapp-file:4"]);
  const files = async () => (await projects.images(item)).map((i) => i.file);
  expect(await files()).toEqual(["superapp-file:1", "superapp-file:2"]);
  const updates = await projects.updates(item);
  expect(updates.map((u) => [u.body, u.images.map((i) => i.file)])).toEqual([["", ["superapp-file:4"]], ["현장", ["superapp-file:3"]]]);

  const [first] = await projects.images(item);
  await projects.removeImage(first.id);
  expect(await files()).toEqual(["superapp-file:2"]);
  await projects.restoreImage(first.id);
  expect(await files()).toEqual(["superapp-file:1", "superapp-file:2"]);
  // 글 없는 기록은 마지막 사진을 지우면 보이지 않고, 되돌리면 다시 나온다.
  await projects.removeImage(updates[0].images[0].id);
  expect((await projects.updates(item)).map((u) => u.body)).toEqual(["현장"]);
  await projects.restoreImage(updates[0].images[0].id);
  expect(await projects.updates(item)).toHaveLength(2);
});
