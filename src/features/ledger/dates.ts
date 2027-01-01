import { addDays, diffDays, today, weekday, WEEKDAYS } from "@/lib/dates";

export { addDays, diffDays as daysBetween, today, weekday, WEEKDAYS };

/** 가계부의 날짜는 'YYYY-MM-DD', 월은 'YYYY-MM' 문자열이다. 문자열 비교가 곧 날짜 비교다. */
const pad = (n: number) => String(n).padStart(2, "0");

export const monthOf = (date: string) => date.slice(0, 7);
export const dayOf = (date: string) => Number(date.slice(8, 10));

export function addMonths(month: string, n: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
}

export const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

/** 그 달에 없는 날(31일 등)은 말일로 맞춘다. */
export const dateIn = (month: string, day: number) => `${month}-${pad(Math.min(day, daysIn(month)))}`;

export const monthLabel = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
export const shortDate = (date: string) => `${Number(date.slice(5, 7))}월 ${dayOf(date)}일`;
/** 올해가 아니면 연도를 붙인다 */
export const fullDate = (date: string, now: string) => `${date.slice(0, 4) === now.slice(0, 4) ? "" : `${date.slice(0, 4)}년 `}${shortDate(date)}`;
export const dateLabel = (date: string) => `${shortDate(date)} ${WEEKDAYS[weekday(date)]}요일`;
