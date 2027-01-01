/** 검색용으로 글자를 맞춘다. 맥에서 온 풀어쓴 한글(NFD)도 같게 만든다. */
export const normalizeText = (text: string) => text.normalize("NFC").toLowerCase();

/** BlockNote 블록 JSON에서 사람이 읽는 글자만 뽑는다. 블록마다 줄을 바꾼다. */
export function extractText(content: string): string {
  const lines: string[] = [];
  const inline = (node: unknown): string => {
    if (typeof node === "string") return node;
    if (Array.isArray(node)) return node.map(inline).join("");
    if (!node || typeof node !== "object") return "";
    const n = node as { type?: string; text?: string; content?: unknown };
    if (typeof n.text === "string") return n.text;
    // 링크에 남은 제목은 옛 제목이거나 잠긴 메모의 제목일 수 있어 넣지 않는다.
    if (n.type === "pageLink") return "";
    return inline(n.content);
  };
  const walk = (blocks: unknown) => {
    if (!Array.isArray(blocks)) return;
    for (const block of blocks as { content?: unknown; props?: Record<string, unknown>; children?: unknown }[]) {
      const table = block.content as { type?: string; rows?: { cells: unknown[] }[] } | undefined;
      if (table?.type === "tableContent") {
        for (const row of table.rows ?? []) lines.push(row.cells.map(inline).join(" "));
      } else {
        lines.push(inline(block.content));
      }
      for (const key of ["name", "caption"]) {
        const value = block.props?.[key];
        if (typeof value === "string") lines.push(value);
      }
      walk(block.children);
    }
  };
  walk(JSON.parse(content));
  return lines.map((l) => l.trim()).filter(Boolean).join("\n");
}
