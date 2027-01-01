import type { WorkInput, WorkKind } from "@/data/reviews";

/** 긴 글을 쓰다 앱이 꺼져도 잃지 않게 이 기기에 적어 둔다. 저장하거나 창을 닫으면 지운다. 사진은 담지 않는다. */
const KEY = "review-draft";
interface Draft {
  isNew: boolean;
  work: WorkInput;
}
export const keepDraft = (draft: Draft) => localStorage.setItem(KEY, JSON.stringify(draft));
export const dropDraft = () => localStorage.removeItem(KEY);
function read(): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Draft | null;
  } catch {
    return null;
  }
}
export function draftOfNew(kind: WorkKind) {
  const draft = read();
  return draft?.isNew && draft.work.kind === kind ? draft.work : undefined;
}
export function draftOf(id: string) {
  const draft = read();
  return draft && !draft.isNew && draft.work.id === id ? draft.work : undefined;
}
