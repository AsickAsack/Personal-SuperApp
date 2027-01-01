import { ChevronLeft, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { ImageList } from "@/components/images";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Work } from "@/data/reviews";
import { removeWithUndo } from "../parts";
import { openSection } from "../sections";
import { Stars } from "../Stars";
import { WORK_KINDS } from "./kinds";
import { period } from "./model";

/** 리뷰 하나를 읽는 화면 */
export function WorkView({ work, onEdit }: { work: Work; onEdit: () => void }) {
  const { reviews: repo } = useRepos();
  const kind = WORK_KINDS[work.kind];
  const texts = kind.texts.filter((t) => work[t.field]);
  return (
    <>
      <PageHeader
        actions={
          <>
            <Button size="sm" variant="outline" onClick={onEdit}>
              <Pencil /> 고치기
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="기록 더 보기">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    openSection(work.kind);
                    void removeWithUndo(`${work.title}을(를) 지웠습니다.`, repo, work.id);
                  }}
                >
                  <Trash2 /> 지우기
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => openSection(work.kind)}>
          <ChevronLeft /> {kind.name}
        </Button>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto w-full max-w-3xl animate-page px-4 pt-4 pb-16 @3xl/main:px-8">
          <h1 className="text-2xl font-semibold tracking-tight break-keep">{work.title}</h1>
          {work.creator && <p className="mt-1 text-sm">{work.creator}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            {work.rating !== null && (
              <span className="text-foreground">
                <Stars rating={work.rating} />
              </span>
            )}
            <Badge color={work.status === "doing" ? "blue" : "gray"}>{kind.statuses[work.status]}</Badge>
            {work.source && <span>{work.source}</span>}
            {work.category && <span>{work.category}</span>}
            {period(work) && <span className="tabular-nums">{period(work)}</span>}
          </div>
          {work.photos.length > 0 && (
            <div className="mt-5">
              <ImageList images={work.photos} onRemove={repo.removePhoto} onRestore={repo.restorePhoto} />
            </div>
          )}
          {texts.map(({ field, label }) => (
            <section key={field} aria-label={label} className="mt-7">
              <h2 className="text-sm font-semibold">{label}</h2>
              {field === "quotes" ? (
                <ul className="mt-2 flex flex-col gap-2 border-l-2 pl-4">
                  {work.quotes.split("\n").map((line, i) => line.trim() && <li key={i} className="text-sm leading-relaxed">{line}</li>)}
                </ul>
              ) : (
                <p className="mt-2 text-sm leading-7 whitespace-pre-wrap">{work[field]}</p>
              )}
            </section>
          ))}
          {texts.length === 0 && (
            <Button variant="outline" className="mt-7" onClick={onEdit}>
              {kind.texts.at(-1)!.label} 적기
            </Button>
          )}
        </article>
      </div>
    </>
  );
}
