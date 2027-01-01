import { compareOccurrences, type Occurrence } from "@/data/events";
import { addDays, diffDays, type Day } from "@/lib/dates";

export interface Bar {
  occurrence: Occurrence;
  lane: number;
  /** 줄 안에서 시작하는 칸과 칸 수 */
  start: number;
  span: number;
  /** 앞뒤 줄로 이어지는지 */
  before: boolean;
  after: boolean;
}

/** from부터 days일짜리 한 줄에 일정을 겹치지 않게 쌓는다. */
export function layoutBars(list: Occurrence[], from: Day, days: number): Bar[] {
  const to = addDays(from, days - 1);
  const lanes: number[] = []; // 층마다 마지막으로 찬 칸
  return list
    .filter((o) => o.firstDay <= to && o.lastDay >= from)
    .sort(compareOccurrences)
    .map((occurrence) => {
      const before = occurrence.firstDay < from;
      const after = occurrence.lastDay > to;
      const start = before ? 0 : diffDays(from, occurrence.firstDay);
      const end = after ? days - 1 : diffDays(from, occurrence.lastDay);
      let lane = lanes.findIndex((last) => last < start);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = end;
      return { occurrence, lane, start, span: end - start + 1, before, after };
    });
}

export interface Block<T> {
  item: T;
  column: number;
  columns: number;
}

/** 시간이 겹치는 일정을 나란히 놓는다. */
export function layoutBlocks<T extends { start: number; end: number }>(items: T[]): Block<T>[] {
  const result: Block<T>[] = [];
  let cluster: Block<T>[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const b of cluster) b.columns = ends.length;
    cluster = [];
    ends = [];
  };
  for (const item of [...items].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (ends.every((end) => end <= item.start)) close();
    let column = ends.findIndex((end) => end <= item.start);
    if (column < 0) column = ends.length;
    ends[column] = item.end;
    const block = { item, column, columns: 1 };
    cluster.push(block);
    result.push(block);
  }
  close();
  return result;
}
