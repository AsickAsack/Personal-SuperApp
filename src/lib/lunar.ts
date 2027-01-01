import { addDays, makeDay, type Day } from "./dates";

const format = new Intl.DateTimeFormat("en-u-ca-dangi", { timeZone: "UTC", month: "numeric", day: "numeric" });

export interface LunarDate {
  month: number;
  day: number;
  leap: boolean;
}

const cache = new Map<Day, LunarDate>();
export function toLunar(day: Day): LunarDate {
  let lunar = cache.get(day);
  if (!lunar) {
    const p = format.formatToParts(Date.parse(`${day}T00:00:00Z`));
    const month = p.find((x) => x.type === "month")!.value;
    lunar = {
      month: parseInt(month),
      day: Number(p.find((x) => x.type === "day")!.value),
      leap: /\D/.test(month),
    };
    cache.set(day, lunar);
  }
  return lunar;
}

/**
 * 음력 y년 m월 d일(평달)의 양력 날짜. 설날이 1월 21일~2월 21일에 있으므로 음력 m월은 그 뒤 약 (m-1)달이다.
 * 30일이 없는 달이면 29일로 맞춘다.
 */
export function fromLunar(y: number, month: number, day: number): Day {
  let first = makeDay(y, 1, 20);
  while (!isFirst(first, 1)) first = addDays(first, 1);
  while (!isFirst(first, month)) first = addDays(first, toLunar(addDays(first, 29)).day === 1 ? 29 : 30);
  const result = addDays(first, day - 1);
  return toLunar(result).day === day ? result : addDays(result, -1);
}

function isFirst(day: Day, month: number) {
  const l = toLunar(day);
  return l.month === month && l.day === 1 && !l.leap;
}
