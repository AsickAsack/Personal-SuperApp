import type { EventTime, Occurrence } from "@/data/events";
import type { Day } from "@/lib/dates";
import type { TagColor } from "@/lib/tagColors";

export interface ViewProps {
  occurrences: Occurrence[];
  /** 만드는 중이거나 열려 있는 일정 */
  selectedKey?: string;
  colorOf: (calendarId: string) => TagColor;
  onOpen: (occurrence: Occurrence, anchor: Element) => void;
  /** 빈 곳을 누르거나 끌어 새 일정을 만든다. 위치는 만들어진 일정 막대에 맞춘다. */
  onCreate: (time: EventTime, anchor: DOMRect) => void;
  onMove: (occurrence: Occurrence, time: EventTime) => void;
  onPickDay: (day: Day) => void;
}
