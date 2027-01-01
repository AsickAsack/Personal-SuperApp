import { useEffect, useState } from "react";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { UnlockForm } from "@/components/lock/UnlockForm";
import { useTreeContext } from "./context";
import { BookCover } from "./Cover";
import { noteTitle } from "./tree";

/** 잠긴 그룹이나 그 안의 메모를 열었을 때. 풀면 저장소가 알려 주어 원래 화면으로 바뀐다. */
export function LockScreen({ groupId, embedded }: { groupId: string; embedded: boolean }) {
  const { notes } = useRepos();
  const group = useTreeContext()?.byId.get(groupId);
  const [hint, setHint] = useState("");
  useEffect(() => {
    let live = true;
    void notes.lockHint(groupId).then((text) => live && setHint(text));
    return () => void (live = false);
  }, [notes, groupId]);

  return (
    <>
      {!embedded && <PageHeader title={noteTitle(group)} />}
      <UnlockForm className="m-auto animate-page pb-24" hint={hint} onUnlock={(secret) => notes.unlock(groupId, secret)}>
        <BookCover cover={group?.cover ?? ""} locked className="w-32" />
        <h1 className="mt-2 max-w-full truncate text-lg font-semibold">{noteTitle(group)}</h1>
      </UnlockForm>
    </>
  );
}
