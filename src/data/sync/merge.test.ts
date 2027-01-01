import { expect, test } from "vitest";
import { openTestDb } from "../testDb";
import { merge } from "./merge";
import { LOCAL_ONLY, readSchema, SYNCED, type Row } from "./tables";

const note = (patch: Row = {}): Row => ({
  id: "n", title: "제목", content: "[1]", edited_at: 10, parent_id: null, sort_key: "a0", space_id: "s", icon: "", updated_at: 10, created_at: 1, deleted: 0, ...patch,
});
const spec = SYNCED.notes;

test("서로 다른 곳을 고치면 둘 다 살린다", () => {
  const { row, dirty, lost } = merge(spec, note(), note({ content: "[2]", edited_at: 20, updated_at: 20 }), note({ icon: "🍎", updated_at: 30 }));
  expect(row).toMatchObject({ content: "[2]", edited_at: 20, icon: "🍎", updated_at: 30 });
  expect([dirty, lost]).toEqual([true, undefined]);
});

test("같은 글을 고치면 늦은 쪽을 쓰고 밀린 쪽을 돌려준다", () => {
  const local = note({ content: "[2]", edited_at: 20, updated_at: 20 });
  const remote = note({ content: "[3]", edited_at: 30, updated_at: 30 });
  expect(merge(spec, note(), local, remote)).toMatchObject({ row: remote, dirty: false, lost: local });
  expect(merge(spec, note(), remote, local)).toMatchObject({ row: remote, dirty: true, lost: local });
});

test("시각이 같으면 서버 쪽을 쓴다", () => {
  expect(merge(spec, note(), note({ icon: "a", updated_at: 20 }), note({ icon: "b", updated_at: 20 }))).toMatchObject({ row: { icon: "b" }, dirty: false });
});

test("묶인 열은 섞지 않는다", () => {
  const local = note({ parent_id: "p", space_id: null, updated_at: 20 });
  const remote = note({ sort_key: "a5", updated_at: 30 });
  expect(merge(spec, note(), local, remote).row).toMatchObject({ parent_id: null, space_id: "s", sort_key: "a5" });
});

test("지운 것은 지운 채로 두지만, 지운 뒤에 고친 글은 살린다", () => {
  const removed = note({ deleted: 1, updated_at: 20 });
  expect(merge(spec, note(), note({ icon: "a", updated_at: 30 }), removed).row.deleted).toBe(1);
  expect(merge(spec, note(), note({ content: "[2]", edited_at: 15, updated_at: 15 }), removed).row.deleted).toBe(1);
  expect(merge(spec, note(), note({ content: "[2]", edited_at: 30, updated_at: 30 }), removed)).toMatchObject({ row: { deleted: 0, content: "[2]" }, dirty: true });
  expect(merge(spec, note(), removed, note({ content: "[2]", edited_at: 30, updated_at: 30 }))).toMatchObject({ row: { deleted: 0, content: "[2]" }, dirty: false });
});

test("기준이 없으면 행 전체를 늦은 쪽으로 한다", () => {
  const local = note({ icon: "a", updated_at: 20 });
  const remote = note({ sort_key: "a5", updated_at: 0 });
  expect(merge(spec, null, local, remote)).toMatchObject({ row: local, dirty: true });
  expect(merge(spec, null, remote, local)).toMatchObject({ row: local, dirty: false });
  expect(merge(spec, null, local, local).dirty).toBe(false);
});

test("이전 버전 앱이 보낸 행에 없는 열은 이 기기의 값을 지킨다", () => {
  const { space_id: _, ...old } = note({ icon: "b", updated_at: 30 });
  const moved = merge(spec, note(), note({ space_id: "t", updated_at: 20 }), old);
  expect(moved).toMatchObject({ row: { space_id: "t", icon: "b" }, dirty: true });
  expect(merge(spec, note(), note({ updated_at: 20 }), old)).toMatchObject({ row: { space_id: "s", icon: "b" }, dirty: false });
});

test("모든 표를 동기화할지 정했고, 동기화할 수 있는 모양이다", async () => {
  const db = await openTestDb();
  const tables = await db.select<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_migrations'");
  expect(tables.map((t) => t.name).sort()).toEqual([...Object.keys(SYNCED), ...LOCAL_ONLY].sort());
  for (const [table, columns] of Object.entries(await readSchema(db))) {
    expect(columns, table).toEqual(expect.arrayContaining(["id", "created_at", "updated_at", "deleted", ...(SYNCED[table].groups ?? []).flat()]));
  }
});
