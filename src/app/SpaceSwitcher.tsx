import { Check, ChevronsUpDown, History, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ColorPicker } from "@/components/ColorPicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DEFAULT_SPACE, type Space } from "@/data/spaces";
import { TAG_COLORS, tagSolid, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { switchSpace } from "./router";
import { shortcut, useShortcut } from "./shortcut";

/** 공간을 나타내는 색 타일. 이름의 첫 글자를 쓰고, 숫자로 끝나면 그 숫자도 붙여 회사1과 회사2를 구분한다. */
export function SpaceTile({ space, className }: { space: Pick<Space, "name" | "color">; className?: string }) {
  const first = [...space.name][0] ?? "";
  const digit = /\D(\d)$/.exec(space.name)?.[1] ?? "";
  return (
    <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold text-white", className)} style={{ backgroundColor: tagSolid(space.color) }}>
      {first.toUpperCase() + digit}
    </span>
  );
}

/** 사이드바 맨 위에서 공간을 바꾸고, 만들고, 고친다. */
export function SpaceSwitcher() {
  const { repos, spaces, space } = useApp();
  const [dialog, setDialog] = useState<"create" | "edit">();
  const [removed, setRemoved] = useState<Space[]>([]);

  return (
    <>
      {spaces.slice(0, 9).map((s, i) => <SpaceShortcut key={s.id} code={`Digit${i + 1}`} id={s.id} />)}
      <DropdownMenu onOpenChange={(open) => open && void repos.spaces.removed().then(setRemoved)}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`공간: ${space.name}`}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-sm font-semibold text-sidebar-accent-foreground outline-none hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent"
          >
            <SpaceTile space={space} />
            <span className="truncate">{space.name}</span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel>공간</DropdownMenuLabel>
          {spaces.map((s, i) => (
            <DropdownMenuItem key={s.id} aria-current={s.id === space.id || undefined} onSelect={() => switchSpace(s.id)}>
              <SpaceTile space={s} className="size-5 rounded text-[0.6875rem]" />
              <span className="truncate">{s.name}</span>
              {s.id === space.id && <Check className="text-primary" />}
              {i < 9 && <DropdownMenuShortcut>{shortcut(String(i + 1))}</DropdownMenuShortcut>}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDialog("create")}>
            <Plus /> 새 공간
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <Settings2 /> 이 공간 설정
          </DropdownMenuItem>
          {removed.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <History /> 지운 공간 되살리기
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {removed.map((s) => (
                  <DropdownMenuItem key={s.id} onSelect={() => void repos.spaces.restore(s.id).then(() => switchSpace(s.id))}>
                    <SpaceTile space={s} className="size-5 rounded text-[0.6875rem]" />
                    <span className="truncate">{s.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog !== undefined} onOpenChange={(open) => !open && setDialog(undefined)}>
        <DialogContent className="sm:max-w-sm">
          <SpaceForm space={dialog === "edit" ? space : undefined} onClose={() => setDialog(undefined)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SpaceShortcut({ code, id }: { code: string; id: string }) {
  useShortcut(code, () => switchSpace(id));
  return null;
}

/** space가 없으면 새로 만든다. */
function SpaceForm({ space: initial, onClose }: { space?: Space; onClose: () => void }) {
  const { repos, spaces } = useApp();
  // 닫히는 동안 다른 공간으로 바뀌어도 내용이 흔들리지 않게 처음 값을 붙잡아 둔다.
  const [space] = useState(initial);
  const [name, setName] = useState(space?.name ?? "");
  const [color, setColor] = useState<TagColor>(() => space?.color ?? TAG_COLORS.find((c) => c !== "gray" && !spaces.some((s) => s.color === c)) ?? "teal");
  const [deleting, setDeleting] = useState(false);

  if (space && deleting) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{space.name} 공간을 지울까요?</DialogTitle>
          <DialogDescription>이 공간의 메모, 캘린더, 프로젝트가 모두 보이지 않게 됩니다. 공간 메뉴의 “지운 공간 되살리기”로 언제든 되돌릴 수 있습니다.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleting(false)}>
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onClose();
              // 화면이 기본 공간으로 먼저 옮겨 가야, 쓰던 메모를 저장한 뒤에 공간이 사라진다.
              switchSpace(DEFAULT_SPACE);
              void repos.spaces.remove(space.id).then(() =>
                toast(`${space.name} 공간을 지웠습니다.`, {
                  action: { label: "되돌리기", onClick: () => void repos.spaces.restore(space.id).then(() => switchSpace(space.id)) },
                }),
              );
            }}
          >
            지우기
          </Button>
        </DialogFooter>
      </>
    );
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onClose();
        if (space) void repos.spaces.update(space.id, { name, color });
        else void repos.spaces.create(name, color).then(switchSpace);
      }}
    >
      <DialogHeader>
        <DialogTitle>{space ? "공간 설정" : "새 공간"}</DialogTitle>
        <DialogDescription>
          {space ? "이름과 색을 바꿉니다." : "회사나 개인처럼 메모, 캘린더, 프로젝트를 완전히 따로 씁니다. 가계부는 모든 공간에서 하나입니다."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-3">
        <SpaceTile space={{ name: name.trim(), color }} className="size-9 rounded-lg text-sm" />
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 회사" aria-label="공간 이름" maxLength={40} />
      </div>
      <ColorPicker value={color} onChange={setColor} />
      <DialogFooter>
        {space && space.id !== DEFAULT_SPACE && (
          <Button type="button" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
            공간 지우기
          </Button>
        )}
        <Button type="submit" disabled={!name.trim()}>
          {space ? "저장" : "만들기"}
        </Button>
      </DialogFooter>
    </form>
  );
}
