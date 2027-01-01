import { RotateCcw, Search, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Props {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  /** 무엇이든 골라 놓았으면 초기화 단추를 보인다. */
  filtered: boolean;
  onReset: () => void;
  children: ReactNode;
}

/** 목록 위의 검색 칸과 고르기. 좁으면 고르기가 둘째 줄로 내려가 옆으로 밀린다. */
export function FilterBar({ label, placeholder, query, onQuery, filtered, onReset, children }: Props) {
  return (
    <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-wrap items-center gap-2 px-4 pt-3 pb-3 @3xl/main:px-8">
      <div className="relative min-w-48 flex-1 @max-4xl/main:basis-full">
        <Search aria-hidden className="absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground" />
        <Input type="search" aria-label={label} placeholder={placeholder} value={query} onChange={(e) => onQuery(e.target.value)} className="pl-8" />
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none] @max-4xl/main:-mx-4 @max-4xl/main:basis-[calc(100%+2rem)] @max-4xl/main:px-4">
        {children}
        {filtered && (
          <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={onReset}>
            <RotateCcw /> 초기화
          </Button>
        )}
      </div>
    </div>
  );
}

export function ViewToggle({ label, views, view, onSelect }: { label: string; views: { id: string; label: string; icon: LucideIcon }[]; view: string; onSelect: (id: string) => void }) {
  return (
    <Tabs value={view} onValueChange={onSelect} className="shrink-0">
      <TabsList aria-label={label}>
        {views.map(({ id, label, icon: Icon }) => (
          <TabsTrigger key={id} value={id}>
            <Icon className="size-4" /> {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

const ALL = "all";
/** 하나를 고르거나 모두 본다. 모두 볼 때는 label이 보인다. */
export function Pick({ label, value, options, onChange }: { label: string; value: string | null; options: [value: string, label: string][]; onChange: (value: string | null) => void }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger aria-label={label} className="w-auto shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}</SelectItem>
        {options.map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function SortPick<T extends string>({ value, options, onChange }: { value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger aria-label="정렬" className="w-auto shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries<string>(options).map(([id, label]) => (
          <SelectItem key={id} value={id}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
