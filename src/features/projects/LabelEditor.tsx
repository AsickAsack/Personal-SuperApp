import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ColorPicker } from "@/components/ColorPicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ProjectData } from "@/data/projects";
import { TAG_COLORS, tagSolid, type TagColor } from "@/lib/tagColors";
import { TextCell } from "./cells";
import type { ProjectActions } from "./useProject";

interface Label {
  id: string;
  name: string;
  color: TagColor;
  isDone?: boolean;
}

/** 상태나 선택 열의 라벨을 고치는 창. target은 "status"이거나 열 id다. */
export function LabelEditor(props: { data: ProjectData; actions: ProjectActions; target?: string; onClose: () => void }) {
  const { data, actions, target } = props;
  const column = data.columns.find((c) => c.id === target);
  if (target !== "status" && !column) return null;
  const labels: Label[] = column ? column.options : data.statuses;
  const nextColor = TAG_COLORS.find((c) => !labels.some((l) => l.color === c)) ?? "gray";

  const setOptions = (options: Label[]) => actions.patch("column", column!.id, { options: options.map(({ id, name, color }) => ({ id, name, color })) });
  const patch = (id: string, value: Partial<Label>) =>
    column ? setOptions(labels.map((l) => (l.id === id ? { ...l, ...value } : l))) : actions.patch("status", id, value);
  const remove = (id: string) => (column ? setOptions(labels.filter((l) => l.id !== id)) : actions.remove("status", id));
  const add = () =>
    column
      ? setOptions([...labels, { id: crypto.randomUUID(), name: "새 라벨", color: nextColor }])
      : actions.add("status", { name: "새 상태", color: nextColor, isDone: false });

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{column ? `${column.name || "선택"} 라벨` : "상태 라벨"}</DialogTitle>
          <DialogDescription>
            {column ? "라벨을 지우면 그 라벨을 쓰던 칸은 비워집니다." : "완료로 표시한 상태만 진행률에 들어갑니다. 지운 상태를 쓰던 작업은 상태 없음이 됩니다."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[50vh] flex-col gap-1.5 overflow-y-auto p-0.5">
          {labels.map((l) => (
            <div key={l.id} className="flex items-center gap-2">
              <ColorButton value={l.color} onChange={(color) => patch(l.id, { color })} />
              <div className="h-8 flex-1 rounded-md border">
                <TextCell label="라벨 이름" value={l.name} onSave={(name) => patch(l.id, { name: name.trim() })} />
              </div>
              {!column && (
                <label className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={!!l.isDone} onCheckedChange={(on) => patch(l.id, { isDone: on === true })} /> 완료
                </label>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`${l.name} 지우기`} disabled={!column && labels.length === 1} onClick={() => remove(l.id)} className="text-muted-foreground">
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button variant="outline" size="sm" className="w-fit" onClick={add}>
          <Plus /> 추가
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function ColorButton({ value, onChange }: { value: TagColor; onChange: (color: TagColor) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="색 바꾸기" className="flex size-7 shrink-0 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
          <span className="size-4 rounded-full" style={{ backgroundColor: tagSolid(value) }} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-44">
        <ColorPicker
          value={value}
          onChange={(color) => {
            onChange(color);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
