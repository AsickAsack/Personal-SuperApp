import { ArrowUpDown, ListFilter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { ProjectData } from "@/data/projects";
import { tagSolid } from "@/lib/tagColors";
import { isFiltering, NO_FILTER, PRIORITIES, SORTS, type Filter } from "./model";

const toggled = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
const keepOpen = (e: Event) => e.preventDefault();

export function Toolbar({ data, filter, onChange }: { data: ProjectData; filter: Filter; onChange: (filter: Filter) => void }) {
  const set = (patch: Partial<Filter>) => onChange({ ...filter, ...patch });
  const count = filter.statuses.length + filter.priorities.length + Number(filter.hideDone);
  return (
    <div className="flex items-center gap-1 @max-3xl/main:min-w-60 @max-3xl/main:flex-1">
      <div className="relative @max-3xl/main:flex-1">
        <Search className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground" />
        <Input value={filter.query} onChange={(e) => set({ query: e.target.value })} placeholder="작업 검색" aria-label="작업 검색" className="h-8 w-44 pl-8 @max-3xl/main:w-full" />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant={count ? "secondary" : "ghost"} size="sm">
            <ListFilter /> <span className="@max-3xl/main:sr-only">필터</span>{count ? ` ${count}` : ""}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuCheckboxItem checked={filter.hideDone} onSelect={keepOpen} onCheckedChange={(hideDone) => set({ hideDone })}>
            완료한 작업 숨기기
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>상태</DropdownMenuLabel>
          {[...data.statuses, { id: "none", name: "상태 없음", color: "gray" as const }].map((s) => (
            <DropdownMenuCheckboxItem key={s.id} checked={filter.statuses.includes(s.id)} onSelect={keepOpen} onCheckedChange={() => set({ statuses: toggled(filter.statuses, s.id) })}>
              <span className="size-2.5 rounded-full" style={{ backgroundColor: tagSolid(s.color) }} /> {s.name}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>우선순위</DropdownMenuLabel>
          {PRIORITIES.map((p) => (
            <DropdownMenuCheckboxItem key={p.value} checked={filter.priorities.includes(p.value)} onSelect={keepOpen} onCheckedChange={() => set({ priorities: toggled(filter.priorities, p.value) })}>
              <span className="size-2.5 rounded-full" style={{ backgroundColor: tagSolid(p.color) }} /> {p.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant={filter.sort === "manual" ? "ghost" : "secondary"} size="sm">
            <ArrowUpDown /> <span className="@max-3xl/main:sr-only">{filter.sort === "manual" ? "정렬" : SORTS[filter.sort]}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={filter.sort} onValueChange={(sort) => set({ sort: sort as Filter["sort"] })}>
            {(Object.keys(SORTS) as Filter["sort"][]).map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {SORTS[s]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {isFiltering(filter) && (
        <Button variant="ghost" size="icon-sm" aria-label="필터 지우기" title="필터 지우기" onClick={() => onChange({ ...NO_FILTER, sort: filter.sort })}>
          <X />
        </Button>
      )}
    </div>
  );
}
