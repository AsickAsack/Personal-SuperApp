export interface NoteGroup {
  title?: string;
  items: string[];
}

/** 업데이트 안내를 제목과 항목으로 나눈다. 0.7.0까지의 안내처럼 마크다운이 섞여 있어도 기호를 빼고 보인다. */
export function parseNotes(notes: string): NoteGroup[] {
  const groups: NoteGroup[] = [];
  for (const raw of notes.split("\n")) {
    const line = raw.replaceAll("**", "").trim();
    if (!line) continue;
    const item = line.match(/^[•-]\s+(.*)/)?.[1];
    if (item === undefined) groups.push({ title: line.replace(/^#+\s+/, ""), items: [] });
    else if (groups.length) groups.at(-1)!.items.push(item);
    else groups.push({ items: [item] });
  }
  return groups;
}
