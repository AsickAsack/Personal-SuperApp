import { addDays, daysInMonth, diffDays, makeDay, parts, startOfWeek, weekday, type Day } from "@/lib/dates";
import { fromLunar, toLunar } from "@/lib/lunar";

export interface Recurrence {
  freq: "daily" | "weekly" | "monthly" | "yearly" | "lunar";
  interval: number;
  /** weekly: 요일들 (0 = 일요일). 비어 있으면 시작 요일 */
  byDay?: number[];
  /** monthly: true면 "셋째 화요일"처럼 요일로 반복 */
  byWeekday?: boolean;
  /** 마지막 날(포함) */
  until?: Day;
  count?: number;
}

/** 규칙이 만들어 내는 날짜를 순서대로. 없는 날짜(2월 30일 등)는 건너뛴다. */
function* generate(rule: Recurrence, start: Day): Generator<Day> {
  const step = Math.max(1, rule.interval);
  const { y, m, d } = parts(start);
  switch (rule.freq) {
    case "daily":
      for (let day = start; ; day = addDays(day, step)) yield day;
    case "weekly": {
      const days = rule.byDay?.length ? [...rule.byDay].sort((a, b) => a - b) : [weekday(start)];
      for (let week = startOfWeek(start); ; week = addDays(week, 7 * step)) {
        for (const dow of days) {
          const day = addDays(week, dow);
          if (day >= start) yield day;
        }
      }
    }
    case "monthly": {
      const nth = Math.ceil(d / 7);
      for (let i = m - 1; ; i += step) {
        const ny = y + Math.floor(i / 12);
        const nm = (i % 12) + 1;
        const length = daysInMonth(ny, nm);
        let date = d;
        if (rule.byWeekday) {
          const first = weekday(makeDay(ny, nm, 1));
          date = 1 + ((weekday(start) - first + 7) % 7) + (nth - 1) * 7;
          if (nth === 5 && date > length) date -= 7; // 다섯째 주는 "마지막 주"로 본다
        }
        if (date <= length) yield makeDay(ny, nm, date);
      }
    }
    case "yearly":
      for (let ny = y; ; ny += step) if (d <= daysInMonth(ny, m)) yield makeDay(ny, m, d);
    case "lunar": {
      const lunar = toLunar(start);
      // 음력 11~12월은 양력으로 다음 해 1월에 올 수 있다.
      const first = fromLunar(y, lunar.month, lunar.day) > addDays(start, 60) ? y - 1 : y;
      for (let ny = first; ; ny += step) {
        // 윤달에 시작한 일정도 첫 번째는 시작한 날 그대로, 다음 해부터 평달로 반복한다.
        yield ny === first ? start : fromLunar(ny, lunar.month, lunar.day);
      }
    }
  }
}

/** 처음부터 마지막까지의 반복 날짜. 끝이 없는 규칙이면 끝나지 않으므로 받는 쪽에서 멈춘다. */
export function* allDates(rule: Recurrence, start: Day): Generator<Day> {
  let n = 0;
  for (const day of generate(rule, start)) {
    if ((rule.until && day > rule.until) || (rule.count && n >= rule.count)) return;
    n++;
    yield day;
  }
}

/** [from, to] 안의 반복 날짜 */
export function occurrences(rule: Recurrence, start: Day, from: Day, to: Day): Day[] {
  const end = rule.until && rule.until < to ? rule.until : to;
  if (end < start) return [];
  let first = start;
  // 횟수 제한이 없으면 오래전에 시작한 매일 반복은 건너뛰고 계산한다.
  if (rule.freq === "daily" && !rule.count && from > start) {
    const step = Math.max(1, rule.interval);
    first = addDays(start, Math.floor(diffDays(start, from) / step) * step);
  }
  const result: Day[] = [];
  let n = 0;
  for (const day of generate(rule, first)) {
    if (day > end || (rule.count && n >= rule.count)) break;
    n++;
    if (day >= from) result.push(day);
  }
  return result;
}

/** 일정을 며칠 옮길 때 요일 규칙도 함께 옮긴다. */
export const shiftRule = (rule: Recurrence, days: number): Recurrence =>
  rule.byDay ? { ...rule, byDay: rule.byDay.map((d) => (((d + days) % 7) + 7) % 7) } : rule;

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
export function describe(rule: Recurrence, start: Day): string {
  const { m, d } = parts(start);
  const n = rule.interval;
  let text: string;
  switch (rule.freq) {
    case "daily":
      text = n === 1 ? "매일" : `${n}일마다`;
      break;
    case "weekly": {
      const days = rule.byDay?.length ? [...rule.byDay].sort((a, b) => a - b) : [weekday(start)];
      const label =
        days.join() === "1,2,3,4,5" ? "평일" : days.length === 7 ? "모든 요일" : `${days.map((i) => DOW[i]).join(", ")}요일`;
      text = `${n === 1 ? "매주" : `${n}주마다`} ${label}`;
      break;
    }
    case "monthly": {
      const nth = Math.ceil(d / 7);
      const on = rule.byWeekday
        ? `${["첫째", "둘째", "셋째", "넷째", "마지막"][nth - 1]} ${DOW[weekday(start)]}요일`
        : `${d}일`;
      text = `${n === 1 ? "매월" : `${n}개월마다`} ${on}`;
      break;
    }
    case "yearly":
      text = `${n === 1 ? "매년" : `${n}년마다`} ${m}월 ${d}일`;
      break;
    case "lunar": {
      const lunar = toLunar(start);
      text = `매년 음력 ${lunar.month}월 ${lunar.day}일`;
    }
  }
  if (rule.count) return `${text}, ${rule.count}회`;
  if (rule.until) return `${text}, ${rule.until.replaceAll("-", ".")}까지`;
  return text;
}
