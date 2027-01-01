import { CalendarDays } from "lucide-react";
import { navigate } from "@/app/router";
import type { SearchProvider } from "@/app/search";
import { anchorDay, toOccurrence } from "@/data/events";
import { addDays, formatDay, today } from "@/lib/dates";
import { timeLabel } from "./AgendaView";

/** 검색어가 없으면 일주일 안의 일정을 보여 준다. */
export const searchEvents: SearchProvider = async (query, { events }) => {
  const list = query.trim()
    ? (await events.search(query)).slice(0, 20).map((e) => toOccurrence(e, anchorDay(e)))
    : (await events.between(today(), addDays(today(), 7))).slice(0, 4);
  return list.map((o) => ({
    id: o.key,
    title: o.event.title || "제목 없음",
    snippet: [o.event.location, o.event.memo].filter(Boolean).join(" · "),
    meta: `${formatDay(o.firstDay, o.firstDay.slice(0, 4) !== today().slice(0, 4))} ${timeLabel(o)}`,
    icon: <CalendarDays />,
    open: () => navigate("calendar", "day", o.firstDay),
  }));
};
