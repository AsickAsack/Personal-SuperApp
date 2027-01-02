import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Storage } from "@/data";
import { createEventsRepository } from "@/data/events";
import { createSpacesRepository, DEFAULT_SPACE } from "@/data/spaces";
import { openTestDb } from "@/data/testDb";
import { fromWall, localTz } from "@/lib/dates";
import { watchReminders } from "./useReminders";

const shown = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: shown }));

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  shown.mockReset();
});

test("확인하는 동안 공간 목록이 바뀌어 다시 시작해도 알림은 한 번만 뜬다", async () => {
  const db = await openTestDb();
  const events = createEventsRepository(db, DEFAULT_SPACE);
  const startAt = fromWall("2027-01-05", 11 * 60);
  const [calendar] = await events.calendars();
  await events.create({ calendarId: calendar.id, title: "회의", location: "", memo: "", recurrence: null, reminders: [10], allDay: false, startAt, endAt: startAt + 3_600_000, tz: localTz() });
  const storage = { openSpace: () => ({ events }) } as unknown as Storage;
  const spaces = await createSpacesRepository(db).list();
  localStorage.setItem("reminders-checked", String(startAt - 30 * 60_000));
  vi.setSystemTime(startAt - 5 * 60_000);

  const stopFirst = watchReminders(storage, spaces);
  stopFirst();
  const stop = watchReminders(storage, [...spaces]);
  await vi.waitFor(() => expect(shown).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 50));
  stop();
  expect(shown).toHaveBeenCalledTimes(1);
});
