import type { Status, TextField, Work, WorkInput, WorkKind } from "@/data/reviews";
import { formatDay, today, toWall } from "@/lib/dates";
import { hangulIncludes } from "@/lib/hangul";
import { WORK_KINDS } from "./kinds";

export type Sort = "recent" | "rating" | "title";
export const SORTS: Record<Sort, string> = { recent: "최근순", rating: "별점순", title: "이름순" };
export interface Filter {
  query: string;
  source: string | null;
  category: string | null;
  status: Status | null;
  sort: Sort;
}
export const NO_FILTER: Filter = { query: "", source: null, category: null, status: null, sort: "recent" };
export const isFiltered = (f: Filter) => !!(f.query.trim() || f.source || f.category || f.status);

export const emptyWork = (kind: WorkKind): WorkInput => ({
  id: crypto.randomUUID(), kind, title: "", creator: "", source: "", category: "", status: "done", startedOn: null, endedOn: today(), rating: null, body: "", good: "", bad: "", insight: "", quotes: "", cover: null,
});

const terms = (query: string) => query.trim().split(/\s+/).filter(Boolean);
export const matches = (w: Work, query: string) => {
  const text = [w.title, w.creator, w.source, w.category, ...WORK_KINDS[w.kind].texts.map((t) => w[t.field])].join("\n");
  return terms(query).every((word) => hangulIncludes(text, word));
};

/** 줄 세우는 날. 날짜를 적지 않았으면 기록한 날로 본다. */
const dayOf = (w: Work) => w.endedOn ?? w.startedOn ?? toWall(w.createdAt).day;
const recent = (a: Work, b: Work) => dayOf(b).localeCompare(dayOf(a)) || b.createdAt - a.createdAt;
const ORDER: Record<Sort, (a: Work, b: Work) => number> = {
  recent,
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || recent(a, b),
  title: (a, b) => a.title.localeCompare(b.title, "ko"),
};
export const pick = (all: Work[], f: Filter) =>
  all.filter((w) => (!f.source || w.source === f.source) && (!f.category || w.category === f.category) && (!f.status || w.status === f.status) && matches(w, f.query)).sort(ORDER[f.sort]);

/** 쓰는 순서대로 세운 값과 개수. 직접 적은 것은 뒤에 온다. */
export function tally(all: Work[], field: "source" | "category", options: string[]): [string, number][] {
  const found = new Map<string, number>();
  for (const w of all) if (w[field]) found.set(w[field], (found.get(w[field]) ?? 0) + 1);
  const at = (name: string) => (options.includes(name) ? options.indexOf(name) : options.length);
  return [...found].sort(([a], [b]) => at(a) - at(b) || a.localeCompare(b, "ko"));
}

/** "1월 3일 (일) ~ 1월 9일 (토)"처럼 적은 날짜만 보여 준다. */
export function period({ startedOn, endedOn }: Pick<Work, "startedOn" | "endedOn">) {
  const show = (day: string) => formatDay(day, day.slice(0, 4) !== today().slice(0, 4));
  if (startedOn && endedOn && startedOn !== endedOn) return `${show(startedOn)} ~ ${show(endedOn)}`;
  return endedOn ? show(endedOn) : startedOn ? `${show(startedOn)}부터` : "";
}

/** 저장하지 못하는 까닭. 괜찮으면 null */
export function problemOf(work: WorkInput) {
  const kind = WORK_KINDS[work.kind];
  if (!work.title.trim()) return `${kind.titleLabel}을 적어 주세요.`;
  if (work.status !== "doing" && work.startedOn && work.endedOn && work.endedOn < work.startedOn) return `${kind.dates.end}이 ${kind.dates.start}보다 빠릅니다.`;
  return null;
}

/** 저장할 모양으로 다듬는다. 하는 중이면 끝낸 날이 없다. */
export function cleaned(work: WorkInput): WorkInput {
  const clean = (text: string) => text.trim().normalize("NFC");
  const next = { ...work, title: clean(work.title), creator: clean(work.creator), source: clean(work.source), category: clean(work.category), endedOn: work.status === "doing" ? null : work.endedOn };
  for (const field of ["body", "good", "bad", "insight", "quotes"] satisfies TextField[]) next[field] = clean(work[field]);
  return next;
}

/** 찾은 말 앞뒤의 글. 초성처럼 그대로 들어 있지 않은 말로 찾았으면 글의 처음을 준다. */
export function excerpt(w: Work, query: string) {
  const texts = WORK_KINDS[w.kind].texts.map((t) => w[t.field].replace(/\s+/g, " ").trim()).filter(Boolean);
  for (const word of terms(query.normalize("NFC").toLowerCase()))
    for (const text of texts) {
      const at = text.toLowerCase().indexOf(word);
      if (at >= 0) return (at > 24 ? "…" : "") + text.slice(Math.max(0, at - 24), at + 120);
    }
  return texts.join(" · ").slice(0, 140);
}
