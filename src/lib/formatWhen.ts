const time = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" });
const full = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" });
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** 오늘 오후 3:20 / 어제 오전 9:00 / 3월 2일 / 2025년 3월 2일 */
export function formatWhen(at: number, now = Date.now()): string {
  const [then, today] = [new Date(at), new Date(now)];
  const days = Math.round((startOfDay(today) - startOfDay(then)) / 86_400_000);
  if (days === 0) return now - at < 60_000 && now >= at ? "방금" : `오늘 ${time.format(then)}`;
  if (days === 1) return `어제 ${time.format(then)}`;
  return (then.getFullYear() === today.getFullYear() ? day : full).format(then);
}
