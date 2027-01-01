import { beforeEach, expect, test } from "vitest";
import type { SqlDb } from "./db";
import { cleanFiles, KEEP_UNUSED, type CleanupServer } from "./fileCleanup";
import { createFilesRepository, type FilesRepository } from "./files";
import { createFoodRepository } from "./food";
import { createReviewsRepository } from "./reviews";
import { createNotesRepository, type NotesRepository } from "./notes";
import { createProjectsRepository, type ProjectsRepository } from "./projects";
import { createSpacesRepository, DEFAULT_SPACE } from "./spaces";
import { openTestDb } from "./testDb";

const DAY = 86_400_000;
let clock: number;
const now = () => ++clock;
let db: SqlDb;
let bytes: Map<string, Uint8Array>;
let files: FilesRepository;
let notes: NotesRepository;
let projects: ProjectsRepository;
const store = () => ({
  write: async (id: string, b: Uint8Array) => void bytes.set(id, b),
  read: async (id: string) => bytes.get(id),
  remove: async (id: string) => void bytes.delete(id),
  list: async () => [...bytes.keys()],
});
const clean = (server?: CleanupServer) => cleanFiles({ db, store: store(), now, server });
/** 정리를 돌리고, 지울 만큼 지난 뒤 다시 돌린다. */
const later = async () => {
  await clean();
  clock += KEEP_UNUSED + 2 * DAY;
  await clean();
};
const photo = (options = {}) => files.add(new File([new Uint8Array([1])], "a.png", { type: "image/png" }), options);
const idOf = (url: string) => url.split(":")[1];
const kept = (url: string) => bytes.has(idOf(url));
const image = (url: string) => JSON.stringify([{ type: "image", props: { url } }]);

beforeEach(async () => {
  clock = 1_800_000_000_000;
  db = await openTestDb();
  bytes = new Map();
  files = createFilesRepository(db, store(), now);
  notes = createNotesRepository(db, DEFAULT_SPACE, now);
  projects = createProjectsRepository(db, DEFAULT_SPACE, now);
});

test("되살리거나 다시 볼 수 있는 곳에서 쓰는 파일은 지우지 않는다", async () => {
  const urls: Record<string, string> = {};
  const use = async (name: string) => (urls[name] = await photo());
  await notes.create({ content: image(await use("메모")) });
  await notes.create({ kind: "group", cover: `file:${await use("그룹 표지")}` });
  const trashed = await notes.create({ content: image(await use("휴지통")) });
  await notes.trash(trashed.id);
  const secret = await notes.create({ kind: "group" });
  await notes.create({ parentId: secret.id, content: image(await use("잠긴 그룹")) });
  await notes.setPassword(secret.id, "1234", "");
  notes.lock();
  const edited = await notes.create({ content: image(await use("이전 버전")) });
  await notes.snapshot(edited.id, "auto");
  await notes.save(edited.id, "", "[]");
  const spaces = createSpacesRepository(db, now);
  const company = await spaces.create("회사", "blue");
  await createNotesRepository(db, company, now).create({ content: image(await use("지운 공간")) });
  await spaces.remove(company);
  const project = await projects.create("이사", "blue");
  const { groups } = (await projects.get(project))!;
  await projects.add(project, "item", "i1", { groupId: groups[0].id, title: "짐" });
  await projects.addImages(project, "i1", [await use("작업 설명")]);
  await projects.addUpdate(project, "i1", "", [await use("작업 기록")]);
  await db.execute("INSERT INTO sync_extra VALUES ('notes', 'x', $1)", [JSON.stringify({ banner: await use("새 버전의 열") })]);
  urls["테마"] = await photo({ keep: true });
  urls["예전에 넣어 모르는 것"] = await photo();
  await db.execute("UPDATE files SET unused_since = NULL WHERE id = $1", [idOf(urls["예전에 넣어 모르는 것"])]);

  await later();
  await later();
  for (const [name, url] of Object.entries(urls)) expect(kept(url), name).toBe(true);
});

test("쓰는 곳이 모두 없어지면 30일 뒤에 지우고, 그 안에 다시 쓰면 처음부터 센다", async () => {
  const [inNote, inGone, theme, abandoned] = [await photo(), await photo(), await photo({ keep: true }), await photo()];
  const note = await notes.create({ content: image(inNote) });
  const gone = await notes.create({ content: image(inGone) });
  await notes.snapshot(gone.id, "auto");
  const project = await projects.create("이사", "blue");
  const { groups } = (await projects.get(project))!;
  const inProject: string[] = [];
  const item = async (id: string, parentId: string | null = null, group = 0) => {
    await projects.add(project, "item", id, { groupId: groups[group].id, parentId, title: id });
    inProject.push(await photo(), await photo());
    await projects.addImages(project, id, [inProject.at(-2)!]);
    await projects.addUpdate(project, id, "", [inProject.at(-1)!]);
  };
  await item("부모");
  await item("자식", "부모");
  await item("다른 묶음", null, 1);
  await clean();
  clock += 40 * DAY;
  await clean();
  expect(kept(abandoned)).toBe(false);

  await notes.save(note.id, "", "[]");
  await notes.remove(gone.id);
  await files.release(theme);
  await projects.removePart("item", "부모");
  await projects.removePart("group", groups[1].id);
  const all = [inNote, inGone, theme, ...inProject];
  await clean();
  clock += 20 * DAY;
  await notes.save(note.id, "", image(inNote));
  await clean();
  await notes.save(note.id, "", "[]");
  await clean();
  expect(all.every(kept)).toBe(true);
  clock += 11 * DAY;
  await clean();
  expect(all.filter(kept)).toEqual([inNote]);
  clock += 20 * DAY;
  await clean();
  expect([...bytes.keys()]).toEqual([]);
  // 나중에 연결할 서버의 파일까지 지우지 않도록 지운 표시를 남기지 않는다.
  expect(await db.select("SELECT * FROM files")).toEqual([]);
});

test("서버가 있으면 모든 기기가 다녀간 뒤에야 지우고, 지우는 중에 쓰기 시작하면 되돌린다", async () => {
  const gone: string[] = [];
  const server = (allSeenAt: number): CleanupServer => ({ allSeenAt, deleteFile: async (id) => void gone.push(id) });
  const row = async () => (await db.select<{ deleted: number }>("SELECT deleted FROM files"))[0];
  const url = await photo();
  const start = clock;
  clock += 90 * DAY;
  await clean(server(start + 1000)); // 석 달째 꺼져 있는 기기가 있다
  expect(await row()).toMatchObject({ deleted: 0 });
  await clean(server(clock));
  expect(await row()).toMatchObject({ deleted: 1 });
  const marked = clock;
  clock += 5 * DAY;
  await clean(server(marked - 1000)); // 지운 표시를 아직 받지 않은 기기가 있다
  expect([kept(url), gone]).toEqual([true, []]);
  const note = await notes.create({ content: image(url) });
  await clean(server(clock));
  expect(await row()).toMatchObject({ deleted: 0 });
  expect(kept(url)).toBe(true);

  await notes.remove(note.id);
  await clean(server(clock));
  clock += 31 * DAY;
  await clean(server(clock));
  await clean(server(clock));
  expect(kept(url)).toBe(true);
  clock += 2 * DAY;
  await clean({ allSeenAt: clock, deleteFile: () => Promise.reject(new Error("예전 서버")) });
  expect(kept(url)).toBe(true);
  await clean(server(clock));
  expect([kept(url), gone]).toEqual([false, [idOf(url)]]);
});

test("이 버전이 모르는 표를 쓰는 기기가 있으면 정리하지 않는다", async () => {
  const url = await photo();
  await db.execute("INSERT INTO sync_extra VALUES ('whiteboards', '', '{}')");
  clock += 90 * DAY;
  await clean();
  expect(kept(url)).toBe(true);
  await db.execute("UPDATE sync_extra SET tbl = 'notes'"); // 앱을 업데이트해 이제 아는 표가 되었다
  await clean();
  expect(kept(url)).toBe(false);
});

test("맛집 사진은 기록이나 가게를 지우면 쓰지 않는 것이 된다", async () => {
  const food = createFoodRepository(db, now);
  const visit = (id: string, placeId: string) => ({ id, placeId, date: "2027-01-01", way: "dine" as const, menu: "", rating: null, comment: "", amount: null, again: null });
  const place = (id: string) => ({ id, name: id, kind: "", address: "", lat: null, lng: null, mapUrl: "" });
  const [live, goneVisit, gonePlace] = [await photo(), await photo(), await photo()];
  await food.save({ place: place("a"), visit: visit("1", "a"), newPhotos: [live] });
  await food.save({ visit: visit("2", "a"), newPhotos: [goneVisit] });
  await food.save({ place: place("b"), visit: visit("3", "b"), newPhotos: [gonePlace] });
  await food.removeVisit("2");
  await food.removePlace("b");
  await later();
  expect([live, goneVisit, gonePlace].map(kept)).toEqual([true, false, false]);
});

test("리뷰를 지우면 그 사진은 쓰지 않는 것이 된다", async () => {
  const reviews = createReviewsRepository(db, now);
  const work = (id: string) => ({ id, kind: "game" as const, title: id, creator: "", source: "", category: "", status: "done" as const, startedOn: null, endedOn: null, rating: null, body: "", good: "", bad: "", insight: "", quotes: "", cover: null });
  const [live, gone, cover] = [await photo(), await photo(), await photo()];
  await reviews.save({ work: { ...work("a"), cover: { file: cover, x: 0.5, y: 0.5, zoom: 1 } }, newPhotos: [live] });
  await reviews.save({ work: work("b"), newPhotos: [gone] });
  await reviews.remove("b");
  await later();
  expect([live, gone, cover].map(kept)).toEqual([true, false, true]);
});
