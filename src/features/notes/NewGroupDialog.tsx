import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { BookCover, CoverOptions } from "./Cover";
import { COVER_DESIGNS } from "./covers";

export function NewGroupDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (title: string, cover: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <Body
          onCreate={(title, cover) => {
            onOpenChange(false);
            onCreate(title, cover);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Body({ onCreate }: { onCreate: (title: string, cover: string) => void }) {
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState(() => `design:${COVER_DESIGNS[Math.floor(Math.random() * COVER_DESIGNS.length)].id}`);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onCreate(title.trim(), cover);
      }}
    >
      <DialogHeader>
        <DialogTitle>새 그룹</DialogTitle>
        <DialogDescription>일기, 업무처럼 메모를 크게 나누는 묶음입니다. 안에 폴더와 페이지를 넣습니다.</DialogDescription>
      </DialogHeader>
      <div className="flex gap-5">
        <BookCover cover={cover} className="w-32 self-start" />
        <div className="min-w-0 flex-1 space-y-4">
          <Input autoFocus aria-label="그룹 이름" placeholder="그룹 이름" value={title} onChange={(e) => setTitle(e.target.value)} />
          <CoverOptions cover={cover} onChange={setCover} />
        </div>
      </div>
      <DialogFooter>
        <Button type="submit" size="sm" disabled={!title.trim()}>
          만들기
        </Button>
      </DialogFooter>
    </form>
  );
}
