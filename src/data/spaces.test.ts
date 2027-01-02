import initSqlJs from "sql.js";
import { beforeEach, expect, test } from "vitest";
import { localTz } from "@/lib/dates";
import { migrate } from "./browserDb";
import type { SqlDb } from "./db";
import { createEventsRepository } from "./events";
import { createNotesRepository } from "./notes";
import { createProjectsRepository } from "./projects";
import { createSpacesRepository, DEFAULT_SPACE, type SpacesRepository } from "./spaces";
import { openTestDb } from "./testDb";

let db: SqlDb;
let spaces: SpacesRepository;
const open = (id: string) => ({
  notes: createNotesRepository(db, id),
  events: createEventsRepository(db, id),
  projects: createProjectsRepository(db, id),
});
let home: ReturnType<typeof open>;
let work: ReturnType<typeof open>;
let workId: string;

beforeEach(async () => {
  db = await openTestDb();
  spaces = createSpacesRepository(db);
  workId = await spaces.create(" 회사1 ", "green");
  home = open(DEFAULT_SPACE);
  work = open(workId);
});

const meeting = { title: "회의", location: "", memo: "", recurrence: null, reminders: [], allDay: false as const, startAt: 0, endAt: 3_600_000, tz: localTz() };

test("예전 데이터는 기본 공간에 그대로 남는다", async () => {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  const files = Object.entries(import.meta.glob<string>("../../migrations/*.sql", { query: "?raw", import: "default", eager: true }))
    .map(([path, sql]) => ({ version: Number(/(\d+)_[^/]*$/.exec(path)![1]), sql }))
    .sort((a, b) => a.version - b.version);
  migrate(raw, files.filter((f) => f.version < 11));
  raw.exec(`INSERT INTO notes (id, title, parent_id, created_at, updated_at) VALUES ('p', '상위', NULL, 1, 1), ('c', '하위', 'p', 1, 1), ('o', '상위를 잃음', 'x', 1, 1);
    INSERT INTO calendars (id, name, color, created_at, updated_at) VALUES ('c1', '개인', 'blue', 1, 1);
    INSERT INTO projects (id, name, color, created_at, updated_at) VALUES ('j1', '이사', 'blue', 1, 1);`);
  migrate(raw);
  expect(raw.exec("SELECT space_id, count(*) FROM note_spaces GROUP BY 1")[0].values).toEqual([[DEFAULT_SPACE, 3]]);
  expect(raw.exec("SELECT space_id FROM calendars UNION ALL SELECT space_id FROM projects")[0].values).toEqual([[DEFAULT_SPACE], [DEFAULT_SPACE]]);
  // 옮기기만으로 수정시각이 바뀌면 동기화에서 다른 기기의 변경을 덮는다.
  expect(raw.exec("SELECT max(updated_at) FROM notes")[0].values).toEqual([[1]]);
});

test("메모, 캘린더, 프로젝트와 검색이 공간마다 나뉜다", async () => {
  for (const [repos, name] of [[home, "집"], [work, "회사"]] as const) {
    const parent = await repos.notes.create({ title: `${name} 회의` });
    await repos.notes.create({ title: `${name} 회의 하위`, parentId: parent.id });
    const [calendar] = await repos.events.calendars();
    await repos.events.create({ ...meeting, title: `${name} 회의`, calendarId: calendar.id });
    const project = await repos.projects.create(name, "blue");
    const { groups } = (await repos.projects.get(project))!;
    await repos.projects.add(project, "item", crypto.randomUUID(), { groupId: groups[0].id, title: `${name} 회의`, dueDate: "2027-01-01" });
  }
  const seen = async ({ notes, events, projects }: typeof home) => ({
    list: (await notes.list()).map((n) => n.title).sort(),
    found: (await notes.search("회의")).map((n) => n.title).sort(),
    events: (await events.between("1969-12-30", "1970-01-03")).map((o) => o.event.title),
    foundEvents: (await events.search("회의")).map((o) => o.event.title),
    projects: (await projects.list()).map((p) => p.name),
    tasks: [...(await projects.search("회의")), ...(await projects.upcoming("2027-01-02"))].map((t) => t.title),
  });
  const only = (name: string) => ({
    list: [`${name} 회의`, `${name} 회의 하위`], found: [`${name} 회의`, `${name} 회의 하위`],
    events: [`${name} 회의`], foundEvents: [`${name} 회의`], projects: [name], tasks: [`${name} 회의`, `${name} 회의`],
  });
  expect(await seen(home)).toEqual(only("집"));
  expect(await seen(work)).toEqual(only("회사"));
  expect((await home.events.calendars()).length).toBe(3);
  expect((await work.events.calendars()).map((c) => c.name)).toEqual(["일정"]);
  const [theirs] = await work.notes.list();
  expect(await home.notes.get(theirs.id)).toBeUndefined();
  expect(await home.projects.get((await work.projects.list())[0].id)).toBeUndefined();
  await expect(home.notes.move((await home.notes.list())[0].id, theirs.id)).rejects.toThrow();
});

test("메모를 하위까지 다른 공간으로 옮기고, 안팎으로 옮겨도 공간이 맞는다", async () => {
  const group = await home.notes.create({ kind: "group", title: "업무" });
  const page = await home.notes.create({ title: "기획", parentId: group.id });
  const child = await home.notes.create({ title: "세부", parentId: page.id });
  await home.notes.moveToSpace(page.id, workId);
  expect((await home.notes.list()).map((n) => n.title)).toEqual(["업무"]);
  expect((await work.notes.list()).map((n) => n.title).sort()).toEqual(["기획", "세부"]);
  await work.notes.move(child.id, null);
  expect((await work.notes.get(child.id))?.parentId).toBeNull();
  await work.notes.move(child.id, page.id);
  // 상위가 휴지통에 있으면 그 공간의 최상위로 되살아난다.
  await work.notes.trash(page.id);
  await work.notes.trash(child.id);
  await work.notes.restore(child.id);
  expect(await work.notes.get(child.id)).toMatchObject({ parentId: null, trashedAt: null });
  const copy = await work.notes.duplicate(child.id);
  expect(await work.notes.get(copy.id)).toBeDefined();
  expect(await home.notes.list()).toHaveLength(1);
});

test("프로젝트를 옮기면 원래 공간에 남은 메모와의 연결은 가리고, 메모도 오면 다시 보인다", async () => {
  const note = await home.notes.create({ title: "회의록" });
  const id = await home.projects.create("출시", "blue");
  await home.projects.linkNote(id, null, note.id);
  await home.projects.moveToSpace(id, workId);
  expect(await home.projects.list()).toEqual([]);
  expect((await work.projects.get(id))!.notes).toEqual([]);
  expect(await home.projects.linksOf(note.id)).toEqual([]);
  await home.notes.moveToSpace(note.id, workId);
  expect((await work.projects.get(id))!.notes).toHaveLength(1);
  expect(await work.projects.linksOf(note.id)).toHaveLength(1);
});

test("캘린더를 일정과 함께 옮긴다", async () => {
  const [calendar] = await home.events.calendars();
  await home.events.create({ ...meeting, calendarId: calendar.id });
  await work.events.calendars();
  await home.events.moveCalendar(calendar.id, workId);
  expect(await home.events.search("회의")).toEqual([]);
  expect(await work.events.search("회의")).toHaveLength(1);
  expect((await work.events.calendars()).map((c) => c.name).sort()).toEqual(["개인", "일정"]);
});

test("공간을 지우면 내용이 숨고, 되살리면 돌아온다. 기본 공간은 지울 수 없다", async () => {
  await work.notes.create({ title: "회사 메모" });
  await spaces.remove(workId);
  expect((await spaces.list()).map((s) => s.id)).toEqual([DEFAULT_SPACE]);
  expect((await spaces.removed()).map((s) => s.name)).toEqual(["회사1"]);
  expect(await home.notes.list()).toEqual([]);
  await spaces.restore(workId);
  expect((await spaces.list()).map((s) => s.name)).toEqual(["개인", "회사1"]);
  expect(await work.notes.list()).toHaveLength(1);
  await expect(spaces.remove(DEFAULT_SPACE)).rejects.toThrow();
  await expect(spaces.create("  ", "blue")).rejects.toThrow();
});

test("메모의 공간은 상위 페이지로 찾는다. 메모가 많아도 조회가 제곱으로 느려지지 않는다", async () => {
  const plan = (await db.select<{ detail: string }>("EXPLAIN QUERY PLAN SELECT id FROM note_spaces WHERE space_id = $1", [workId])).map((r) => r.detail);
  expect(plan.slice(plan.indexOf("RECURSIVE STEP")).find((d) => d.startsWith("SEARCH n "))).toContain("idx_notes_parent");
});
