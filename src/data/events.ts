import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import { allDates, occurrences, type Recurrence } from "@/lib/recurrence";
import { addDays, diffDays, fromWall, today, toWall, type Day } from "@/lib/dates";
import type { TagColor } from "@/lib/tagColors";
import { uuidFrom } from "@/lib/uuid";
import type { SqlDb } from "./db";
import { DEFAULT_SPACE } from "./spaces";

export interface Calendar {
  id: string;
  name: string;
  color: TagColor;
  sortKey: string;
}

interface EventCommon {
  calendarId: string;
  title: string;
  location: string;
  memo: string;
  recurrence: Recurrence | null;
  /** 시작 몇 분 전에 알릴지. 종일 일정은 그날 0시 기준이라 오전 9시 알림은 -540이다. */
  reminders: number[];
}
export interface AllDayTime {
  allDay: true;
  startDate: Day;
  /** 마지막 날(포함) */
  endDate: Day;
}
export interface TimedTime {
  allDay: false;
  startAt: number;
  endAt: number;
  tz: string;
}
export type EventTime = AllDayTime | TimedTime;
export type EventInput = EventCommon & EventTime;
export type CalendarEvent = EventInput & { id: string };

/** 화면에 그리는 일정 한 번. 반복 일정은 날짜마다 하나씩 나온다. */
export interface Occurrence {
  key: string;
  event: CalendarEvent;
  /** 반복 규칙상의 날짜 (일정 시간대 기준) */
  date: Day;
  /** 이 회차의 실제 시각 */
  time: EventTime;
  /** 이 기기 시간대에서 걸치는 날짜 */
  firstDay: Day;
  lastDay: Day;
}

/** 반복 일정을 고치거나 지울 때의 범위 */
export type EditScope = "one" | "following" | "all";

/** 한 공간의 캘린더. 일정은 캘린더가 속한 공간을 따른다. */
export interface EventsRepository {
  calendars(): Promise<Calendar[]>;
  saveCalendar(calendar: Omit<Calendar, "id" | "sortKey"> & { id?: string }): Promise<void>;
  /** 캘린더와 그 안의 일정을 지운다. */
  removeCalendar(id: string): Promise<void>;
  /** 캘린더와 그 안의 일정을 다른 공간으로 옮긴다. */
  moveCalendar(id: string, spaceId: string): Promise<void>;
  /** [from, to] 날짜에 걸치는 일정 */
  between(from: Day, to: Day): Promise<Occurrence[]>;
  /** 최근 것부터. 반복 일정은 on 이후 첫 회차로, 이미 끝났으면 마지막 회차로 하나만 나온다. */
  search(query: string, on?: Day): Promise<Occurrence[]>;
  create(input: EventInput): Promise<string>;
  update(target: Occurrence, input: EventInput, scope: EditScope): Promise<void>;
  /** 지운 것을 되돌리는 함수를 돌려준다. */
  remove(target: Occurrence, scope: EditScope): Promise<() => Promise<void>>;
  /** 저장이 끝날 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}

interface EventRow {
  id: string;
  calendar_id: string;
  title: string;
  location: string;
  memo: string;
  all_day: number;
  start_date: string | null;
  end_date: string | null;
  start_at: number | null;
  end_at: number | null;
  tz: string | null;
  recurrence: string | null;
  reminders: string;
}

const inSpace = (param: string) => `calendar_id IN (SELECT id FROM calendars WHERE space_id = ${param})`;

const fromRow = (r: EventRow): CalendarEvent => ({
  id: r.id,
  calendarId: r.calendar_id,
  title: r.title,
  location: r.location,
  memo: r.memo,
  recurrence: r.recurrence ? JSON.parse(r.recurrence) : null,
  reminders: JSON.parse(r.reminders),
  ...(r.all_day
    ? { allDay: true, startDate: r.start_date!, endDate: r.end_date! }
    : { allDay: false, startAt: r.start_at!, endAt: r.end_at!, tz: r.tz! }),
});

/** 반복 규칙이 기준으로 삼는 시작 날짜 */
export const anchorDay = (time: EventTime): Day => (time.allDay ? time.startDate : toWall(time.startAt, time.tz).day);

/** 일정을 같은 길이, 같은 벽시계 시각으로 다른 날짜에 옮긴다. */
export function moveTo(time: EventTime, day: Day): EventTime {
  if (time.allDay) return { ...time, startDate: day, endDate: addDays(day, diffDays(time.startDate, time.endDate)) };
  const start = toWall(time.startAt, time.tz);
  const startAt = fromWall(day, start.minutes, time.tz);
  return { ...time, startAt, endAt: startAt + (time.endAt - time.startAt) };
}

export function toOccurrence(event: CalendarEvent, date: Day): Occurrence {
  const time = moveTo(event, date);
  const span = time.allDay
    ? { firstDay: time.startDate, lastDay: time.endDate }
    : // 자정에 끝나는 일정은 다음 날로 넘기지 않는다.
      { firstDay: toWall(time.startAt).day, lastDay: toWall(Math.max(time.startAt, time.endAt - 1)).day };
  return { key: `${event.id}:${date}`, event, date, time: pickTime(time), ...span };
}

/** 일정이 걸치는 날 수에서 하루를 뺀 것 */
const extraDays = (e: EventTime) => (e.allDay ? diffDays(e.startDate, e.endDate) : Math.ceil((e.endAt - e.startAt) / 86_400_000));

/** on에 아직 끝나지 않은 첫 회차. 모두 지났으면 마지막 회차, 모두 지운 반복이면 undefined */
function nextOccurrence(event: CalendarEvent, on: Day, skipped: ReadonlySet<string>): Occurrence | undefined {
  const start = anchorDay(event);
  if (!event.recurrence) return toOccurrence(event, start);
  // 시간대가 다르면 날짜가 하루 어긋날 수 있어, 가까워진 뒤부터 실제 날짜를 계산한다.
  const near = addDays(on, -extraDays(event) - 1);
  let last: Day | undefined;
  for (const date of allDates(event.recurrence, start)) {
    if (skipped.has(`${event.id}:${date}`)) continue;
    last = date;
    if (date >= near && toOccurrence(event, date).lastDay >= on) break;
  }
  return last === undefined ? undefined : toOccurrence(event, last);
}

const pickTime = (t: EventTime): EventTime =>
  t.allDay
    ? { allDay: true, startDate: t.startDate, endDate: t.endDate }
    : { allDay: false, startAt: t.startAt, endAt: t.endAt, tz: t.tz };

export function compareOccurrences(a: Occurrence, b: Occurrence) {
  return (
    a.firstDay.localeCompare(b.firstDay) ||
    diffDays(b.firstDay, b.lastDay) - diffDays(a.firstDay, a.lastDay) ||
    Number(b.time.allDay) - Number(a.time.allDay) ||
    (a.time.allDay || b.time.allDay ? 0 : a.time.startAt - b.time.startAt) ||
    a.event.title.localeCompare(b.event.title, "ko") ||
    a.key.localeCompare(b.key)
  );
}

type CalendarSeed = readonly [name: string, color: TagColor];
const PERSONAL_CALENDARS: CalendarSeed[] = [
  ["개인", "blue"],
  ["약속", "green"],
  ["기념일", "pink"],
];
const SPACE_CALENDARS: CalendarSeed[] = [["일정", "blue"]];

/** 공간을 처음 쓸 때 기본 캘린더를 만든다. 모두 지운 적이 있으면 다시 만들지 않는다. */
async function seedCalendars(db: SqlDb, spaceId: string) {
  if ((await db.select("SELECT 1 FROM calendars WHERE space_id = $1 LIMIT 1", [spaceId])).length) return;
  const personal = spaceId === DEFAULT_SPACE;
  const seeds = personal ? PERSONAL_CALENDARS : SPACE_CALENDARS;
  const keys = generateNKeysBetween(null, null, seeds.length);
  for (const [i, [name, color]] of seeds.entries()) {
    // 기본 캘린더는 기기마다 따로 만들어지므로 id가 같아야 동기화 뒤에 겹치지 않는다.
    // 시각은 0으로 두어, 다른 기기에서 고쳐 둔 것을 새 기기의 기본값이 덮지 않게 한다.
    await db.execute(
      `INSERT INTO calendars (id, name, color, sort_key, created_at, updated_at, space_id) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [await uuidFrom("default-calendar", ...(personal ? [] : [spaceId]), String(i)), name, color, keys[i], 0, 0, spaceId],
    );
  }
}

export function createEventsRepository(db: SqlDb, spaceId: string, now: () => number = Date.now): EventsRepository {
  const params = (e: EventInput) => [
    e.calendarId,
    e.title,
    e.location,
    e.memo,
    e.allDay ? 1 : 0,
    e.allDay ? e.startDate : null,
    e.allDay ? e.endDate : null,
    e.allDay ? null : e.startAt,
    e.allDay ? null : e.endAt,
    e.allDay ? null : e.tz,
    e.recurrence ? JSON.stringify(e.recurrence) : null,
    JSON.stringify(e.reminders),
  ];

  async function create(e: EventInput) {
    const id = crypto.randomUUID();
    const at = now();
    await db.execute(
      `INSERT INTO events (calendar_id, title, location, memo, all_day, start_date, end_date, start_at, end_at, tz,
         recurrence, reminders, id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [...params(e), id, at, at],
    );
    return id;
  }

  const overwrite = (id: string, e: EventInput) =>
    db.execute(
      `UPDATE events SET calendar_id = $1, title = $2, location = $3, memo = $4, all_day = $5, start_date = $6,
         end_date = $7, start_at = $8, end_at = $9, tz = $10, recurrence = $11, reminders = $12, updated_at = $13
       WHERE id = $14 AND deleted = 0`,
      [...params(e), now(), id],
    );

  const setDeleted = (id: string, deleted: 0 | 1) =>
    db.execute("UPDATE events SET deleted = $1, updated_at = $2 WHERE id = $3", [deleted, now(), id]);

  async function exclude(eventId: string, date: Day) {
    const at = now();
    await db.execute(
      `INSERT INTO event_exceptions (id, event_id, date, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET deleted = 0, updated_at = excluded.updated_at`,
      [await uuidFrom("event-exception", eventId, date), eventId, date, at, at],
    );
  }

  /** 빠진 회차의 key */
  const skippedKeys = async () =>
    new Set((await db.select<{ event_id: string; date: Day }>("SELECT event_id, date FROM event_exceptions WHERE deleted = 0")).map((x) => `${x.event_id}:${x.date}`));

  const exceptionsOf = (eventId: string) =>
    db.select<{ id: string; date: Day }>("SELECT id, date FROM event_exceptions WHERE event_id = $1 AND deleted = 0", [eventId]);

  /** 반복을 date 전날에서 끝낸다. 남은 횟수가 있으면 돌려준다. */
  async function endBefore(event: CalendarEvent, date: Day) {
    const rule = event.recurrence!;
    const start = anchorDay(event);
    const before = occurrences(rule, start, start, addDays(date, -1)).length;
    const { count, ...rest } = rule;
    await overwrite(event.id, { ...event, recurrence: { ...rest, until: addDays(date, -1) } });
    return count ? count - before : undefined;
  }

  const isFirst = (target: Occurrence) => target.date <= anchorDay(target.event);

  const listeners = new Set<() => void>();
  // 여러 화면이 동시에 처음 읽어도 기본 캘린더가 다 만들어진 뒤에 돌려준다.
  let seeding: Promise<void> | undefined;
  /** 여러 문장으로 된 저장도 끝난 뒤 한 번만 알린다. */
  const notifying =
    <A extends unknown[], R>(write: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      try {
        return await write(...args);
      } finally {
        listeners.forEach((l) => l());
      }
    };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    async calendars() {
      await (seeding ??= seedCalendars(db, spaceId).catch((e) => {
        seeding = undefined;
        throw e;
      }));
      return db.select<Calendar>("SELECT id, name, color, sort_key AS sortKey FROM calendars WHERE deleted = 0 AND space_id = $1 ORDER BY sort_key, id", [spaceId]);
    },
    saveCalendar: notifying(async ({ id, name, color }) => {
      const at = now();
      if (id) {
        await db.execute("UPDATE calendars SET name = $1, color = $2, updated_at = $3 WHERE id = $4", [name, color, at, id]);
      } else {
        const [last] = await db.select<{ key: string | null }>("SELECT max(sort_key) AS key FROM calendars");
        await db.execute(
          `INSERT INTO calendars (id, name, color, sort_key, created_at, updated_at, space_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [crypto.randomUUID(), name, color, generateKeyBetween(last?.key || null, null), at, at, spaceId],
        );
      }
    }),
    removeCalendar: notifying(async (id) => {
      await db.execute("UPDATE events SET deleted = 1, updated_at = $1 WHERE calendar_id = $2 AND deleted = 0", [now(), id]);
      await db.execute("UPDATE calendars SET deleted = 1, updated_at = $1 WHERE id = $2", [now(), id]);
    }),
    moveCalendar: notifying((id, target) => db.execute("UPDATE calendars SET space_id = $1, updated_at = $2 WHERE id = $3", [target, now(), id])),

    async between(from, to) {
      // 다른 시간대 일정은 날짜가 하루 어긋날 수 있어 넉넉히 읽고 아래에서 거른다.
      const [rows, exceptions] = await Promise.all([
        db.select<EventRow>(
          `SELECT * FROM events WHERE deleted = 0 AND ${inSpace("$5")} AND (recurrence IS NOT NULL
             OR (all_day = 1 AND start_date <= $1 AND end_date >= $2)
             OR (all_day = 0 AND start_at < $3 AND end_at >= $4))`,
          [to, from, fromWall(addDays(to, 1), 0), fromWall(from, 0), spaceId],
        ),
        skippedKeys(),
      ]);
      const result: Occurrence[] = [];
      for (const row of rows) {
        const event = fromRow(row);
        const start = anchorDay(event);
        const length = extraDays(event);
        const dates = event.recurrence
          ? occurrences(event.recurrence, start, addDays(from, -length - 1), addDays(to, 1))
          : [start];
        for (const date of dates) {
          const occurrence = toOccurrence(event, date);
          if (occurrence.firstDay <= to && occurrence.lastDay >= from && !exceptions.has(occurrence.key)) {
            result.push(occurrence);
          }
        }
      }
      return result.sort(compareOccurrences);
    },

    async search(query, on = today()) {
      const pattern = `%${query.trim().normalize("NFC").replace(/[\\%_]/g, "\\$&")}%`;
      const rows = await db.select<EventRow>(
        `SELECT * FROM events WHERE deleted = 0 AND ${inSpace("$4")}
           AND (title LIKE $1 ESCAPE '\\' OR location LIKE $2 ESCAPE '\\' OR memo LIKE $3 ESCAPE '\\')
         ORDER BY recurrence IS NULL, COALESCE(start_at, CAST(strftime('%s', start_date) AS INTEGER) * 1000) DESC LIMIT 100`,
        [pattern, pattern, pattern, spaceId],
      );
      const exceptions = await skippedKeys();
      return rows.flatMap((r) => nextOccurrence(fromRow(r), on, exceptions) ?? []).sort((a, b) => compareOccurrences(b, a));
    },

    create: notifying(create),

    update: notifying(async (target, input, scope) => {
      const { event, date } = target;
      if (!event.recurrence) return overwrite(event.id, input);
      if (scope === "one") {
        // 새 일정을 먼저 만든다. 중간에 멈춰도 일정이 사라지지 않는다.
        await create({ ...input, recurrence: null });
        return exclude(event.id, date);
      }
      if (scope === "following" && !isFirst(target)) {
        const rest = await endBefore(event, date);
        // 횟수를 직접 바꾸지 않았으면 남은 횟수만 이어 간다.
        const recurrence =
          input.recurrence && rest && input.recurrence.count === event.recurrence.count
            ? { ...input.recurrence, count: rest }
            : input.recurrence;
        const id = await create({ ...input, recurrence });
        // 뒤쪽에서 이미 지우거나 따로 고친 날이 되살아나지 않게 빠진 날도 넘긴다.
        const shift = diffDays(date, anchorDay(input));
        for (const x of await exceptionsOf(event.id)) if (x.date >= date) await exclude(id, addDays(x.date, shift));
        return;
      }
      // 전체 수정: 이 회차에서 옮긴 만큼 첫 일정도 옮긴다.
      const shift = diffDays(date, anchorDay(input));
      await overwrite(event.id, { ...input, ...moveTo(input, addDays(anchorDay(event), shift)) });
      // 날짜를 옮겼으면 빠진 날도 함께 옮긴다.
      if (shift) {
        const old = await exceptionsOf(event.id);
        for (const x of old) {
          await db.execute("UPDATE event_exceptions SET deleted = 1, updated_at = $1 WHERE id = $2", [now(), x.id]);
        }
        for (const x of old) await exclude(event.id, addDays(x.date, shift));
      }
    }),

    remove: notifying(async (target, scope) => {
      const { event, date } = target;
      if (!event.recurrence || scope === "all" || (scope === "following" && isFirst(target))) {
        await setDeleted(event.id, 1);
        return notifying(async () => void (await setDeleted(event.id, 0)));
      }
      if (scope === "one") {
        await exclude(event.id, date);
        return notifying(async () => {
          await db.execute("UPDATE event_exceptions SET deleted = 1, updated_at = $1 WHERE event_id = $2 AND date = $3", [now(), event.id, date]);
        });
      }
      await endBefore(event, date);
      return notifying(async () => void (await overwrite(event.id, event)));
    }),
  };
}
