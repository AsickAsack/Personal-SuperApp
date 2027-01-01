import { expect, test } from "vitest";
import { trackWrites } from "./db";

test("진행 중인 쓰기가 끝날 때까지 기다린다", async () => {
  let finish = () => {};
  const { db, settled } = trackWrites({ execute: () => new Promise<void>((done) => (finish = done)), batch: async () => {}, select: async () => [] });
  const write = db.execute("", []);
  let done = false;
  const waiting = settled().then(() => (done = true));
  await new Promise((r) => setTimeout(r, 120));
  expect(done).toBe(false);
  finish();
  await write;
  await waiting;
  expect(done).toBe(true);
});
