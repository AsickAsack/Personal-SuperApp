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
  await projects.restoreItem(a);
  expect((await projects.get(id))!.items).toHaveLength(2);
  await projects.removePart("group", (await projects.get(id))!.groups[0].id);
  expect((await projects.get(id))!.items).toEqual([]);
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
