import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { NotesBlock, NotesEditor } from "./blocks";

interface Heading {
  id: string;
  level: number;
  text: string;
}

function collect(blocks: NotesBlock[], out: Heading[] = []) {
  for (const b of blocks) {
    if (b.type === "heading") {
      const text = b.content.map((c) => ("text" in c ? c.text : "")).join("").trim();
      if (text) out.push({ id: b.id, level: b.props.level, text });
    }
    collect(b.children, out);
  }
  return out;
}

/** 제목 블록으로 만든 목차. 창이 넓을 때만 오른쪽에 나온다. */
export function Outline({ editor }: { editor: NotesEditor }) {
  const [headings, setHeadings] = useState(() => collect(editor.document));
  useEffect(() => {
    let timer = 0;
    const stop = editor.onChange(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHeadings(collect(editor.document)), 300);
    });
    return () => {
      window.clearTimeout(timer);
      stop?.();
    };
  }, [editor]);
  if (headings.length < 2) return null;
  const top = Math.min(...headings.map((h) => h.level));

  return (
    <nav aria-label="목차" className="sticky top-6 max-h-[calc(100dvh-8rem)] overflow-y-auto border-l py-1 text-xs">
      {headings.map((h) => (
        <button
          key={h.id}
          type="button"
          onClick={() => editor.domElement?.querySelector(`[data-id="${CSS.escape(h.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
          style={{ paddingLeft: 12 + (h.level - top) * 10 }}
          className={cn("block w-full truncate py-1 pr-2 text-left text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:underline")}
        >
          {h.text}
        </button>
      ))}
    </nav>
  );
}
