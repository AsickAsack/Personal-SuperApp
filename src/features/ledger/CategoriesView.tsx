import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Category } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { CATEGORY_ICONS, CategoryIcon } from "./icons";
import { Body } from "./parts";
import { sortedCategories, useLedger } from "./store";

export function CategoriesView() {
  const { data, save } = useLedger();
  const [kind, setKind] = useState<Category["kind"]>("expense");
  const roots = sortedCategories(data, kind);
  const add = (parent?: Category) =>
    save("categories", {
      id: crypto.randomUUID(),
      kind,
      parentId: parent?.id ?? null,
      name: parent ? "새 하위 분류" : "새 분류",
      icon: parent?.icon ?? "ellipsis",
      sort: Math.max(-1, ...sortedCategories(data, kind, parent?.id ?? null).map((c) => c.sort)) + 1,
    });

  return (
    <>
      <PageHeader
        title="분류"
        actions={
          <Button size="sm" onClick={() => add()}>
            <Plus /> 분류 추가
          </Button>
        }
      >
        <Tabs value={kind} onValueChange={(v) => setKind(v as Category["kind"])}>
          <TabsList>
            <TabsTrigger value="expense">지출</TabsTrigger>
            <TabsTrigger value="income">수입</TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>
      <Body className="max-w-2xl">
        <ul className="divide-y border-y">
          {roots.map((c) => (
            <li key={c.id} className="py-1">
              <CategoryRow category={c} siblings={roots} onAddChild={() => add(c)} />
              {sortedCategories(data, kind, c.id).map((child, _, siblings) => (
                <CategoryRow key={child.id} category={child} siblings={siblings} />
              ))}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">분류를 지워도 내역은 남고, 그 내역은 미분류로 보입니다.</p>
      </Body>
    </>
  );
}

function CategoryRow({ category, siblings, onAddChild }: { category: Category; siblings: Category[]; onAddChild?: () => void }) {
  const { data, save, remove } = useLedger();
  const [name, setName] = useState(category.name);
  const index = siblings.indexOf(category);
  const rename = () => {
    const next = name.trim();
    if (!next) setName(category.name);
    else if (next !== category.name) void save("categories", { ...category, name: next });
  };
  const move = (step: number) => {
    const order = [...siblings];
    order.splice(index, 1);
    order.splice(index + step, 0, category);
    void save("categories", ...order.map((c, sort) => ({ ...c, sort })).filter((c) => siblings.find((s) => s.id === c.id)!.sort !== c.sort));
  };
  const del = async () => {
    const children = data.categories.filter((c) => c.parentId === category.id);
    for (const c of [category, ...children]) if (!(await remove("categories", c.id))) return;
    toast(`${category.name} 분류를 삭제했습니다.`, { action: { label: "되돌리기", onClick: () => void save("categories", category, ...children) } });
  };
  return (
    <div className={cn("group flex items-center gap-1.5 px-1 py-0.5", category.parentId && "pl-9")}>
      {category.parentId ? (
        <CornerDownRight aria-hidden className="size-3.5 text-muted-foreground" />
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`${category.name} 아이콘 바꾸기`}>
              <CategoryIcon id={category.id} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="grid w-auto grid-cols-7 gap-1 p-2">
            {Object.entries(CATEGORY_ICONS).map(([id, Icon]) => (
              <Button key={id} variant={id === category.icon ? "secondary" : "ghost"} size="icon-sm" aria-label={id} onClick={() => save("categories", { ...category, icon: id })}>
                <Icon />
              </Button>
            ))}
          </PopoverContent>
        </Popover>
      )}
      <Input
        aria-label="분류 이름"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
        className="flex-1 border-transparent bg-transparent shadow-none hover:border-input dark:bg-transparent"
      />
      <div className="flex text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 touch:opacity-100 max-md:opacity-100">
        {onAddChild && (
          <Button variant="ghost" size="icon-sm" aria-label={`${category.name}에 하위 분류 추가`} onClick={onAddChild}>
            <Plus />
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" aria-label="위로" disabled={index === 0} onClick={() => move(-1)}>
          <ArrowUp />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="아래로" disabled={index === siblings.length - 1} onClick={() => move(1)}>
          <ArrowDown />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`${category.name} 삭제`} onClick={del}>
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}
