import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApp } from "./context";
import { switchSpace } from "./router";
import { SpaceTile } from "./SpaceSwitcher";

/** 옮겨 갈 수 있는 다른 공간이 있는지 */
export const useCanMoveSpace = () => useApp().spaces.length > 1;

/** 메모, 캘린더, 프로젝트 하나를 통째로 다른 공간으로 옮기는 창. name이 없으면 닫혀 있다. */
export function MoveToSpace({ name, description, onMove, onClose }: { name?: string; description: string; onMove: (spaceId: string) => Promise<void>; onClose: () => void }) {
  const { spaces, space } = useApp();
  return (
    <Dialog open={name !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>다른 공간으로 옮기기</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {spaces.filter((s) => s.id !== space.id).map((target) => (
            <Button
              key={target.id}
              variant="outline"
              className="h-10 justify-start px-2.5"
              onClick={() => {
                onClose();
                void onMove(target.id).then(() =>
                  toast(`“${name}”을(를) ${target.name} 공간으로 옮겼습니다.`, { action: { label: "그 공간 열기", onClick: () => switchSpace(target.id) } }),
                );
              }}
            >
              <SpaceTile space={target} />
              <span className="truncate">{target.name}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
