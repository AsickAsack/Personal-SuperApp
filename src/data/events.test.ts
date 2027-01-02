import { beforeEach, expect, test } from "vitest";
import { fromWall, localTz, toWall } from "@/lib/dates";
import { createEventsRepository, type EventInput, type EventsRepository } from "./events";
import { openTestDb } from "./testDb";
import { DEFAULT_SPACE } from "./spaces";

let events: EventsRepository;
let base: EventInput;
const tz = localTz();
const timed = (day: string, hour: number, hours = 1) => ({
  allDay: false as const, startAt: fromWall(day, hour * 60), endAt: fromWall(day, (hour + hours) * 60), tz,
});
const days = async (from: string, to: string) => (await events.between(from, to)).map((o) => `${o.firstDay} ${o.event.title}`);

beforeEach(async () => {
  let clock = 1000;
  events = createEventsRepository(await openTestDb(), DEFAULT_SPACE, () => ++clock);
  const [calendar] = await events.calendars();
  base = {
    calendarId: calendar.id, title: "운동", location: "", memo: "", recurrence: null, reminders: [10], ...timed("2027-01-04", 19),
  };
});

test("기본 캘린더는 한 번만 만든다", async () => {
  expect(await events.calendars()).toHaveLength(3);
  for (const c of await events.calendars()) await events.removeCalendar(c.id);
  expect(await events.calendars()).toEqual([]);
});

test("날짜에 걸치는 일정을 모두 찾는다", async () => {
  await events.create({ ...base, title: "여행", allDay: true, startDate: "2027-01-01", endDate: "2027-01-10" });
  await events.create({ ...base, title: "야근", ...timed("2027-01-04", 22, 4) });
  await events.create({ ...base, title: "자정 끝", ...timed("2027-01-04", 22, 2) });
  expect(await days("2027-01-05", "2027-01-05")).toEqual(["2027-01-01 여행", "2027-01-04 야근"]);
  expect(await days("2027-01-11", "2027-01-20")).toEqual([]);
});

test("반복 일정: 하나만 고치고 지운다", async () => {
  await events.create({ ...base, recurrence: { freq: "weekly", interval: 1 } });
  const [, second, third] = await events.between("2027-01-01", "2027-01-31");
  await events.update(second, { ...base, title: "회식", ...timed("2027-01-12", 19) }, "one");
  await events.remove(third, "one");
  expect(await days("2027-01-01", "2027-01-31")).toEqual(["2027-01-04 운동", "2027-01-12 회식", "2027-01-25 운동"]);
});

test("반복 일정: 이후를 고치면 남은 횟수만 이어 간다", async () => {
  const recurrence = { freq: "daily" as const, interval: 1, count: 5 };
  await events.create({ ...base, recurrence });
  const third = (await events.between("2027-01-01", "2027-01-31"))[2];
  await events.update(third, { ...base, recurrence, title: "수영", ...timed("2027-01-06", 7) }, "following");
  expect(await days("2027-01-01", "2027-01-31")).toEqual([
    "2027-01-04 운동", "2027-01-05 운동", "2027-01-06 수영", "2027-01-07 수영", "2027-01-08 수영",
  ]);
  const fourth = (await events.between("2027-01-01", "2027-01-31"))[3];
  await events.remove(fourth, "following");
  expect(await days("2027-01-01", "2027-01-31")).toHaveLength(3);
});

test("반복 일정: 이후를 고쳐도 뒤쪽의 지운 날이 되살아나지 않는다", async () => {
  const recurrence = { freq: "weekly" as const, interval: 1 };
  await events.create({ ...base, recurrence });
  const list = await events.between("2027-01-01", "2027-01-31");
  await events.remove(list[2], "one");
  await events.update(list[1], { ...base, recurrence, title: "수영", ...timed("2027-01-12", 19) }, "following");
  expect(await days("2027-01-01", "2027-01-31")).toEqual(["2027-01-04 운동", "2027-01-12 수영", "2027-01-26 수영"]);
});

test("반복 일정: 전체를 하루 옮기면 빠진 날도 따라간다", async () => {
  await events.create({ ...base, recurrence: { freq: "weekly", interval: 1 } });
  const list = await events.between("2027-01-01", "2027-01-31");
  await events.remove(list[2], "one");
  await events.update(list[1], { ...base, recurrence: { freq: "weekly", interval: 1 }, ...timed("2027-01-12", 8) }, "all");
  const moved = await events.between("2027-01-01", "2027-01-31");
  expect(moved.map((o) => o.firstDay)).toEqual(["2027-01-05", "2027-01-12", "2027-01-26"]);
  expect(moved.every((o) => !o.time.allDay && toWall(o.time.startAt).minutes === 480)).toBe(true);
});

test("두 글자 한글과 특수문자를 검색한다", async () => {
  await events.create({ ...base, title: "주간 회의 100%" });
  await events.create({ ...base, title: "점심", location: "회의실" });
  expect(await events.search("회의")).toHaveLength(2);
  expect(await events.search("0%")).toHaveLength(1);
  expect(await events.search("_")).toHaveLength(0);
});

test("반복 일정을 찾으면 다음 회차로 나온다", async () => {
  const find = async (on: string) => (await events.search("운동", on)).map((o) => o.date);
  await events.create({ ...base, recurrence: { freq: "weekly", interval: 1, count: 4 } });
  expect(await find("2026-12-01")).toEqual(["2027-01-04"]);
  expect(await find("2027-01-11")).toEqual(["2027-01-11"]);
  const [, , third] = await events.between("2027-01-01", "2027-01-31");
  await events.remove(third, "one");
  expect(await find("2027-01-12")).toEqual(["2027-01-25"]);
  // 모두 지났으면 마지막 회차
  expect(await find("2028-01-01")).toEqual(["2027-01-25"]);
});

test("어떤 범위로 지워도 되돌리면 전과 같다", async () => {
  await events.create({ ...base, title: "치과" });
  await events.create({ ...base, recurrence: { freq: "daily", interval: 1, count: 5 } });
  const before = await days("2027-01-01", "2027-01-31");
  const all = await events.between("2027-01-01", "2027-01-31");
  const single = all.find((o) => o.event.title === "치과")!;
  const third = all.filter((o) => o.event.title === "운동")[2];
  for (const [target, scope, left] of [[single, "all", 5], [third, "one", 5], [third, "following", 3], [third, "all", 1]] as const) {
    const undo = await events.remove(target, scope);
    expect(await days("2027-01-01", "2027-01-31")).toHaveLength(left);
    await undo();
    expect(await days("2027-01-01", "2027-01-31")).toEqual(before);
  }
});
