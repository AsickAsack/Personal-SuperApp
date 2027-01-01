import { useEffect, useState } from "react";
import { useRepos } from "@/app/context";
import { cardAlertSource } from "@/data/cardAlerts";
import type { InboxRepository } from "@/data/inbox";
import { type AlertItem, collect, waiting } from "./alerts";

/** 폰의 임시 보관함에 쌓인 결제 알림을 저장소로 옮긴다. 앱을 켤 때, 돌아올 때, 켜져 있는 동안 올 때마다 한다. */
export function useCardAlerts(inbox: InboxRepository) {
  useEffect(() => {
    const source = cardAlertSource;
    if (!source) return;
    let last = Promise.resolve();
    const move = () => {
      last = last
        .then(async () => {
          const alerts = await source.list();
          if (alerts.length === 0) return;
          // 저장소에 적힌 뒤에만 지운다. 도중에 꺼지면 다음에 다시 옮기고, 같은 id는 한 번만 들어간다.
          await inbox.add(alerts);
          await source.ack(alerts.map((a) => a.id));
        })
        .catch((e) => console.error(e));
    };
    const onVisible = () => !document.hidden && move();
    source.watch(move).catch((e) => console.error(e));
    move();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [inbox]);
}

export function useAlertItems(): AlertItem[] {
  const { inbox } = useRepos();
  const [items, setItems] = useState<AlertItem[]>([]);
  useEffect(() => {
    let current = true;
    const load = () =>
      void inbox.list().then((alerts) => {
        if (current) setItems(collect(alerts));
      });
    load();
    const stop = inbox.subscribe(load);
    return () => {
      current = false;
      stop();
    };
  }, [inbox]);
  return items;
}

/** 확인할 결제 알림의 수. 이 폰에서 읽은 것만 센다. */
export const useWaitingCount = () => waiting(useAlertItems()).length;
