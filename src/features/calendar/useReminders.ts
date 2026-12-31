import { useEffect } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { isTauri } from "@/data/db";
import type { Occurrence } from "@/data/events";
import { addDays, fromWall, today } from "@/lib/dates";
import { timeLabel } from "./AgendaView";

const LAST = "reminders-checked";
const MINUTE = 60_000;
/** 앱이 꺼져 있던 동안 놓친 알림은 한 시간 전 것까지만 보여 준다. */
const CATCH_UP = 60 * MINUTE;

export function dueReminders(list: Occurrence[], after: number, until: number) {
  return list.flatMap((occurrence) => {
    const start = occurrence.time.allDay ? fromWall(occurrence.time.startDate, 0) : occurrence.time.startAt;
    return occurrence.event.reminders
      .map((minutes) => start - minutes * MINUTE)
      .filter((at) => at > after && at <= until)
      .map((at) => ({ occurrence, at }));
  });
}

/** 앱이 켜져 있는 동안 일정 알림을 띄운다. */
export function useReminders() {
  const { events } = useRepos();
  useEffect(() => {
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const now = Date.now();
        const last = Math.max(Number(localStorage.getItem(LAST)) || now, now - CATCH_UP);
        const list = await events.between(addDays(today(), -1), addDays(today(), 8));
        localStorage.setItem(LAST, String(now));
        for (const { occurrence } of dueReminders(list, last, now)) await notify(occurrence);
      } finally {
        running = false;
      }
    };
    void check();
    const id = setInterval(() => void check(), 15_000);
    return () => clearInterval(id);
  }, [events]);
}

async function notify(o: Occurrence) {
  const title = o.event.title || "제목 없는 일정";
  const body = [timeLabel(o), o.event.location].filter(Boolean).join(" · ");
  if (isTauri()) {
    const { isPermissionGranted, requestPermission, sendNotification } = await import("@tauri-apps/plugin-notification");
    if ((await isPermissionGranted()) || (await requestPermission()) === "granted") return sendNotification({ title, body });
  }
  toast(title, { description: body, duration: 60_000 });
}
