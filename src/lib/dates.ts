/** 날짜는 'YYYY-MM-DD' 문자열로 다룬다. 문자열 비교가 곧 날짜 비교다. */
export type Day = string;
const DAY_MS = 86_400_000;

const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: Day, n: number): Day => fromMs(toMs(day) + n * DAY_MS);
/** b - a (일) */
export const diffDays = (a: Day, b: Day) => Math.round((toMs(b) - toMs(a)) / DAY_MS);
/** 0 = 일요일 */
export const weekday = (day: Day) => new Date(toMs(day)).getUTCDay();
export const startOfWeek = (day: Day): Day => addDays(day, -weekday(day));
export const makeDay = (y: number, m: number, d: number): Day => fromMs(Date.UTC(y, m - 1, d));
export const parts = (day: Day) => {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d };
};
export const startOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const dayRange = (from: Day, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));

/** 같은 날짜의 n달 뒤. 그 달에 없는 날이면 말일로 맞춘다. */
export function addMonths(day: Day, n: number): Day {
  const { y, m, d } = parts(day);
  const total = y * 12 + m - 1 + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return makeDay(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// 시간대 ---------------------------------------------------------------------
export const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul";

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

export interface WallTime {
  day: Day;
  /** 자정부터 지난 분 */
  minutes: number;
}

export function toWall(at: number, tz = localTz()): WallTime {
  const p: Record<string, string> = {};
  for (const { type, value } of formatter(tz).formatToParts(at)) p[type] = value;
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** 서머타임으로 없는 시각은 그만큼 뒤로 민다. */
export function fromWall(day: Day, minutes: number, tz = localTz()): number {
  const target = toMs(day) + minutes * 60_000;
  const offset = (at: number) => {
    const w = toWall(at, tz);
    return toMs(w.day) + w.minutes * 60_000 - at;
  };
  const guess = target - offset(target);
  const refined = target - offset(guess);
  return target - offset(refined) === refined ? refined : Math.max(guess, refined);
}

export const today = () => toWall(Date.now()).day;

// 표시 -----------------------------------------------------------------------
export function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(m).padStart(2, "0")}`;
}
export const formatDay = (day: Day, withYear = false) => {
  const { y, m, d } = parts(day);
  return `${withYear ? `${y}년 ` : ""}${m}월 ${d}일 (${WEEKDAYS[weekday(day)]})`;
};
/** 여섯 달 안이면 "3월 5일", 아니면 "2028년 3월 5일" */
export const formatShortDay = (day: Day) => {
  const { y, m, d } = parts(day);
  return `${Math.abs(diffDays(today(), day)) < 183 ? "" : `${y}년 `}${m}월 ${d}일`;
};
export const minutesToInput = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const inputToMinutes = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
