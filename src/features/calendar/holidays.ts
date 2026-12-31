import { addDays, makeDay, weekday, type Day } from "@/lib/dates";
import { fromLunar } from "@/lib/lunar";

type Substitute = "none" | "sunday" | "weekend";

const cache = new Map<number, Map<Day, string>>();

/**
 * 한국 공휴일. "관공서의 공휴일에 관한 규정" 기준이며 선거일과 임시공휴일은 들어 있지 않다.
 * 설과 추석 연휴는 일요일과 겹칠 때, 나머지 대체 대상은 토요일과 일요일 모두에서 대체공휴일이 생긴다.
 * 다른 공휴일과 겹쳐도 하루가 생긴다.
 */
export function holidaysOf(year: number): Map<Day, string> {
  const cached = cache.get(year);
  if (cached) return cached;

  const seollal = fromLunar(year, 1, 1);
  const chuseok = fromLunar(year, 8, 15);
  const list: [Day, string, Substitute][] = [
    [makeDay(year, 1, 1), "신정", "none"],
    [addDays(seollal, -1), "설날 연휴", "sunday"],
    [seollal, "설날", "sunday"],
    [addDays(seollal, 1), "설날 연휴", "sunday"],
    [makeDay(year, 3, 1), "삼일절", "weekend"],
    [makeDay(year, 5, 5), "어린이날", "weekend"],
    [fromLunar(year, 4, 8), "부처님오신날", "weekend"],
    [makeDay(year, 6, 6), "현충일", "none"],
    [makeDay(year, 8, 15), "광복절", "weekend"],
    [addDays(chuseok, -1), "추석 연휴", "sunday"],
    [chuseok, "추석", "sunday"],
    [addDays(chuseok, 1), "추석 연휴", "sunday"],
    [makeDay(year, 10, 3), "개천절", "weekend"],
    [makeDay(year, 10, 9), "한글날", "weekend"],
    [makeDay(year, 12, 25), "성탄절", "weekend"],
  ];
  if (year >= 2026) list.push([makeDay(year, 5, 1), "노동절", "weekend"], [makeDay(year, 7, 17), "제헌절", "weekend"]);
  list.sort(([a], [b]) => a.localeCompare(b));

  const days = new Map<Day, string>();
  const pending: [Day, string][] = [];
  for (const [day, name, substitute] of list) {
    const dow = weekday(day);
    const overlaps = days.has(day);
    if (substitute !== "none" && (overlaps || dow === 0 || (dow === 6 && substitute === "weekend"))) {
      pending.push([day, name.replace(" 연휴", "")]);
    }
    days.set(day, overlaps ? `${days.get(day)}, ${name}` : name);
  }
  for (const [day, name] of pending) {
    let next = addDays(day, 1);
    while (days.has(next) || weekday(next) === 0 || weekday(next) === 6) next = addDays(next, 1);
    days.set(next, `대체공휴일(${name})`);
  }
  cache.set(year, days);
  return days;
}

export const holidayName = (day: Day) => holidaysOf(Number(day.slice(0, 4))).get(day);
