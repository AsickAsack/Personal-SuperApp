import { useEffect } from "react";
import { toast } from "sonner";
import type { Storage } from "@/data";
import { isTauri } from "@/data/db";
import type { Occurrence } from "@/data/events";
import type { Space } from "@/data/spaces";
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

/** 앱이 켜져 있는 동안 일정 알림을 띄운다. 회사 일정을 놓치지 않도록 지금 보지 않는 공간의 일정도 알린다. */
export function useReminders(storage: Storage, spaces: Space[]) {
  useEffect(() => watchReminders(storage, spaces), [storage, spaces]);
}

/** 멈추는 함수를 돌려준다. */
export function watchReminders(storage: Pick<Storage, "openSpace">, spaces: Space[]) {
  const sources = spaces.map((space) => ({ space, events: storage.openSpace(space.id).events }));
  let running = false;
  let stopped = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const last = Math.max(Number(localStorage.getItem(LAST)) || now, now - CATCH_UP);
      const due = await Promise.all(
        sources.map(async ({ space, events }) =>
          dueReminders(await events.between(addDays(today(), -1), addDays(today(), 8)), last, now).map((d) => ({ ...d, space })),
        ),
      );
      // 읽는 동안 공간 목록이 바뀌었으면 새로 시작한 확인이 같은 알림을 띄운다. 여기서도 띄우면 두 번 뜬다.
      if (stopped) return;
      localStorage.setItem(LAST, String(now));
      for (const { occurrence, space } of due.flat()) await notify(occurrence, sources.length > 1 ? space.name : "");
    } finally {
      running = false;
    }
  };
  void check();
  const id = setInterval(() => void check(), 15_000);
  return () => {
    stopped = true;
    clearInterval(id);
  };
}

async function notify(o: Occurrence, spaceName: string) {
  const title = o.event.title || "제목 없는 일정";
  const body = [spaceName, timeLabel(o), o.event.location].filter(Boolean).join(" · ");
  if (isTauri()) {
    const { isPermissionGranted, requestPermission, sendNotification } = await import("@tauri-apps/plugin-notification");
    if ((await isPermissionGranted()) || (await requestPermission()) === "granted") return sendNotification({ title, body });
  }
  toast(title, { description: body, duration: 60_000 });
}
